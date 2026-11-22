'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Lock,
  Unlock,
  MessageSquare,
  Trophy,
  Share2,
  Send,
  Download,
  Clock,
  X,
} from 'lucide-react';
import { useArena } from './ArenaProvider';
import { formatCurrency } from '@/lib/localization';
import { canRevealRoomCredentials, formatCountdown } from '@/lib/esports-rules';
import type { Tournament, TournamentStanding } from '@/lib/types';
import type { MainTab } from './AppShell';

interface MyMatchesViewProps {
  onNavigate: (tab: MainTab) => void;
}

export function MyMatchesView({ onNavigate }: MyMatchesViewProps) {
  const {
    profile,
    tournaments,
    registrations,
    standingsByTournament,
    chatByTournament,
    sendLobbyMessage,
    canAccessAdmin,
    pushToast,
  } = useArena();

  const [statusTab, setStatusTab] = useState<'ACTIVE' | 'PAST'>('ACTIVE');
  const [activeMatchId, setActiveMatchId] = useState<string>('');
  const [detailPane, setDetailPane] = useState<'room' | 'chat' | 'leaderboard'>('room');
  const [chatText, setChatText] = useState('');
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [shareTarget, setShareTarget] = useState<{
    tournament: Tournament;
    standing?: TournamentStanding;
    teamName: string;
    teamTag: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const shareCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);

  const myTournaments = useMemo(() => {
    const myIds = new Set(
      registrations
        .filter((r) => r.userId === profile.uid && r.status === 'CONFIRMED')
        .map((r) => r.tournamentId)
    );
    return tournaments.filter((item) => myIds.has(item.id));
  }, [registrations, tournaments, profile.uid]);

  const filteredMatches = useMemo(() => {
    return myTournaments.filter((item) =>
      statusTab === 'ACTIVE'
        ? item.status === 'UPCOMING' || item.status === 'LIVE'
        : item.status === 'COMPLETED' || item.status === 'CANCELLED'
    );
  }, [myTournaments, statusTab]);

  const currentMatch = useMemo(() => {
    return (
      filteredMatches.find((m) => m.id === activeMatchId) ||
      filteredMatches[0] ||
      myTournaments[0] ||
      null
    );
  }, [filteredMatches, activeMatchId, myTournaments]);

  const currentReg = useMemo(() => {
    if (!currentMatch) return null;
    return (
      registrations.find(
        (r) => r.tournamentId === currentMatch.id && r.userId === profile.uid
      ) || null
    );
  }, [currentMatch, registrations, profile.uid]);

  const roomGate = useMemo(() => {
    if (!currentMatch) {
      return { revealed: false, msUntilReveal: 0, reason: '' };
    }
    return canRevealRoomCredentials({
      profile,
      isRegisteredConfirmed: Boolean(currentReg && currentReg.status === 'CONFIRMED'),
      startTimeIso: currentMatch.startTime,
      roomPublished: currentMatch.roomPublished && Boolean(currentMatch.roomSecret),
      isAdmin: canAccessAdmin,
      nowMs: nowMs ?? Date.parse(currentMatch.createdAt),
    });
  }, [currentMatch, profile, currentReg, canAccessAdmin, nowMs]);

  const standings = currentMatch ? standingsByTournament[currentMatch.id] || [] : [];
  const chatMessages = currentMatch ? chatByTournament[currentMatch.id] || [] : [];

  function copyValue(key: string, value: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => null);
    }
    setCopiedKey(key);
    pushToast('success', `${key} copied to clipboard.`);
    setTimeout(() => setCopiedKey(''), 2000);
  }

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentMatch || !chatText.trim()) return;
    await sendLobbyMessage(currentMatch.id, chatText, false);
    setChatText('');
  }

  // Render high-res Social Share Card onto Canvas when modal opens
  useEffect(() => {
    if (!shareTarget || !shareCanvasRef.current) return;
    const canvas = shareCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1080;
    canvas.width = W;
    canvas.height = H;

    // Deep obsidian background
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#090a0d');
    grad.addColorStop(0.55, '#13161f');
    grad.addColorStop(1, '#1a1109');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric frame
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, W - 96, H - 96);

    // Top brand header
    ctx.fillStyle = '#f97316';
    ctx.font = '700 36px sans-serif';
    ctx.fillText('FF ARENA · NEPAL ESPORTS', 92, 130);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 28px sans-serif';
    ctx.fillText(
      `${shareTarget.tournament.mode.replace('_', ' ')} · ${shareTarget.tournament.map} · ${shareTarget.tournament.teamSize}`,
      92,
      180
    );

    // Tournament title
    ctx.fillStyle = '#fafafa';
    ctx.font = '700 60px sans-serif';
    ctx.fillText(shareTarget.tournament.title.slice(0, 28), 92, 290);

    // Center achievement highlight
    const isBooyah = shareTarget.standing?.rank === 1;
    ctx.fillStyle = isBooyah ? '#f59e0b' : '#f97316';
    ctx.font = '700 104px sans-serif';
    ctx.fillText(
      shareTarget.standing
        ? isBooyah
          ? 'BOOYAH! #1'
          : `RANK #${shareTarget.standing.rank}`
        : 'LOCKED IN',
      92,
      465
    );

    ctx.fillStyle = '#f4f4f5';
    ctx.font = '700 46px sans-serif';
    ctx.fillText(`${shareTarget.teamName} [${shareTarget.teamTag}]`, 92, 540);

    // Stat strip
    const stats = shareTarget.standing
      ? [
          ['KILLS', String(shareTarget.standing.kills)],
          ['TOTAL PTS', String(shareTarget.standing.totalPoints)],
          ['PRIZE WON', formatCurrency(shareTarget.standing.prizeWon, profile.region)],
        ]
      : [
          ['PRIZE POOL', formatCurrency(shareTarget.tournament.prizePool, profile.region)],
          ['PER KILL', formatCurrency(shareTarget.tournament.perKillReward, profile.region)],
          ['STATUS', 'CONFIRMED'],
        ];

    stats.forEach(([label, val], idx) => {
      const x = 92 + idx * 310;
      ctx.fillStyle = '#181b24';
      ctx.fillRect(x, 620, 280, 175);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 620, 280, 175);

      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 24px sans-serif';
      ctx.fillText(label, x + 28, 678);

      ctx.fillStyle = idx === 2 ? '#f59e0b' : '#fafafa';
      ctx.font = '700 44px monospace';
      ctx.fillText(val, x + 28, 748);
    });

    // Footer
    ctx.fillStyle = '#71717a';
    ctx.font = '500 26px sans-serif';
    ctx.fillText(`Player IGN: ${profile.ign || profile.fullName} · Verified on FF Arena`, 92, 955);
  }, [shareTarget, profile]);

  function downloadShareCard() {
    if (!shareCanvasRef.current || !shareTarget) return;
    const url = shareCanvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `ff-arena-${shareTarget.teamTag.toLowerCase()}-card.png`;
    a.click();
    pushToast('success', 'Share card PNG downloaded! Ready for Instagram, TikTok, Facebook, or X.');
  }

  function copyShareCaption(platform: string) {
    if (!shareTarget) return;
    const rankLine = shareTarget.standing
      ? `Finished #${shareTarget.standing.rank} with ${shareTarget.standing.kills} kills (${formatCurrency(shareTarget.standing.prizeWon, profile.region)} won)`
      : `Registered with ${shareTarget.teamName} [${shareTarget.teamTag}]`;
    const caption = `${rankLine} in ${shareTarget.tournament.title} on FF Arena Nepal! #FFArena #FreeFireNepal #Booyah`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(caption).catch(() => null);
    }
    pushToast('success', `${platform} caption copied to clipboard.`);
  }

  if (myTournaments.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#111318] p-10 text-center space-y-4">
        <Trophy className="w-10 h-10 text-zinc-600 mx-auto" />
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-zinc-50">No Joined Matches Yet</h1>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Join an upcoming Free Fire tournament from the Lobby to unlock your Room ID Vault,
            match lobby chat, and real-time leaderboard tracking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('lobby')}
          className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm cursor-pointer"
        >
          Browse Tournaments
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-zinc-50 tracking-wide">
            My Tournaments
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Track Room ID reveals, coordinate in lobby chat, and share Booyah placements.
          </p>
        </div>

        <div className="flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setStatusTab('ACTIVE')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              statusTab === 'ACTIVE'
                ? 'bg-orange-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Upcoming & Live
          </button>
          <button
            type="button"
            onClick={() => setStatusTab('PAST')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              statusTab === 'PAST'
                ? 'bg-orange-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Completed
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Rail: Joined Match Selector */}
        <div className="lg:col-span-4 space-y-3">
          {filteredMatches.length === 0 ? (
            <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#111318] text-xs text-zinc-400">
              No {statusTab === 'ACTIVE' ? 'upcoming or live' : 'completed'} matches in your
              history.
            </div>
          ) : (
            filteredMatches.map((item) => {
              const selected = currentMatch?.id === item.id;
              const reg = registrations.find(
                (r) => r.tournamentId === item.id && r.userId === profile.uid
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMatchId(item.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#171a21] border-orange-500/50'
                      : 'bg-[#111318] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>
                      {item.map} · {item.teamSize}
                    </span>
                    <span className="font-mono-tabular text-amber-400">
                      {formatCurrency(item.prizePool, profile.region)}
                    </span>
                  </div>
                  <p className="font-display text-lg font-bold text-zinc-50 mt-1">{item.title}</p>
                  <div className="flex items-center justify-between text-xs text-zinc-400 mt-2">
                    <span>
                      {reg?.teamName} [{reg?.teamTag}]
                    </span>
                    <span suppressHydrationWarning className="font-mono-tabular text-zinc-300">
                      {item.status === 'UPCOMING'
                        ? nowMs !== null
                          ? formatCountdown(item.startTime, nowMs)
                          : 'Scheduled'
                        : item.status}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Detail Workspace */}
        {currentMatch && (
          <div className="lg:col-span-8 rounded-2xl border border-white/[0.08] bg-[#111318] overflow-hidden flex flex-col">
            {/* Match Header */}
            <div className="p-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-zinc-400">
                  {currentMatch.mode.replace('_', ' ')} · {currentMatch.map} ·{' '}
                  {currentMatch.teamSize} · {currentMatch.status}
                </p>
                <h2 className="font-display text-2xl font-bold text-zinc-50 mt-0.5">
                  {currentMatch.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  const myStanding = standings.find((s) => s.userId === profile.uid);
                  setShareTarget({
                    tournament: currentMatch,
                    standing: myStanding,
                    teamName: currentReg?.teamName || profile.ign || profile.fullName,
                    teamTag: currentReg?.teamTag || 'FF',
                  });
                }}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-100 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-orange-400" />
                Social Share Card
              </button>
            </div>

            {/* Sub-Tabs */}
            <div className="px-5 pt-3 border-b border-white/[0.08] flex items-center gap-6 text-xs font-medium">
              {(
                [
                  ['room', 'Room Vault', Lock],
                  ['chat', `Lobby Chat (${chatMessages.length})`, MessageSquare],
                  ['leaderboard', 'Leaderboard', Trophy],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDetailPane(id)}
                  className={`pb-3 flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    detailPane === id
                      ? 'border-orange-500 text-zinc-50'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* Pane 1: Secure Room ID & Password Vault */}
            {detailPane === 'room' && (
              <div className="p-6 space-y-5">
                {roomGate.revealed && currentMatch.roomSecret ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2.5 text-emerald-400 text-sm font-semibold">
                      <Unlock className="w-4 h-4" />
                      <span>Room Credentials Unlocked for Verified Participants</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[#0b0d12] border border-emerald-500/30 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-zinc-500">Custom Room ID</p>
                          <p className="font-mono-tabular text-2xl font-bold text-zinc-50 mt-0.5">
                            {currentMatch.roomSecret.roomId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyValue('Room ID', currentMatch.roomSecret!.roomId)}
                          className="min-h-[42px] px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedKey === 'Room ID' ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          Copy
                        </button>
                      </div>

                      <div className="p-4 rounded-xl bg-[#0b0d12] border border-emerald-500/30 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-zinc-500">Room Password</p>
                          <p className="font-mono-tabular text-2xl font-bold text-amber-400 mt-0.5">
                            {currentMatch.roomSecret.roomPassword}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyValue('Room Password', currentMatch.roomSecret!.roomPassword)
                          }
                          className="min-h-[42px] px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedKey === 'Room Password' ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          Copy
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Do not share custom room credentials outside your registered squad.
                      Unregistered FF UIDs will be kicked prior to launch.
                    </p>
                  </div>
                ) : (
                  <div className="p-6 rounded-xl bg-[#0b0d12] border border-white/[0.08] text-center space-y-3">
                    <Lock className="w-7 h-7 text-amber-400 mx-auto" />
                    <h3 className="font-display text-xl font-bold text-zinc-100">
                      Room Vault Locked
                    </h3>
                    <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                      {roomGate.reason ||
                        'Room ID & Password automatically reveal 15 minutes before match start.'}
                    </p>
                    {roomGate.msUntilReveal > 0 && nowMs !== null && (
                      <p
                        suppressHydrationWarning
                        className="font-mono-tabular text-sm text-amber-400 inline-flex items-center gap-1.5"
                      >
                        <Clock className="w-4 h-4" />
                        Unlocks in{' '}
                        {formatCountdown(
                          new Date(nowMs + roomGate.msUntilReveal).toISOString(),
                          nowMs
                        )}
                      </p>
                    )}
                  </div>
                )}

                {/* Registered Squad Roster Summary */}
                {currentReg && (
                  <div className="pt-4 border-t border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">Your Registered Lineup</span>
                      <span className="font-semibold text-zinc-100">
                        {currentReg.teamName} [{currentReg.teamTag}]
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentReg.members.map((m, idx) => (
                        <div
                          key={`${m.ffUid}_${idx}`}
                          className="px-3.5 py-2.5 rounded-xl bg-[#0b0d12] border border-white/[0.06] flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-zinc-200">
                            {m.ign}{' '}
                            <span className="text-zinc-500 font-normal">({m.role})</span>
                          </span>
                          <span className="font-mono-tabular text-zinc-400">{m.ffUid}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Pane 2: In-App Match Lobby Chat */}
            {detailPane === 'chat' && (
              <div className="p-5 flex flex-col gap-4">
                <div className="h-72 overflow-y-auto space-y-3 pr-1">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-10">
                      No lobby messages yet. Coordinate slot numbers with fellow squads here.
                    </p>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-3 rounded-xl text-xs space-y-1 ${
                          msg.isAdminAnnouncement
                            ? 'bg-amber-500/10 border border-amber-500/30'
                            : msg.senderUid === profile.uid
                              ? 'bg-orange-500/10 border border-orange-500/25 ml-6'
                              : 'bg-[#0b0d12] border border-white/[0.06] mr-6'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span
                            className={`font-semibold ${
                              msg.isAdminAnnouncement ? 'text-amber-400' : 'text-zinc-200'
                            }`}
                          >
                            {msg.senderIgn} [{msg.teamTag}]
                          </span>
                          <span className="font-mono-tabular text-zinc-500">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-zinc-300 leading-relaxed">{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Coordinate slot or drop a GLHF message..."
                    maxLength={400}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="submit"
                    aria-label="Send lobby message"
                    className="min-h-[44px] px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </div>
            )}

            {/* Pane 3: Real-time Leaderboard & Standings */}
            {detailPane === 'leaderboard' && (
              <div className="p-5 overflow-x-auto">
                {standings.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-8">
                    Leaderboard will populate automatically once match results are posted.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-zinc-500">
                        <th className="py-2.5 pr-3 font-medium">Rank</th>
                        <th className="py-2.5 px-3 font-medium">Team / Player</th>
                        <th className="py-2.5 px-3 font-medium text-right">Kills</th>
                        <th className="py-2.5 px-3 font-medium text-right">Place Pts</th>
                        <th className="py-2.5 px-3 font-medium text-right">Total Pts</th>
                        <th className="py-2.5 pl-3 font-medium text-right">Prize</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {standings.map((row) => (
                        <tr
                          key={row.id}
                          className={row.userId === profile.uid ? 'bg-orange-500/[0.06]' : ''}
                        >
                          <td className="py-3 pr-3 font-mono-tabular font-bold text-zinc-100">
                            #{row.rank}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-semibold text-zinc-100">{row.teamName}</span>{' '}
                            <span className="font-mono-tabular text-zinc-500">[{row.teamTag}]</span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-zinc-200">
                            {row.kills}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-zinc-400">
                            {row.placementPoints}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-zinc-50">
                            {row.totalPoints}
                          </td>
                          <td className="py-3 pl-3 text-right font-mono-tabular font-semibold text-amber-400">
                            {row.prizeWon > 0
                              ? formatCurrency(row.prizeWon, profile.region)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* One-Click Social Share Card Generator Modal */}
      {shareTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Social Share Card Generator"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-[#111318] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-zinc-50">
                  Social Share Card
                </h3>
                <p className="text-xs text-zinc-400">
                  Download PNG or copy caption for Instagram, Facebook, TikTok, or X.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                aria-label="Close share card modal"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090a0d]">
              <canvas ref={shareCanvasRef} className="w-full aspect-square block" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadShareCard}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download PNG Card
              </button>
              {(['Instagram', 'Facebook', 'TikTok', 'X'] as const).map((net) => (
                <button
                  key={net}
                  type="button"
                  onClick={() => copyShareCaption(net)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  {net}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
