'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Trophy,
  Wallet,
  ShieldAlert,
  BarChart3,
  Plus,
  KeyRound,
  Award,
  Ban,
  CheckCircle2,
  XCircle,
  Download,
  Printer,
  Search,
  Database,
  Trash2,
  RotateCcw,
  PauseCircle,
  Clock,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useArena } from './ArenaProvider';
import type {
  MapName,
  ModerationAction,
  TeamSize,
  Tournament,
  TournamentMode,
  TournamentStatus,
  UserProfile,
} from '@/lib/types';
import { formatCurrency } from '@/lib/localization';
import { generateCsvContent } from '@/lib/esports-rules';

type AdminTab = 'tournaments' | 'payments' | 'moderation' | 'analytics';

const MAP_BANNERS: Record<MapName, string> = {
  BERMUDA: '/images/hero-bermuda.jpg',
  PURGATORY: '/images/map-purgatory.jpg',
  ALPINE: '/images/map-alpine.jpg',
  NEXTERRA: '/images/map-nexterra.jpg',
  KALAHARI: '/images/map-purgatory.jpg',
};

export function AdminDashboard() {
  const {
    canAccessAdmin,
    effectiveRole,
    demoAdminEnabled,
    setDemoAdminEnabled,
    isLiveFirebase,
    profile,
    tournaments,
    standingsByTournament,
    ledger,
    adminUsers,
    moderationLogs,
    adminSaveTournament,
    adminCancelTournament,
    adminDeleteTournament,
    adminPublishRoom,
    adminSubmitResultsAndDistribute,
    adminReviewWalletTx,
    adminModerateUser,
    adminSeedFirestoreDemo,
    pushToast,
  } = useArena();

  const [tab, setTab] = useState<AdminTab>('tournaments');

  // Tournament Create/Edit Modal
  const [trnModalOpen, setTrnModalOpen] = useState(false);
  const [editingTrnId, setEditingTrnId] = useState<string | undefined>(undefined);
  const [trnTitle, setTrnTitle] = useState('');
  const [trnMode, setTrnMode] = useState<TournamentMode>('BATTLE_ROYALE');
  const [trnSize, setTrnSize] = useState<TeamSize>('SQUAD');
  const [trnMap, setTrnMap] = useState<MapName>('BERMUDA');
  const [trnStatus, setTrnStatus] = useState<TournamentStatus>('UPCOMING');
  const [trnEntryFee, setTrnEntryFee] = useState('150');
  const [trnPrizePool, setTrnPrizePool] = useState('10000');
  const [trnPerKill, setTrnPerKill] = useState('25');
  const [trnPrizeFirst, setTrnPrizeFirst] = useState('5000');
  const [trnPrizeSecond, setTrnPrizeSecond] = useState('2500');
  const [trnPrizeThird, setTrnPrizeThird] = useState('1200');
  const [trnMaxSlots, setTrnMaxSlots] = useState('12');
  const [trnStartMinutes, setTrnStartMinutes] = useState('45');
  const [trnRulesText, setTrnRulesText] = useState(
    'Mobile devices only; no emulators.\nRoom ID unlocks 15 minutes prior to launch.'
  );

  // Room Broadcast Modal
  const [roomModalTrn, setRoomModalTrn] = useState<Tournament | null>(null);
  const [roomIdInput, setRoomIdInput] = useState('');
  const [roomPassInput, setRoomPassInput] = useState('');

  // Results & Prize Distribution Modal
  const [resultsTrn, setResultsTrn] = useState<Tournament | null>(null);
  const [resultRows, setResultRows] = useState<
    Array<{ userId: string; teamName: string; teamTag: string; kills: number; placement: number }>
  >([]);

  // Payment Review Notes
  const [txNotes, setTxNotes] = useState<Record<string, string>>({});

  // Moderation Search & Modal
  const [userSearch, setUserSearch] = useState('');
  const [modTarget, setModTarget] = useState<UserProfile | null>(null);
  const [modAction, setModAction] = useState<ModerationAction>('HOLD');
  const [modDurationHours, setModDurationHours] = useState<number>(24);
  const [modReason, setModReason] = useState('');

  const pendingPayments = useMemo(
    () => ledger.filter((tx) => tx.status === 'PENDING'),
    [ledger]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return adminUsers;
    return adminUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.ffUid.toLowerCase().includes(q) ||
        u.ign.toLowerCase().includes(q)
    );
  }, [adminUsers, userSearch]);

  // Analytics KPIs
  const analytics = useMemo(() => {
    const entryFeesCollected = ledger
      .filter((tx) => tx.type === 'ENTRY_FEE' && tx.status === 'COMPLETED')
      .reduce((acc, tx) => acc + tx.amount, 0);
    const depositsApproved = ledger
      .filter((tx) => tx.type === 'DEPOSIT' && tx.status === 'APPROVED')
      .reduce((acc, tx) => acc + tx.amount, 0);
    const prizesPaidOut = ledger
      .filter((tx) => tx.type === 'PRIZE_CREDIT' && tx.status === 'COMPLETED')
      .reduce((acc, tx) => acc + tx.amount, 0);
    const activePlayers = adminUsers.filter((u) => u.accountStatus === 'ACTIVE').length;
    const totalSlots = tournaments.reduce((acc, t) => acc + t.maxSlots, 0);
    const filledSlots = tournaments.reduce((acc, t) => acc + t.filledSlots, 0);
    const fillRate = totalSlots > 0 ? Math.round((filledSlots / totalSlots) * 100) : 0;

    const chartData = tournaments.slice(0, 6).map((t) => ({
      name: t.title.split(' ').slice(0, 2).join(' '),
      EntryPool: t.entryFee * t.filledSlots,
      PrizePool: t.prizePool,
      FillPct: Math.round((t.filledSlots / Math.max(1, t.maxSlots)) * 100),
    }));

    const topPlayers = [...adminUsers].sort((a, b) => b.totalEarnings - a.totalEarnings).slice(0, 5);

    return {
      totalRevenue: depositsApproved + entryFeesCollected,
      entryFeesCollected,
      prizesPaidOut,
      activePlayers,
      fillRate,
      chartData,
      topPlayers,
    };
  }, [ledger, adminUsers, tournaments]);

  function openCreateTournament() {
    setEditingTrnId(undefined);
    setTrnTitle('');
    setTrnMode('BATTLE_ROYALE');
    setTrnSize('SQUAD');
    setTrnMap('BERMUDA');
    setTrnStatus('UPCOMING');
    setTrnEntryFee('150');
    setTrnPrizePool('10000');
    setTrnPerKill('25');
    setTrnPrizeFirst('5000');
    setTrnPrizeSecond('2500');
    setTrnPrizeThird('1200');
    setTrnMaxSlots('12');
    setTrnStartMinutes('45');
    setTrnRulesText('Mobile devices only; no emulators.\nRoom ID unlocks 15 minutes before start.');
    setTrnModalOpen(true);
  }

  function openEditTournament(trn: Tournament) {
    setEditingTrnId(trn.id);
    setTrnTitle(trn.title);
    setTrnMode(trn.mode);
    setTrnSize(trn.teamSize);
    setTrnMap(trn.map);
    setTrnStatus(trn.status);
    setTrnEntryFee(String(trn.entryFee));
    setTrnPrizePool(String(trn.prizePool));
    setTrnPerKill(String(trn.perKillReward));
    setTrnPrizeFirst(String(trn.prizeFirst));
    setTrnPrizeSecond(String(trn.prizeSecond));
    setTrnPrizeThird(String(trn.prizeThird));
    setTrnMaxSlots(String(trn.maxSlots));
    const mins = Math.max(5, Math.round((Date.parse(trn.startTime) - Date.now()) / 60000));
    setTrnStartMinutes(String(mins));
    setTrnRulesText(trn.rules.join('\n'));
    setTrnModalOpen(true);
  }

  async function handleSaveTournament(e: React.FormEvent) {
    e.preventDefault();
    const fee = Math.max(0, Number(trnEntryFee) || 0);
    const startIso = new Date(
      Date.now() + Math.max(5, Number(trnStartMinutes) || 30) * 60 * 1000
    ).toISOString();

    await adminSaveTournament(
      {
        title: trnTitle.trim(),
        mode: trnMode,
        teamSize: trnSize,
        entryType: fee === 0 ? 'FREE' : 'PAID',
        map: trnMap,
        status: trnStatus,
        region: 'NP',
        entryFee: fee,
        prizePool: Math.max(0, Number(trnPrizePool) || 0),
        perKillReward: Math.max(0, Number(trnPerKill) || 0),
        prizeFirst: Math.max(0, Number(trnPrizeFirst) || 0),
        prizeSecond: Math.max(0, Number(trnPrizeSecond) || 0),
        prizeThird: Math.max(0, Number(trnPrizeThird) || 0),
        maxSlots: Math.min(100, Math.max(2, Number(trnMaxSlots) || 12)),
        startTime: startIso,
        bannerUrl: MAP_BANNERS[trnMap],
        rules: trnRulesText
          .split('\n')
          .map((r) => r.trim())
          .filter(Boolean)
          .slice(0, 15),
      },
      editingTrnId
    );
    setTrnModalOpen(false);
  }

  function openResultsModal(trn: Tournament) {
    setResultsTrn(trn);
    const existing = standingsByTournament[trn.id];
    if (existing && existing.length > 0) {
      setResultRows(
        existing.map((s) => ({
          userId: s.userId,
          teamName: s.teamName,
          teamTag: s.teamTag,
          kills: s.kills,
          placement: s.placement,
        }))
      );
    } else {
      setResultRows([
        { userId: profile.uid, teamName: 'Himalayan Reapers', teamTag: 'HMR', kills: 10, placement: 1 },
        { userId: 'u_pkr_2', teamName: 'Pokhara Titans', teamTag: 'PKR', kills: 8, placement: 2 },
        { userId: 'u_evr_3', teamName: 'Everest Reborn', teamTag: 'EVR', kills: 6, placement: 3 },
      ]);
    }
  }

  function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
    const csv = generateCsvContent(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', `Exported ${filename}`);
  }

  // RBAC Gate when neither real admin nor Demo Admin Preview is active
  if (!canAccessAdmin) {
    return (
      <div className="min-h-screen bg-[#090a0d] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#111318] p-7 space-y-5">
          <div className="flex items-center gap-3 text-amber-400">
            <ShieldAlert className="w-7 h-7 shrink-0" />
            <div>
              <h1 className="font-display text-2xl font-bold text-zinc-50">
                Admin Access Protected
              </h1>
              <p className="text-xs text-zinc-400">
                Requires SUPER_ADMIN, TOURNAMENT_HOST, or MODERATOR RBAC role.
              </p>
            </div>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            Sign in with your authorized Firebase Admin account on the lobby page, or activate the
            toggleable Demo Admin Preview below to inspect tournament operations, payment queues,
            anti-cheat moderation, and analytics.
          </p>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setDemoAdminEnabled(true)}
              className="w-full min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm cursor-pointer"
            >
              Enable Demo Admin Preview
            </button>
            <Link
              href="/"
              className="w-full min-h-[44px] rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-200 font-medium text-sm flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Tournament Lobby
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090a0d] text-zinc-100 flex flex-col">
      {/* Admin Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 h-16 bg-[#090a0d]/92 backdrop-blur-md border-b border-white/[0.08] no-print">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-8">
          <Link
            href="/"
            className="font-display text-2xl font-bold tracking-wider text-zinc-50 hover:text-orange-400 transition-colors whitespace-nowrap shrink-0"
          >
            FF ARENA ADMIN
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ['tournaments', 'Tournaments'],
                ['payments', `Payments (${pendingPayments.length})`],
                ['moderation', 'Anti-Cheat'],
                ['analytics', 'Analytics'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === id ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {label}
                {tab === id && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-orange-500 rounded-full" />
                )}
              </button>
            ))}
          </nav>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Player Lobby
          </Link>
        </div>
      </header>

      {/* Mobile Admin Tabs */}
      <div className="md:hidden border-b border-white/[0.08] bg-[#0e1016] px-3 py-2 flex items-center gap-2 overflow-x-auto no-print">
        {(
          [
            ['tournaments', 'Tournaments', Trophy],
            ['payments', `Payments (${pendingPayments.length})`, Wallet],
            ['moderation', 'Anti-Cheat', ShieldAlert],
            ['analytics', 'Analytics', BarChart3],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === id ? 'bg-orange-500 text-zinc-950' : 'bg-[#171a21] text-zinc-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 py-6 space-y-6">
        {/* Role & Utility Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06] no-print">
          <p className="text-xs text-zinc-400">
            Role: <strong className="text-amber-400 font-mono-tabular">{effectiveRole}</strong>
            <span className="mx-2">·</span>
            {demoAdminEnabled && !isLiveFirebase
              ? 'Demo Admin Preview Mode'
              : 'Live Firestore RBAC Session'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {isLiveFirebase && (
              <button
                type="button"
                onClick={adminSeedFirestoreDemo}
                className="min-h-[38px] px-3 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-orange-400" />
                Seed Demo Tournaments to Firestore
              </button>
            )}
            {demoAdminEnabled && (
              <button
                type="button"
                onClick={() => setDemoAdminEnabled(false)}
                className="min-h-[38px] px-3 rounded-lg bg-[#171a21] border border-white/10 text-xs text-zinc-300 cursor-pointer"
              >
                Exit Demo Admin
              </button>
            )}
          </div>
        </div>

        {/* ================================================================= */}
        {/* TAB 1: TOURNAMENT MANAGEMENT */}
        {/* ================================================================= */}
        {tab === 'tournaments' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl font-bold text-zinc-50">
                  Tournament Operations
                </h1>
                <p className="text-xs text-zinc-400">
                  Create matches, publish Room IDs with instant player broadcasts, settle kills &
                  distribute NPR prizes.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateTournament}
                className="min-h-[44px] px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Tournament
              </button>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#111318] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-500">
                    <th className="py-3.5 px-4 font-medium">Tournament</th>
                    <th className="py-3.5 px-3 font-medium">Format & Map</th>
                    <th className="py-3.5 px-3 font-medium text-right">Entry / Prize</th>
                    <th className="py-3.5 px-3 font-medium text-right">Slots</th>
                    <th className="py-3.5 px-3 font-medium">Status & Room</th>
                    <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {tournaments.map((trn) => (
                    <tr key={trn.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-zinc-100">{trn.title}</p>
                        <p
                          suppressHydrationWarning
                          className="text-[11px] text-zinc-500 font-mono-tabular mt-0.5"
                        >
                          Starts {new Date(trn.startTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-zinc-300">
                        {trn.mode.replace('_', ' ')} · {trn.teamSize} · {trn.map}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular">
                        <p className="text-zinc-200">
                          {trn.entryFee === 0 ? 'Free' : formatCurrency(trn.entryFee, 'NP')}
                        </p>
                        <p className="text-amber-400">{formatCurrency(trn.prizePool, 'NP')}</p>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-zinc-200">
                        {trn.filledSlots}/{trn.maxSlots}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-zinc-200">{trn.status}</p>
                        <p className="text-[11px] font-mono-tabular text-zinc-400">
                          {trn.roomPublished && trn.roomSecret
                            ? `ID: ${trn.roomSecret.roomId} / ${trn.roomSecret.roomPassword}`
                            : 'Room unpublished'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRoomModalTrn(trn);
                              setRoomIdInput(trn.roomSecret?.roomId || '');
                              setRoomPassInput(trn.roomSecret?.roomPassword || '');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                            Room
                          </button>
                          <button
                            type="button"
                            onClick={() => openResultsModal(trn)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Award className="w-3.5 h-3.5 text-emerald-400" />
                            Results
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTournament(trn)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-300 cursor-pointer"
                          >
                            Edit
                          </button>
                          {trn.status === 'UPCOMING' && (
                            <button
                              type="button"
                              onClick={() => adminCancelTournament(trn.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-950/50 hover:bg-red-900/60 border border-red-500/30 text-red-300 cursor-pointer"
                            >
                              Cancel & Refund
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => adminDeleteTournament(trn.id)}
                            aria-label={`Delete ${trn.title}`}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: PAYMENT & FINANCIAL OVERSIGHT */}
        {/* ================================================================= */}
        {tab === 'payments' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold text-zinc-50">
                Payment & Payout Verification
              </h1>
              <p className="text-xs text-zinc-400">
                Approve or reject pending manual QR deposits (eSewa, Khalti, Fonepay) and Winning
                Balance withdrawal requests.
              </p>
            </div>

            {/* Pending Queue */}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-amber-400">
                Pending Action Queue ({pendingPayments.length})
              </h2>
              {pendingPayments.length === 0 ? (
                <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#111318] text-xs text-zinc-400">
                  All manual QR deposits and withdrawal requests have been processed.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingPayments.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-5 rounded-2xl border border-amber-500/25 bg-[#111318] space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-amber-400 font-semibold">
                            {tx.type} · {tx.provider}
                          </p>
                          <p className="font-mono-tabular text-2xl font-bold text-zinc-50 mt-0.5">
                            {formatCurrency(tx.amount, 'NP')}
                          </p>
                          <p className="text-xs text-zinc-400 mt-1">{tx.description}</p>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-zinc-400">
                          {tx.referenceId || tx.id}
                        </span>
                      </div>

                      {tx.destination && (
                        <p className="text-xs text-zinc-300 font-mono-tabular bg-[#0b0d12] px-3 py-2 rounded-lg border border-white/[0.06]">
                          Payout To: {tx.destination}
                        </p>
                      )}

                      <div>
                        <label className="block text-[11px] text-zinc-500 mb-1">
                          Admin Verification Note
                        </label>
                        <input
                          type="text"
                          value={txNotes[tx.id] || ''}
                          onChange={(e) =>
                            setTxNotes((prev) => ({ ...prev, [tx.id]: e.target.value }))
                          }
                          placeholder="e.g. Verified in eSewa merchant statement"
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#0b0d12] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                        />
                      </div>

                      <div className="flex gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            adminReviewWalletTx(
                              tx.id,
                              'APPROVED',
                              txNotes[tx.id] || 'Verified & processed by admin'
                            )
                          }
                          className="flex-1 min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adminReviewWalletTx(
                              tx.id,
                              'REJECTED',
                              txNotes[tx.id] || 'Reference ID could not be matched'
                            )
                          }
                          className="flex-1 min-h-[42px] rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-red-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Complete Financial Ledger */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#111318] overflow-x-auto">
              <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-zinc-50">
                  Full Platform Ledger ({ledger.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      'ff-arena-financial-ledger.csv',
                      ['Tx ID', 'User ID', 'Type', 'Provider', 'Reference', 'Amount NPR', 'Status', 'Created'],
                      ledger.map((tx) => [
                        tx.id,
                        tx.userId,
                        tx.type,
                        tx.provider,
                        tx.referenceId || '',
                        tx.amount,
                        tx.status,
                        tx.createdAt,
                      ])
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400" />
                  Export Ledger CSV
                </button>
              </div>
              <table className="w-full text-left text-xs border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-500">
                    <th className="py-3 px-4 font-medium">Reference</th>
                    <th className="py-3 px-3 font-medium">Type & Provider</th>
                    <th className="py-3 px-3 font-medium">Description</th>
                    <th className="py-3 px-3 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {ledger.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-4 font-mono-tabular text-zinc-300">
                        {tx.referenceId || tx.id}
                      </td>
                      <td className="py-3 px-3 text-zinc-300">
                        {tx.type} · {tx.provider}
                      </td>
                      <td className="py-3 px-3 text-zinc-400">{tx.description}</td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-zinc-100">
                        {formatCurrency(tx.amount, 'NP')}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-zinc-300">
                        {tx.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: ANTI-CHEAT & USER MODERATION */}
        {/* ================================================================= */}
        {tab === 'moderation' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-zinc-50">
                  Anti-Cheat & User Moderation
                </h1>
                <p className="text-xs text-zinc-400">
                  Search players by Name, Email, Phone, or FF UID. Enforce Hold, Suspend, Ban, or
                  Restore with mandatory audit trails.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search Name, Email, +977, or FF UID..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#111318] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* Player Directory Table */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#111318] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-500">
                    <th className="py-3.5 px-4 font-medium">Player & IGN</th>
                    <th className="py-3.5 px-3 font-medium">FF UID & Contact</th>
                    <th className="py-3.5 px-3 font-medium text-right">Wallet (Dep / Win)</th>
                    <th className="py-3.5 px-3 font-medium">Status</th>
                    <th className="py-3.5 px-4 font-medium text-right">Moderation Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-zinc-100">
                          {u.ign || 'Unset IGN'}{' '}
                          <span className="text-zinc-500 font-normal">({u.fullName})</span>
                        </p>
                        <p className="text-[11px] text-zinc-500">{u.email}</p>
                      </td>
                      <td className="py-3.5 px-3 font-mono-tabular">
                        <p className="text-zinc-200">{u.ffUid || 'No UID'}</p>
                        <p className="text-[11px] text-zinc-500">{u.phone || '—'}</p>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-zinc-300">
                        {formatCurrency(u.depositBalance, 'NP')} /{' '}
                        <span className="text-amber-400">
                          {formatCurrency(u.winningBalance, 'NP')}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`font-semibold ${
                            u.accountStatus === 'ACTIVE'
                              ? 'text-emerald-400'
                              : u.accountStatus === 'ON_HOLD'
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }`}
                        >
                          {u.accountStatus.replace('_', ' ')}
                        </span>
                        {u.statusReason && (
                          <p className="text-[11px] text-zinc-500 max-w-xs truncate mt-0.5">
                            {u.statusReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setModTarget(u);
                              setModAction('HOLD');
                              setModReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            Hold
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModTarget(u);
                              setModAction('SUSPEND');
                              setModDurationHours(168);
                              setModReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-orange-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Suspend
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModTarget(u);
                              setModAction('BAN');
                              setModReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-red-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Ban
                          </button>
                          {u.accountStatus !== 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModTarget(u);
                                setModAction('RESTORE');
                                setModReason('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/35 text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Immutable Moderation Audit History */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#111318] p-5 space-y-3">
              <h2 className="font-display text-xl font-bold text-zinc-50">
                Anti-Cheat & Moderation Audit History ({moderationLogs.length})
              </h2>
              <div className="divide-y divide-white/[0.06] text-xs">
                {moderationLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3 flex flex-wrap items-start justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-zinc-100">
                        <span
                          className={
                            log.action === 'RESTORE'
                              ? 'text-emerald-400'
                              : log.action === 'HOLD'
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }
                        >
                          {log.action}
                        </span>{' '}
                        · {log.targetIgn}{' '}
                        <span className="font-mono-tabular text-zinc-500">
                          (UID: {log.targetFfUid})
                        </span>
                      </p>
                      <p className="text-zinc-400 mt-0.5">{log.reason}</p>
                    </div>
                    <div className="text-right text-[11px] text-zinc-500 font-mono-tabular">
                      <p>By {log.actorEmail}</p>
                      <p>{new Date(log.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: ANALYTICS & EXPORTABLE REPORTS */}
        {/* ================================================================= */}
        {tab === 'analytics' && (
          <div className="space-y-6 print-surface">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-zinc-50">
                  Performance Analytics & Reports
                </h1>
                <p className="text-xs text-zinc-400">
                  Real-time NPR financial KPIs, tournament fill rates, and exportable CSV / PDF
                  reports.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      'ff-arena-monthly-performance.csv',
                      ['Tournament', 'Mode', 'Map', 'Filled Slots', 'Max Slots', 'Entry Fee NPR', 'Prize Pool NPR', 'Status'],
                      tournaments.map((t) => [
                        t.title,
                        t.mode,
                        t.map,
                        t.filledSlots,
                        t.maxSlots,
                        t.entryFee,
                        t.prizePool,
                        t.status,
                      ])
                    )
                  }
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400" />
                  Export Performance CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      'ff-arena-standings-export.csv',
                      ['Tournament ID', 'Rank', 'Team', 'Tag', 'Kills', 'Placement Pts', 'Total Pts', 'Prize NPR'],
                      Object.values(standingsByTournament)
                        .flat()
                        .map((s) => [
                          s.tournamentId,
                          s.rank,
                          s.teamName,
                          s.teamTag,
                          s.kills,
                          s.placementPoints,
                          s.totalPoints,
                          s.prizeWon,
                        ])
                    )
                  }
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  Export Standings CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') window.print();
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Printable PDF Report
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: 'Total Volume', value: formatCurrency(analytics.totalRevenue, 'NP') },
                { label: 'Entry Fees Collected', value: formatCurrency(analytics.entryFeesCollected, 'NP') },
                { label: 'Prizes Paid Out', value: formatCurrency(analytics.prizesPaidOut, 'NP'), accent: true },
                { label: 'Active Players', value: String(analytics.activePlayers) },
                { label: 'Tournament Fill Rate', value: `${analytics.fillRate}%` },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-4 rounded-2xl border border-white/[0.08] bg-[#111318] space-y-1.5"
                >
                  <p className="text-xs text-zinc-500">{kpi.label}</p>
                  <p
                    className={`font-mono-tabular text-2xl font-bold ${
                      kpi.accent ? 'text-amber-400' : 'text-zinc-50'
                    }`}
                  >
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Chart + Top Players */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111318] p-5 space-y-4">
                <h2 className="font-display text-xl font-bold text-zinc-50">
                  Prize Pool vs Entry Collection (NPR)
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                      <YAxis stroke="#71717a" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111318',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="PrizePool" fill="#f97316" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="EntryPool" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111318] p-5 space-y-4">
                <h2 className="font-display text-xl font-bold text-zinc-50">
                  Top Performing Players
                </h2>
                <div className="divide-y divide-white/[0.06] text-xs">
                  {analytics.topPlayers.map((p, idx) => (
                    <div key={p.uid} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tabular font-bold text-zinc-500 w-5">
                          #{idx + 1}
                        </span>
                        <div>
                          <p className="font-semibold text-zinc-100">{p.ign || p.fullName}</p>
                          <p className="text-[11px] text-zinc-500 font-mono-tabular">
                            {p.totalKills} Kills · {p.booyahs} Booyahs
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular font-bold text-amber-400">
                        {formatCurrency(p.totalEarnings, 'NP')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* MODAL: CREATE / EDIT TOURNAMENT */}
      {/* ================================================================= */}
      {trnModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tournament Editor"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-xl max-h-[92vh] overflow-y-auto bg-[#111318] border border-white/10 rounded-t-3xl md:rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-zinc-50">
                {editingTrnId ? 'Edit Tournament' : 'Create New Tournament'}
              </h2>
              <button
                type="button"
                onClick={() => setTrnModalOpen(false)}
                aria-label="Close tournament editor"
                className="p-2 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTournament} className="space-y-4 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1">Tournament Title</label>
                <input
                  type="text"
                  required
                  value={trnTitle}
                  onChange={(e) => setTrnTitle(e.target.value)}
                  placeholder="e.g. Kathmandu Friday Night Squad Cup"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-zinc-100 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Mode</label>
                  <select
                    value={trnMode}
                    onChange={(e) => setTrnMode(e.target.value as TournamentMode)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 text-zinc-100"
                  >
                    <option value="BATTLE_ROYALE">Battle Royale</option>
                    <option value="CLASH_SQUAD">Clash Squad</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Team Size</label>
                  <select
                    value={trnSize}
                    onChange={(e) => setTrnSize(e.target.value as TeamSize)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 text-zinc-100"
                  >
                    <option value="SOLO">Solo</option>
                    <option value="DUO">Duo</option>
                    <option value="SQUAD">Squad</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Map</label>
                  <select
                    value={trnMap}
                    onChange={(e) => setTrnMap(e.target.value as MapName)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 text-zinc-100"
                  >
                    <option value="BERMUDA">Bermuda</option>
                    <option value="PURGATORY">Purgatory</option>
                    <option value="ALPINE">Alpine</option>
                    <option value="NEXTERRA">Nexterra</option>
                    <option value="KALAHARI">Kalahari</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Status</label>
                  <select
                    value={trnStatus}
                    onChange={(e) => setTrnStatus(e.target.value as TournamentStatus)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 text-zinc-100"
                  >
                    <option value="UPCOMING">Upcoming</option>
                    <option value="LIVE">Live</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Entry Fee (NPR)</label>
                  <input
                    type="number"
                    min={0}
                    value={trnEntryFee}
                    onChange={(e) => setTrnEntryFee(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Prize Pool</label>
                  <input
                    type="number"
                    min={0}
                    value={trnPrizePool}
                    onChange={(e) => setTrnPrizePool(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Per Kill (NPR)</label>
                  <input
                    type="number"
                    min={0}
                    value={trnPerKill}
                    onChange={(e) => setTrnPerKill(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Max Slots</label>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={trnMaxSlots}
                    onChange={(e) => setTrnMaxSlots(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">1st Prize</label>
                  <input
                    type="number"
                    min={0}
                    value={trnPrizeFirst}
                    onChange={(e) => setTrnPrizeFirst(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">2nd Prize</label>
                  <input
                    type="number"
                    min={0}
                    value={trnPrizeSecond}
                    onChange={(e) => setTrnPrizeSecond(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">3rd Prize</label>
                  <input
                    type="number"
                    min={0}
                    value={trnPrizeThird}
                    onChange={(e) => setTrnPrizeThird(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Starts In (Min)</label>
                  <input
                    type="number"
                    min={5}
                    value={trnStartMinutes}
                    onChange={(e) => setTrnStartMinutes(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Rules (one per line)</label>
                <textarea
                  rows={3}
                  value={trnRulesText}
                  onChange={(e) => setTrnRulesText(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#0b0d12] border border-white/10 text-zinc-100 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTrnModalOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#171a21] text-zinc-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold cursor-pointer"
                >
                  {editingTrnId ? 'Update Tournament' : 'Publish Tournament'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: PUBLISH ROOM ID & PASSWORD */}
      {/* ================================================================= */}
      {roomModalTrn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Publish Room Credentials"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#111318] border border-white/10 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-zinc-50">
              Broadcast Room ID & Password
            </h2>
            <p className="text-xs text-zinc-400">
              {roomModalTrn.title} — Automatically unlocks only for verified ACTIVE registered
              players 15 minutes before match start.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Custom Room ID</label>
                <input
                  type="text"
                  value={roomIdInput}
                  onChange={(e) => setRoomIdInput(e.target.value)}
                  placeholder="e.g. 99482710"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-sm text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Room Password</label>
                <input
                  type="text"
                  value={roomPassInput}
                  onChange={(e) => setRoomPassInput(e.target.value)}
                  placeholder="e.g. NEPAL88"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-sm text-zinc-100"
                />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRoomModalTrn(null)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#171a21] text-zinc-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (roomIdInput.trim().length < 4 || roomPassInput.trim().length < 2) {
                    pushToast('error', 'Enter a valid Room ID (min 4 chars) and Password.');
                    return;
                  }
                  await adminPublishRoom(roomModalTrn.id, roomIdInput, roomPassInput);
                  setRoomModalTrn(null);
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Publish & Notify
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: MATCH RESULTS & ONE-CLICK PRIZE DISTRIBUTION */}
      {/* ================================================================= */}
      {resultsTrn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enter Match Results"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#111318] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-zinc-50">
                  Match Results & Prize Payout
                </h2>
                <p className="text-xs text-zinc-400">
                  {resultsTrn.title} · Per Kill: {formatCurrency(resultsTrn.perKillReward, 'NP')} ·
                  1st: {formatCurrency(resultsTrn.prizeFirst, 'NP')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResultsTrn(null)}
                aria-label="Close results modal"
                className="p-2 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              {resultRows.map((row, idx) => (
                <div
                  key={row.userId + idx}
                  className="p-3 rounded-xl bg-[#0b0d12] border border-white/[0.06] grid grid-cols-12 gap-2 items-center"
                >
                  <div className="col-span-5">
                    <p className="font-semibold text-zinc-100">
                      {row.teamName} [{row.teamTag}]
                    </p>
                    <p className="text-[11px] text-zinc-500 font-mono-tabular">{row.userId}</p>
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[10px] text-zinc-500 mb-0.5">Placement</label>
                    <input
                      type="number"
                      min={1}
                      max={48}
                      value={row.placement}
                      onChange={(e) =>
                        setResultRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, placement: Number(e.target.value) || 1 } : item
                          )
                        )
                      }
                      className="w-full min-h-[36px] px-2 rounded-lg bg-[#111318] border border-white/10 font-mono-tabular text-zinc-100"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-[10px] text-zinc-500 mb-0.5">Total Kills</label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={row.kills}
                      onChange={(e) =>
                        setResultRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, kills: Number(e.target.value) || 0 } : item
                          )
                        )
                      }
                      className="w-full min-h-[36px] px-2 rounded-lg bg-[#111318] border border-white/10 font-mono-tabular text-zinc-100"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await adminSubmitResultsAndDistribute(resultsTrn.id, resultRows, false);
                  setResultsTrn(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-100 font-semibold text-xs cursor-pointer"
              >
                Update Live Leaderboard Only
              </button>
              <button
                type="button"
                disabled={resultsTrn.prizesDistributed}
                onClick={async () => {
                  await adminSubmitResultsAndDistribute(resultsTrn.id, resultRows, true);
                  setResultsTrn(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs cursor-pointer"
              >
                {resultsTrn.prizesDistributed
                  ? 'Prizes Already Distributed'
                  : 'Finalize & Credit Prizes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ANTI-CHEAT MODERATION ACTION */}
      {/* ================================================================= */}
      {modTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Apply Moderation Action"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-[#111318] border border-white/10 rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-zinc-50">
                Confirm {modAction} Action
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Target: <strong className="text-zinc-100">{modTarget.ign || modTarget.fullName}</strong>{' '}
                (FF UID: <span className="font-mono-tabular">{modTarget.ffUid}</span>)
              </p>
            </div>

            {modAction === 'SUSPEND' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Suspension Duration</label>
                <select
                  value={modDurationHours}
                  onChange={(e) => setModDurationHours(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0b0d12] border border-white/10 text-xs text-zinc-100"
                >
                  <option value={24}>24 Hours</option>
                  <option value={168}>7 Days (168h)</option>
                  <option value={720}>30 Days (720h)</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="mod-reason" className="block text-xs text-zinc-400 mb-1">
                Mandatory Audit Reason
              </label>
              <textarea
                id="mod-reason"
                rows={3}
                required
                value={modReason}
                onChange={(e) => setModReason(e.target.value)}
                placeholder="State evidence, match ID, or verification outcome..."
                className="w-full p-3 rounded-xl bg-[#0b0d12] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModTarget(null)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#171a21] text-zinc-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (modReason.trim().length < 4) {
                    pushToast('error', 'Enter a reason (at least 4 characters).');
                    return;
                  }
                  await adminModerateUser({
                    targetUserId: modTarget.uid,
                    action: modAction,
                    reason: modReason,
                    durationHours: modDurationHours,
                  });
                  setModTarget(null);
                }}
                className={`flex-1 min-h-[42px] rounded-xl font-semibold text-xs cursor-pointer ${
                  modAction === 'RESTORE'
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                    : 'bg-red-500 hover:bg-red-400 text-zinc-950'
                }`}
              >
                Apply {modAction}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
