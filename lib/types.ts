export type RegionCode = 'NP' | 'BD';
export type LanguageCode = 'en' | 'ne';
export type AccountStatus = 'ACTIVE' | 'ON_HOLD' | 'SUSPENDED' | 'BANNED';
export type UserRole = 'PLAYER' | 'MODERATOR' | 'TOURNAMENT_HOST' | 'SUPER_ADMIN';

export type TournamentMode = 'BATTLE_ROYALE' | 'CLASH_SQUAD';
export type TeamSize = 'SOLO' | 'DUO' | 'SQUAD';
export type EntryType = 'FREE' | 'PAID';
export type MapName = 'BERMUDA' | 'PURGATORY' | 'ALPINE' | 'NEXTERRA' | 'KALAHARI';
export type TournamentStatus = 'UPCOMING' | 'LIVE' | 'COMPLETED' | 'CANCELLED';

export type PaymentProvider = 'ESEWA' | 'KHALTI' | 'FONEPAY' | 'BKASH' | 'NAGAD' | 'SYSTEM';
export type WalletTxType = 'DEPOSIT' | 'ENTRY_FEE' | 'PRIZE_CREDIT' | 'REFUND' | 'WITHDRAWAL';
export type WalletBucket = 'DEPOSIT' | 'WINNING';
export type WalletTxStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export type NotificationCategory =
  | 'ROOM_PUBLISHED'
  | 'MATCH_REMINDER'
  | 'WALLET_UPDATE'
  | 'PRIZE_CREDITED'
  | 'MODERATION';

export type ModerationAction = 'HOLD' | 'SUSPEND' | 'BAN' | 'RESTORE' | 'WARNING';

export interface RosterMember {
  ign: string;
  ffUid: string;
  role: 'IGL' | 'RUSHER' | 'SNIPER' | 'SUPPORT' | 'SUB';
}

export interface RosterPreset {
  id: string;
  ownerId: string;
  type: TeamSize;
  teamName: string;
  teamTag: string;
  members: RosterMember[];
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  ffUid: string;
  ign: string;
  avatarUrl: string;
  profileComplete: boolean;
  accountStatus: AccountStatus;
  statusReason?: string;
  suspensionExpiresAt?: string;
  role: UserRole;
  depositBalance: number;
  winningBalance: number;
  matchesPlayed: number;
  totalKills: number;
  booyahs: number;
  totalEarnings: number;
  region: RegionCode;
  language: LanguageCode;
  fcmEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TournamentRoomSecret {
  roomId: string;
  roomPassword: string;
  revealAt: string;
  publishedAt: string;
  publishedBy: string;
}

export interface Tournament {
  id: string;
  title: string;
  mode: TournamentMode;
  teamSize: TeamSize;
  entryType: EntryType;
  map: MapName;
  status: TournamentStatus;
  region: RegionCode;
  entryFee: number;
  prizePool: number;
  perKillReward: number;
  prizeFirst: number;
  prizeSecond: number;
  prizeThird: number;
  maxSlots: number;
  filledSlots: number;
  startTime: string;
  bannerUrl: string;
  rules: string[];
  roomPublished: boolean;
  prizesDistributed: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  // Optional in-memory hydrated secret (only populated when eligible/revealed)
  roomSecret?: TournamentRoomSecret;
}

export interface TournamentRegistration {
  id: string;
  tournamentId: string;
  userId: string;
  teamName: string;
  teamTag: string;
  teamSize: TeamSize;
  members: RosterMember[];
  entryFeePaid: number;
  status: 'CONFIRMED' | 'REFUNDED' | 'DISQUALIFIED';
  createdAt: string;
}

export interface TournamentStanding {
  id: string;
  tournamentId: string;
  userId: string;
  teamName: string;
  teamTag: string;
  rank: number;
  kills: number;
  placement: number;
  placementPoints: number;
  totalPoints: number;
  prizeWon: number;
  updatedAt: string;
}

export interface LobbyChatMessage {
  id: string;
  tournamentId: string;
  senderUid: string;
  senderIgn: string;
  teamTag: string;
  text: string;
  isAdminAnnouncement: boolean;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTxType;
  bucket: WalletBucket;
  amount: number;
  currency: 'NPR' | 'BDT';
  provider: PaymentProvider;
  referenceId?: string;
  destination?: string;
  status: WalletTxStatus;
  description: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  read: boolean;
  tournamentId?: string;
  createdAt: string;
}

export interface ModerationLog {
  id: string;
  targetUserId: string;
  targetIgn: string;
  targetFfUid: string;
  action: ModerationAction;
  reason: string;
  durationHours: number;
  actorUid: string;
  actorEmail: string;
  createdAt: string;
}
