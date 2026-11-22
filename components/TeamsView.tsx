'use client';

import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Users, User, ShieldCheck, X } from 'lucide-react';
import { useArena } from './ArenaProvider';
import type { RosterMember, RosterPreset } from '@/lib/types';
import type { MainTab } from './AppShell';

interface TeamsViewProps {
  onNavigate: (tab: MainTab) => void;
}

const DEFAULT_SQUAD_MEMBERS: RosterMember[] = [
  { ign: '', ffUid: '', role: 'IGL' },
  { ign: '', ffUid: '', role: 'RUSHER' },
  { ign: '', ffUid: '', role: 'SNIPER' },
  { ign: '', ffUid: '', role: 'SUPPORT' },
  { ign: '', ffUid: '', role: 'SUB' },
];

const DEFAULT_DUO_MEMBERS: RosterMember[] = [
  { ign: '', ffUid: '', role: 'IGL' },
  { ign: '', ffUid: '', role: 'RUSHER' },
];

export function TeamsView({ onNavigate }: TeamsViewProps) {
  const { profile, soloRoster, rosters, saveRoster, removeRoster } = useArena();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [rosterType, setRosterType] = useState<'DUO' | 'SQUAD'>('SQUAD');
  const [teamName, setTeamName] = useState('');
  const [teamTag, setTeamTag] = useState('');
  const [members, setMembers] = useState<RosterMember[]>(DEFAULT_SQUAD_MEMBERS);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const duoRosters = rosters.filter((r) => r.type === 'DUO');
  const squadRosters = rosters.filter((r) => r.type === 'SQUAD');

  function openNewModal(type: 'DUO' | 'SQUAD') {
    setEditingId(undefined);
    setRosterType(type);
    setTeamName('');
    setTeamTag('');
    setFormError('');
    const template =
      type === 'DUO'
        ? DEFAULT_DUO_MEMBERS.map((m, idx) =>
            idx === 0 ? { ...m, ign: profile.ign, ffUid: profile.ffUid } : { ...m }
          )
        : DEFAULT_SQUAD_MEMBERS.map((m, idx) =>
            idx === 0 ? { ...m, ign: profile.ign, ffUid: profile.ffUid } : { ...m }
          );
    setMembers(template);
    setModalOpen(true);
  }

  function openEditModal(preset: RosterPreset) {
    if (preset.type === 'SOLO') return;
    setEditingId(preset.id);
    setRosterType(preset.type);
    setTeamName(preset.teamName);
    setTeamTag(preset.teamTag);
    setFormError('');
    if (preset.type === 'SQUAD') {
      const padded = [...preset.members];
      while (padded.length < 5) {
        padded.push({ ign: '', ffUid: '', role: padded.length === 4 ? 'SUB' : 'SUPPORT' });
      }
      setMembers(padded.slice(0, 5));
    } else {
      const padded = [...preset.members];
      while (padded.length < 2) {
        padded.push({ ign: '', ffUid: '', role: 'RUSHER' });
      }
      setMembers(padded.slice(0, 2));
    }
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const nonEmptyMembers = members.filter(
        (m, idx) => idx < (rosterType === 'DUO' ? 2 : 4) || m.ign.trim() || m.ffUid.trim()
      );
      const res = await saveRoster({
        id: editingId,
        type: rosterType,
        teamName,
        teamTag,
        members: nonEmptyMembers,
      });
      if (!res.ok) {
        setFormError(res.error || 'Please check roster details.');
        return;
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-zinc-50 tracking-wide">
            My Teams & Rosters
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Save verified Free Fire UIDs once and confirm tournament slots in one tap.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openNewModal('DUO')}
            className="min-h-[42px] px-4 rounded-xl bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            New Duo
          </button>
          <button
            type="button"
            onClick={() => openNewModal('SQUAD')}
            className="min-h-[42px] px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Squad
          </button>
        </div>
      </div>

      {/* Solo Profile (Auto-synced from Gamer Profile) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <User className="w-4 h-4 text-orange-400" />
            Solo Profile (Auto-Populated)
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="text-xs text-orange-400 hover:text-orange-300 font-medium cursor-pointer"
          >
            Edit Gamer Profile
          </button>
        </div>

        <div className="p-5 rounded-2xl border border-white/[0.08] bg-[#111318] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={profile.avatarUrl || '/images/avatar-pro.jpg'}
              alt={profile.ign || profile.fullName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-white/10"
            />
            <div>
              <p className="text-base font-bold text-zinc-50">
                {soloRoster.teamName}{' '}
                <span className="font-mono-tabular text-xs text-amber-400">
                  [{soloRoster.teamTag}]
                </span>
              </p>
              <p className="text-xs text-zinc-400 mt-0.5 font-mono-tabular">
                FF UID: {profile.ffUid || 'Not set'} · {profile.phone || 'Add +977 mobile'}
              </p>
            </div>
          </div>
          <span className="text-xs text-emerald-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Synced for Solo Registration
          </span>
        </div>
      </section>

      {/* Squad Presets */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-orange-400" />
          Saved Squad Presets ({squadRosters.length})
        </h2>

        {squadRosters.length === 0 ? (
          <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#111318] text-xs text-zinc-400">
            No Squad presets saved yet. Add 4 main players and 1 optional substitute for instant
            Squad tournament sign-ups.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {squadRosters.map((squad) => (
              <div
                key={squad.id}
                className="p-5 rounded-2xl border border-white/[0.08] bg-[#111318] space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-500">
                      Squad Preset · {squad.members.length} Players
                    </p>
                    <h3 className="font-display text-2xl font-bold text-zinc-50 mt-0.5">
                      {squad.teamName}{' '}
                      <span className="font-mono-tabular text-sm text-amber-400">
                        [{squad.teamTag}]
                      </span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(squad)}
                      aria-label={`Edit ${squad.teamName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRoster(squad.id)}
                      aria-label={`Delete ${squad.teamName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.06] text-xs">
                  {squad.members.map((m, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-zinc-200">{m.ign}</span>
                        <span className="text-zinc-500 ml-2">{m.role}</span>
                      </div>
                      <span className="font-mono-tabular text-zinc-400">{m.ffUid}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Duo Presets */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-400" />
          Saved Duo Presets ({duoRosters.length})
        </h2>

        {duoRosters.length === 0 ? (
          <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#111318] text-xs text-zinc-400">
            No Duo presets saved yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {duoRosters.map((duo) => (
              <div
                key={duo.id}
                className="p-5 rounded-2xl border border-white/[0.08] bg-[#111318] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-500">Duo Preset</p>
                    <h3 className="font-display text-2xl font-bold text-zinc-50 mt-0.5">
                      {duo.teamName}{' '}
                      <span className="font-mono-tabular text-sm text-amber-400">
                        [{duo.teamTag}]
                      </span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(duo)}
                      aria-label={`Edit ${duo.teamName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRoster(duo.id)}
                      aria-label={`Delete ${duo.teamName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.06] text-xs">
                  {duo.members.map((m, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between">
                      <span className="font-medium text-zinc-200">
                        {m.ign} <span className="text-zinc-500 ml-1">({m.role})</span>
                      </span>
                      <span className="font-mono-tabular text-zinc-400">{m.ffUid}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Roster Create / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="roster-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-lg max-h-[92vh] overflow-y-auto bg-[#111318] border border-white/10 rounded-t-3xl md:rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2
                id="roster-modal-title"
                className="font-display text-2xl font-bold text-zinc-50"
              >
                {editingId ? `Edit ${rosterType} Preset` : `Create ${rosterType} Preset`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close roster editor"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="roster-name" className="block text-xs text-zinc-400 mb-1">
                    Team Name
                  </label>
                  <input
                    id="roster-name"
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder={rosterType === 'SQUAD' ? 'e.g. Gorkha Legends' : 'e.g. Pokhara Duo'}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label htmlFor="roster-tag" className="block text-xs text-zinc-400 mb-1">
                    Tag (2–8)
                  </label>
                  <input
                    id="roster-tag"
                    type="text"
                    required
                    maxLength={8}
                    value={teamTag}
                    onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
                    placeholder="GKL"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm font-mono-tabular uppercase text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-medium text-zinc-300">
                  Lineup ({rosterType === 'DUO' ? '2 Main Players' : '4 Main Players + 1 Optional Sub'})
                </p>
                {members.map((member, idx) => {
                  const isOptionalSub = rosterType === 'SQUAD' && idx === 4;
                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#0b0d12] border border-white/[0.06] grid grid-cols-12 gap-2 items-center"
                    >
                      <div className="col-span-12 sm:col-span-5">
                        <label className="block text-[10px] text-zinc-500 mb-1">
                          {isOptionalSub ? 'Substitute IGN (Optional)' : `Player ${idx + 1} IGN`}
                        </label>
                        <input
                          type="text"
                          required={!isOptionalSub}
                          value={member.ign}
                          onChange={(e) =>
                            setMembers((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, ign: e.target.value } : item
                              )
                            )
                          }
                          placeholder="In-Game Name"
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#111318] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="col-span-8 sm:col-span-4">
                        <label className="block text-[10px] text-zinc-500 mb-1">
                          Free Fire UID
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required={!isOptionalSub}
                          value={member.ffUid}
                          onChange={(e) =>
                            setMembers((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, ffUid: e.target.value.replace(/[^\d]/g, '') }
                                  : item
                              )
                            )
                          }
                          placeholder="10-digit UID"
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#111318] border border-white/10 text-xs font-mono-tabular text-zinc-100 focus:outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[10px] text-zinc-500 mb-1">Role</label>
                        <select
                          value={member.role}
                          onChange={(e) =>
                            setMembers((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, role: e.target.value as RosterMember['role'] }
                                  : item
                              )
                            )
                          }
                          className="w-full min-h-[38px] px-2 rounded-lg bg-[#111318] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-orange-500"
                        >
                          <option value="IGL">IGL</option>
                          <option value="RUSHER">Rusher</option>
                          <option value="SNIPER">Sniper</option>
                          <option value="SUPPORT">Support</option>
                          <option value="SUB">Sub</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              {formError && (
                <p className="text-xs text-red-400 bg-red-950/40 border border-red-500/30 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#171a21] text-zinc-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Roster Preset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
