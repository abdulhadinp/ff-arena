'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Clock,
  Globe,
  Shield,
  SlidersHorizontal,
  Trophy,
  Users,
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { useArena } from './ArenaProvider';
import type {
  EntryType,
  MapName,
  RosterPreset,
  TeamSize,
  Tournament,
  TournamentMode,
  TournamentStatus,
} from '@/lib/types';
import { formatCurrency, t } from '@/lib/localization';
import { canJoinTournament, formatCountdown } from '@/lib/esports-rules';
import type { MainTab } from './AppShell';

interface TournamentLobbyProps {
  onNavigate: (tab: MainTab) => void;
}

const MAP_LABELS: Record<MapName, string> = {
  BERMUDA: 'Bermuda',
  PURGATORY: 'Purgatory',
  ALPINE: 'Alpine',
  NEXTERRA: 'Nexterra',
  KALAHARI: 'Kalahari',
};

const MODE_LABELS: Record<TournamentMode, string> = {
  BATTLE_ROYALE: 'Battle Royale',
  CLASH_SQUAD: 'Clash Squad',
};

const SIZE_LABELS: Record<TeamSize, string> = {
  SOLO: 'Solo',
  DUO: 'Duo',
  SQUAD: 'Squad',
};

export function TournamentLobby({ onNavigate }: TournamentLobbyProps) {
  const {
    profile,
    tournaments,
    registrations,
    rosters,
    soloRoster,
    unreadNotifications,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    setLanguage,
    setRegion,
    demoAdminEnabled,
    setDemoAdminEnabled,
    canAccessAdmin,
    joinTournament,
  } = useArena();

  const [modeFilter, setModeFilter] = useState<'ALL' | TournamentMode>('ALL');
  const [sizeFilter, setSizeFilter] = useState<'ALL' | TeamSize>('ALL');
  const [entryFilter, setEntryFilter] = useState<'ALL' | EntryType>('ALL');
  const [mapFilter, setMapFilter] = useState<'ALL' | MapName>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TournamentStatus>('ALL');

  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [selectedRosterId, setSelectedRosterId] = useState<string>('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);

  const lang = profile.language;
  const region = profile.region;

  const filteredTournaments = useMemo(() => {
    return tournaments.filter((item) => {
      if (item.status === 'CANCELLED') return false;
      if (modeFilter !== 'ALL' && item.mode !== modeFilter) return false;
      if (sizeFilter !== 'ALL' && item.teamSize !== sizeFilter) return false;
      if (entryFilter !== 'ALL' && item.entryType !== entryFilter) return false;
      if (mapFilter !== 'ALL' && item.map !== mapFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      return true;
    });
  }, [tournaments, modeFilter, sizeFilter, entryFilter, mapFilter, statusFilter]);

  const featuredTournament = useMemo(() => {
    return (
      tournaments.find((item) => item.status === 'UPCOMING') ||
      tournaments.find((item) => item.status === 'LIVE') ||
      tournaments[0]
    );
  }, [tournaments]);

  const matchingRosters: RosterPreset[] = useMemo(() => {
    if (!selectedTournament) return [];
    if (selectedTournament.teamSize === 'SOLO') return [soloRoster];
    return rosters.filter((r) => r.type === selectedTournament.teamSize);
  }, [selectedTournament, rosters, soloRoster]);

  const activeRoster = useMemo(
    () => matchingRosters.find((r) => r.id === selectedRosterId) || matchingRosters[0] || null,
    [matchingRosters, selectedRosterId]
  );

  function openTournamentModal(tournament: Tournament) {
    setJoinError('');
    const first =
      tournament.teamSize === 'SOLO'
        ? soloRoster
        : rosters.find((r) => r.type === tournament.teamSize);
    setSelectedRosterId(first?.id || '');
    setSelectedTournament(tournament);
  }

  function isJoined(tournamentId: string) {
    return registrations.some(
      (r) => r.tournamentId === tournamentId && r.userId === profile.uid && r.status === 'CONFIRMED'
    );
  }

  async function handleConfirmJoin() {
    if (!selectedTournament) return;
    setJoinError('');
    setJoining(true);
    try {
      const check = canJoinTournament({
        profile,
        tournament: selectedTournament,
        roster: activeRoster,
        alreadyRegistered: isJoined(selectedTournament.id),
      });
      if (!check.allowed) {
        setJoinError(check.reason || 'Unable to register.');
        return;
      }
      if (!activeRoster) return;
      const res = await joinTournament(selectedTournament.id, activeRoster);
      if (!res.ok) {
        setJoinError(res.error || 'Registration failed.');
        return;
      }
      setSelectedTournament(null);
      onNavigate('matches');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Workspace Utility Strip (below header per Top Bar Contract) */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center justify-between md:justify-start gap-3">
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <span className="font-mono-tabular text-zinc-200 font-medium">
              {formatCurrency(profile.depositBalance, region)}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="text-orange-400 hover:text-orange-300 font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              + {t(lang, 'addMoney')}
            </button>
          </div>

          {/* Mobile Notification Trigger sits cleanly on Row 1 right */}
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={`Open notifications (${unreadNotifications} unread)`}
            className="md:hidden relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#111318] hover:bg-[#171a21] border border-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-zinc-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifications}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 md:pb-0">
          {/* Language Toggle */}
          <div className="flex items-center p-0.5 rounded-lg bg-[#111318] border border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                lang === 'en' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ne')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                lang === 'ne' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              नेपाली
            </button>
          </div>

          {/* Region Switcher (Nepal primary, Bangladesh modular preview) */}
          <button
            type="button"
            onClick={() => setRegion(region === 'NP' ? 'BD' : 'NP')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#171a21] border border-white/[0.08] text-xs text-zinc-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Switch launch region (Nepal NPR / Bangladesh BDT)"
          >
            <Globe className="w-3.5 h-3.5 text-orange-400" />
            <span>{region === 'NP' ? 'Nepal (NPR)' : 'Bangladesh (BDT)'}</span>
          </button>

          {/* Toggleable Demo Admin Preview */}
          <button
            type="button"
            onClick={() => setDemoAdminEnabled(!demoAdminEnabled)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              demoAdminEnabled
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#111318] hover:bg-[#171a21] border-white/[0.08] text-zinc-300'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{demoAdminEnabled ? 'Demo Admin: On' : 'Demo Admin'}</span>
          </button>

          {canAccessAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              Open Admin
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}

          {/* Desktop Notification Center Trigger */}
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={`Open desktop notifications (${unreadNotifications} unread)`}
            className="hidden md:flex relative min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#111318] hover:bg-[#171a21] border border-white/[0.08] text-zinc-300 transition-colors shrink-0 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-zinc-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifications}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Hero Featured Tournament Showcase */}
      {featuredTournament && (
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 relative min-h-[240px] lg:min-h-[320px] bg-gradient-to-br from-zinc-900 to-zinc-950">
              <img
                src={featuredTournament.bannerUrl}
                alt={`${featuredTournament.title} arena map banner`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090a0d] via-[#090a0d]/45 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#111318]/40 lg:to-[#111318]" />
              <div className="absolute bottom-4 left-4 right-4 lg:hidden">
                <p className="text-xs font-medium text-amber-400">
                  Featured Championship · {MAP_LABELS[featuredTournament.map]} ·{' '}
                  {SIZE_LABELS[featuredTournament.teamSize]}
                </p>
                <h1 className="font-display text-3xl font-bold text-zinc-50 leading-tight text-balance">
                  {featuredTournament.title}
                </h1>
              </div>
            </div>

            <div className="lg:col-span-5 p-6 lg:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="hidden lg:block text-xs font-medium text-amber-400">
                  Featured Championship · {MODE_LABELS[featuredTournament.mode]} ·{' '}
                  {MAP_LABELS[featuredTournament.map]}
                </p>
                <h1 className="hidden lg:block font-display text-4xl font-bold text-zinc-50 leading-[1.08] text-balance">
                  {t(lang, 'heroTitle')}
                </h1>
                <p className="text-sm text-zinc-400 leading-relaxed">{t(lang, 'heroSubtitle')}</p>
              </div>

              <div className="grid grid-cols-3 gap-4 py-4 border-y border-white/[0.07]">
                <div>
                  <p className="text-xs text-zinc-500">{t(lang, 'prizePool')}</p>
                  <p className="font-mono-tabular text-lg font-bold text-amber-400 mt-0.5">
                    {formatCurrency(featuredTournament.prizePool, region)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">{t(lang, 'entryFee')}</p>
                  <p className="font-mono-tabular text-lg font-bold text-zinc-100 mt-0.5">
                    {featuredTournament.entryFee === 0
                      ? t(lang, 'freeEntry')
                      : formatCurrency(featuredTournament.entryFee, region)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Starts In</p>
                  <p
                    suppressHydrationWarning
                    className="font-mono-tabular text-lg font-bold text-zinc-100 mt-0.5"
                  >
                    {nowMs !== null ? formatCountdown(featuredTournament.startTime, nowMs) : 'Soon'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:flex sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => openTournamentModal(featuredTournament)}
                  className="sm:flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isJoined(featuredTournament.id) ? 'Registered — View Details' : t(lang, 'joinMatch')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('matches')}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-200 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t(lang, 'navMyMatches')}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Multi-Axis Tournament Filter Bar */}
      <section aria-label="Tournament filters" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-orange-400" />
            <h2 className="font-display text-2xl font-bold text-zinc-50 tracking-wide">
              Active Tournaments
            </h2>
            <span className="text-xs text-zinc-500 font-mono-tabular">
              ({filteredTournaments.length})
            </span>
          </div>

          {/* Status Segmented Tabs */}
          <div className="flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] overflow-x-auto max-w-full">
            {(
              [
                ['ALL', 'All'],
                ['UPCOMING', t(lang, 'upcoming')],
                ['LIVE', t(lang, 'live')],
                ['COMPLETED', t(lang, 'completed')],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === val
                    ? 'bg-orange-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Mode Filter */}
          <div>
            <label htmlFor="filter-mode" className="block text-[11px] text-zinc-500 mb-1">
              Mode
            </label>
            <select
              id="filter-mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'ALL' | TournamentMode)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#111318] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-orange-500"
            >
              <option value="ALL">All Modes</option>
              <option value="BATTLE_ROYALE">Battle Royale</option>
              <option value="CLASH_SQUAD">Clash Squad</option>
            </select>
          </div>

          {/* Team Size Filter */}
          <div>
            <label htmlFor="filter-size" className="block text-[11px] text-zinc-500 mb-1">
              Team Size
            </label>
            <select
              id="filter-size"
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value as 'ALL' | TeamSize)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#111318] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-orange-500"
            >
              <option value="ALL">Solo / Duo / Squad</option>
              <option value="SOLO">Solo</option>
              <option value="DUO">Duo</option>
              <option value="SQUAD">Squad</option>
            </select>
          </div>

          {/* Entry Type Filter */}
          <div>
            <label htmlFor="filter-entry" className="block text-[11px] text-zinc-500 mb-1">
              Entry Type
            </label>
            <select
              id="filter-entry"
              value={entryFilter}
              onChange={(e) => setEntryFilter(e.target.value as 'ALL' | EntryType)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#111318] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-orange-500"
            >
              <option value="ALL">Free & Paid</option>
              <option value="FREE">Free Entry</option>
              <option value="PAID">Paid Entry</option>
            </select>
          </div>

          {/* Map Filter */}
          <div>
            <label htmlFor="filter-map" className="block text-[11px] text-zinc-500 mb-1">
              Map
            </label>
            <select
              id="filter-map"
              value={mapFilter}
              onChange={(e) => setMapFilter(e.target.value as 'ALL' | MapName)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#111318] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-orange-500"
            >
              <option value="ALL">All Maps</option>
              <option value="BERMUDA">Bermuda</option>
              <option value="PURGATORY">Purgatory</option>
              <option value="ALPINE">Alpine</option>
              <option value="NEXTERRA">Nexterra</option>
              <option value="KALAHARI">Kalahari</option>
            </select>
          </div>
        </div>
      </section>

      {/* Tournament Grid */}
      {filteredTournaments.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#111318] p-10 text-center space-y-3">
          <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-200">No tournaments match those filters.</p>
          <button
            type="button"
            onClick={() => {
              setModeFilter('ALL');
              setSizeFilter('ALL');
              setEntryFilter('ALL');
              setMapFilter('ALL');
              setStatusFilter('ALL');
            }}
            className="px-4 py-2 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-medium text-zinc-200 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTournaments.map((item) => {
            const pct = Math.min(100, Math.round((item.filledSlots / Math.max(1, item.maxSlots)) * 100));
            const joined = isJoined(item.id);
            return (
              <article
                key={item.id}
                className="group rounded-2xl border border-white/[0.08] bg-[#111318] overflow-hidden flex flex-col justify-between transition-colors hover:border-white/[0.16]"
              >
                <div>
                  {/* Banner */}
                  <div className="relative aspect-[16/9] bg-zinc-900 overflow-hidden">
                    <img
                      src={item.bannerUrl}
                      alt={`${item.title} — ${MAP_LABELS[item.map]}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/30 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs">
                      <span
                        className={`font-semibold ${
                          item.status === 'LIVE'
                            ? 'text-orange-400'
                            : item.status === 'COMPLETED'
                              ? 'text-zinc-400'
                              : 'text-emerald-400'
                        }`}
                      >
                        {item.status === 'LIVE'
                          ? 'Live Match'
                          : item.status === 'COMPLETED'
                            ? 'Completed'
                            : 'Registration Open'}
                      </span>
                      <span
                        suppressHydrationWarning
                        className="font-mono-tabular text-zinc-200 flex items-center gap-1"
                      >
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        {item.status === 'UPCOMING'
                          ? nowMs !== null
                            ? formatCountdown(item.startTime, nowMs)
                            : 'Scheduled'
                          : item.status === 'LIVE'
                            ? 'In Progress'
                            : 'Finished'}
                      </span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 space-y-4">
                    <div>
                      <p className="text-xs text-zinc-400">
                        {MODE_LABELS[item.mode]} · {SIZE_LABELS[item.teamSize]} ·{' '}
                        {MAP_LABELS[item.map]}
                      </p>
                      <h3 className="font-display text-xl font-bold text-zinc-50 mt-1 leading-snug">
                        {item.title}
                      </h3>
                    </div>

                    <div className="grid grid-cols-3 gap-2 py-3 border-y border-white/[0.06] text-xs">
                      <div>
                        <p className="text-zinc-500">{t(lang, 'prizePool')}</p>
                        <p className="font-mono-tabular font-bold text-amber-400 mt-0.5">
                          {formatCurrency(item.prizePool, region)}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500">{t(lang, 'perKill')}</p>
                        <p className="font-mono-tabular font-semibold text-zinc-200 mt-0.5">
                          {formatCurrency(item.perKillReward, region)}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500">{t(lang, 'entryFee')}</p>
                        <p className="font-mono-tabular font-semibold text-zinc-100 mt-0.5">
                          {item.entryFee === 0
                            ? t(lang, 'freeEntry')
                            : formatCurrency(item.entryFee, region)}
                        </p>
                      </div>
                    </div>

                    {/* Slots Filled Progress */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">
                          {item.maxSlots - item.filledSlots > 0
                            ? `${item.maxSlots - item.filledSlots} slots remaining`
                            : 'Lobby full'}
                        </span>
                        <span className="font-mono-tabular text-zinc-200">
                          {item.filledSlots}/{item.maxSlots}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct >= 90 ? 'bg-orange-500' : 'bg-amber-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer CTA */}
                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => openTournamentModal(item)}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                      joined
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300'
                        : item.status === 'UPCOMING' && item.filledSlots < item.maxSlots
                          ? 'bg-orange-500 hover:bg-orange-400 text-zinc-950'
                          : 'bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-zinc-300'
                    }`}
                  >
                    {joined
                      ? 'Joined — Open Match Details'
                      : item.status === 'UPCOMING'
                        ? t(lang, 'joinMatch')
                        : 'View Standings & Rules'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Tournament Registration & Details Drawer/Modal */}
      {selectedTournament && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="trn-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-xl max-h-[92vh] overflow-y-auto bg-[#111318] border border-white/10 rounded-t-3xl md:rounded-2xl">
            <div className="relative h-44 bg-zinc-900">
              <img
                src={selectedTournament.bannerUrl}
                alt={selectedTournament.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/45 to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedTournament(null)}
                aria-label="Close tournament modal"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-xl bg-black/60 hover:bg-black/80 text-zinc-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="absolute bottom-3 left-5 right-5">
                <p className="text-xs text-amber-400">
                  {MODE_LABELS[selectedTournament.mode]} · {SIZE_LABELS[selectedTournament.teamSize]}{' '}
                  · {MAP_LABELS[selectedTournament.map]}
                </p>
                <h2
                  id="trn-modal-title"
                  className="font-display text-2xl font-bold text-zinc-50 leading-tight"
                >
                  {selectedTournament.title}
                </h2>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Prize Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#0b0d12] border border-white/[0.06]">
                  <p className="text-zinc-500">1st Place</p>
                  <p className="font-mono-tabular font-bold text-amber-400 mt-1">
                    {formatCurrency(selectedTournament.prizeFirst, region)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0b0d12] border border-white/[0.06]">
                  <p className="text-zinc-500">2nd Place</p>
                  <p className="font-mono-tabular font-bold text-zinc-100 mt-1">
                    {formatCurrency(selectedTournament.prizeSecond, region)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0b0d12] border border-white/[0.06]">
                  <p className="text-zinc-500">3rd Place</p>
                  <p className="font-mono-tabular font-bold text-zinc-100 mt-1">
                    {formatCurrency(selectedTournament.prizeThird, region)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0b0d12] border border-white/[0.06]">
                  <p className="text-zinc-500">Per Kill</p>
                  <p className="font-mono-tabular font-bold text-emerald-400 mt-1">
                    {formatCurrency(selectedTournament.perKillReward, region)}
                  </p>
                </div>
              </div>

              {/* Rules */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-zinc-300">Official Match Rules</h3>
                <ul className="space-y-1.5 text-xs text-zinc-400 list-disc pl-4">
                  {selectedTournament.rules.map((rule, i) => (
                    <li key={i} className="leading-relaxed">
                      {rule}
                    </li>
                  ))}
                </ul>
              </div>

              {/* One-Tap Roster Selection */}
              {selectedTournament.status === 'UPCOMING' && !isJoined(selectedTournament.id) && (
                <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                      <Users className="w-4 h-4 text-orange-400" />
                      Select {SIZE_LABELS[selectedTournament.teamSize]} Preset
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTournament(null);
                        onNavigate('teams');
                      }}
                      className="text-xs text-orange-400 hover:text-orange-300 font-medium cursor-pointer"
                    >
                      Manage Rosters
                    </button>
                  </div>

                  {!profile.profileComplete && (
                    <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-semibold">Gamer Profile Incomplete</p>
                        <p className="text-amber-200/80 mt-0.5">
                          Add your +977 mobile number, numeric Free Fire UID, and IGN before
                          joining.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTournament(null);
                            onNavigate('profile');
                          }}
                          className="mt-2 text-amber-300 underline font-semibold cursor-pointer"
                        >
                          Complete Profile Now
                        </button>
                      </div>
                    </div>
                  )}

                  {matchingRosters.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#0b0d12] border border-white/[0.08] text-xs text-zinc-400 space-y-2">
                      <p>
                        No saved {SIZE_LABELS[selectedTournament.teamSize]} preset yet. Create one
                        in My Teams for instant one-tap registration.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTournament(null);
                          onNavigate('teams');
                        }}
                        className="px-3 py-2 rounded-lg bg-orange-500 text-zinc-950 font-semibold cursor-pointer"
                      >
                        Create {SIZE_LABELS[selectedTournament.teamSize]} Roster
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {matchingRosters.map((roster) => {
                        const chosen = roster.id === selectedRosterId;
                        return (
                          <button
                            key={roster.id}
                            type="button"
                            onClick={() => setSelectedRosterId(roster.id)}
                            className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                              chosen
                                ? 'bg-orange-500/10 border-orange-500/50'
                                : 'bg-[#0b0d12] border-white/[0.08] hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold text-zinc-100">
                                {roster.teamName}{' '}
                                <span className="font-mono-tabular text-xs text-amber-400">
                                  [{roster.teamTag}]
                                </span>
                              </span>
                              <span className="text-xs text-zinc-400">
                                {roster.members.length} player{roster.members.length > 1 ? 's' : ''}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400 mt-1 font-mono-tabular truncate">
                              {roster.members.map((m) => `${m.ign} (${m.ffUid || 'No UID'})`).join(' · ')}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Wallet Balance Summary */}
                  <div className="flex items-center justify-between text-xs pt-2 text-zinc-400">
                    <span>
                      Deposit Balance:{' '}
                      <strong className="font-mono-tabular text-zinc-100">
                        {formatCurrency(profile.depositBalance, region)}
                      </strong>
                    </span>
                    <span>
                      Entry Fee:{' '}
                      <strong className="font-mono-tabular text-amber-400">
                        {selectedTournament.entryFee === 0
                          ? 'Free'
                          : formatCurrency(selectedTournament.entryFee, region)}
                      </strong>
                    </span>
                  </div>

                  {joinError && (
                    <p className="text-xs text-red-400 bg-red-950/40 border border-red-500/30 rounded-lg px-3 py-2">
                      {joinError}
                    </p>
                  )}

                  <div className="flex gap-3">
                    {selectedTournament.entryFee > profile.depositBalance ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTournament(null);
                          onNavigate('wallet');
                        }}
                        className="flex-1 min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm cursor-pointer"
                      >
                        Top Up Wallet ({formatCurrency(selectedTournament.entryFee - profile.depositBalance, region)} needed)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={joining || !activeRoster}
                        onClick={handleConfirmJoin}
                        className="flex-1 min-h-[46px] rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
                      >
                        {joining
                          ? 'Confirming Slot...'
                          : selectedTournament.entryFee === 0
                            ? 'Confirm Free Registration'
                            : `Pay ${formatCurrency(selectedTournament.entryFee, region)} & Join`}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isJoined(selectedTournament.id) && (
                <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-500/30 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 text-emerald-300 text-xs">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>Slot confirmed! View Room Vault, lobby chat, and standings in My Matches.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTournament(null);
                      onNavigate('matches');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-xs whitespace-nowrap cursor-pointer"
                  >
                    Open Match
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Notification Center Drawer */}
      {notifOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notification Center"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
        >
          <div className="w-full max-w-md bg-[#111318] border-l border-white/10 h-full flex flex-col">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-zinc-50">Notifications</h2>
                <p className="text-xs text-zinc-400">
                  Real-time alerts for rooms, wallet payouts, and prizes
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadNotifications > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-xs text-orange-400 hover:text-orange-300 font-medium cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-500">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      markNotificationRead(notif.id);
                      if (notif.tournamentId) {
                        setNotifOpen(false);
                        onNavigate('matches');
                      }
                    }}
                    className={`w-full text-left px-5 py-4 hover:bg-white/[0.03] transition-colors cursor-pointer ${
                      notif.read ? 'opacity-70' : 'bg-orange-500/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                      <span className="font-medium text-amber-400">
                        {notif.category.replace('_', ' ')}
                      </span>
                      <span className="font-mono-tabular">
                        {new Date(notif.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-zinc-100 mt-1">{notif.title}</p>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{notif.body}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
