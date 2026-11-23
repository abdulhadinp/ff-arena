'use client';

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  BOOTSTRAPPED_ADMIN_EMAIL,
  requestWebPushOptIn,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  registerWithEmail,
  signOutUser,
  type SupabaseAuthUser,
} from '@/lib/supabase';
import type {
  AccountStatus,
  LanguageCode,
  LobbyChatMessage,
  ModerationAction,
  ModerationLog,
  NotificationItem,
  PaymentProvider,
  RegionCode,
  RosterMember,
  RosterPreset,
  Tournament,
  TournamentRegistration,
  TournamentStanding,
  UserProfile,
  UserRole,
  WalletTransaction,
} from '@/lib/types';
import {
  DEMO_USER_PROFILE,
  SEED_ADMIN_USERS,
  SEED_CHAT,
  SEED_LEDGER,
  SEED_MODERATION_LOGS,
  SEED_NOTIFICATIONS,
  SEED_REGISTRATIONS,
  SEED_ROSTERS,
  SEED_STANDINGS,
  SEED_TOURNAMENTS,
} from '@/lib/seed-data';
import {
  canJoinTournament,
  checkEffectiveAccountStatus,
  computeStandingsAndPrizes,
  ROOM_REVEAL_LEAD_MS,
  validateGamerProfileInput,
} from '@/lib/esports-rules';
import { normalizePhoneForRegion } from '@/lib/localization';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface ArenaContextValue {
  authUser: SupabaseAuthUser | null;
  authReady: boolean;
  isLiveBackend: boolean;
  demoAdminEnabled: boolean;
  setDemoAdminEnabled: (enabled: boolean) => void;
  effectiveRole: UserRole;
  canAccessAdmin: boolean;

  profile: UserProfile;
  effectiveAccountStatus: AccountStatus;
  rosters: RosterPreset[];
  soloRoster: RosterPreset;
  tournaments: Tournament[];
  registrations: TournamentRegistration[];
  standingsByTournament: Record<string, TournamentStanding[]>;
  chatByTournament: Record<string, LobbyChatMessage[]>;
  ledger: WalletTransaction[];
  notifications: NotificationItem[];
  unreadNotifications: number;
  adminUsers: UserProfile[];
  moderationLogs: ModerationLog[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (tone: ToastMessage['tone'], text: string) => void;

  // Auth actions
  loginWithGoogle: () => Promise<void>;
  loginWithApple: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signupWithEmail: (email: string, password: string, fullName: string) => Promise<void>;
  logout: () => Promise<void>;

  // Preferences & Profile
  setLanguage: (lang: LanguageCode) => Promise<void>;
  setRegion: (region: RegionCode) => Promise<void>;
  saveGamerProfile: (input: {
    fullName: string;
    phone: string;
    ffUid: string;
    ign: string;
    avatarUrl: string;
  }) => Promise<{ ok: boolean; errors?: Record<string, string> }>;
  enableWebPush: () => Promise<void>;

  // Rosters
  saveRoster: (roster: {
    id?: string;
    type: 'DUO' | 'SQUAD';
    teamName: string;
    teamTag: string;
    members: RosterMember[];
  }) => Promise<{ ok: boolean; error?: string }>;
  removeRoster: (rosterId: string) => Promise<void>;

  // Tournaments & Matches
  joinTournament: (tournamentId: string, roster: RosterPreset) => Promise<{ ok: boolean; error?: string }>;
  sendLobbyMessage: (tournamentId: string, text: string, asAdmin?: boolean) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  // Wallet (Manual Admin Approval System)
  submitDeposit: (input: {
    amount: number;
    provider: PaymentProvider;
    referenceId: string;
    senderNote?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  requestWithdrawal: (input: {
    amount: number;
    provider: PaymentProvider;
    destination: string;
  }) => Promise<{ ok: boolean; error?: string }>;

  // Admin actions
  adminSaveTournament: (
    data: Omit<Tournament, 'id' | 'filledSlots' | 'roomPublished' | 'prizesDistributed' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  adminCancelTournament: (tournamentId: string) => Promise<void>;
  adminDeleteTournament: (tournamentId: string) => Promise<void>;
  adminPublishRoom: (tournamentId: string, roomId: string, roomPassword: string) => Promise<void>;
  adminSubmitResultsAndDistribute: (
    tournamentId: string,
    rows: Array<{ userId: string; teamName: string; teamTag: string; kills: number; placement: number }>,
    distributePrizes: boolean
  ) => Promise<void>;
  adminReviewWalletTx: (txId: string, decision: 'APPROVED' | 'REJECTED', adminNote: string) => Promise<void>;
  adminModerateUser: (input: {
    targetUserId: string;
    action: ModerationAction;
    reason: string;
    durationHours?: number;
  }) => Promise<void>;
  adminSeedDemoData: () => Promise<void>;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

function mapProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    uid: String(row.id),
    fullName: String(row.full_name || 'FF Arena Player'),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    ffUid: String(row.ff_uid || ''),
    ign: String(row.ign || ''),
    avatarUrl: String(row.avatar_url || '/images/avatar-pro.jpg'),
    profileComplete: Boolean(row.profile_complete),
    accountStatus: (row.account_status as AccountStatus) || 'ACTIVE',
    statusReason: row.status_reason ? String(row.status_reason) : undefined,
    suspensionExpiresAt: row.suspension_expires_at ? String(row.suspension_expires_at) : undefined,
    role: (row.role as UserRole) || 'PLAYER',
    depositBalance: Number(row.deposit_balance ?? 0),
    winningBalance: Number(row.winning_balance ?? 0),
    matchesPlayed: Number(row.matches_played ?? 0),
    totalKills: Number(row.total_kills ?? 0),
    booyahs: Number(row.booyahs ?? 0),
    totalEarnings: Number(row.total_earnings ?? 0),
    region: (row.region as RegionCode) || 'NP',
    language: (row.language as LanguageCode) || 'en',
    fcmEnabled: Boolean(row.fcm_enabled),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapTournamentRow(
  row: Record<string, unknown>,
  secret?: Record<string, unknown> | null
): Tournament {
  return {
    id: String(row.id),
    title: String(row.title),
    bannerUrl: String(row.banner_url || '/images/hero-bermuda.jpg'),
    mode: row.mode as Tournament['mode'],
    teamSize: row.team_size as Tournament['teamSize'],
    entryType: row.entry_type as Tournament['entryType'],
    map: row.map as Tournament['map'],
    status: row.status as Tournament['status'],
    region: (row.region as RegionCode) || 'NP',
    entryFee: Number(row.entry_fee ?? 0),
    prizePool: Number(row.prize_pool ?? 0),
    perKillReward: Number(row.per_kill_reward ?? 0),
    prizeFirst: Number(row.prize_first ?? 0),
    prizeSecond: Number(row.prize_second ?? 0),
    prizeThird: Number(row.prize_third ?? 0),
    maxSlots: Number(row.max_slots ?? 12),
    filledSlots: Number(row.filled_slots ?? 0),
    startTime: String(row.start_time),
    rules: Array.isArray(row.rules) ? (row.rules as string[]) : [],
    roomPublished: Boolean(row.room_published),
    roomSecret: secret
      ? {
          roomId: String(secret.room_id),
          roomPassword: String(secret.room_password),
          revealAt: String(secret.reveal_at),
          publishedAt: String(secret.published_at),
          publishedBy: String(secret.published_by || ''),
        }
      : undefined,
    prizesDistributed: Boolean(row.prizes_distributed),
    createdBy: String(row.created_by || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapWalletRow(row: Record<string, unknown>): WalletTransaction {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type as WalletTransaction['type'],
    bucket: row.bucket as WalletTransaction['bucket'],
    amount: Number(row.amount ?? 0),
    currency: (row.currency as 'NPR' | 'BDT') || 'NPR',
    provider: row.provider as PaymentProvider,
    referenceId: row.reference_id ? String(row.reference_id) : undefined,
    destination: row.destination ? String(row.destination) : undefined,
    status: row.status as WalletTransaction['status'],
    description: String(row.description || ''),
    adminNote: row.admin_note ? String(row.admin_note) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function ArenaProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<SupabaseAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [demoAdminEnabled, setDemoAdminEnabled] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(DEMO_USER_PROFILE);
  const [rosters, setRosters] = useState<RosterPreset[]>(SEED_ROSTERS);
  const [tournaments, setTournaments] = useState<Tournament[]>(SEED_TOURNAMENTS);
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>(SEED_REGISTRATIONS);
  const [standingsByTournament, setStandingsByTournament] =
    useState<Record<string, TournamentStanding[]>>(SEED_STANDINGS);
  const [chatByTournament, setChatByTournament] =
    useState<Record<string, LobbyChatMessage[]>>(SEED_CHAT);
  const [ledger, setLedger] = useState<WalletTransaction[]>(SEED_LEDGER);
  const [notifications, setNotifications] = useState<NotificationItem[]>(SEED_NOTIFICATIONS);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>(SEED_ADMIN_USERS);
  const [moderationLogs, setModerationLogs] = useState<ModerationLog[]>(SEED_MODERATION_LOGS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [backendRole, setBackendRole] = useState<UserRole>('PLAYER');

  const isLiveBackend = Boolean(isSupabaseConfigured && authUser);

  const pushToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const syncSupabaseData = useCallback(async (user: SupabaseAuthUser) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    let resolvedRole: UserRole =
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
        ? 'SUPER_ADMIN'
        : 'PLAYER';

    if (profileData) {
      const mapped = mapProfileRow(profileData as Record<string, unknown>);
      resolvedRole = mapped.role;
      setBackendRole(mapped.role);
      setProfile(mapped);
    } else {
      setBackendRole(resolvedRole);
    }

    const [
      tournamentsRes,
      secretsRes,
      rostersRes,
      regsRes,
      standingsRes,
      chatRes,
      ledgerRes,
      notifsRes,
    ] = await Promise.all([
      supabase.from('tournaments').select('*').order('start_time', { ascending: true }),
      supabase.from('tournament_room_secrets').select('*'),
      supabase.from('rosters').select('*').eq('owner_id', user.id),
      supabase.from('registrations').select('*'),
      supabase.from('tournament_standings').select('*').order('rank', { ascending: true }),
      supabase.from('lobby_messages').select('*').order('created_at', { ascending: true }),
      supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }),
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    const secretMap = new Map<string, Record<string, unknown>>();
    if (secretsRes.data) {
      for (const s of secretsRes.data as Record<string, unknown>[]) {
        secretMap.set(String(s.tournament_id), s);
      }
    }

    if (tournamentsRes.data && tournamentsRes.data.length > 0) {
      setTournaments(
        (tournamentsRes.data as Record<string, unknown>[]).map((row) =>
          mapTournamentRow(row, secretMap.get(String(row.id)) || null)
        )
      );
    }

    if (rostersRes.data) {
      setRosters(
        (rostersRes.data as Record<string, unknown>[]).map((r) => ({
          id: String(r.id),
          ownerId: String(r.owner_id),
          type: r.type as RosterPreset['type'],
          teamName: String(r.team_name),
          teamTag: String(r.team_tag),
          members: Array.isArray(r.members) ? (r.members as RosterMember[]) : [],
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        }))
      );
    }

    if (regsRes.data) {
      setRegistrations(
        (regsRes.data as Record<string, unknown>[]).map((r) => ({
          id: String(r.id),
          tournamentId: String(r.tournament_id),
          userId: String(r.user_id),
          teamName: String(r.team_name),
          teamTag: String(r.team_tag),
          teamSize: r.team_size as TournamentRegistration['teamSize'],
          members: Array.isArray(r.members) ? (r.members as RosterMember[]) : [],
          entryFeePaid: Number(r.entry_fee_paid ?? 0),
          status: r.status as TournamentRegistration['status'],
          createdAt: String(r.created_at),
        }))
      );
    }

    if (standingsRes.data) {
      const grouped: Record<string, TournamentStanding[]> = {};
      for (const s of standingsRes.data as Record<string, unknown>[]) {
        const tid = String(s.tournament_id);
        grouped[tid] = grouped[tid] || [];
        grouped[tid].push({
          id: String(s.id),
          tournamentId: tid,
          userId: String(s.user_id),
          teamName: String(s.team_name),
          teamTag: String(s.team_tag),
          rank: Number(s.rank ?? 1),
          kills: Number(s.kills ?? 0),
          placement: Number(s.placement ?? 1),
          placementPoints: Number(s.placement_points ?? 0),
          totalPoints: Number(s.total_points ?? 0),
          prizeWon: Number(s.prize_won ?? 0),
          updatedAt: String(s.updated_at || new Date().toISOString()),
        });
      }
      setStandingsByTournament(grouped);
    }

    if (chatRes.data) {
      const groupedChat: Record<string, LobbyChatMessage[]> = {};
      for (const m of chatRes.data as Record<string, unknown>[]) {
        const tid = String(m.tournament_id);
        groupedChat[tid] = groupedChat[tid] || [];
        groupedChat[tid].push({
          id: String(m.id),
          tournamentId: tid,
          senderUid: String(m.sender_uid),
          senderIgn: String(m.sender_ign),
          teamTag: String(m.team_tag || 'FF'),
          text: String(m.text),
          isAdminAnnouncement: Boolean(m.is_admin_announcement),
          createdAt: String(m.created_at),
        });
      }
      setChatByTournament(groupedChat);
    }

    if (ledgerRes.data) {
      setLedger((ledgerRes.data as Record<string, unknown>[]).map(mapWalletRow));
    }

    if (notifsRes.data) {
      setNotifications(
        (notifsRes.data as Record<string, unknown>[]).map((n) => ({
          id: String(n.id),
          userId: String(n.user_id),
          category: n.category as NotificationItem['category'],
          title: String(n.title),
          body: String(n.body),
          tournamentId: n.tournament_id ? String(n.tournament_id) : undefined,
          read: Boolean(n.read),
          createdAt: String(n.created_at),
        }))
      );
    }

    if (resolvedRole !== 'PLAYER') {
      const [usersRes, modLogsRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('moderation_logs').select('*').order('created_at', { ascending: false }),
      ]);
      if (usersRes.data) {
        setAdminUsers((usersRes.data as Record<string, unknown>[]).map(mapProfileRow));
      }
      if (modLogsRes.data) {
        setModerationLogs(
          (modLogsRes.data as Record<string, unknown>[]).map((m) => ({
            id: String(m.id),
            targetUserId: String(m.target_user_id),
            targetIgn: String(m.target_ign),
            targetFfUid: String(m.target_ff_uid),
            action: m.action as ModerationAction,
            reason: String(m.reason),
            durationHours: Number(m.duration_hours ?? 0),
            actorUid: String(m.actor_uid),
            actorEmail: String(m.actor_email),
            createdAt: String(m.created_at),
          }))
        );
      }
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const init = setTimeout(() => setAuthReady(true), 0);
      return () => clearTimeout(init);
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const user = data.session?.user ?? null;
      setAuthUser(user);
      if (user) {
        syncSupabaseData(user).finally(() => {
          if (active) setAuthReady(true);
        });
      } else {
        setAuthReady(true);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setAuthUser(user);
      if (!user) {
        setBackendRole('PLAYER');
        setProfile(DEMO_USER_PROFILE);
        setRosters(SEED_ROSTERS);
        setTournaments(SEED_TOURNAMENTS);
        setRegistrations(SEED_REGISTRATIONS);
        setStandingsByTournament(SEED_STANDINGS);
        setChatByTournament(SEED_CHAT);
        setLedger(SEED_LEDGER);
        setNotifications(SEED_NOTIFICATIONS);
        setAdminUsers(SEED_ADMIN_USERS);
        setModerationLogs(SEED_MODERATION_LOGS);
        setAuthReady(true);
      } else {
        syncSupabaseData(user).finally(() => setAuthReady(true));
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [syncSupabaseData]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !authUser) return;

    const channel = supabase
      .channel('ff-arena-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, () => {
        syncSupabaseData(authUser);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_transactions' }, () => {
        syncSupabaseData(authUser);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        syncSupabaseData(authUser);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lobby_messages' }, () => {
        syncSupabaseData(authUser);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_standings' }, () => {
        syncSupabaseData(authUser);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authUser, syncSupabaseData]);

  const effectiveRole: UserRole = useMemo(() => {
    if (backendRole !== 'PLAYER') return backendRole;
    return demoAdminEnabled ? 'SUPER_ADMIN' : 'PLAYER';
  }, [backendRole, demoAdminEnabled]);

  const canAccessAdmin = effectiveRole !== 'PLAYER';

  const effectiveAccountStatus: AccountStatus = useMemo(
    () => checkEffectiveAccountStatus(profile),
    [profile]
  );

  const soloRoster: RosterPreset = useMemo(
    () => ({
      id: `solo_${profile.uid}`,
      ownerId: profile.uid,
      type: 'SOLO',
      teamName: profile.ign || profile.fullName,
      teamTag: (profile.ign || 'SOLO').slice(0, 4).toUpperCase(),
      members: [
        {
          role: 'IGL',
          ffUid: profile.ffUid,
          ign: profile.ign,
        },
      ],
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    }),
    [profile]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const loginWithGoogle = useCallback(async () => {
    await signInWithGoogle();
    pushToast('info', 'Redirecting to Google Sign-In via Supabase...');
  }, [pushToast]);

  const loginWithApple = useCallback(async () => {
    await signInWithApple();
    pushToast('info', 'Redirecting to Apple Sign-In via Supabase...');
  }, [pushToast]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      await signInWithEmail(email, password);
      pushToast('success', 'Signed in to FF Arena.');
    },
    [pushToast]
  );

  const signupWithEmail = useCallback(
    async (email: string, password: string, fullName: string) => {
      await registerWithEmail(email, password, fullName);
      pushToast('success', 'Account created! Check your email to confirm your Supabase login.');
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    await signOutUser();
    setDemoAdminEnabled(false);
    pushToast('info', 'Signed out cleanly.');
  }, [pushToast]);

  const setLanguage = useCallback(
    async (lang: LanguageCode) => {
      setProfile((prev) => ({ ...prev, language: lang }));
      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        await supabase.from('profiles').update({ language: lang }).eq('id', authUser.id);
      }
    },
    [authUser]
  );

  const setRegion = useCallback(
    async (region: RegionCode) => {
      setProfile((prev) => ({ ...prev, region }));
      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        await supabase.from('profiles').update({ region }).eq('id', authUser.id);
      }
    },
    [authUser]
  );

  const saveGamerProfile = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      ffUid: string;
      ign: string;
      avatarUrl: string;
    }) => {
      const validation = validateGamerProfileInput({
        fullName: input.fullName,
        phone: input.phone,
        ffUid: input.ffUid,
        ign: input.ign,
        region: profile.region,
      });

      if (!validation.valid) {
        return { ok: false, errors: validation.errors };
      }

      const normalizedPhone = normalizePhoneForRegion(input.phone, profile.region);
      const updated: UserProfile = {
        ...profile,
        fullName: input.fullName.trim(),
        phone: normalizedPhone,
        ffUid: input.ffUid.trim(),
        ign: input.ign.trim(),
        avatarUrl: input.avatarUrl.trim() || '/images/avatar-pro.jpg',
        profileComplete: true,
        updatedAt: new Date().toISOString(),
      };

      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        const { error } = await supabase
          .from('profiles')
          .update({
            full_name: updated.fullName,
            phone: updated.phone,
            ff_uid: updated.ffUid,
            ign: updated.ign,
            avatar_url: updated.avatarUrl,
            profile_complete: true,
          })
          .eq('id', authUser.id);
        if (error) {
          pushToast('error', error.message);
          return { ok: false };
        }
      }

      setProfile(updated);
      setAdminUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      pushToast('success', 'Gamer profile saved and verified.');
      return { ok: true };
    },
    [authUser, profile, pushToast]
  );

  const enableWebPush = useCallback(async () => {
    const res = await requestWebPushOptIn();
    if (res.permission === 'granted') {
      setProfile((prev) => ({ ...prev, fcmEnabled: true }));
      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        await supabase.from('profiles').update({ fcm_enabled: true }).eq('id', authUser.id);
      }
    }
    pushToast(res.permission === 'granted' ? 'success' : 'info', res.message);
  }, [authUser, pushToast]);

  const saveRoster = useCallback(
    async (roster: {
      id?: string;
      type: 'DUO' | 'SQUAD';
      teamName: string;
      teamTag: string;
      members: RosterMember[];
    }) => {
      if (effectiveAccountStatus !== 'ACTIVE') {
        return { ok: false, error: 'Restricted accounts cannot modify rosters.' };
      }
      if (!roster.teamName.trim() || !roster.teamTag.trim()) {
        return { ok: false, error: 'Team name and tag are required.' };
      }

      const requiredMain = roster.type === 'DUO' ? 2 : 4;
      const validMembers = roster.members.filter(
        (m) => m.ign.trim().length >= 2 && /^\d{8,12}$/.test(m.ffUid.trim())
      );
      if (validMembers.length < requiredMain) {
        return {
          ok: false,
          error: `${roster.type} requires at least ${requiredMain} players with valid 8–12 digit Free Fire UIDs and IGNs.`,
        };
      }

      const now = new Date().toISOString();
      const rosterId = roster.id || `rst_${Date.now().toString(36)}`;
      const cleanedRoster: RosterPreset = {
        id: rosterId,
        ownerId: profile.uid,
        type: roster.type,
        teamName: roster.teamName.trim().slice(0, 48),
        teamTag: roster.teamTag.trim().toUpperCase().slice(0, 6),
        members: roster.members
          .filter((m) => m.ign.trim() || m.ffUid.trim())
          .map((m) => ({
            role: m.role,
            ffUid: m.ffUid.trim(),
            ign: m.ign.trim(),
          })),
        createdAt: now,
        updatedAt: now,
      };

      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        const { error } = await supabase.from('rosters').upsert({
          id: cleanedRoster.id,
          owner_id: authUser.id,
          type: cleanedRoster.type,
          team_name: cleanedRoster.teamName,
          team_tag: cleanedRoster.teamTag,
          members: cleanedRoster.members,
          updated_at: now,
        });
        if (error) return { ok: false, error: error.message };
      }

      setRosters((prev) => {
        const exists = prev.some((item) => item.id === rosterId);
        return exists
          ? prev.map((item) => (item.id === rosterId ? cleanedRoster : item))
          : [cleanedRoster, ...prev];
      });
      pushToast('success', `${cleanedRoster.teamName} [${cleanedRoster.teamTag}] saved.`);
      return { ok: true };
    },
    [authUser, effectiveAccountStatus, profile.uid, pushToast]
  );

  const removeRoster = useCallback(
    async (rosterId: string) => {
      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        await supabase.from('rosters').delete().eq('id', rosterId).eq('owner_id', authUser.id);
      }
      setRosters((prev) => prev.filter((item) => item.id !== rosterId));
      pushToast('info', 'Saved roster deleted.');
    },
    [authUser, pushToast]
  );

  const joinTournament = useCallback(
    async (tournamentId: string, roster: RosterPreset) => {
      const tournament = tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return { ok: false, error: 'Tournament not found.' };

      const alreadyRegistered = registrations.some(
        (r) => r.tournamentId === tournamentId && r.userId === profile.uid && r.status === 'CONFIRMED'
      );

      const gate = canJoinTournament({
        profile,
        tournament,
        roster,
        alreadyRegistered,
      });

      if (!gate.allowed) {
        pushToast('error', gate.reason || 'Registration blocked.');
        return { ok: false, error: gate.reason };
      }

      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        const { error } = await supabase.rpc('rpc_join_tournament', {
          p_tournament_id: tournamentId,
          p_team_size: roster.type,
          p_team_name: roster.teamName,
          p_team_tag: roster.teamTag,
          p_members: roster.members,
        });
        if (error) {
          pushToast('error', error.message);
          return { ok: false, error: error.message };
        }
        await syncSupabaseData(authUser);
        pushToast('success', `Slot confirmed for ${tournament.title}!`);
        return { ok: true };
      }

      const now = new Date().toISOString();
      const newReg: TournamentRegistration = {
        id: `reg_${Date.now().toString(36)}`,
        tournamentId,
        userId: profile.uid,
        teamName: roster.teamName,
        teamTag: roster.teamTag,
        teamSize: roster.type,
        members: roster.members,
        entryFeePaid: tournament.entryFee,
        status: 'CONFIRMED',
        createdAt: now,
      };

      setRegistrations((prev) => [newReg, ...prev]);
      setTournaments((prev) =>
        prev.map((item) =>
          item.id === tournamentId
            ? { ...item, filledSlots: Math.min(item.maxSlots, item.filledSlots + 1) }
            : item
        )
      );

      if (tournament.entryFee > 0) {
        setProfile((prev) => ({
          ...prev,
          depositBalance: Math.max(0, prev.depositBalance - tournament.entryFee),
        }));
        setLedger((prev) => [
          {
            id: `tx_ent_${Date.now().toString(36)}`,
            userId: profile.uid,
            type: 'ENTRY_FEE',
            bucket: 'DEPOSIT',
            amount: tournament.entryFee,
            currency: profile.region === 'BD' ? 'BDT' : 'NPR',
            provider: 'SYSTEM',
            status: 'COMPLETED',
            referenceId: `ENT-${tournamentId.slice(0, 10).toUpperCase()}`,
            description: `Entry fee — ${tournament.title}`,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
      }

      setNotifications((prev) => [
        {
          id: `notif_${Date.now().toString(36)}`,
          userId: profile.uid,
          category: 'MATCH_REMINDER',
          title: 'Slot Confirmed',
          body: `Registered for ${tournament.title} with ${roster.teamName}. Room ID unlocks 15 min before start.`,
          tournamentId,
          read: false,
          createdAt: now,
        },
        ...prev,
      ]);

      pushToast('success', `Slot confirmed for ${tournament.title}!`);
      return { ok: true };
    },
    [authUser, profile, pushToast, registrations, syncSupabaseData, tournaments]
  );

  const sendLobbyMessage = useCallback(
    async (tournamentId: string, text: string, asAdmin = false) => {
      const cleaned = text.trim().slice(0, 400);
      if (!cleaned) return;
      if (effectiveAccountStatus !== 'ACTIVE' && !asAdmin) {
        pushToast('error', 'Restricted accounts cannot post in match lobby chat.');
        return;
      }

      const myReg = registrations.find(
        (r) => r.tournamentId === tournamentId && r.userId === profile.uid && r.status === 'CONFIRMED'
      );
      if (!myReg && !asAdmin) {
        pushToast('error', 'Join this match first to access lobby chat.');
        return;
      }

      const msg: LobbyChatMessage = {
        id: `msg_${Date.now().toString(36)}`,
        tournamentId,
        senderUid: profile.uid,
        senderIgn: asAdmin ? 'Arena Host' : profile.ign || profile.fullName,
        teamTag: asAdmin ? 'HOST' : myReg?.teamTag || 'FF',
        text: cleaned,
        isAdminAnnouncement: asAdmin,
        createdAt: new Date().toISOString(),
      };

      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        const { error } = await supabase.from('lobby_messages').insert({
          id: msg.id,
          tournament_id: tournamentId,
          sender_uid: authUser.id,
          sender_ign: msg.senderIgn,
          team_tag: msg.teamTag,
          text: msg.text,
          is_admin_announcement: msg.isAdminAnnouncement,
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
      }

      setChatByTournament((prev) => ({
        ...prev,
        [tournamentId]: [...(prev[tournamentId] || []), msg],
      }));
    },
    [authUser, effectiveAccountStatus, profile, pushToast, registrations]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      );
      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        await supabase
          .from('notifications')
          .update({ read: true })
          .eq('id', notificationId)
          .eq('user_id', authUser.id);
      }
    },
    [authUser]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    const supabase = getSupabaseClient();
    if (supabase && authUser) {
      await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', authUser.id)
        .eq('read', false);
    }
  }, [authUser]);

  // Wallet: Manual Approval Top-Up (No External Gateway APIs)
  const submitDeposit = useCallback(
    async (input: {
      amount: number;
      provider: PaymentProvider;
      referenceId: string;
      senderNote?: string;
    }) => {
      if (effectiveAccountStatus !== 'ACTIVE') {
        return {
          ok: false,
          message: 'Deposits are disabled while your account is under moderation.',
        };
      }
      if (!Number.isFinite(input.amount) || input.amount < 50 || input.amount > 100000) {
        return { ok: false, message: 'Enter a valid amount between 50 and 100,000.' };
      }

      const ref = input.referenceId.trim();
      if (ref.length < 4 || ref.length > 64) {
        return {
          ok: false,
          message: 'Enter a valid transaction reference ID (4–64 characters) from your receipt.',
        };
      }

      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        const { error } = await supabase.rpc('rpc_submit_manual_deposit', {
          p_amount: Math.round(input.amount),
          p_provider: input.provider,
          p_reference_id: ref,
          p_sender_note: input.senderNote?.trim() || null,
        });
        if (error) {
          pushToast('error', error.message);
          return { ok: false, message: error.message };
        }
        await syncSupabaseData(authUser);
        const msg = `${input.provider} top-up submitted (Ref: ${ref}). Pending admin approval.`;
        pushToast('success', msg);
        return { ok: true, message: msg };
      }

      const now = new Date().toISOString();
      const senderSuffix = input.senderNote?.trim()
        ? ` · From: ${input.senderNote.trim().slice(0, 60)}`
        : '';
      const tx: WalletTransaction = {
        id: `tx_dep_${Date.now().toString(36)}`,
        userId: profile.uid,
        type: 'DEPOSIT',
        bucket: 'DEPOSIT',
        amount: Math.round(input.amount),
        currency: profile.region === 'BD' ? 'BDT' : 'NPR',
        provider: input.provider,
        status: 'PENDING',
        referenceId: ref,
        description: `Manual Top-Up (${input.provider} Ref: ${ref})${senderSuffix}`,
        createdAt: now,
        updatedAt: now,
      };

      setLedger((prev) => [tx, ...prev]);
      const msg = `${input.provider} top-up submitted (Ref: ${ref}). Pending admin approval.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [authUser, effectiveAccountStatus, profile, pushToast, syncSupabaseData]
  );

  // Wallet: Manual Approval Withdrawal Request
  const requestWithdrawal = useCallback(
    async (input: { amount: number; provider: PaymentProvider; destination: string }) => {
      if (effectiveAccountStatus !== 'ACTIVE') {
        return {
          ok: false,
          error:
            effectiveAccountStatus === 'ON_HOLD'
              ? 'Withdrawals are frozen while your account is ON HOLD.'
              : 'Account is restricted from withdrawals.',
        };
      }
      if (!Number.isFinite(input.amount) || input.amount < 200) {
        return { ok: false, error: 'Minimum withdrawal is NPR 200.' };
      }
      if (input.amount > profile.winningBalance) {
        return { ok: false, error: 'Insufficient Winning Balance.' };
      }
      if (input.destination.trim().length < 4) {
        return { ok: false, error: 'Enter a valid eSewa/Khalti ID or Bank/Fonepay account.' };
      }

      const supabase = getSupabaseClient();
      if (supabase && authUser) {
        const { error } = await supabase.rpc('rpc_request_withdrawal', {
          p_amount: Math.round(input.amount),
          p_provider: input.provider,
          p_destination: input.destination.trim(),
        });
        if (error) {
          pushToast('error', error.message);
          return { ok: false, error: error.message };
        }
        await syncSupabaseData(authUser);
        pushToast('success', 'Withdrawal request submitted for manual admin payout approval.');
        return { ok: true };
      }

      const now = new Date().toISOString();
      const tx: WalletTransaction = {
        id: `tx_wd_${Date.now().toString(36)}`,
        userId: profile.uid,
        type: 'WITHDRAWAL',
        bucket: 'WINNING',
        amount: Math.round(input.amount),
        currency: profile.region === 'BD' ? 'BDT' : 'NPR',
        provider: input.provider,
        status: 'PENDING',
        destination: input.destination.trim(),
        description: `Manual Payout Request to ${input.provider} (${input.destination.trim()})`,
        createdAt: now,
        updatedAt: now,
      };

      setProfile((prev) => ({
        ...prev,
        winningBalance: Math.max(0, prev.winningBalance - tx.amount),
      }));
      setLedger((prev) => [tx, ...prev]);
      pushToast('success', 'Withdrawal request submitted for manual admin payout approval.');
      return { ok: true };
    },
    [authUser, effectiveAccountStatus, profile, pushToast, syncSupabaseData]
  );

  // Admin: Create / Edit Tournament
  const adminSaveTournament = useCallback(
    async (
      data: Omit<
        Tournament,
        'id' | 'filledSlots' | 'roomPublished' | 'prizesDistributed' | 'createdBy' | 'createdAt' | 'updatedAt'
      >,
      existingId?: string
    ) => {
      if (!canAccessAdmin) return;
      const now = new Date().toISOString();
      const id = existingId || `trn_${Date.now().toString(36)}`;
      const existing = tournaments.find((t) => t.id === existingId);

      const fullTournament: Tournament = {
        ...data,
        id,
        filledSlots: existing?.filledSlots ?? 0,
        roomPublished: existing?.roomPublished ?? false,
        roomSecret: existing?.roomSecret,
        prizesDistributed: existing?.prizesDistributed ?? false,
        createdBy: existing?.createdBy ?? profile.uid,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.from('tournaments').upsert({
          id: fullTournament.id,
          title: fullTournament.title,
          banner_url: fullTournament.bannerUrl,
          mode: fullTournament.mode,
          team_size: fullTournament.teamSize,
          entry_type: fullTournament.entryType,
          map: fullTournament.map,
          status: fullTournament.status,
          entry_fee: fullTournament.entryFee,
          prize_pool: fullTournament.prizePool,
          per_kill_reward: fullTournament.perKillReward,
          prize_first: fullTournament.prizeFirst,
          prize_second: fullTournament.prizeSecond,
          prize_third: fullTournament.prizeThird,
          max_slots: fullTournament.maxSlots,
          filled_slots: fullTournament.filledSlots,
          start_time: fullTournament.startTime,
          rules: fullTournament.rules,
          room_published: fullTournament.roomPublished,
          prizes_distributed: fullTournament.prizesDistributed,
          region: fullTournament.region,
          created_by: authUser.id,
          updated_at: now,
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
      } else {
        setTournaments((prev) =>
          existingId
            ? prev.map((t) => (t.id === existingId ? fullTournament : t))
            : [fullTournament, ...prev]
        );
      }

      pushToast('success', existingId ? 'Tournament updated.' : 'Tournament created & published.');
    },
    [authUser, backendRole, canAccessAdmin, profile.uid, pushToast, syncSupabaseData, tournaments]
  );

  const adminCancelTournament = useCallback(
    async (tournamentId: string) => {
      if (!canAccessAdmin) return;
      const tournament = tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return;

      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.rpc('rpc_admin_cancel_tournament', {
          p_tournament_id: tournamentId,
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
        pushToast('info', `${tournament.title} cancelled with automatic entry-fee refunds.`);
        return;
      }

      const now = new Date().toISOString();
      setTournaments((prev) =>
        prev.map((t) => (t.id === tournamentId ? { ...t, status: 'CANCELLED', updatedAt: now } : t))
      );

      const affected = registrations.filter(
        (r) => r.tournamentId === tournamentId && r.status === 'CONFIRMED'
      );
      setRegistrations((prev) =>
        prev.map((r) => (r.tournamentId === tournamentId ? { ...r, status: 'REFUNDED' } : r))
      );

      for (const reg of affected) {
        if (reg.entryFeePaid > 0) {
          if (reg.userId === profile.uid) {
            setProfile((prev) => ({
              ...prev,
              depositBalance: prev.depositBalance + reg.entryFeePaid,
            }));
          }
          setLedger((prev) => [
            {
              id: `tx_ref_${Date.now().toString(36)}`,
              userId: reg.userId,
              type: 'REFUND',
              bucket: 'DEPOSIT',
              amount: reg.entryFeePaid,
              currency: 'NPR',
              provider: 'SYSTEM',
              status: 'COMPLETED',
              referenceId: `REF-${tournamentId.slice(0, 8).toUpperCase()}`,
              description: `Auto-refund — ${tournament.title} cancelled`,
              createdAt: now,
              updatedAt: now,
            },
            ...prev,
          ]);
        }
      }

      pushToast('info', `${tournament.title} cancelled with automatic refunds.`);
    },
    [authUser, backendRole, canAccessAdmin, profile.uid, pushToast, registrations, syncSupabaseData, tournaments]
  );

  const adminDeleteTournament = useCallback(
    async (tournamentId: string) => {
      if (!canAccessAdmin) return;
      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.from('tournaments').delete().eq('id', tournamentId);
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
      } else {
        setTournaments((prev) => prev.filter((t) => t.id !== tournamentId));
      }
      pushToast('info', 'Tournament deleted.');
    },
    [authUser, backendRole, canAccessAdmin, pushToast, syncSupabaseData]
  );

  const adminPublishRoom = useCallback(
    async (tournamentId: string, roomId: string, roomPassword: string) => {
      if (!canAccessAdmin) return;
      const tournament = tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return;

      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.rpc('rpc_admin_publish_room', {
          p_tournament_id: tournamentId,
          p_room_id: roomId.trim(),
          p_room_password: roomPassword.trim(),
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
        pushToast('success', 'Room ID & Password published and broadcast to registered players.');
        return;
      }

      const revealAt = new Date(
        new Date(tournament.startTime).getTime() - ROOM_REVEAL_LEAD_MS
      ).toISOString();
      const now = new Date().toISOString();

      setTournaments((prev) =>
        prev.map((t) =>
          t.id === tournamentId
            ? {
                ...t,
                roomPublished: true,
                roomSecret: {
                  roomId: roomId.trim(),
                  roomPassword: roomPassword.trim(),
                  revealAt,
                  publishedAt: now,
                  publishedBy: profile.uid,
                },
              }
            : t
        )
      );

      setNotifications((prev) => [
        {
          id: `notif_room_${Date.now().toString(36)}`,
          userId: profile.uid,
          category: 'ROOM_PUBLISHED',
          title: `Room ID Published — ${tournament.title}`,
          body: 'Custom Room credentials are ready in My Matches (unlocks 15 min before start).',
          tournamentId,
          read: false,
          createdAt: now,
        },
        ...prev,
      ]);
      pushToast('success', 'Room ID & Password published and broadcast to registered players.');
    },
    [authUser, backendRole, canAccessAdmin, profile.uid, pushToast, syncSupabaseData, tournaments]
  );

  const adminSubmitResultsAndDistribute = useCallback(
    async (
      tournamentId: string,
      rows: Array<{ userId: string; teamName: string; teamTag: string; kills: number; placement: number }>,
      distributePrizes: boolean
    ) => {
      if (!canAccessAdmin) return;
      const tournament = tournaments.find((t) => t.id === tournamentId);
      if (!tournament) return;

      const computed = computeStandingsAndPrizes(
        rows.map((r, idx) => ({
          id: `std_${tournamentId}_${r.userId || idx}`,
          tournamentId,
          ...r,
        })),
        tournament
      );

      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.rpc('rpc_admin_distribute_results', {
          p_tournament_id: tournamentId,
          p_standings: computed,
          p_distribute: distributePrizes,
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
        pushToast(
          'success',
          distributePrizes
            ? 'Standings published & prizes credited to winners.'
            : 'Live leaderboard updated.'
        );
        return;
      }

      const now = new Date().toISOString();
      setStandingsByTournament((prev) => ({ ...prev, [tournamentId]: computed }));

      if (distributePrizes) {
        setTournaments((prev) =>
          prev.map((t) =>
            t.id === tournamentId
              ? { ...t, status: 'COMPLETED', prizesDistributed: true, updatedAt: now }
              : t
          )
        );

        for (const row of computed) {
          if (row.userId === profile.uid) {
            setProfile((prev) => ({
              ...prev,
              matchesPlayed: prev.matchesPlayed + 1,
              totalKills: prev.totalKills + row.kills,
              booyahs: prev.booyahs + (row.placement === 1 ? 1 : 0),
              winningBalance: prev.winningBalance + row.prizeWon,
              totalEarnings: prev.totalEarnings + row.prizeWon,
            }));
          }
          if (row.prizeWon > 0) {
            setLedger((prev) => [
              {
                id: `tx_prz_${Date.now().toString(36)}_${row.rank}`,
                userId: row.userId,
                type: 'PRIZE_CREDIT',
                bucket: 'WINNING',
                amount: row.prizeWon,
                currency: 'NPR',
                provider: 'SYSTEM',
                status: 'COMPLETED',
                referenceId: `PRZ-${tournamentId.slice(0, 8).toUpperCase()}`,
                description: `Rank #${row.rank} (${row.kills} kills) — ${tournament.title}`,
                createdAt: now,
                updatedAt: now,
              },
              ...prev,
            ]);
          }
        }
      }

      pushToast(
        'success',
        distributePrizes
          ? 'Standings published & prizes credited to winners.'
          : 'Live leaderboard updated.'
      );
    },
    [authUser, backendRole, canAccessAdmin, profile.uid, pushToast, syncSupabaseData, tournaments]
  );

  // Admin: Approve / Reject Manual Top-Ups & Withdrawals
  const adminReviewWalletTx = useCallback(
    async (txId: string, decision: 'APPROVED' | 'REJECTED', adminNote: string) => {
      if (!canAccessAdmin) return;
      const tx = ledger.find((item) => item.id === txId);
      if (!tx || tx.status !== 'PENDING') return;

      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.rpc('rpc_admin_review_wallet_tx', {
          p_tx_id: txId,
          p_decision: decision,
          p_admin_note: adminNote.trim(),
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
        pushToast('success', `Transaction ${decision.toLowerCase()}.`);
        return;
      }

      const now = new Date().toISOString();
      setLedger((prev) =>
        prev.map((item) =>
          item.id === txId
            ? {
                ...item,
                status: decision,
                adminNote: adminNote.trim() || undefined,
                updatedAt: now,
              }
            : item
        )
      );

      if (tx.type === 'DEPOSIT' && decision === 'APPROVED' && tx.userId === profile.uid) {
        setProfile((prev) => ({ ...prev, depositBalance: prev.depositBalance + tx.amount }));
      }
      if (tx.type === 'WITHDRAWAL' && decision === 'REJECTED' && tx.userId === profile.uid) {
        setProfile((prev) => ({ ...prev, winningBalance: prev.winningBalance + tx.amount }));
      }

      setNotifications((prev) => [
        {
          id: `notif_wal_${Date.now().toString(36)}`,
          userId: tx.userId,
          category: 'WALLET_UPDATE',
          title: `${tx.type === 'DEPOSIT' ? 'Top-Up' : 'Withdrawal'} ${decision}`,
          body: `${tx.provider} ${tx.currency} ${tx.amount} ${decision.toLowerCase()}. ${adminNote.trim()}`,
          read: false,
          createdAt: now,
        },
        ...prev,
      ]);

      pushToast('success', `Transaction ${decision.toLowerCase()}.`);
    },
    [authUser, backendRole, canAccessAdmin, ledger, profile.uid, pushToast, syncSupabaseData]
  );

  // Admin: Anti-Cheat Moderation
  const adminModerateUser = useCallback(
    async (input: {
      targetUserId: string;
      action: ModerationAction;
      reason: string;
      durationHours?: number;
    }) => {
      if (!canAccessAdmin) return;
      if (input.reason.trim().length < 3) {
        pushToast('error', 'A moderation reason is mandatory.');
        return;
      }

      const supabase = getSupabaseClient();
      if (supabase && authUser && backendRole !== 'PLAYER') {
        const { error } = await supabase.rpc('rpc_admin_moderate_user', {
          p_target_user_id: input.targetUserId,
          p_action: input.action,
          p_reason: input.reason.trim(),
          p_duration_hours: input.durationHours ?? 0,
        });
        if (error) {
          pushToast('error', error.message);
          return;
        }
        await syncSupabaseData(authUser);
        pushToast('info', `Moderation action (${input.action}) recorded.`);
        return;
      }

      const now = new Date();
      let nextStatus: AccountStatus = 'ACTIVE';
      let expiresAt: string | undefined = undefined;
      if (input.action === 'HOLD') nextStatus = 'ON_HOLD';
      if (input.action === 'SUSPEND') {
        nextStatus = 'SUSPENDED';
        expiresAt = new Date(
          now.getTime() + (input.durationHours ?? 24) * 3_600_000
        ).toISOString();
      }
      if (input.action === 'BAN') nextStatus = 'BANNED';

      const target =
        adminUsers.find((u) => u.uid === input.targetUserId) ||
        (profile.uid === input.targetUserId ? profile : null);
      if (!target) return;

      if (input.action === 'WARNING') {
        nextStatus = target.accountStatus;
      }

      const updatedTarget: UserProfile = {
        ...target,
        accountStatus: nextStatus,
        suspensionExpiresAt: expiresAt,
        statusReason: input.action === 'RESTORE' ? undefined : input.reason.trim(),
        updatedAt: now.toISOString(),
      };

      setAdminUsers((prev) =>
        prev.map((u) => (u.uid === input.targetUserId ? updatedTarget : u))
      );
      if (profile.uid === input.targetUserId) {
        setProfile(updatedTarget);
      }

      setModerationLogs((prev) => [
        {
          id: `mod_${Date.now().toString(36)}`,
          targetUserId: target.uid,
          targetIgn: target.ign || target.fullName,
          targetFfUid: target.ffUid,
          action: input.action,
          reason: input.reason.trim(),
          durationHours: input.durationHours ?? 0,
          actorUid: profile.uid,
          actorEmail: profile.email,
          createdAt: now.toISOString(),
        },
        ...prev,
      ]);

      pushToast('info', `${target.ign || target.fullName} status updated to ${nextStatus}.`);
    },
    [adminUsers, authUser, backendRole, canAccessAdmin, profile, pushToast, syncSupabaseData]
  );

  // Admin: Seed Nepali Free Fire Tournaments into Supabase
  const adminSeedDemoData = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !authUser || backendRole === 'PLAYER') {
      pushToast(
        'info',
        'Demo tournaments are active locally. Connect Supabase and sign in as Admin to seed Postgres.'
      );
      return;
    }

    for (const item of SEED_TOURNAMENTS) {
      const { error } = await supabase.from('tournaments').upsert({
        id: item.id,
        title: item.title,
        banner_url: item.bannerUrl,
        mode: item.mode,
        team_size: item.teamSize,
        entry_type: item.entryType,
        map: item.map,
        status: item.status,
        entry_fee: item.entryFee,
        prize_pool: item.prizePool,
        per_kill_reward: item.perKillReward,
        prize_first: item.prizeFirst,
        prize_second: item.prizeSecond,
        prize_third: item.prizeThird,
        max_slots: item.maxSlots,
        filled_slots: item.filledSlots,
        start_time: item.startTime,
        rules: item.rules,
        room_published: item.roomPublished,
        prizes_distributed: item.prizesDistributed,
        region: item.region,
        created_by: authUser.id,
      });
      if (error) {
        pushToast('error', error.message);
        return;
      }
      if (item.roomSecret) {
        await supabase.from('tournament_room_secrets').upsert({
          tournament_id: item.id,
          room_id: item.roomSecret.roomId,
          room_password: item.roomSecret.roomPassword,
          reveal_at: item.roomSecret.revealAt,
          published_by: authUser.id,
        });
      }
    }

    await syncSupabaseData(authUser);
    pushToast('success', 'Seeded Nepali Free Fire tournaments to Supabase PostgreSQL.');
  }, [authUser, backendRole, pushToast, syncSupabaseData]);

  const value: ArenaContextValue = {
    authUser,
    authReady,
    isLiveBackend,
    demoAdminEnabled,
    setDemoAdminEnabled,
    effectiveRole,
    canAccessAdmin,
    profile,
    effectiveAccountStatus,
    rosters,
    soloRoster,
    tournaments,
    registrations,
    standingsByTournament,
    chatByTournament,
    ledger,
    notifications,
    unreadNotifications,
    adminUsers,
    moderationLogs,
    toasts,
    dismissToast,
    pushToast,
    loginWithGoogle,
    loginWithApple,
    loginWithEmail,
    signupWithEmail,
    logout,
    setLanguage,
    setRegion,
    saveGamerProfile,
    enableWebPush,
    saveRoster,
    removeRoster,
    joinTournament,
    sendLobbyMessage,
    markNotificationRead,
    markAllNotificationsRead,
    submitDeposit,
    requestWithdrawal,
    adminSaveTournament,
    adminCancelTournament,
    adminDeleteTournament,
    adminPublishRoom,
    adminSubmitResultsAndDistribute,
    adminReviewWalletTx,
    adminModerateUser,
    adminSeedDemoData,
  };

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
}

export function useArena() {
  const ctx = useContext(ArenaContext);
  if (!ctx) throw new Error('useArena must be used within ArenaProvider');
  return ctx;
}
