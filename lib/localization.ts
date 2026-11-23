import type { LanguageCode, PaymentProvider, RegionCode } from './types';

export interface RegionConfig {
  code: RegionCode;
  name: string;
  currencyCode: 'NPR' | 'BDT';
  currencySymbol: string;
  dialCode: string;
  phonePlaceholder: string;
  phoneRegex: RegExp;
  paymentProviders: {
    id: PaymentProvider;
    name: string;
    shortLabel: string;
    accentHex: string;
    qrAccountLabel: string;
    qrMerchantId: string;
    minDeposit: number;
    minWithdrawal: number;
  }[];
  exchangeRateFromNPR: number;
}

const ESEWA_TRANSFER_ID = process.env.NEXT_PUBLIC_ESEWA_ID?.trim() || '9801122334';
const KHALTI_TRANSFER_ID = process.env.NEXT_PUBLIC_KHALTI_ID?.trim() || 'khalti@ffarena.np';
const FONEPAY_TRANSFER_ID = process.env.NEXT_PUBLIC_FONEPAY_ID?.trim() || 'FP-NP-8841209';

export const REGION_CONFIGS: Record<RegionCode, RegionConfig> = {
  NP: {
    code: 'NP',
    name: 'Nepal',
    currencyCode: 'NPR',
    currencySymbol: 'रू',
    dialCode: '+977',
    phonePlaceholder: '+977 9841234567',
    phoneRegex: /^(\+977|977)?\s?9[678]\d{8}$/,
    exchangeRateFromNPR: 1,
    paymentProviders: [
      {
        id: 'ESEWA',
        name: 'eSewa',
        shortLabel: 'eSewa Transfer',
        accentHex: '#60BB46',
        qrAccountLabel: 'FF Arena Nepal (eSewa)',
        qrMerchantId: ESEWA_TRANSFER_ID,
        minDeposit: 50,
        minWithdrawal: 200,
      },
      {
        id: 'KHALTI',
        name: 'Khalti',
        shortLabel: 'Khalti Transfer',
        accentHex: '#5C2D91',
        qrAccountLabel: 'FF Arena Esports Pvt. Ltd.',
        qrMerchantId: KHALTI_TRANSFER_ID,
        minDeposit: 50,
        minWithdrawal: 200,
      },
      {
        id: 'FONEPAY',
        name: 'Fonepay',
        shortLabel: 'Fonepay / Bank QR',
        accentHex: '#D92D20',
        qrAccountLabel: 'FF Arena Nepal — Bank / Fonepay QR',
        qrMerchantId: FONEPAY_TRANSFER_ID,
        minDeposit: 100,
        minWithdrawal: 500,
      },
    ],
  },
  BD: {
    code: 'BD',
    name: 'Bangladesh',
    currencyCode: 'BDT',
    currencySymbol: '৳',
    dialCode: '+880',
    phonePlaceholder: '+880 1712345678',
    phoneRegex: /^(\+880|880)?\s?1[3-9]\d{8}$/,
    exchangeRateFromNPR: 0.9,
    paymentProviders: [
      {
        id: 'BKASH',
        name: 'bKash',
        shortLabel: 'bKash Transfer',
        accentHex: '#E2136E',
        qrAccountLabel: 'FF Arena BD (bKash)',
        qrMerchantId: '01700112233',
        minDeposit: 50,
        minWithdrawal: 200,
      },
      {
        id: 'NAGAD',
        name: 'Nagad',
        shortLabel: 'Nagad Transfer',
        accentHex: '#F26522',
        qrAccountLabel: 'FF Arena BD (Nagad)',
        qrMerchantId: '01800445566',
        minDeposit: 50,
        minWithdrawal: 200,
      },
    ],
  },
};

export function formatCurrency(amountInNpr: number, region: RegionCode = 'NP'): string {
  const cfg = REGION_CONFIGS[region];
  const converted = Math.round(amountInNpr * cfg.exchangeRateFromNPR);
  return `${cfg.currencySymbol} ${converted.toLocaleString('en-IN')}`;
}

export function validatePhoneForRegion(phone: string, region: RegionCode = 'NP'): boolean {
  const cleaned = phone.replace(/[\s-]/g, '');
  return REGION_CONFIGS[region].phoneRegex.test(cleaned);
}

export function normalizePhoneForRegion(phone: string, region: RegionCode = 'NP'): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (region === 'NP') {
    const local = digits.startsWith('977') ? digits.slice(3) : digits;
    return `+977${local}`;
  }
  const local = digits.startsWith('880') ? digits.slice(3) : digits;
  return `+880${local}`;
}

export const TRANSLATIONS: Record<LanguageCode, Record<string, string>> = {
  en: {
    brand: 'FF Arena',
    navLobby: 'Lobby',
    navMyMatches: 'My Matches',
    navTeams: 'Teams',
    navWallet: 'Wallet',
    navProfile: 'Profile',
    navAdmin: 'Admin',
    signIn: 'Sign In',
    joinMatch: 'Join Match',
    prizePool: 'Prize Pool',
    entryFee: 'Entry Fee',
    perKill: 'Per Kill',
    slotsFilled: 'Slots',
    freeEntry: 'Free',
    depositBalance: 'Deposit Balance',
    winningBalance: 'Winning Balance',
    addMoney: 'Add Money',
    withdraw: 'Withdraw',
    roomVault: 'Room ID & Password',
    upcoming: 'Upcoming',
    live: 'Live',
    completed: 'Completed',
    allModes: 'All Modes',
    battleRoyale: 'Battle Royale',
    clashSquad: 'Clash Squad',
    heroTitle: 'Nepal Free Fire Championship Lobby',
    heroSubtitle: 'Verified custom rooms, admin-approved NPR top-ups & payouts via eSewa, Khalti & Fonepay, and strict anti-cheat moderation.',
  },
  ne: {
    brand: 'FF Arena',
    navLobby: 'लबी',
    navMyMatches: 'मेरो म्याच',
    navTeams: 'टिमहरू',
    navWallet: 'वालेट',
    navProfile: 'प्रोफाइल',
    navAdmin: 'एडमिन',
    signIn: 'साइन इन',
    joinMatch: 'म्याचमा जोडिनुहोस्',
    prizePool: 'पुरस्कार राशी',
    entryFee: 'प्रवेश शुल्क',
    perKill: 'प्रति किल',
    slotsFilled: 'स्लट',
    freeEntry: 'निःशुल्क',
    depositBalance: 'डिपोजिट ब्यालेन्स',
    winningBalance: 'विजयी ब्यालेन्स',
    addMoney: 'रकम थप्नुहोस्',
    withdraw: 'रकम निकाल्नुहोस्',
    roomVault: 'रुम आईडी र पासवर्ड',
    upcoming: 'आगामी',
    live: 'लाइभ',
    completed: 'सम्पन्न',
    allModes: 'सबै मोड',
    battleRoyale: 'ब्याटल रोयाल',
    clashSquad: 'क्ल्यास स्क्वाड',
    heroTitle: 'नेपाल फ्री फायर च्याम्पियनशिप लबी',
    heroSubtitle: 'प्रमाणित कस्टम रुम, इसेवा, खल्ती र फोनपे मार्फत प्रमाणित रू टप-अप र भुक्तानी तथा कडा एन्टी-चिट निगरानी।',
  },
};

export function t(lang: LanguageCode, key: string): string {
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key;
}
