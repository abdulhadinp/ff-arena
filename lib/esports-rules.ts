import type {
  AccountStatus,
  RosterPreset,
  TeamSize,
  Tournament,
  TournamentStanding,
  UserProfile,
} from './types';
import { validatePhoneForRegion } from './localization';

export const FF_UID_REGEX = /^\d{6,15}$/;
export const ROOM_REVEAL_LEAD_MS = 15 * 60 * 1000; // 15 minutes before match start

// Official Free Fire Battle Royale placement scoring table (Booyah = 12 pts)
export const BR_PLACEMENT_POINTS: Record<number, number> = {
  1: 12,
  2: 9,
  3: 8,
  4: 7,
  5: 6,
  6: 5,
  7: 4,
  8: 3,
  9: 2,
  10: 1,
};

export function validateFfUid(uid: string): boolean {
  return FF_UID_REGEX.test(uid.trim());
}

export function validateGamerProfileInput(input: {
  fullName: string;
  phone: string;
  ffUid: string;
  ign: string;
  region: 'NP' | 'BD';
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (input.fullName.trim().length < 2 || input.fullName.trim().length > 80) {
    errors.fullName = 'Full name must be between 2 and 80 characters.';
  }
  if (!validatePhoneForRegion(input.phone, input.region)) {
    errors.phone =
      input.region === 'NP'
        ? 'Enter a valid Nepal mobile number (e.g., +977 9841234567).'
        : 'Enter a valid Bangladesh mobile number (e.g., +880 1712345678).';
  }
  if (!validateFfUid(input.ffUid)) {
    errors.ffUid = 'Free Fire UID must be 6 to 15 numeric digits.';
  }
  if (input.ign.trim().length < 2 || input.ign.trim().length > 32) {
    errors.ign = 'In-Game Name (IGN) must be 2 to 32 characters.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function checkEffectiveAccountStatus(
  profile: Pick<UserProfile, 'accountStatus' | 'suspensionExpiresAt'>,
  nowMs: number = Date.now()
): AccountStatus {
  if (profile.accountStatus === 'SUSPENDED' && profile.suspensionExpiresAt) {
    const expiry = Date.parse(profile.suspensionExpiresAt);
    if (!Number.isNaN(expiry) && nowMs >= expiry) {
      return 'ACTIVE';
    }
  }
  return profile.accountStatus;
}

export function canJoinTournament(params: {
  profile: UserProfile;
  tournament: Tournament;
  roster: RosterPreset | null;
  alreadyRegistered: boolean;
  nowMs?: number;
}): { allowed: boolean; reason?: string } {
  const { profile, tournament, roster, alreadyRegistered, nowMs = Date.now() } = params;

  const effectiveStatus = checkEffectiveAccountStatus(profile, nowMs);
  if (effectiveStatus !== 'ACTIVE') {
    return {
      allowed: false,
      reason: `Account is currently ${effectiveStatus.replace('_', ' ')}. Match registration is restricted.`,
    };
  }
  if (!profile.profileComplete || !validateFfUid(profile.ffUid) || !profile.ign.trim()) {
    return {
      allowed: false,
      reason: 'Complete your Gamer Profile (Phone, FF UID, IGN) before joining any tournament.',
    };
  }
  if (alreadyRegistered) {
    return { allowed: false, reason: 'You are already registered for this tournament.' };
  }
  if (tournament.status !== 'UPCOMING') {
    return { allowed: false, reason: 'Registration is only open for upcoming tournaments.' };
  }
  if (tournament.filledSlots >= tournament.maxSlots) {
    return { allowed: false, reason: 'Tournament lobby is full.' };
  }
  if (!roster) {
    return { allowed: false, reason: `Select a ${tournament.teamSize} roster preset to register.` };
  }
  if (roster.type !== tournament.teamSize) {
    return {
      allowed: false,
      reason: `Selected roster is ${roster.type}, but this tournament requires ${tournament.teamSize}.`,
    };
  }
  const requiredMainCount = getRequiredRosterCount(tournament.teamSize);
  const validMembers = roster.members.filter(
    (m) => m.ign.trim().length >= 2 && validateFfUid(m.ffUid)
  );
  if (validMembers.length < requiredMainCount) {
    return {
      allowed: false,
      reason: `${tournament.teamSize} registration requires at least ${requiredMainCount} verified player(s) with valid FF UIDs.`,
    };
  }
  if (tournament.entryFee > 0 && profile.depositBalance < tournament.entryFee) {
    return {
      allowed: false,
      reason: `Insufficient Deposit Balance. Add at least रू ${tournament.entryFee - profile.depositBalance} to join.`,
    };
  }
  return { allowed: true };
}

export function getRequiredRosterCount(size: TeamSize): number {
  if (size === 'SOLO') return 1;
  if (size === 'DUO') return 2;
  return 4;
}

export function canRevealRoomCredentials(params: {
  profile: Pick<UserProfile, 'accountStatus' | 'suspensionExpiresAt'>;
  isRegisteredConfirmed: boolean;
  startTimeIso: string;
  roomPublished: boolean;
  isAdmin?: boolean;
  nowMs?: number;
}): { revealed: boolean; msUntilReveal: number; reason?: string } {
  const {
    profile,
    isRegisteredConfirmed,
    startTimeIso,
    roomPublished,
    isAdmin = false,
    nowMs = Date.now(),
  } = params;

  const startMs = Date.parse(startTimeIso);
  const revealAtMs = startMs - ROOM_REVEAL_LEAD_MS;
  const msUntilReveal = Math.max(0, revealAtMs - nowMs);

  if (isAdmin) {
    return { revealed: roomPublished, msUntilReveal: 0 };
  }

  const effectiveStatus = checkEffectiveAccountStatus(profile, nowMs);
  if (effectiveStatus === 'BANNED' || effectiveStatus === 'SUSPENDED') {
    return {
      revealed: false,
      msUntilReveal,
      reason: 'Room credentials revoked due to account suspension or ban.',
    };
  }

  if (!isRegisteredConfirmed) {
    return {
      revealed: false,
      msUntilReveal,
      reason: 'Register and confirm your slot to unlock Room ID & Password.',
    };
  }

  if (!roomPublished) {
    return {
      revealed: false,
      msUntilReveal,
      reason: 'Waiting for Tournament Host to publish Room ID & Password.',
    };
  }

  if (nowMs < revealAtMs) {
    return {
      revealed: false,
      msUntilReveal,
      reason: 'Room ID & Password automatically unlock 15 minutes before match start.',
    };
  }

  return { revealed: true, msUntilReveal: 0 };
}

export function calculatePlacementPoints(placement: number): number {
  return BR_PLACEMENT_POINTS[placement] ?? 0;
}

export function calculateMatchScore(kills: number, placement: number): {
  placementPoints: number;
  totalPoints: number;
} {
  const safeKills = Math.max(0, Math.floor(kills));
  const placementPoints = calculatePlacementPoints(placement);
  return {
    placementPoints,
    totalPoints: safeKills + placementPoints,
  };
}

export function computeStandingsAndPrizes(
  entries: Array<{
    id: string;
    tournamentId: string;
    userId: string;
    teamName: string;
    teamTag: string;
    kills: number;
    placement: number;
  }>,
  tournament: Pick<Tournament, 'prizeFirst' | 'prizeSecond' | 'prizeThird' | 'perKillReward'>,
  updatedAt: string = new Date().toISOString()
): TournamentStanding[] {
  const scored = entries.map((entry) => {
    const { placementPoints, totalPoints } = calculateMatchScore(entry.kills, entry.placement);
    return { ...entry, placementPoints, totalPoints };
  });

  scored.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.placement !== b.placement) return a.placement - b.placement;
    return b.kills - a.kills;
  });

  return scored.map((row, idx) => {
    const rank = idx + 1;
    let placementPrize = 0;
    if (rank === 1) placementPrize = tournament.prizeFirst;
    else if (rank === 2) placementPrize = tournament.prizeSecond;
    else if (rank === 3) placementPrize = tournament.prizeThird;

    const killPrize = Math.max(0, row.kills) * Math.max(0, tournament.perKillReward);
    const prizeWon = placementPrize + killPrize;

    return {
      ...row,
      rank,
      prizeWon,
      updatedAt,
    };
  });
}

export function calculateWinRate(matchesPlayed: number, booyahs: number): number {
  if (matchesPlayed <= 0) return 0;
  return Number(((booyahs / matchesPlayed) * 100).toFixed(1));
}

export function formatCountdown(targetIso: string, nowMs: number = Date.now()): string {
  const diff = Date.parse(targetIso) - nowMs;
  if (Number.isNaN(diff) || diff <= 0) return 'Starting now';
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

export function generateCsvContent(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (val: string | number): string => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\n'
  );
}
