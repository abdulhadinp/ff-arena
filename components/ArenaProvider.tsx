'use client';

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  BOOTSTRAPPED_ADMIN_EMAIL,
  handleFirestoreError,
  OperationType,
  requestWebPushOptIn,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  registerWithEmail,
  signOutUser,
  testFirestoreConnection,
} from '@/lib/firebase';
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
  TeamSize,
  Tournament,
  TournamentRegistration,
  TournamentRoomSecret,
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
  authUser: User | null;
  authReady: boolean;
  isLiveFirebase: boolean;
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

  // Wallet
  submitDeposit: (input: {
    amount: number;
    provider: PaymentProvider;
    mode: 'GATEWAY' | 'MANUAL_QR';
    referenceId?: string;
  }) => Promise<{ ok: boolean; message: string; fallbackToManualQr?: boolean; checkoutUrl?: string }>;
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
  adminSeedFirestoreDemo: () => Promise<void>;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

export function ArenaProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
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
  const [firebaseRole, setFirebaseRole] = useState<UserRole>('PLAYER');

  const isLiveFirebase = Boolean(authUser);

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

  // Boot connection test + Firebase Auth listener
  useEffect(() => {
    testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setFirebaseRole('PLAYER');
        setProfile(DEMO_USER_PROFILE);
        setRosters(SEED_ROSTERS);
        setRegistrations(SEED_REGISTRATIONS);
        setLedger(SEED_LEDGER);
        setNotifications(SEED_NOTIFICATIONS);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        if (!snap.exists()) {
          const newProfilePayload = {
            uid: user.uid,
            fullName: user.displayName?.slice(0, 80) || 'FF Arena Player',
            email: user.email || 'player@ffarena.np',
            phone: '',
            ffUid: '',
            ign: '',
            avatarUrl: user.photoURL || '/images/avatar-pro.jpg',
            profileComplete: false,
            accountStatus: 'ACTIVE',
            role: 'PLAYER',
            depositBalance: 0,
            winningBalance: 0,
            matchesPlayed: 0,
            totalKills: 0,
            booyahs: 0,
            totalEarnings: 0,
            region: 'NP',
            language: 'en',
            fcmEnabled: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (user.emailVerified) {
            await setDoc(userRef, newProfilePayload);
          }
        }

        // Determine RBAC role from bootstrapped email or /admins/{uid}
        if (user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified) {
          setFirebaseRole('SUPER_ADMIN');
        } else if (user.emailVerified) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', user.uid));
            if (adminSnap.exists()) {
              setFirebaseRole((adminSnap.data().role as UserRole) || 'MODERATOR');
            } else {
              setFirebaseRole('PLAYER');
            }
          } catch {
            setFirebaseRole('PLAYER');
          }
        }
      } catch (err) {
        console.error('Auth profile bootstrap warning:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // Real-time Firestore subscriptions when authenticated
  useEffect(() => {
    if (!authReady || !authUser) return;

    const unsubs: Array<() => void> = [];

    // 1. User Profile real-time listener (enforces live ACTIVE / ON_HOLD / SUSPENDED / BANNED checks)
    const userPath = `users/${authUser.uid}`;
    unsubs.push(
      onSnapshot(
        doc(db, 'users', authUser.uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setProfile({
              uid: d.uid,
              fullName: d.fullName,
              email: d.email,
              phone: d.phone || '',
              ffUid: d.ffUid || '',
              ign: d.ign || '',
              avatarUrl: d.avatarUrl || '/images/avatar-pro.jpg',
              profileComplete: Boolean(d.profileComplete),
              accountStatus: d.accountStatus || 'ACTIVE',
              statusReason: d.statusReason,
              suspensionExpiresAt: d.suspensionExpiresAt,
              role: d.role || 'PLAYER',
              depositBalance: Number(d.depositBalance || 0),
              winningBalance: Number(d.winningBalance || 0),
              matchesPlayed: Number(d.matchesPlayed || 0),
              totalKills: Number(d.totalKills || 0),
              booyahs: Number(d.booyahs || 0),
              totalEarnings: Number(d.totalEarnings || 0),
              region: d.region || 'NP',
              language: d.language || 'en',
              fcmEnabled: Boolean(d.fcmEnabled),
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            });
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, userPath);
        }
      )
    );

    // 2. Saved Rosters real-time listener
    const rostersPath = `users/${authUser.uid}/rosters`;
    unsubs.push(
      onSnapshot(
        collection(db, 'users', authUser.uid, 'rosters'),
        (snap) => {
          const items: RosterPreset[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: data.ownerId,
              type: data.type,
              teamName: data.teamName,
              teamTag: data.teamTag,
              members: data.members || [],
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setRosters(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, rostersPath);
        }
      )
    );

    // 3. Real-time Notifications listener
    const notifPath = `users/${authUser.uid}/notifications`;
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', authUser.uid, 'notifications'), orderBy('createdAt', 'desc')),
        (snap) => {
          const items: NotificationItem[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: data.userId,
              category: data.category,
              title: data.title,
              body: data.body,
              read: Boolean(data.read),
              tournamentId: data.tournamentId,
              createdAt: tsToIso(data.createdAt),
            };
          });
          setNotifications(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, notifPath);
        }
      )
    );

    // 4. Tournaments real-time catalog (merges Firestore tournaments if any exist, otherwise preserves demo seed)
    unsubs.push(
      onSnapshot(
        collection(db, 'tournaments'),
        (snap) => {
          if (!snap.empty) {
            const liveList: Tournament[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                title: data.title,
                mode: data.mode,
                teamSize: data.teamSize,
                entryType: data.entryType,
                map: data.map,
                status: data.status,
                region: data.region || 'NP',
                entryFee: Number(data.entryFee || 0),
                prizePool: Number(data.prizePool || 0),
                perKillReward: Number(data.perKillReward || 0),
                prizeFirst: Number(data.prizeFirst || 0),
                prizeSecond: Number(data.prizeSecond || 0),
                prizeThird: Number(data.prizeThird || 0),
                maxSlots: Number(data.maxSlots || 12),
                filledSlots: Number(data.filledSlots || 0),
                startTime: tsToIso(data.startTime),
                bannerUrl: data.bannerUrl || '/images/hero-bermuda.jpg',
                rules: Array.isArray(data.rules) ? data.rules : [],
                roomPublished: Boolean(data.roomPublished),
                prizesDistributed: Boolean(data.prizesDistributed),
                createdBy: data.createdBy || '',
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            });
            setTournaments(liveList);
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'tournaments');
        }
      )
    );

    // 5. Wallet Ledger listener (strictly scoped by userId unless admin)
    const ledgerQuery =
      firebaseRole !== 'PLAYER'
        ? query(collection(db, 'walletLedger'), orderBy('createdAt', 'desc'))
        : query(
            collection(db, 'walletLedger'),
            where('userId', '==', authUser.uid),
            orderBy('createdAt', 'desc')
          );

    unsubs.push(
      onSnapshot(
        ledgerQuery,
        (snap) => {
          const items: WalletTransaction[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: data.userId,
              type: data.type,
              bucket: data.bucket,
              amount: Number(data.amount || 0),
              currency: data.currency || 'NPR',
              provider: data.provider || 'SYSTEM',
              referenceId: data.referenceId,
              destination: data.destination,
              status: data.status,
              description: data.description,
              adminNote: data.adminNote,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setLedger(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'walletLedger');
        }
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, authUser, firebaseRole]);

  // Admin-only listeners when real admin is signed in
  useEffect(() => {
    if (!authReady || !authUser || firebaseRole === 'PLAYER') return;

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        if (!snap.empty) {
          setAdminUsers(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                uid: d.id,
                fullName: data.fullName,
                email: data.email,
                phone: data.phone || '',
                ffUid: data.ffUid || '',
                ign: data.ign || '',
                avatarUrl: data.avatarUrl || '/images/avatar-pro.jpg',
                profileComplete: Boolean(data.profileComplete),
                accountStatus: data.accountStatus || 'ACTIVE',
                statusReason: data.statusReason,
                suspensionExpiresAt: data.suspensionExpiresAt,
                role: data.role || 'PLAYER',
                depositBalance: Number(data.depositBalance || 0),
                winningBalance: Number(data.winningBalance || 0),
                matchesPlayed: Number(data.matchesPlayed || 0),
                totalKills: Number(data.totalKills || 0),
                booyahs: Number(data.booyahs || 0),
                totalEarnings: Number(data.totalEarnings || 0),
                region: data.region || 'NP',
                language: data.language || 'en',
                fcmEnabled: Boolean(data.fcmEnabled),
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
          );
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'moderationLogs'), orderBy('createdAt', 'desc')),
      (snap) => {
        if (!snap.empty) {
          setModerationLogs(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                targetUserId: data.targetUserId,
                targetIgn: data.targetIgn || '',
                targetFfUid: data.targetFfUid || '',
                action: data.action,
                reason: data.reason,
                durationHours: Number(data.durationHours || 0),
                actorUid: data.actorUid,
                actorEmail: data.actorEmail,
                createdAt: tsToIso(data.createdAt),
              };
            })
          );
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'moderationLogs');
      }
    );

    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, [authReady, authUser, firebaseRole]);

  const effectiveRole: UserRole = useMemo(() => {
    if (firebaseRole !== 'PLAYER') return firebaseRole;
    if (demoAdminEnabled) return 'SUPER_ADMIN';
    return 'PLAYER';
  }, [firebaseRole, demoAdminEnabled]);

  const canAccessAdmin = effectiveRole !== 'PLAYER';

  const effectiveAccountStatus = useMemo(
    () => checkEffectiveAccountStatus(profile),
    [profile]
  );

  // Auto-populated Solo Profile roster synced from user's primary FF UID & IGN
  const soloRoster: RosterPreset = useMemo(
    () => ({
      id: `solo_${profile.uid}`,
      ownerId: profile.uid,
      type: 'SOLO',
      teamName: profile.ign || profile.fullName || 'Solo Striker',
      teamTag: (profile.ign || 'SOLO').slice(0, 4).toUpperCase(),
      members: [
        {
          ign: profile.ign || 'Complete Profile',
          ffUid: profile.ffUid || '',
          role: 'IGL',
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

  // Auth methods
  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithGoogle();
      pushToast('success', 'Signed in with Google. Syncing live FF Arena profile.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      pushToast('error', message);
      throw err;
    }
  }, [pushToast]);

  const loginWithApple = useCallback(async () => {
    try {
      await signInWithApple();
      pushToast('success', 'Signed in with Apple.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Apple sign-in unavailable.';
      const friendly = raw.includes('operation-not-allowed')
        ? 'Apple Sign-In requires enabling the Apple provider in Firebase Console → Authentication → Sign-in method.'
        : raw;
      pushToast('error', friendly);
      throw err;
    }
  }, [pushToast]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmail(email, password);
        pushToast('success', 'Signed in with Email & Password.');
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Sign-in failed.';
        const friendly = raw.includes('operation-not-allowed')
          ? 'Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.'
          : raw;
        pushToast('error', friendly);
        throw err;
      }
    },
    [pushToast]
  );

  const signupWithEmail = useCallback(
    async (email: string, password: string, fullName: string) => {
      try {
        const cred = await registerWithEmail(email, password);
        setProfile((prev) => ({
          ...prev,
          uid: cred.user.uid,
          email,
          fullName: fullName.trim() || prev.fullName,
        }));
        pushToast(
          'info',
          'Account created! Please verify your email link to unlock protected Firestore writes.'
        );
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Registration failed.';
        const friendly = raw.includes('operation-not-allowed')
          ? 'Enable Email/Password sign-in in Firebase Console → Authentication → Sign-in method.'
          : raw;
        pushToast('error', friendly);
        throw err;
      }
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    await signOutUser();
    setDemoAdminEnabled(false);
    pushToast('info', 'Signed out. Switched to preview lobby.');
  }, [pushToast]);

  // Language & Region preferences
  const setLanguage = useCallback(
    async (language: LanguageCode) => {
      setProfile((prev) => ({ ...prev, language }));
      if (authUser && authUser.emailVerified) {
        try {
          await updateDoc(doc(db, 'users', authUser.uid), {
            language,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking preference sync
        }
      }
    },
    [authUser]
  );

  const setRegion = useCallback(
    async (region: RegionCode) => {
      setProfile((prev) => ({ ...prev, region }));
      if (authUser && authUser.emailVerified) {
        try {
          await updateDoc(doc(db, 'users', authUser.uid), {
            region,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking preference sync
        }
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
      const check = validateGamerProfileInput({
        ...input,
        region: profile.region,
      });
      if (!check.valid) {
        return { ok: false, errors: check.errors };
      }

      const normalizedPhone = normalizePhoneForRegion(input.phone, profile.region);
      const updated: UserProfile = {
        ...profile,
        fullName: input.fullName.trim(),
        phone: normalizedPhone,
        ffUid: input.ffUid.trim(),
        ign: input.ign.trim(),
        avatarUrl: input.avatarUrl || '/images/avatar-pro.jpg',
        profileComplete: true,
        updatedAt: new Date().toISOString(),
      };

      if (authUser && authUser.emailVerified) {
        const path = `users/${authUser.uid}`;
        try {
          await updateDoc(doc(db, 'users', authUser.uid), {
            fullName: updated.fullName,
            phone: updated.phone,
            ffUid: updated.ffUid,
            ign: updated.ign,
            avatarUrl: updated.avatarUrl,
            profileComplete: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        setProfile(updated);
        setAdminUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      }

      pushToast('success', 'Gamer Profile verified and saved.');
      return { ok: true };
    },
    [authUser, profile, pushToast]
  );

  const enableWebPush = useCallback(async () => {
    const res = await requestWebPushOptIn();
    if (res.granted) {
      setProfile((prev) => ({ ...prev, fcmEnabled: true }));
      if (authUser && authUser.emailVerified) {
        await updateDoc(doc(db, 'users', authUser.uid), {
          fcmEnabled: true,
          updatedAt: serverTimestamp(),
        }).catch(() => null);
      }
      pushToast('success', res.message);
    } else {
      pushToast('info', res.message);
    }
  }, [authUser, pushToast]);

  // Roster CRUD
  const saveRoster = useCallback(
    async (input: {
      id?: string;
      type: 'DUO' | 'SQUAD';
      teamName: string;
      teamTag: string;
      members: RosterMember[];
    }) => {
      if (effectiveAccountStatus !== 'ACTIVE') {
        return { ok: false, error: 'Restricted accounts cannot create or edit rosters.' };
      }
      const cleanName = input.teamName.trim();
      const cleanTag = input.teamTag.trim().toUpperCase();
      if (cleanName.length < 2 || cleanName.length > 48) {
        return { ok: false, error: 'Team Name must be 2 to 48 characters.' };
      }
      if (cleanTag.length < 2 || cleanTag.length > 8) {
        return { ok: false, error: 'Team Tag must be 2 to 8 characters.' };
      }
      const minMembers = input.type === 'DUO' ? 2 : 4;
      const validMembers = input.members.filter(
        (m) => m.ign.trim().length >= 2 && /^\d{6,15}$/.test(m.ffUid.trim())
      );
      if (validMembers.length < minMembers) {
        return {
          ok: false,
          error: `${input.type} preset requires at least ${minMembers} players with valid numeric FF UIDs (6–15 digits).`,
        };
      }

      const rosterId = input.id || `roster_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const preset: RosterPreset = {
        id: rosterId,
        ownerId: profile.uid,
        type: input.type,
        teamName: cleanName,
        teamTag: cleanTag,
        members: validMembers.slice(0, 5),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (authUser && authUser.emailVerified) {
        const path = `users/${authUser.uid}/rosters/${rosterId}`;
        try {
          const ref = doc(db, 'users', authUser.uid, 'rosters', rosterId);
          if (input.id) {
            await updateDoc(ref, {
              type: preset.type,
              teamName: preset.teamName,
              teamTag: preset.teamTag,
              members: preset.members,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...preset,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      } else {
        setRosters((prev) => {
          const exists = prev.some((r) => r.id === rosterId);
          return exists ? prev.map((r) => (r.id === rosterId ? preset : r)) : [preset, ...prev];
        });
      }

      pushToast('success', `${preset.teamName} [${preset.teamTag}] roster saved.`);
      return { ok: true };
    },
    [authUser, effectiveAccountStatus, profile.uid, pushToast]
  );

  const removeRoster = useCallback(
    async (rosterId: string) => {
      if (authUser && authUser.emailVerified) {
        const path = `users/${authUser.uid}/rosters/${rosterId}`;
        try {
          await deleteDoc(doc(db, 'users', authUser.uid, 'rosters', rosterId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        setRosters((prev) => prev.filter((r) => r.id !== rosterId));
      }
      pushToast('info', 'Roster preset removed.');
    },
    [authUser, pushToast]
  );

  // Tournament registration (atomic deduction + slot reservation)
  const joinTournament = useCallback(
    async (tournamentId: string, roster: RosterPreset) => {
      const tournament = tournaments.find((item) => item.id === tournamentId);
      if (!tournament) return { ok: false, error: 'Tournament not found.' };

      const alreadyRegistered = registrations.some(
        (r) => r.tournamentId === tournamentId && r.userId === profile.uid && r.status === 'CONFIRMED'
      );

      const eligibility = canJoinTournament({
        profile,
        tournament,
        roster,
        alreadyRegistered,
      });

      if (!eligibility.allowed) {
        return { ok: false, error: eligibility.reason };
      }

      const nowIso = new Date().toISOString();
      const txId = `tx_ent_${Date.now()}`;
      const reg: TournamentRegistration = {
        id: profile.uid,
        tournamentId,
        userId: profile.uid,
        teamName: roster.teamName,
        teamTag: roster.teamTag,
        teamSize: tournament.teamSize,
        members: roster.members,
        entryFeePaid: tournament.entryFee,
        status: 'CONFIRMED',
        createdAt: nowIso,
      };

      if (authUser && authUser.emailVerified) {
        try {
          await runTransaction(db, async (tx) => {
            const trnRef = doc(db, 'tournaments', tournamentId);
            const usrRef = doc(db, 'users', authUser.uid);
            const regRef = doc(db, 'tournaments', tournamentId, 'registrations', authUser.uid);

            const [trnSnap, usrSnap, existingReg] = await Promise.all([
              tx.get(trnRef),
              tx.get(usrRef),
              tx.get(regRef),
            ]);

            if (!trnSnap.exists() || !usrSnap.exists()) {
              throw new Error('Tournament or player profile not found in database.');
            }
            if (existingReg.exists()) {
              throw new Error('Already registered for this tournament.');
            }

            const trnData = trnSnap.data();
            const usrData = usrSnap.data();
            if (usrData.accountStatus !== 'ACTIVE') {
              throw new Error('Only ACTIVE accounts can register.');
            }
            if (trnData.filledSlots >= trnData.maxSlots) {
              throw new Error('Tournament lobby is already full.');
            }
            if (trnData.entryFee > 0 && usrData.depositBalance < trnData.entryFee) {
              throw new Error('Insufficient Deposit Balance.');
            }

            tx.set(regRef, {
              ...reg,
              createdAt: serverTimestamp(),
            });
            tx.update(trnRef, {
              filledSlots: trnData.filledSlots + 1,
              updatedAt: serverTimestamp(),
            });
            if (trnData.entryFee > 0) {
              tx.update(usrRef, {
                depositBalance: usrData.depositBalance - trnData.entryFee,
                updatedAt: serverTimestamp(),
              });
              tx.set(doc(db, 'walletLedger', txId), {
                id: txId,
                userId: authUser.uid,
                type: 'ENTRY_FEE',
                bucket: 'DEPOSIT',
                amount: trnData.entryFee,
                currency: profile.region === 'NP' ? 'NPR' : 'BDT',
                provider: 'SYSTEM',
                referenceId: `ENT-${tournamentId.slice(0, 12).toUpperCase()}`,
                status: 'COMPLETED',
                description: `Entry fee — ${trnData.title}`,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournamentId}/registrations`);
        }
      }

      // Update local state immediately for snappy UX & demo preview persistence
      setTournaments((prev) =>
        prev.map((item) =>
          item.id === tournamentId
            ? { ...item, filledSlots: Math.min(item.maxSlots, item.filledSlots + 1) }
            : item
        )
      );
      setRegistrations((prev) => [reg, ...prev]);

      if (tournament.entryFee > 0) {
        setProfile((prev) => ({
          ...prev,
          depositBalance: Math.max(0, prev.depositBalance - tournament.entryFee),
        }));
        const entryTx: WalletTransaction = {
          id: txId,
          userId: profile.uid,
          type: 'ENTRY_FEE',
          bucket: 'DEPOSIT',
          amount: tournament.entryFee,
          currency: profile.region === 'NP' ? 'NPR' : 'BDT',
          provider: 'SYSTEM',
          referenceId: `ENT-${tournamentId.slice(0, 12).toUpperCase()}`,
          status: 'COMPLETED',
          description: `Entry fee — ${tournament.title}`,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLedger((prev) => [entryTx, ...prev]);
      }

      setNotifications((prev) => [
        {
          id: `notif_${Date.now()}`,
          userId: profile.uid,
          category: 'MATCH_REMINDER',
          title: `Slot Confirmed: ${tournament.title}`,
          body: `Registered as ${roster.teamName} [${roster.teamTag}]. Room ID & Password unlock 15 minutes before match start.`,
          read: false,
          tournamentId,
          createdAt: nowIso,
        },
        ...prev,
      ]);

      pushToast('success', `Slot confirmed for ${tournament.title}!`);
      return { ok: true };
    },
    [authUser, profile, pushToast, registrations, tournaments]
  );

  // Lobby Chat
  const sendLobbyMessage = useCallback(
    async (tournamentId: string, text: string, asAdmin = false) => {
      const clean = text.trim();
      if (!clean || clean.length > 400) return;

      if (!asAdmin && effectiveAccountStatus !== 'ACTIVE') {
        pushToast('error', 'Restricted accounts cannot send lobby messages.');
        return;
      }

      const msgId = `msg_${Date.now()}`;
      const myReg = registrations.find(
        (r) => r.tournamentId === tournamentId && r.userId === profile.uid
      );
      const message: LobbyChatMessage = {
        id: msgId,
        tournamentId,
        senderUid: profile.uid,
        senderIgn: asAdmin ? 'HOST_ADMIN' : profile.ign || profile.fullName,
        teamTag: asAdmin ? 'STAFF' : myReg?.teamTag || 'PLYR',
        text: clean,
        isAdminAnnouncement: asAdmin,
        createdAt: new Date().toISOString(),
      };

      if (authUser && authUser.emailVerified) {
        const path = `tournaments/${tournamentId}/chat/${msgId}`;
        try {
          await setDoc(doc(db, 'tournaments', tournamentId, 'chat', msgId), {
            ...message,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }

      setChatByTournament((prev) => ({
        ...prev,
        [tournamentId]: [...(prev[tournamentId] || []), message],
      }));
    },
    [authUser, effectiveAccountStatus, profile, pushToast, registrations]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      );
      if (authUser && authUser.emailVerified) {
        await updateDoc(doc(db, 'users', authUser.uid, 'notifications', notificationId), {
          read: true,
        }).catch(() => null);
      }
    },
    [authUser]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (authUser && authUser.emailVerified) {
      const batch = writeBatch(db);
      notifications
        .filter((n) => !n.read)
        .forEach((n) => {
          batch.update(doc(db, 'users', authUser.uid, 'notifications', n.id), { read: true });
        });
      await batch.commit().catch(() => null);
    }
  }, [authUser, notifications]);

  // Wallet Deposit (calls modular server-side API route handlers)
  const submitDeposit = useCallback(
    async (input: {
      amount: number;
      provider: PaymentProvider;
      mode: 'GATEWAY' | 'MANUAL_QR';
      referenceId?: string;
    }) => {
      if (effectiveAccountStatus === 'BANNED' || effectiveAccountStatus === 'SUSPENDED') {
        return { ok: false, message: 'Suspended or banned accounts cannot make deposits.' };
      }

      const routeMap: Record<string, string> = {
        ESEWA: '/api/payments/esewa',
        KHALTI: '/api/payments/khalti',
        FONEPAY: '/api/payments/fonepay',
        BKASH: '/api/payments/esewa',
        NAGAD: '/api/payments/khalti',
      };
      const endpoint = routeMap[input.provider] || '/api/payments/esewa';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: input.amount,
          userId: profile.uid,
          region: profile.region,
          customerName: profile.fullName,
          customerEmail: profile.email,
          mode: input.mode,
          referenceId: input.referenceId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.error || 'Deposit initiation failed.' };
      }

      if (data.mode === 'MANUAL_QR_FALLBACK') {
        return {
          ok: true,
          fallbackToManualQr: true,
          message: data.message,
        };
      }

      const txId = `tx_dep_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const txRecord: WalletTransaction = {
        id: txId,
        userId: profile.uid,
        type: 'DEPOSIT',
        bucket: 'DEPOSIT',
        amount: input.amount,
        currency: profile.region === 'NP' ? 'NPR' : 'BDT',
        provider: input.provider,
        referenceId: data.referenceId || data.transactionUuid,
        status: 'PENDING',
        description:
          input.mode === 'MANUAL_QR'
            ? `Manual QR Deposit (${input.provider} Ref: ${data.referenceId})`
            : `${input.provider} Gateway Checkout`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (authUser && authUser.emailVerified) {
        try {
          await setDoc(doc(db, 'walletLedger', txId), {
            ...txRecord,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `walletLedger/${txId}`);
        }
      } else {
        setLedger((prev) => [txRecord, ...prev]);
      }

      pushToast('success', data.message || 'Deposit submitted for verification.');
      return {
        ok: true,
        message: data.message || 'Deposit request logged.',
        checkoutUrl: data.paymentUrl || data.redirectUrl || data.checkoutUrl,
      };
    },
    [authUser, effectiveAccountStatus, profile, pushToast]
  );

  // Wallet Withdrawal
  const requestWithdrawal = useCallback(
    async (input: { amount: number; provider: PaymentProvider; destination: string }) => {
      if (effectiveAccountStatus !== 'ACTIVE') {
        return {
          ok: false,
          error: `Withdrawals are frozen while account status is ${effectiveAccountStatus.replace('_', ' ')}.`,
        };
      }
      if (input.amount < 200) {
        return { ok: false, error: 'Minimum withdrawal amount is रू 200.' };
      }
      if (input.amount > profile.winningBalance) {
        return { ok: false, error: 'Withdrawal amount exceeds your Winning Balance.' };
      }
      if (input.destination.trim().length < 5) {
        return { ok: false, error: 'Provide a valid eSewa ID, Khalti ID, or Bank/Fonepay detail.' };
      }

      const txId = `tx_wd_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const txRecord: WalletTransaction = {
        id: txId,
        userId: profile.uid,
        type: 'WITHDRAWAL',
        bucket: 'WINNING',
        amount: input.amount,
        currency: profile.region === 'NP' ? 'NPR' : 'BDT',
        provider: input.provider,
        destination: input.destination.trim(),
        referenceId: `WD-${Date.now().toString().slice(-6)}`,
        status: 'PENDING',
        description: `Winning Balance Withdrawal to ${input.provider}`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (authUser && authUser.emailVerified) {
        try {
          await runTransaction(db, async (tx) => {
            const usrRef = doc(db, 'users', authUser.uid);
            const usrSnap = await tx.get(usrRef);
            if (!usrSnap.exists()) throw new Error('Profile missing.');
            const curWin = Number(usrSnap.data().winningBalance || 0);
            if (curWin < input.amount) throw new Error('Insufficient Winning Balance.');
            tx.update(usrRef, {
              winningBalance: curWin - input.amount,
              updatedAt: serverTimestamp(),
            });
            tx.set(doc(db, 'walletLedger', txId), {
              ...txRecord,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `walletLedger/${txId}`);
        }
      } else {
        setProfile((prev) => ({
          ...prev,
          winningBalance: Math.max(0, prev.winningBalance - input.amount),
        }));
        setLedger((prev) => [txRecord, ...prev]);
      }

      pushToast('success', 'Withdrawal request submitted. Pending admin payout.');
      return { ok: true };
    },
    [authUser, effectiveAccountStatus, profile, pushToast]
  );

  // =========================================================================
  // ADMIN ACTIONS (RBAC PROTECTED)
  // =========================================================================
  const adminSaveTournament = useCallback(
    async (
      data: Omit<
        Tournament,
        'id' | 'filledSlots' | 'roomPublished' | 'prizesDistributed' | 'createdBy' | 'createdAt' | 'updatedAt'
      >,
      existingId?: string
    ) => {
      if (!canAccessAdmin) return;
      const nowIso = new Date().toISOString();
      const id = existingId || `trn_${Date.now()}`;
      const existingTrn = tournaments.find((item) => item.id === id);

      const fullTournament: Tournament = {
        ...data,
        id,
        filledSlots: existingTrn?.filledSlots ?? 0,
        roomPublished: existingTrn?.roomPublished ?? false,
        prizesDistributed: existingTrn?.prizesDistributed ?? false,
        createdBy: existingTrn?.createdBy ?? profile.uid,
        createdAt: existingTrn?.createdAt ?? nowIso,
        updatedAt: nowIso,
        roomSecret: existingTrn?.roomSecret,
      };

      if (authUser && firebaseRole !== 'PLAYER') {
        try {
          const ref = doc(db, 'tournaments', id);
          const { roomSecret: _unusedSecret, ...publicTournament } = fullTournament;
          void _unusedSecret;
          const payload = {
            ...publicTournament,
            startTime: Timestamp.fromDate(new Date(fullTournament.startTime)),
            createdAt: existingTrn ? Timestamp.fromDate(new Date(existingTrn.createdAt)) : serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, payload, { merge: Boolean(existingId) });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `tournaments/${id}`);
        }
      }

      setTournaments((prev) => {
        const exists = prev.some((item) => item.id === id);
        return exists
          ? prev.map((item) => (item.id === id ? fullTournament : item))
          : [fullTournament, ...prev];
      });
      pushToast('success', existingId ? 'Tournament updated.' : 'Tournament created and published.');
    },
    [authUser, canAccessAdmin, firebaseRole, profile.uid, pushToast, tournaments]
  );

  const adminCancelTournament = useCallback(
    async (tournamentId: string) => {
      if (!canAccessAdmin) return;
      const trn = tournaments.find((item) => item.id === tournamentId);
      if (!trn || trn.status === 'CANCELLED') return;

      const nowIso = new Date().toISOString();
      setTournaments((prev) =>
        prev.map((item) => (item.id === tournamentId ? { ...item, status: 'CANCELLED', updatedAt: nowIso } : item))
      );

      // Auto-refund registered user entry fees
      const affectedRegs = registrations.filter(
        (r) => r.tournamentId === tournamentId && r.status === 'CONFIRMED' && r.entryFeePaid > 0
      );
      if (affectedRegs.length > 0) {
        setRegistrations((prev) =>
          prev.map((r) => (r.tournamentId === tournamentId ? { ...r, status: 'REFUNDED' } : r))
        );
        affectedRegs.forEach((reg) => {
          if (reg.userId === profile.uid) {
            setProfile((prev) => ({
              ...prev,
              depositBalance: prev.depositBalance + reg.entryFeePaid,
            }));
          }
          setLedger((prev) => [
            {
              id: `tx_ref_${Date.now()}_${reg.userId.slice(0, 4)}`,
              userId: reg.userId,
              type: 'REFUND',
              bucket: 'DEPOSIT',
              amount: reg.entryFeePaid,
              currency: 'NPR',
              provider: 'SYSTEM',
              referenceId: `REF-${tournamentId.slice(0, 10).toUpperCase()}`,
              status: 'COMPLETED',
              description: `Auto-refund — Cancelled: ${trn.title}`,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            ...prev,
          ]);
        });
      }

      if (authUser && firebaseRole !== 'PLAYER') {
        await updateDoc(doc(db, 'tournaments', tournamentId), {
          status: 'CANCELLED',
          updatedAt: serverTimestamp(),
        }).catch(() => null);
      }

      pushToast(
        'info',
        `Tournament cancelled. ${affectedRegs.length} paid registration(s) auto-refunded.`
      );
    },
    [authUser, canAccessAdmin, firebaseRole, profile.uid, pushToast, registrations, tournaments]
  );

  const adminDeleteTournament = useCallback(
    async (tournamentId: string) => {
      if (!canAccessAdmin) return;
      if (authUser && firebaseRole !== 'PLAYER') {
        await deleteDoc(doc(db, 'tournaments', tournamentId)).catch(() => null);
      }
      setTournaments((prev) => prev.filter((item) => item.id !== tournamentId));
      pushToast('info', 'Tournament deleted.');
    },
    [authUser, canAccessAdmin, firebaseRole, pushToast]
  );

  const adminPublishRoom = useCallback(
    async (tournamentId: string, roomId: string, roomPassword: string) => {
      if (!canAccessAdmin) return;
      const trn = tournaments.find((item) => item.id === tournamentId);
      if (!trn) return;

      const revealAtIso = new Date(Date.parse(trn.startTime) - ROOM_REVEAL_LEAD_MS).toISOString();
      const nowIso = new Date().toISOString();
      const secret: TournamentRoomSecret = {
        roomId: roomId.trim(),
        roomPassword: roomPassword.trim(),
        revealAt: revealAtIso,
        publishedAt: nowIso,
        publishedBy: profile.uid,
      };

      if (authUser && firebaseRole !== 'PLAYER') {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'tournaments', tournamentId, 'secrets', 'room'), {
            ...secret,
            revealAt: Timestamp.fromDate(new Date(revealAtIso)),
            publishedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'tournaments', tournamentId), {
            roomPublished: true,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournamentId}/secrets/room`);
        }
      }

      setTournaments((prev) =>
        prev.map((item) =>
          item.id === tournamentId
            ? { ...item, roomPublished: true, roomSecret: secret, updatedAt: nowIso }
            : item
        )
      );

      setNotifications((prev) => [
        {
          id: `notif_room_${Date.now()}`,
          userId: profile.uid,
          category: 'ROOM_PUBLISHED',
          title: `Room ID Published: ${trn.title}`,
          body: 'Custom room credentials have been broadcast. Eligible registered players can unlock them 15 minutes before match start.',
          read: false,
          tournamentId,
          createdAt: nowIso,
        },
        ...prev,
      ]);

      pushToast('success', `Room ID ${secret.roomId} broadcast to registered participants.`);
    },
    [authUser, canAccessAdmin, firebaseRole, profile.uid, pushToast, tournaments]
  );

  const adminSubmitResultsAndDistribute = useCallback(
    async (
      tournamentId: string,
      rows: Array<{ userId: string; teamName: string; teamTag: string; kills: number; placement: number }>,
      distributePrizes: boolean
    ) => {
      if (!canAccessAdmin) return;
      const trn = tournaments.find((item) => item.id === tournamentId);
      if (!trn) return;

      const nowIso = new Date().toISOString();
      const computed = computeStandingsAndPrizes(
        rows.map((r) => ({
          id: r.userId,
          tournamentId,
          ...r,
        })),
        trn,
        nowIso
      );

      setStandingsByTournament((prev) => ({
        ...prev,
        [tournamentId]: computed,
      }));

      if (distributePrizes && !trn.prizesDistributed) {
        setTournaments((prev) =>
          prev.map((item) =>
            item.id === tournamentId
              ? { ...item, status: 'COMPLETED', prizesDistributed: true, updatedAt: nowIso }
              : item
          )
        );

        computed.forEach((standing) => {
          if (standing.prizeWon > 0) {
            if (standing.userId === profile.uid) {
              setProfile((prev) => ({
                ...prev,
                winningBalance: prev.winningBalance + standing.prizeWon,
                totalEarnings: prev.totalEarnings + standing.prizeWon,
                matchesPlayed: prev.matchesPlayed + 1,
                totalKills: prev.totalKills + standing.kills,
                booyahs: prev.booyahs + (standing.placement === 1 ? 1 : 0),
              }));
              setNotifications((prev) => [
                {
                  id: `notif_prz_${Date.now()}_${standing.rank}`,
                  userId: profile.uid,
                  category: 'PRIZE_CREDITED',
                  title: `Prize Credited: रू ${standing.prizeWon.toLocaleString('en-IN')}`,
                  body: `Rank #${standing.rank} (${standing.kills} kills) in ${trn.title}. Credited to Winning Balance.`,
                  read: false,
                  tournamentId,
                  createdAt: nowIso,
                },
                ...prev,
              ]);
            }
            setAdminUsers((prev) =>
              prev.map((u) =>
                u.uid === standing.userId
                  ? {
                      ...u,
                      winningBalance: u.winningBalance + standing.prizeWon,
                      totalEarnings: u.totalEarnings + standing.prizeWon,
                      matchesPlayed: u.matchesPlayed + 1,
                      totalKills: u.totalKills + standing.kills,
                      booyahs: u.booyahs + (standing.placement === 1 ? 1 : 0),
                    }
                  : u
              )
            );
            setLedger((prev) => [
              {
                id: `tx_prz_${Date.now()}_${standing.rank}`,
                userId: standing.userId,
                type: 'PRIZE_CREDIT',
                bucket: 'WINNING',
                amount: standing.prizeWon,
                currency: 'NPR',
                provider: 'SYSTEM',
                referenceId: `PRZ-${tournamentId.slice(0, 8).toUpperCase()}-R${standing.rank}`,
                status: 'COMPLETED',
                description: `Rank #${standing.rank} + ${standing.kills} kills — ${trn.title}`,
                createdAt: nowIso,
                updatedAt: nowIso,
              },
              ...prev,
            ]);
          }
        });
      }

      if (authUser && firebaseRole !== 'PLAYER') {
        try {
          const batch = writeBatch(db);
          computed.forEach((row) => {
            batch.set(doc(db, 'tournaments', tournamentId, 'standings', row.id), {
              ...row,
              updatedAt: serverTimestamp(),
            });
          });
          if (distributePrizes) {
            batch.update(doc(db, 'tournaments', tournamentId), {
              status: 'COMPLETED',
              prizesDistributed: true,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournamentId}/standings`);
        }
      }

      pushToast(
        'success',
        distributePrizes
          ? `Standings finalized and prizes distributed to ${computed.filter((c) => c.prizeWon > 0).length} winners.`
          : 'Live standings updated.'
      );
    },
    [authUser, canAccessAdmin, firebaseRole, profile.uid, pushToast, tournaments]
  );

  const adminReviewWalletTx = useCallback(
    async (txId: string, decision: 'APPROVED' | 'REJECTED', adminNote: string) => {
      if (!canAccessAdmin) return;
      const tx = ledger.find((item) => item.id === txId);
      if (!tx || tx.status !== 'PENDING') return;

      const nowIso = new Date().toISOString();
      setLedger((prev) =>
        prev.map((item) =>
          item.id === txId ? { ...item, status: decision, adminNote: adminNote.trim(), updatedAt: nowIso } : item
        )
      );

      // Balance settlement
      if (tx.type === 'DEPOSIT' && decision === 'APPROVED') {
        if (tx.userId === profile.uid) {
          setProfile((prev) => ({ ...prev, depositBalance: prev.depositBalance + tx.amount }));
        }
        setAdminUsers((prev) =>
          prev.map((u) => (u.uid === tx.userId ? { ...u, depositBalance: u.depositBalance + tx.amount } : u))
        );
      } else if (tx.type === 'WITHDRAWAL' && decision === 'REJECTED') {
        // Refund held winning balance back to user
        if (tx.userId === profile.uid) {
          setProfile((prev) => ({ ...prev, winningBalance: prev.winningBalance + tx.amount }));
        }
        setAdminUsers((prev) =>
          prev.map((u) => (u.uid === tx.userId ? { ...u, winningBalance: u.winningBalance + tx.amount } : u))
        );
      }

      if (tx.userId === profile.uid) {
        setNotifications((prev) => [
          {
            id: `notif_wal_${Date.now()}`,
            userId: profile.uid,
            category: 'WALLET_UPDATE',
            title: `${tx.type === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} ${decision}`,
            body: `${tx.provider} request for रू ${tx.amount.toLocaleString('en-IN')} was ${decision.toLowerCase()}.${adminNote ? ` Note: ${adminNote}` : ''}`,
            read: false,
            createdAt: nowIso,
          },
          ...prev,
        ]);
      }

      if (authUser && firebaseRole !== 'PLAYER') {
        try {
          await updateDoc(doc(db, 'walletLedger', txId), {
            status: decision,
            adminNote: adminNote.trim(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `walletLedger/${txId}`);
        }
      }

      pushToast('success', `Transaction ${tx.referenceId || tx.id} marked ${decision}.`);
    },
    [authUser, canAccessAdmin, firebaseRole, ledger, profile.uid, pushToast]
  );

  const adminModerateUser = useCallback(
    async (input: {
      targetUserId: string;
      action: ModerationAction;
      reason: string;
      durationHours?: number;
    }) => {
      if (!canAccessAdmin) return;
      const target = adminUsers.find((u) => u.uid === input.targetUserId);
      if (!target) return;
      if (input.reason.trim().length < 4) {
        pushToast('error', 'Moderation reason is mandatory (min 4 characters).');
        return;
      }

      const nowIso = new Date().toISOString();
      const statusMap: Record<ModerationAction, AccountStatus> = {
        HOLD: 'ON_HOLD',
        SUSPEND: 'SUSPENDED',
        BAN: 'BANNED',
        RESTORE: 'ACTIVE',
        WARNING: target.accountStatus,
      };
      const nextStatus = statusMap[input.action];
      const durationHours = input.action === 'SUSPEND' ? input.durationHours || 24 : 0;
      const suspensionExpiresAt =
        input.action === 'SUSPEND'
          ? new Date(Date.now() + durationHours * 3600 * 1000).toISOString()
          : '';

      const logEntry: ModerationLog = {
        id: `mod_${Date.now()}`,
        targetUserId: target.uid,
        targetIgn: target.ign || target.fullName,
        targetFfUid: target.ffUid || 'UNSET',
        action: input.action,
        reason: input.reason.trim(),
        durationHours,
        actorUid: profile.uid,
        actorEmail: profile.email,
        createdAt: nowIso,
      };

      setAdminUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? {
                ...u,
                accountStatus: nextStatus,
                statusReason: input.action === 'RESTORE' ? '' : input.reason.trim(),
                suspensionExpiresAt,
                updatedAt: nowIso,
              }
            : u
        )
      );

      if (target.uid === profile.uid) {
        setProfile((prev) => ({
          ...prev,
          accountStatus: nextStatus,
          statusReason: input.action === 'RESTORE' ? '' : input.reason.trim(),
          suspensionExpiresAt,
          updatedAt: nowIso,
        }));
        setNotifications((prev) => [
          {
            id: `notif_mod_${Date.now()}`,
            userId: profile.uid,
            category: 'MODERATION',
            title: `Account Status Updated: ${nextStatus.replace('_', ' ')}`,
            body: input.reason.trim(),
            read: false,
            createdAt: nowIso,
          },
          ...prev,
        ]);
      }

      setModerationLogs((prev) => [logEntry, ...prev]);

      if (authUser && firebaseRole !== 'PLAYER') {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', target.uid), {
            accountStatus: nextStatus,
            statusReason: input.action === 'RESTORE' ? '' : input.reason.trim(),
            suspensionExpiresAt,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'moderationLogs', logEntry.id), {
            ...logEntry,
            createdAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `moderationLogs/${logEntry.id}`);
        }
      }

      pushToast('success', `${target.ign || target.fullName} updated to ${nextStatus.replace('_', ' ')}.`);
    },
    [adminUsers, authUser, canAccessAdmin, firebaseRole, profile, pushToast]
  );

  const adminSeedFirestoreDemo = useCallback(async () => {
    if (!authUser || firebaseRole === 'PLAYER') {
      pushToast('info', 'Demo data is already active locally. Sign in as Admin to push seed data to Firestore.');
      return;
    }
    try {
      const batch = writeBatch(db);
      SEED_TOURNAMENTS.forEach((trn) => {
        const { roomSecret: _unusedSecret, ...publicTrn } = trn;
        void _unusedSecret;
        const payload = {
          ...publicTrn,
          startTime: Timestamp.fromDate(new Date(trn.startTime)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'tournaments', trn.id), payload);

        if (trn.roomSecret) {
          batch.set(doc(db, 'tournaments', trn.id, 'secrets', 'room'), {
            ...trn.roomSecret,
            revealAt: Timestamp.fromDate(new Date(trn.roomSecret.revealAt)),
            publishedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
      pushToast('success', 'Seeded Nepali Free Fire tournaments to live Cloud Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tournaments');
    }
  }, [authUser, firebaseRole, pushToast]);

  const value: ArenaContextValue = {
    authUser,
    authReady,
    isLiveFirebase,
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
    adminSeedFirestoreDemo,
  };

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
}

export function useArena() {
  const ctx = useContext(ArenaContext);
  if (!ctx) {
    throw new Error('useArena must be used within ArenaProvider');
  }
  return ctx;
}
