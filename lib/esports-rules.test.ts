import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMatchScore,
  calculateWinRate,
  canJoinTournament,
  canRevealRoomCredentials,
  checkEffectiveAccountStatus,
  computeStandingsAndPrizes,
  generateCsvContent,
  validateFfUid,
  validateGamerProfileInput,
} from './esports-rules';
import { formatCurrency, normalizePhoneForRegion, validatePhoneForRegion } from './localization';
import type { RosterPreset, Tournament, UserProfile } from './types';

const baseProfile: UserProfile = {
  uid: 'user_ktm_1',
  fullName: 'Aarav Gurung',
  email: 'aarav@ffarena.np',
  phone: '+9779841234567',
  ffUid: '2481904412',
  ign: 'KTM_AARAV',
  avatarUrl: '/images/avatar-pro.jpg',
  profileComplete: true,
  accountStatus: 'ACTIVE',
  role: 'PLAYER',
  depositBalance: 500,
  winningBalance: 1200,
  matchesPlayed: 20,
  totalKills: 74,
  booyahs: 5,
  totalEarnings: 4200,
  region: 'NP',
  language: 'en',
  fcmEnabled: false,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
};

const baseTournament: Tournament = {
  id: 't_bermuda_1',
  title: 'Kathmandu Valley Squad Cup',
  mode: 'BATTLE_ROYALE',
  teamSize: 'SQUAD',
  entryType: 'PAID',
  map: 'BERMUDA',
  status: 'UPCOMING',
  region: 'NP',
  entryFee: 200,
  prizePool: 5000,
  perKillReward: 25,
  prizeFirst: 2500,
  prizeSecond: 1200,
  prizeThird: 600,
  maxSlots: 12,
  filledSlots: 10,
  startTime: '2026-11-22T12:00:00Z',
  bannerUrl: '/images/hero-bermuda.jpg',
  rules: ['No emulators', 'No teaming'],
  roomPublished: true,
  prizesDistributed: false,
  createdBy: 'admin_1',
  createdAt: '2026-11-20T00:00:00Z',
  updatedAt: '2026-11-20T00:00:00Z',
};

const validSquadRoster: RosterPreset = {
  id: 'roster_sq_1',
  ownerId: 'user_ktm_1',
  type: 'SQUAD',
  teamName: 'Himalayan Reapers',
  teamTag: 'HMR',
  members: [
    { ign: 'KTM_AARAV', ffUid: '2481904412', role: 'IGL' },
    { ign: 'PKR_BIKASH', ffUid: '3109448120', role: 'RUSHER' },
    { ign: 'LALIT_SNIPE', ffUid: '1928374650', role: 'SNIPER' },
    { ign: 'DHARAN_SUP', ffUid: '4491029384', role: 'SUPPORT' },
  ],
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
};

test('localization: Nepal phone validation, normalization, and NPR/BDT currency formatting', () => {
  assert.equal(validatePhoneForRegion('+977 9841234567', 'NP'), true);
  assert.equal(validatePhoneForRegion('9801122334', 'NP'), true);
  assert.equal(validatePhoneForRegion('12345', 'NP'), false);
  assert.equal(normalizePhoneForRegion('9841234567', 'NP'), '+9779841234567');
  assert.equal(validatePhoneForRegion('+880 1712345678', 'BD'), true);
  assert.equal(formatCurrency(2500, 'NP'), 'रू 2,500');
  assert.equal(formatCurrency(1000, 'BD'), '৳ 900');
});

test('gamer profile validation enforces numeric FF UID and +977 phone format', () => {
  assert.equal(validateFfUid('2481904412'), true);
  assert.equal(validateFfUid('ABC12345'), false);
  assert.equal(validateFfUid('123'), false);

  const bad = validateGamerProfileInput({
    fullName: 'A',
    phone: '0000',
    ffUid: 'bad_uid',
    ign: 'X',
    region: 'NP',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.fullName);
  assert.ok(bad.errors.phone);
  assert.ok(bad.errors.ffUid);
  assert.ok(bad.errors.ign);

  const good = validateGamerProfileInput({
    fullName: 'Sujan Thapa',
    phone: '+977 9812345678',
    ffUid: '1987654321',
    ign: 'THAPA_OP',
    region: 'NP',
  });
  assert.equal(good.valid, true);
});

test('account status auto-restores expired suspensions and blocks banned/on-hold joins', () => {
  const expired = checkEffectiveAccountStatus(
    { accountStatus: 'SUSPENDED', suspensionExpiresAt: '2026-11-22T10:00:00Z' },
    Date.parse('2026-11-22T10:05:00Z')
  );
  assert.equal(expired, 'ACTIVE');

  const activeSusp = checkEffectiveAccountStatus(
    { accountStatus: 'SUSPENDED', suspensionExpiresAt: '2026-11-25T10:00:00Z' },
    Date.parse('2026-11-22T10:05:00Z')
  );
  assert.equal(activeSusp, 'SUSPENDED');

  const onHoldJoin = canJoinTournament({
    profile: { ...baseProfile, accountStatus: 'ON_HOLD' },
    tournament: baseTournament,
    roster: validSquadRoster,
    alreadyRegistered: false,
  });
  assert.equal(onHoldJoin.allowed, false);

  const lowBalanceJoin = canJoinTournament({
    profile: { ...baseProfile, depositBalance: 50 },
    tournament: baseTournament,
    roster: validSquadRoster,
    alreadyRegistered: false,
  });
  assert.equal(lowBalanceJoin.allowed, false);

  const okJoin = canJoinTournament({
    profile: baseProfile,
    tournament: baseTournament,
    roster: validSquadRoster,
    alreadyRegistered: false,
  });
  assert.equal(okJoin.allowed, true);
});

test('Room ID & Password reveal obeys 15-minute lock, registration, and ban gates', () => {
  const startIso = '2026-11-22T12:00:00Z';

  // 30 minutes before start -> locked
  const tooEarly = canRevealRoomCredentials({
    profile: baseProfile,
    isRegisteredConfirmed: true,
    startTimeIso: startIso,
    roomPublished: true,
    nowMs: Date.parse('2026-11-22T11:30:00Z'),
  });
  assert.equal(tooEarly.revealed, false);
  assert.equal(tooEarly.msUntilReveal, 15 * 60 * 1000);

  // 10 minutes before start & registered & ACTIVE -> revealed
  const unlocked = canRevealRoomCredentials({
    profile: baseProfile,
    isRegisteredConfirmed: true,
    startTimeIso: startIso,
    roomPublished: true,
    nowMs: Date.parse('2026-11-22T11:50:00Z'),
  });
  assert.equal(unlocked.revealed, true);

  // 10 minutes before start & BANNED -> revoked
  const banned = canRevealRoomCredentials({
    profile: { accountStatus: 'BANNED' },
    isRegisteredConfirmed: true,
    startTimeIso: startIso,
    roomPublished: true,
    nowMs: Date.parse('2026-11-22T11:50:00Z'),
  });
  assert.equal(banned.revealed, false);

  // Unregistered -> denied
  const unregistered = canRevealRoomCredentials({
    profile: baseProfile,
    isRegisteredConfirmed: false,
    startTimeIso: startIso,
    roomPublished: true,
    nowMs: Date.parse('2026-11-22T11:50:00Z'),
  });
  assert.equal(unregistered.revealed, false);
});

test('scoring, prize distribution, win rate, and CSV generation', () => {
  assert.deepEqual(calculateMatchScore(11, 1), { placementPoints: 12, totalPoints: 23 });
  assert.equal(calculateWinRate(20, 5), 25);

  const standings = computeStandingsAndPrizes(
    [
      {
        id: 'u2',
        tournamentId: 't_bermuda_1',
        userId: 'u2',
        teamName: 'Pokhara Titans',
        teamTag: 'PKR',
        kills: 8,
        placement: 2,
      },
      {
        id: 'u1',
        tournamentId: 't_bermuda_1',
        userId: 'u1',
        teamName: 'Himalayan Reapers',
        teamTag: 'HMR',
        kills: 10,
        placement: 1,
      },
    ],
    baseTournament,
    '2026-11-22T13:00:00Z'
  );

  assert.equal(standings[0].teamTag, 'HMR');
  assert.equal(standings[0].rank, 1);
  assert.equal(standings[0].totalPoints, 22);
  assert.equal(standings[0].prizeWon, 2500 + 10 * 25);
  assert.equal(standings[1].rank, 2);
  assert.equal(standings[1].prizeWon, 1200 + 8 * 25);

  const csv = generateCsvContent(['Team', 'Prize'], [['Himalayan, Inc.', 2750]]);
  assert.equal(csv, 'Team,Prize\n"Himalayan, Inc.",2750');
});
