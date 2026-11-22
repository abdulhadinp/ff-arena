'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CheckCircle2,
  Globe,
  Shield,
  Trophy,
  Crosshair,
  Award,
  Flame,
  ArrowRight,
} from 'lucide-react';
import { useArena } from './ArenaProvider';
import { calculateWinRate } from '@/lib/esports-rules';
import { formatCurrency, REGION_CONFIGS } from '@/lib/localization';

const AVATAR_PRESETS = [
  { id: 'pro', label: 'Striker', url: '/images/avatar-pro.jpg' },
  { id: 'bermuda', label: 'Bermuda Ops', url: '/images/hero-bermuda.jpg' },
  { id: 'alpine', label: 'Alpine Ghost', url: '/images/map-alpine.jpg' },
  { id: 'nexterra', label: 'Nexterra', url: '/images/map-nexterra.jpg' },
];

export function ProfileView() {
  const {
    profile,
    effectiveAccountStatus,
    tournaments,
    registrations,
    standingsByTournament,
    saveGamerProfile,
    setLanguage,
    setRegion,
    enableWebPush,
    demoAdminEnabled,
    setDemoAdminEnabled,
    canAccessAdmin,
  } = useArena();

  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [ffUid, setFfUid] = useState(profile.ffUid);
  const [ign, setIgn] = useState(profile.ign);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl || '/images/avatar-pro.jpg');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const winRate = calculateWinRate(profile.matchesPlayed, profile.booyahs);
  const regionCfg = REGION_CONFIGS[profile.region];

  const matchHistory = registrations
    .filter((r) => r.userId === profile.uid)
    .map((reg) => {
      const trn = tournaments.find((t) => t.id === reg.tournamentId);
      const standing = (standingsByTournament[reg.tournamentId] || []).find(
        (s) => s.userId === profile.uid
      );
      return { reg, trn, standing };
    });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setSaving(true);
    try {
      const res = await saveGamerProfile({
        fullName,
        phone,
        ffUid,
        ign,
        avatarUrl,
      });
      if (!res.ok && res.errors) {
        setFieldErrors(res.errors);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={profile.avatarUrl || '/images/avatar-pro.jpg'}
            alt={profile.ign || profile.fullName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border border-white/10"
          />
          <div>
            <h1 className="font-display text-3xl font-bold text-zinc-50 leading-none">
              {profile.ign || profile.fullName}
            </h1>
            <p className="text-xs text-zinc-400 mt-1.5 font-mono-tabular">
              FF UID: {profile.ffUid || 'Unverified'} · {profile.email} · Status:{' '}
              <span
                className={
                  effectiveAccountStatus === 'ACTIVE' ? 'text-emerald-400' : 'text-red-400'
                }
              >
                {effectiveAccountStatus.replace('_', ' ')}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={enableWebPush}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center gap-2 cursor-pointer"
          >
            <BellRing className="w-4 h-4 text-orange-400" />
            {profile.fcmEnabled ? 'Web Push Enabled' : 'Enable FCM Web Push'}
          </button>

          <button
            type="button"
            onClick={() => setDemoAdminEnabled(!demoAdminEnabled)}
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
              demoAdminEnabled
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#171a21] border-white/10 text-zinc-300'
            }`}
          >
            <Shield className="w-4 h-4" />
            {demoAdminEnabled ? 'Demo Admin: On' : 'Preview Admin Dashboard'}
          </button>

          {canAccessAdmin && (
            <Link
              href="/admin"
              className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              Open Admin
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Career Stats Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Matches Played', value: String(profile.matchesPlayed), icon: Crosshair },
          { label: 'Total Kills', value: String(profile.totalKills), icon: Flame },
          { label: 'Booyahs (#1)', value: String(profile.booyahs), icon: Trophy },
          { label: 'Win Rate', value: `${winRate}%`, icon: Award },
          {
            label: `Total Earnings (${regionCfg.currencyCode})`,
            value: formatCurrency(profile.totalEarnings, profile.region),
            icon: CheckCircle2,
            accent: true,
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="p-4 rounded-2xl border border-white/[0.08] bg-[#111318] space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>{stat.label}</span>
                <Icon className="w-4 h-4 text-zinc-500" />
              </div>
              <p
                className={`font-mono-tabular text-2xl font-bold ${
                  stat.accent ? 'text-amber-400' : 'text-zinc-50'
                }`}
              >
                {stat.value}
              </p>
            </div>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Mandatory Gamer Profile Form */}
        <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111318] p-6 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-zinc-50">
              Mandatory Gamer Profile
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Verified {regionCfg.dialCode} mobile number and numeric Free Fire UID are required
              before joining any tournament.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-fullname" className="block text-xs text-zinc-400 mb-1">
                  Full Name
                </label>
                <input
                  id="prof-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                />
                {fieldErrors.fullName && (
                  <p className="text-[11px] text-red-400 mt-1">{fieldErrors.fullName}</p>
                )}
              </div>

              <div>
                <label htmlFor="prof-phone" className="block text-xs text-zinc-400 mb-1">
                  Mobile Number ({regionCfg.dialCode})
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={regionCfg.phonePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                />
                {fieldErrors.phone && (
                  <p className="text-[11px] text-red-400 mt-1">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label htmlFor="prof-ffuid" className="block text-xs text-zinc-400 mb-1">
                  Free Fire UID (Numeric)
                </label>
                <input
                  id="prof-ffuid"
                  type="text"
                  inputMode="numeric"
                  required
                  value={ffUid}
                  onChange={(e) => setFfUid(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="e.g. 2481904412"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                />
                {fieldErrors.ffUid && (
                  <p className="text-[11px] text-red-400 mt-1">{fieldErrors.ffUid}</p>
                )}
              </div>

              <div>
                <label htmlFor="prof-ign" className="block text-xs text-zinc-400 mb-1">
                  In-Game Name (IGN)
                </label>
                <input
                  id="prof-ign"
                  type="text"
                  required
                  value={ign}
                  onChange={(e) => setIgn(e.target.value)}
                  placeholder="e.g. KTM_AARAV"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                />
                {fieldErrors.ign && (
                  <p className="text-[11px] text-red-400 mt-1">{fieldErrors.ign}</p>
                )}
              </div>
            </div>

            {/* Avatar Picker */}
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">Select Avatar</p>
              <div className="grid grid-cols-4 gap-2.5">
                {AVATAR_PRESETS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarUrl(av.url)}
                    className={`p-2 rounded-xl border text-center space-y-1.5 transition-colors cursor-pointer ${
                      avatarUrl === av.url
                        ? 'border-orange-500 bg-orange-500/10'
                        : 'border-white/[0.08] bg-[#0b0d12]'
                    }`}
                  >
                    <img
                      src={av.url}
                      alt={av.label}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover rounded-lg"
                    />
                    <span className="block text-[11px] text-zinc-300 truncate">{av.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              {saving ? 'Verifying & Saving...' : 'Save Gamer Profile'}
            </button>
          </form>
        </section>

        {/* Localization & Match History */}
        <div className="lg:col-span-5 space-y-6">
          {/* Localization Settings */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111318] p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-zinc-50 flex items-center gap-2">
              <Globe className="w-5 h-5 text-orange-400" />
              Region & Language
            </h2>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Market Currency & Gateways</span>
                <div className="flex p-0.5 rounded-lg bg-[#0b0d12] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setRegion('NP')}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                      profile.region === 'NP' ? 'bg-orange-500 text-zinc-950' : 'text-zinc-400'
                    }`}
                  >
                    Nepal (NPR रू)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegion('BD')}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                      profile.region === 'BD' ? 'bg-orange-500 text-zinc-950' : 'text-zinc-400'
                    }`}
                  >
                    Bangladesh (BDT ৳)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Interface Language</span>
                <div className="flex p-0.5 rounded-lg bg-[#0b0d12] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                      profile.language === 'en' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('ne')}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                      profile.language === 'ne' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400'
                    }`}
                  >
                    नेपाली
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Match History Log */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111318] p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-zinc-50">Match History</h2>
            <div className="divide-y divide-white/[0.06] text-xs">
              {matchHistory.length === 0 ? (
                <p className="text-zinc-500 py-4">No matches played yet.</p>
              ) : (
                matchHistory.map(({ reg, trn, standing }) => (
                  <div
                    key={`${reg.tournamentId}_${reg.createdAt}`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-zinc-100">
                        {trn?.title || reg.tournamentId}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {reg.teamName} [{reg.teamTag}] · {trn?.map || 'Bermuda'}
                      </p>
                    </div>
                    <div className="text-right font-mono-tabular">
                      {standing ? (
                        <>
                          <p className="font-bold text-zinc-100">
                            #{standing.rank} · {standing.kills}K
                          </p>
                          <p className="text-amber-400">
                            {standing.prizeWon > 0
                              ? formatCurrency(standing.prizeWon, profile.region)
                              : '0 pts'}
                          </p>
                        </>
                      ) : (
                        <p className="text-zinc-400">{trn?.status || reg.status}</p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
