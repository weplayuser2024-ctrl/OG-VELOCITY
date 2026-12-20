import type { CSSProperties } from 'react';
import type {
  AvatarConfig,
  CharmLevelInfo,
  CoinPackage,
  CustomTitleId,
  DailyTaskItem,
  OgPacketCoverStyle,
  OgPacketPackage,
  RoomBackgroundTheme,
  RoomLevelInfo,
  RoomTaskItem,
  ShopItem,
  VipPlan,
  VipTierInfo,
  VirtualGift,
} from '../types';

export const USER_PROFILE: AvatarConfig = {
  id: 'user-self',
  uid: '',
  name: 'Player',
  handle: '@ogvelocity',
  bio: 'OG VELOCITY Explorer',
  gender: 'Male',
  age: 21,
  country: 'India',
  blessing: 0,
  tags: [],
  email: '',
  cpPartner: null,
  equippedFrameId: null,
  skinTone: '#E0AC89',
  hairColor: '#1E293B',
  robeColor: '#F59E0B',
  accentColor: '#FBBF24',
  ornament: 'crown',
};

export function getGenderSymbol(gender?: AvatarConfig['gender']): string {
  if (gender === 'Female') return '♀️';
  if (gender === 'Other') return '⚧️';
  return '♂️';
}

export function getCountryFlag(country?: string): string {
  const clean = (country || 'India').trim().toLowerCase();
  if (clean.includes('india')) return '🇮🇳';
  if (clean.includes('usa') || clean.includes('united states')) return '🇺🇸';
  if (clean.includes('uk') || clean.includes('britain')) return '🇬🇧';
  if (clean.includes('uae') || clean.includes('dubai')) return '🇦🇪';
  if (clean.includes('canada')) return '🇨🇦';
  if (clean.includes('pakistan')) return '🇵🇰';
  if (clean.includes('bangladesh')) return '🇧🇩';
  return '🌍';
}

export interface CpLevelTier {
  level: number;
  title: string;
  minCharm: number;
}

// Level 1 -> Level 2 requires 12,000 charms; Level 2 -> Level 3 requires +30,000 charms (42,000 cumulative)
export const CP_LEVELS: CpLevelTier[] = [
  { level: 1, title: 'Spark Bond', minCharm: 0 },
  { level: 2, title: 'Sweetheart Bond', minCharm: 12_000 },
  { level: 3, title: 'Crimson Promise', minCharm: 42_000 },
  { level: 4, title: 'Twin Star', minCharm: 102_000 },
  { level: 5, title: 'Golden Oath', minCharm: 182_000 },
  { level: 6, title: 'Amethyst Soul', minCharm: 292_000 },
  { level: 7, title: 'Royal Sanctuary', minCharm: 442_000 },
  { level: 8, title: 'Celestial Pair', minCharm: 642_000 },
  { level: 9, title: 'Eternal Flame', minCharm: 900_000 },
  { level: 10, title: 'Mythic Destiny', minCharm: 1_250_000 },
];

export function getCpLevelInfo(cpCharm: number = 0): {
  level: number;
  title: string;
  currentMin: number;
  nextMin: number | null;
  stepRequired: number;
  progressInLevel: number;
  stepRemaining: number;
  percent: number;
} {
  let current = CP_LEVELS[0];
  for (const tier of CP_LEVELS) {
    if (cpCharm >= tier.minCharm) {
      current = tier;
    }
  }
  const next = CP_LEVELS.find((t) => t.level === current.level + 1) ?? null;
  const stepRequired = next ? next.minCharm - current.minCharm : 1;
  const progressInLevel = Math.max(0, cpCharm - current.minCharm);
  const stepRemaining = next ? Math.max(0, next.minCharm - cpCharm) : 0;
  const percent = next
    ? Math.min(100, Math.round((progressInLevel / Math.max(1, stepRequired)) * 100))
    : 100;

  return {
    level: current.level,
    title: current.title,
    currentMin: current.minCharm,
    nextMin: next ? next.minCharm : null,
    stepRequired,
    progressInLevel,
    stepRemaining,
    percent,
  };
}

// Charm Levels Lv. 1 - 30 (matching exact 30 Charm emblems)
export const CHARM_LEVELS: CharmLevelInfo[] = [
  { level: 1, series: 'Star Series', minCharm: 1 },
  { level: 2, series: 'Star Series', minCharm: 5_000 },
  { level: 3, series: 'Star Series', minCharm: 13_000 },
  { level: 4, series: 'Star Series', minCharm: 40_000 },
  { level: 5, series: 'Diamond Series', minCharm: 100_000 },
  { level: 6, series: 'Diamond Series', minCharm: 150_000 },
  { level: 7, series: 'Diamond Series', minCharm: 300_000 },
  { level: 8, series: 'Normal Crown', minCharm: 500_000 },
  { level: 9, series: 'Normal Crown', minCharm: 1_200_000 },
  { level: 10, series: 'Normal Crown', minCharm: 3_000_000 },
  { level: 11, series: 'Advanced Crown', minCharm: 5_000_000 },
  { level: 12, series: 'Advanced Crown', minCharm: 8_000_000 },
  { level: 13, series: 'Advanced Crown', minCharm: 12_000_000 },
  { level: 14, series: 'Advanced Crown', minCharm: 18_000_000 },
  { level: 15, series: 'Advanced Crown', minCharm: 25_000_000 },
  { level: 16, series: 'Hard Crown', minCharm: 35_000_000 },
  { level: 17, series: 'Hard Crown', minCharm: 50_000_000 },
  { level: 18, series: 'Hard Crown', minCharm: 70_000_000 },
  { level: 19, series: 'Hard Crown', minCharm: 95_000_000 },
  { level: 20, series: 'Hard Crown', minCharm: 125_000_000 },
  { level: 21, series: 'Hard Crown', minCharm: 160_000_000 },
  { level: 22, series: 'Hard Crown', minCharm: 205_000_000 },
  { level: 23, series: 'Hard Crown', minCharm: 260_000_000 },
  { level: 24, series: 'Hard Crown', minCharm: 325_000_000 },
  { level: 25, series: 'Hard Crown', minCharm: 400_000_000 },
  { level: 26, series: 'Supreme Emblem', minCharm: 500_000_000 },
  { level: 27, series: 'Supreme Emblem', minCharm: 620_000_000 },
  { level: 28, series: 'Supreme Emblem', minCharm: 760_000_000 },
  { level: 29, series: 'Supreme Emblem', minCharm: 920_000_000 },
  { level: 30, series: 'Supreme Emblem', minCharm: 1_100_000_000 },
];

export function getCharmLevelInfo(charmPoints: number): {
  current: CharmLevelInfo;
  next: CharmLevelInfo | null;
} {
  const safePoints = Math.max(0, Number(charmPoints || 0));
  if (safePoints <= 0) {
    return {
      current: { level: 0, series: 'Unranked', minCharm: 0 },
      next: CHARM_LEVELS[0],
    };
  }
  let current = CHARM_LEVELS[0];
  for (const tier of CHARM_LEVELS) {
    if (safePoints >= tier.minCharm) {
      current = tier;
    }
  }
  const next = CHARM_LEVELS.find((t) => t.level === current.level + 1) ?? null;
  return { current, next };
}

// VIP Levels (Lv. 1 - 20) authoritative cumulative growth thresholds (single source of truth)
export const VIP_TIERS: VipTierInfo[] = [
  { level: 1, minGrowth: 5_000, title: 'VIP 1 Initiate', perk: 'Silver Shield Emblem & Standard Room Entry', accentColor: '#38BDF8' },
  { level: 2, minGrowth: 15_000, title: 'VIP 2 Azure', perk: 'Azure Winged Shield + Azure Entrance Banner', accentColor: '#38BDF8' },
  { level: 3, minGrowth: 30_000, title: 'VIP 3 Crystal', perk: 'VIP3 Glasses Gift Unlock + Priority Seat Queue', giftReward: 'V3 Glasses', frameUnlock: 'Crystal Halo Frame', accentColor: '#34D399' },
  { level: 4, minGrowth: 50_000, title: 'VIP 4 Amethyst', perk: 'Emerald-Amethyst Banner + Double Room Task EXP', accentColor: '#34D399' },
  { level: 5, minGrowth: 100_000, title: 'VIP 5 Solar', perk: 'VIP5 Sun Gift Unlock + Rose Sceptre Frame', giftReward: 'V5 Sun', frameUnlock: 'Rose Sceptre', accentColor: '#A855F7' },
  { level: 6, minGrowth: 200_000, title: 'VIP 6 Sovereign', perk: 'Gilded Violet Wings + Custom Entry Ribbon', accentColor: '#A855F7' },
  { level: 7, minGrowth: 350_000, title: 'VIP 7 Crimson', perk: 'VIP7 Star Gift + Advanced Frame Unlock', giftReward: 'V7 Star', frameUnlock: 'Brave of Love', accentColor: '#FB7185' },
  { level: 8, minGrowth: 500_000, title: 'VIP 8 Monarch', perk: 'Royal Gold & Rose Crown + Anti-Mute Shield', accentColor: '#FB7185' },
  { level: 9, minGrowth: 750_000, title: 'VIP 9 Imperial', perk: 'VIP9 Diamond Gift + Rainbow Unicorn Frame', giftReward: 'V9 Diamond', frameUnlock: 'Rainbow Unicorn', accentColor: '#FBBF24' },
  { level: 10, minGrowth: 1_000_000, title: 'VIP 10 Celestial', perk: 'Golden Flame Entrance Effect + Seat Aura', accentColor: '#FBBF24' },
  { level: 11, minGrowth: 1_500_000, title: 'VIP 11 Legend', perk: 'VIP11 Customized Motorcycle Gift + Foxie Frame', giftReward: 'V11 Motorcycle', frameUnlock: 'Foxie', accentColor: '#FF6B35' },
  { level: 12, minGrowth: 2_500_000, title: 'VIP 12 Frost', perk: 'Blazing Sovereign Wings + VIP Lounge Pass', accentColor: '#00E5FF' },
  { level: 13, minGrowth: 4_000_000, title: 'VIP 13 Ember', perk: 'Magenta Phoenix Crest + Global Broadcast', accentColor: '#FF2E93' },
  { level: 14, minGrowth: 6_000_000, title: 'VIP 14 Astral', perk: 'Astral Crown Wings + Custom Tag Color', accentColor: '#7C3AED' },
  { level: 15, minGrowth: 9_000_000, title: 'VIP 15 Sovereign Apex', perk: 'Full-Screen Animated Room Entrance + Apex Crown Aura', accentColor: '#10B981' },
  { level: 16, minGrowth: 12_000_000, title: 'VIP 16 Celestial Sovereign', perk: 'Celestial Prismatic Wings + Royal Entrance Shield', accentColor: '#3B82F6' },
  { level: 17, minGrowth: 18_000_000, title: 'VIP 17 Eternal Emperor', perk: 'Imperial Crimson-Gold Fanfare + Priority Stage Lock', accentColor: '#EF4444' },
  { level: 18, minGrowth: 25_000_000, title: 'VIP 18 Cosmic Legend', perk: 'Cosmic Legend Dragon Crest + Supreme Entrance & All Perks', accentColor: '#06B6D4' },
  { level: 19, minGrowth: 35_000_000, title: 'VIP 19 Royal Crimson', perk: 'Royal Crimson & Platinum Gold Winged Crown + Priority Hall Aura', accentColor: '#E11D48' },
  { level: 20, minGrowth: 45_000_000, title: 'VIP 20 Cosmic Sovereign', perk: 'Cosmic Purple, Diamond Gold & Obsidian Crown + All Supreme Perks', accentColor: '#A855F7' },
];

export const NO_VIP_TIER: VipTierInfo = {
  level: 0,
  minGrowth: 0,
  title: 'VIP 0 Starter',
  perk: 'Purchase a verified VIP package via Permanent UPI QR to activate VIP',
  accentColor: '#94A3B8',
};

export function getVipTierByGrowth(
  growthPoints: number,
  isVipActive = true
): {
  current: VipTierInfo;
  next: VipTierInfo | null;
} {
  if (!isVipActive) {
    return { current: NO_VIP_TIER, next: VIP_TIERS[0] };
  }
  const safePts = Math.max(0, Number(growthPoints) || 0);
  if (safePts < VIP_TIERS[0].minGrowth) {
    return { current: NO_VIP_TIER, next: VIP_TIERS[0] };
  }
  let current = VIP_TIERS[0];
  for (const tier of VIP_TIERS) {
    if (safePts >= tier.minGrowth) {
      current = tier;
    }
  }
  const next = VIP_TIERS.find((t) => t.level === current.level + 1) ?? null;
  return { current, next };
}

// Distinct shining colors across VIP 1 - VIP 20
export function getVipNameColor(vipLevel: number): string {
  if (vipLevel <= 0) return '#F8FAFC';
  const level = Math.max(1, Math.min(20, Math.round(vipLevel)));
  if (level <= 2) return '#38BDF8';
  if (level <= 4) return '#34D399';
  if (level <= 6) return '#C084FC';
  if (level <= 8) return '#FB7185';
  if (level <= 10) return '#FBBF24';
  if (level === 11) return '#FF6B35';
  if (level === 12) return '#00E5FF';
  if (level === 13) return '#FF2E93';
  if (level === 14) return '#A855F7';
  if (level === 15) return '#10B981';
  if (level === 16) return '#60A5FA';
  if (level === 17) return '#F43F5E';
  if (level === 18) return '#22D3EE';
  if (level === 19) return '#FB7185'; // V19: Royal Crimson & Platinum Gold
  return '#C084FC'; // V20: Cosmic Purple & Diamond Gold
}

// Animated shining gradient name styling for ALL active VIP users (VIP 1 - VIP 20)
export function getVipNameStyle(vipLevel: number): CSSProperties {
  if (vipLevel <= 0) {
    return {};
  }
  const level = Math.max(1, Math.min(20, Math.round(vipLevel)));
  const palettes: Record<number, [string, string, string, string]> = {
    1: ['#7DD3FC', '#E0F2FE', '#38BDF8', 'rgba(56,189,248,0.45)'],
    2: ['#38BDF8', '#BAE6FD', '#0EA5E9', 'rgba(14,165,233,0.5)'],
    3: ['#34D399', '#D1FAE5', '#10B981', 'rgba(16,185,129,0.5)'],
    4: ['#2DD4BF', '#FEF08A', '#10B981', 'rgba(45,212,191,0.52)'],
    5: ['#C084FC', '#F5D0FE', '#8B5CF6', 'rgba(168,85,247,0.55)'],
    6: ['#A855F7', '#FDE68A', '#7C3AED', 'rgba(168,85,247,0.58)'],
    7: ['#FB7185', '#FFE4E6', '#F43F5E', 'rgba(251,113,133,0.58)'],
    8: ['#F43F5E', '#FDE047', '#FB7185', 'rgba(244,63,94,0.6)'],
    9: ['#FBBF24', '#FEF9C3', '#F59E0B', 'rgba(251,191,36,0.62)'],
    10: ['#FDE047', '#FFFFFF', '#F59E0B', 'rgba(253,224,71,0.68)'],
    11: ['#FF6B35', '#FFE066', '#FF6B35', 'rgba(255,107,53,0.72)'],
    12: ['#00E5FF', '#3B82F6', '#00E5FF', 'rgba(0,229,255,0.75)'],
    13: ['#FF2E93', '#FDE68A', '#FF2E93', 'rgba(255,46,147,0.78)'],
    14: ['#7C3AED', '#22D3EE', '#7C3AED', 'rgba(124,58,237,0.8)'],
    15: ['#10B981', '#BEF264', '#10B981', 'rgba(16,185,129,0.82)'],
    16: ['#2563EB', '#E879F9', '#2563EB', 'rgba(59,130,246,0.86)'],
    17: ['#EF4444', '#FBBF24', '#EF4444', 'rgba(239,68,68,0.88)'],
    18: ['#06B6D4', '#FDA4AF', '#06B6D4', 'rgba(6,182,212,0.92)'],
    19: ['#E11D48', '#F8FAFC', '#FDE047', 'rgba(225,29,72,0.92)'], // Royal Crimson + Platinum Gold
    20: ['#9333EA', '#FDE68A', '#1E1B4B', 'rgba(168,85,247,0.95)'], // Cosmic Purple + Diamond Gold + Obsidian
  };
  const [c1, c2, c3, glow] = palettes[level] || palettes[1];
  return {
    backgroundImage: `linear-gradient(110deg, ${c1} 0%, ${c2} 42%, ${c3} 72%, ${c1} 100%)`,
    backgroundSize: '220% auto',
    animation: 'vipTextShimmer 2s linear infinite',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    color: 'transparent',
    display: 'inline-block',
    filter: `drop-shadow(0 0 8px ${glow})`,
  };
}

// Room Level Cumulative EXP & Slot Table (Lv. 1 -> 30):
// 20 coins spent on eligible gifts = 1 Room EXP (cumulative, never deducted).
export interface RoomLevelProgressionEntry {
  level: number;
  title: string;
  requiredExp: number;
  seats: number;
  adminSlots: number;
  bgUnlockCount: number;
  coOwnerSlots: number;
  tier: number;
  unlockSummary: string;
}

export const ROOM_LEVEL_TABLE: RoomLevelProgressionEntry[] = [
  { level: 1, title: 'Midnight Hall', requiredExp: 0, seats: 10, adminSlots: 2, bgUnlockCount: 2, coOwnerSlots: 0, tier: 1, unlockSummary: '10 Seats · 2 Admins · 2 Room Backgrounds (Midnight Black, Royal Charcoal)' },
  { level: 2, title: 'OG Classic Hall', requiredExp: 5_000, seats: 10, adminSlots: 3, bgUnlockCount: 3, coOwnerSlots: 0, tier: 1, unlockSummary: '3 Admins · Unlocks OG Classic Background' },
  { level: 3, title: 'Deep Ocean Hall', requiredExp: 25_000, seats: 10, adminSlots: 5, bgUnlockCount: 4, coOwnerSlots: 0, tier: 1, unlockSummary: '5 Admins · Unlocks Deep Ocean & Imperial Grey Backgrounds' },
  { level: 4, title: 'Imperial Lounge', requiredExp: 75_000, seats: 10, adminSlots: 6, bgUnlockCount: 4, coOwnerSlots: 0, tier: 1, unlockSummary: '6 Admins · Priority Voice Quality' },
  { level: 5, title: 'Sovereign Tier 2', requiredExp: 300_000, seats: 10, adminSlots: 6, bgUnlockCount: 4, coOwnerSlots: 1, tier: 2, unlockSummary: 'Tier 2 · 1st Co-Owner Slot Unlocked' },
  { level: 6, title: 'OG Royal Gold Hall', requiredExp: 500_000, seats: 10, adminSlots: 7, bgUnlockCount: 5, coOwnerSlots: 1, tier: 2, unlockSummary: '7 Admins · Unlocks OG Royal Gold Background' },
  { level: 7, title: 'Gallery Custom Hall', requiredExp: 875_000, seats: 10, adminSlots: 7, bgUnlockCount: 5, coOwnerSlots: 2, tier: 2, unlockSummary: 'Custom Photo Background Upload & Crop + 2nd Co-Owner Slot' },
  { level: 8, title: 'Velvet Purple Hall', requiredExp: 1_500_000, seats: 10, adminSlots: 8, bgUnlockCount: 6, coOwnerSlots: 2, tier: 2, unlockSummary: '8 Admins · Unlocks Velvet Purple Background' },
  { level: 9, title: 'Velvet Crest Hall', requiredExp: 2_500_000, seats: 10, adminSlots: 8, bgUnlockCount: 6, coOwnerSlots: 2, tier: 2, unlockSummary: 'Enhanced Room Ranking Priority' },
  { level: 10, title: 'OG Midnight Palace', requiredExp: 4_300_000, seats: 15, adminSlots: 9, bgUnlockCount: 7, coOwnerSlots: 2, tier: 3, unlockSummary: 'Tier 3 · 15 Seats Unlocked · 9 Admins · OG Midnight Palace BG' },
  { level: 11, title: 'Sapphire Crest', requiredExp: 6_200_000, seats: 15, adminSlots: 9, bgUnlockCount: 7, coOwnerSlots: 2, tier: 3, unlockSummary: '15 Seats · Priority Room Discovery' },
  { level: 12, title: 'Emerald Luxury', requiredExp: 9_000_000, seats: 15, adminSlots: 10, bgUnlockCount: 8, coOwnerSlots: 2, tier: 3, unlockSummary: '10 Admins · Unlocks Emerald Luxury Background' },
  { level: 13, title: 'Animated Motion Hall', requiredExp: 13_000_000, seats: 15, adminSlots: 10, bgUnlockCount: 8, coOwnerSlots: 2, tier: 3, unlockSummary: 'Animated GIF Room Background Upload Unlocked' },
  { level: 14, title: 'OG Silver Edition', requiredExp: 18_800_000, seats: 15, adminSlots: 11, bgUnlockCount: 9, coOwnerSlots: 2, tier: 3, unlockSummary: '11 Admins · Unlocks OG Silver Edition Background' },
  { level: 15, title: 'Cinema Video Stage', requiredExp: 27_300_000, seats: 15, adminSlots: 11, bgUnlockCount: 9, coOwnerSlots: 3, tier: 4, unlockSummary: 'Tier 4 · Dedicated Room Video Player + 3rd Co-Owner Slot' },
  { level: 16, title: 'Royal Marble Hall', requiredExp: 35_500_000, seats: 15, adminSlots: 12, bgUnlockCount: 10, coOwnerSlots: 3, tier: 4, unlockSummary: '12 Admins · Unlocks Royal Marble Background' },
  { level: 17, title: 'Astral Marble Crest', requiredExp: 46_100_000, seats: 15, adminSlots: 12, bgUnlockCount: 10, coOwnerSlots: 3, tier: 4, unlockSummary: 'Enhanced Stage Crest & Discovery Boost' },
  { level: 18, title: 'OG Platinum Hall', requiredExp: 60_000_000, seats: 15, adminSlots: 13, bgUnlockCount: 11, coOwnerSlots: 3, tier: 4, unlockSummary: '13 Admins · Unlocks OG Platinum Background' },
  { level: 19, title: 'Super Legend Stage', requiredExp: 78_000_000, seats: 15, adminSlots: 13, bgUnlockCount: 11, coOwnerSlots: 3, tier: 4, unlockSummary: 'Tier 4 Peak Prestige Room Aura' },
  { level: 20, title: 'Animated Seats Stage', requiredExp: 101_400_000, seats: 15, adminSlots: 14, bgUnlockCount: 12, coOwnerSlots: 3, tier: 5, unlockSummary: 'Tier 5 · Animated Seats Unlocked · 14 Admins' },
  { level: 21, title: 'Aether Citadel', requiredExp: 131_820_000, seats: 15, adminSlots: 14, bgUnlockCount: 12, coOwnerSlots: 4, tier: 5, unlockSummary: '4th Co-Owner Slot Unlocked · Animated Seat Sync' },
  { level: 22, title: 'Dark Sapphire Hall', requiredExp: 171_370_000, seats: 15, adminSlots: 15, bgUnlockCount: 13, coOwnerSlots: 4, tier: 5, unlockSummary: '15 Admins · Unlocks Dark Sapphire Background' },
  { level: 23, title: 'Sapphire Dominion', requiredExp: 222_780_000, seats: 15, adminSlots: 15, bgUnlockCount: 13, coOwnerSlots: 4, tier: 5, unlockSummary: 'Priority Event & PK Ranking Weight' },
  { level: 24, title: 'OG Imperial Hall', requiredExp: 289_610_000, seats: 15, adminSlots: 16, bgUnlockCount: 14, coOwnerSlots: 4, tier: 5, unlockSummary: '16 Admins · Unlocks OG Imperial Background' },
  { level: 25, title: 'Diamond Dynasty', requiredExp: 376_490_000, seats: 15, adminSlots: 16, bgUnlockCount: 14, coOwnerSlots: 5, tier: 6, unlockSummary: 'Tier 6 · 5th Co-Owner Slot Unlocked' },
  { level: 26, title: 'Black Diamond Hall', requiredExp: 489_440_000, seats: 15, adminSlots: 17, bgUnlockCount: 15, coOwnerSlots: 5, tier: 6, unlockSummary: '17 Admins · Unlocks Black Diamond Background' },
  { level: 27, title: 'Violet Winged Empire', requiredExp: 636_270_000, seats: 15, adminSlots: 17, bgUnlockCount: 15, coOwnerSlots: 5, tier: 6, unlockSummary: 'Imperial Winged Shield Discovery Badge' },
  { level: 28, title: 'OG Elite Sanctuary', requiredExp: 827_150_000, seats: 15, adminSlots: 18, bgUnlockCount: 16, coOwnerSlots: 5, tier: 6, unlockSummary: '18 Admins · Unlocks OG Elite Background' },
  { level: 29, title: 'Royal Obsidian Hall', requiredExp: 1_075_300_000, seats: 15, adminSlots: 19, bgUnlockCount: 17, coOwnerSlots: 5, tier: 6, unlockSummary: '19 Admins · Unlocks Royal Obsidian Background' },
  { level: 30, title: 'OG Legendary Apex', requiredExp: 1_397_890_000, seats: 15, adminSlots: 20, bgUnlockCount: 18, coOwnerSlots: 6, tier: 7, unlockSummary: 'Tier 7 Ultimate · Custom Room ID · 20 Admins · 6 Co-Owners · OG Legendary BG' },
];

export const ROOM_LEVEL_INFO: RoomLevelInfo[] = ROOM_LEVEL_TABLE.map((entry) => ({
  level: entry.level,
  title: entry.title,
  requiredExp: entry.requiredExp,
  seats: entry.seats,
  memberLimit: entry.seats >= 15 ? '15 Seats' : '10 Seats',
  adminSlots: entry.adminSlots,
  bgUnlockCount: entry.bgUnlockCount,
  coOwnerSlots: entry.coOwnerSlots,
  tier: entry.tier,
  unlockSummary: entry.unlockSummary,
}));

export function getRoomLevelConfigEntry(roomLevel: number): RoomLevelProgressionEntry {
  const lvl = Math.max(1, Math.min(30, Math.floor(Number(roomLevel || 1))));
  return ROOM_LEVEL_TABLE[lvl - 1] ?? ROOM_LEVEL_TABLE[0];
}

export function getAdminSlotCount(roomLevel: number): number {
  return getRoomLevelConfigEntry(roomLevel).adminSlots;
}

export function getCoOwnerSlotCount(roomLevel: number): number {
  return getRoomLevelConfigEntry(roomLevel).coOwnerSlots;
}

export function getSeatCapacityForRoomLevel(roomLevel: number, isOfficial = false): number {
  if (isOfficial) return 15;
  return getRoomLevelConfigEntry(roomLevel).seats;
}

export function getRoomNextExp(roomLevel: number): number {
  const lvl = Math.max(1, Math.min(30, Math.floor(Number(roomLevel || 1))));
  const next = ROOM_LEVEL_TABLE.find((r) => r.level === lvl + 1);
  return next ? next.requiredExp : ROOM_LEVEL_TABLE[29].requiredExp;
}

export const DEFAULT_ROOM_HIGH_LEVEL_BENEFITS = ROOM_LEVEL_TABLE.slice(20).map((entry) => ({
  level: entry.level,
  title: entry.title,
  unlockSummary: entry.unlockSummary,
  adminSlots: entry.adminSlots,
  maxCoOwners: entry.coOwnerSlots,
  perks: [
    `${entry.seats} Voice Seats · ${entry.adminSlots} Admin Slots · ${entry.coOwnerSlots} Co-Owner Slots (Tier ${entry.tier})`,
    entry.unlockSummary,
    entry.level >= 30
      ? 'Unlocks Custom Room ID editing + OG Legendary Room Theme'
      : `Unlocks ${entry.bgUnlockCount} Room Backgrounds + Animated Seats`,
  ],
  badgeHighlightColor: entry.level >= 30 ? '#F59E0B' : entry.level >= 25 ? '#A855F7' : '#38BDF8',
}));

export const ROOM_BACKGROUND_THEMES: RoomBackgroundTheme[] = [
  {
    id: 'bg-lv1-midnight-black',
    name: 'Midnight Black',
    gradient: 'linear-gradient(160deg, #06070B 0%, #0D1017 52%, #050609 100%)',
    accent: '#94A3B8',
    ambiance: 'indigo',
    minLevel: 1,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 1,
  },
  {
    id: 'bg-lv1-royal-charcoal',
    name: 'Royal Charcoal',
    gradient: 'linear-gradient(160deg, #0B0C10 0%, #171920 52%, #090A0E 100%)',
    accent: '#CBD5E1',
    ambiance: 'indigo',
    minLevel: 1,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 2,
  },
  {
    id: 'bg-lv2-og-classic',
    name: 'OG Classic',
    gradient: 'linear-gradient(160deg, #08090F 0%, #141824 52%, #07080D 100%)',
    accent: '#F59E0B',
    ambiance: 'indigo',
    minLevel: 2,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 3,
  },
  {
    id: 'bg-lv3-deep-ocean',
    name: 'Deep Ocean',
    gradient: 'linear-gradient(160deg, #040B16 0%, #0A1D33 52%, #040914 100%)',
    accent: '#38BDF8',
    ambiance: 'indigo',
    minLevel: 3,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 4,
  },
  {
    id: 'bg-lv3-imperial-grey',
    name: 'Imperial Grey',
    gradient: 'linear-gradient(160deg, #0C0E12 0%, #1D212A 52%, #090B0F 100%)',
    accent: '#E2E8F0',
    ambiance: 'indigo',
    minLevel: 3,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 5,
  },
  {
    id: 'bg-lv6-og-royal-gold',
    name: 'OG Royal Gold',
    gradient: 'linear-gradient(160deg, #100B05 0%, #261B0A 52%, #0B0804 100%)',
    accent: '#FBBF24',
    ambiance: 'saffron',
    minLevel: 6,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 6,
  },
  {
    id: 'bg-lv8-velvet-purple',
    name: 'Velvet Purple',
    gradient: 'linear-gradient(160deg, #0D0718 0%, #201038 52%, #090512 100%)',
    accent: '#A855F7',
    ambiance: 'indigo',
    minLevel: 8,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 7,
  },
  {
    id: 'bg-lv10-og-midnight-palace',
    name: 'OG Midnight Palace',
    gradient: 'linear-gradient(160deg, #060918 0%, #111C3A 52%, #050712 100%)',
    accent: '#F59E0B',
    ambiance: 'indigo',
    minLevel: 10,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 8,
  },
  {
    id: 'bg-lv12-emerald-luxury',
    name: 'Emerald Luxury',
    gradient: 'linear-gradient(160deg, #04120E 0%, #0A271E 52%, #030D0A 100%)',
    accent: '#10B981',
    ambiance: 'emerald',
    minLevel: 12,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 9,
  },
  {
    id: 'bg-lv14-og-silver-edition',
    name: 'OG Silver Edition',
    gradient: 'linear-gradient(160deg, #0B0D12 0%, #1F242E 52%, #08090D 100%)',
    accent: '#E2E8F0',
    ambiance: 'indigo',
    minLevel: 14,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 10,
  },
  {
    id: 'bg-lv16-royal-marble',
    name: 'Royal Marble',
    gradient: 'linear-gradient(160deg, #0A0A0C 0%, #19191E 52%, #070709 100%)',
    accent: '#D4AF37',
    ambiance: 'saffron',
    minLevel: 16,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 11,
  },
  {
    id: 'bg-lv18-og-platinum',
    name: 'OG Platinum',
    gradient: 'linear-gradient(160deg, #080A10 0%, #1A202C 52%, #06080D 100%)',
    accent: '#93C5FD',
    ambiance: 'indigo',
    minLevel: 18,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 12,
  },
  {
    id: 'bg-lv22-dark-sapphire',
    name: 'Dark Sapphire',
    gradient: 'linear-gradient(160deg, #040817 0%, #0D1B44 52%, #030612 100%)',
    accent: '#60A5FA',
    ambiance: 'indigo',
    minLevel: 22,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 13,
  },
  {
    id: 'bg-lv24-og-imperial',
    name: 'OG Imperial',
    gradient: 'linear-gradient(160deg, #12060B 0%, #2C0D18 52%, #0B0407 100%)',
    accent: '#F59E0B',
    ambiance: 'crimson',
    minLevel: 24,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 14,
  },
  {
    id: 'bg-lv26-black-diamond',
    name: 'Black Diamond',
    gradient: 'linear-gradient(160deg, #050507 0%, #14161D 52%, #040406 100%)',
    accent: '#67E8F9',
    ambiance: 'indigo',
    minLevel: 26,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 15,
  },
  {
    id: 'bg-lv28-og-elite',
    name: 'OG Elite',
    gradient: 'linear-gradient(160deg, #0D060D 0%, #231026 52%, #08040A 100%)',
    accent: '#F43F5E',
    ambiance: 'crimson',
    minLevel: 28,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 16,
  },
  {
    id: 'bg-lv29-royal-obsidian',
    name: 'Royal Obsidian',
    gradient: 'linear-gradient(160deg, #040406 0%, #121216 52%, #030305 100%)',
    accent: '#A1A1AA',
    ambiance: 'indigo',
    minLevel: 29,
    isFreeRoomReward: true,
    isBranded: false,
    sortOrder: 17,
  },
  {
    id: 'bg-lv30-og-legendary',
    name: 'OG Legendary',
    gradient: 'linear-gradient(160deg, #0F0806 0%, #27150E 52%, #090505 100%)',
    accent: '#FDE047',
    ambiance: 'saffron',
    minLevel: 30,
    isFreeRoomReward: true,
    isBranded: true,
    sortOrder: 18,
  },
];

export const ROOM_BACKGROUND_LEVEL_UNLOCKS: Record<string, number> = Object.fromEntries(
  ROOM_BACKGROUND_THEMES.map((b) => [b.id, b.minLevel ?? 1])
);

export function getRoomBackgroundRequiredLevel(bgId: string): number {
  const normalized = bgId === 'bg-velocity-royal'
    ? 'bg-lv1-midnight-black'
    : bgId === 'bg-velocity-neon'
      ? 'bg-lv3-deep-ocean'
      : bgId === 'bg-velocity-gold'
        ? 'bg-lv6-og-royal-gold'
        : bgId === 'bg-velocity-cyber'
          ? 'bg-lv10-og-midnight-palace'
          : bgId === 'bg-velocity-celestial'
            ? 'bg-lv12-emerald-luxury'
            : bgId;
  return ROOM_BACKGROUND_LEVEL_UNLOCKS[normalized] ?? 1;
}

export function isRoomBackgroundUnlocked(bgId: string, roomLevel: number): boolean {
  return roomLevel >= getRoomBackgroundRequiredLevel(bgId);
}

export const COIN_PACKAGES: CoinPackage[] = [
  {
    id: 'pkg-first-5m',
    coins: 5_000_000,
    baseCoins: 2_000_000,
    bonusCoins: 3_000_000,
    label: '5 Million',
    priceInr: 99,
    highlight: 'First Top Up',
    isFirstTopupBonus: true,
    bonusTag: 'First Top Up',
  },
  { id: 'pkg-2m', coins: 2_000_000, label: '2 Million', priceInr: 99 },
  { id: 'pkg-5m', coins: 5_000_000, label: '5 Million', priceInr: 199 },
  { id: 'pkg-15m', coins: 15_000_000, label: '15 Million', priceInr: 499 },
  { id: 'pkg-33m', coins: 33_000_000, label: '33 Million', priceInr: 999 },
  { id: 'pkg-70m', coins: 70_000_000, label: '70 Million', priceInr: 1999 },
];

export const VIP_PLANS: VipPlan[] = [
  {
    id: 'vip-first-7d',
    name: '7 Days',
    durationDays: 7,
    priceInr: 49,
    grantedVipLevel: 1,
    perks: [
      'First VIP Offer · One-Time Only',
      'Starts at VIP 1 (7 Days Validity)',
      'Earn 1 VIP Point per 100 Coins spent on eligible gifts',
    ],
  },
  {
    id: 'vip-10d',
    name: '10 Days',
    durationDays: 10,
    priceInr: 49,
    grantedVipLevel: 1,
    perks: [
      'Starts at VIP 1 (10 Days Validity)',
      'Earn 1 VIP Point per 100 Coins spent on eligible gifts',
      'Renewal extends validity & preserves earned level',
    ],
  },
  {
    id: 'vip-1m',
    name: '1 Month',
    durationDays: 30,
    priceInr: 199,
    grantedVipLevel: 1,
    perks: [
      'Starts at VIP 1 (30 Days Validity)',
      'Earn 1 VIP Point per 100 Coins spent on eligible gifts',
      'Renewal extends validity & stops decay (preserves earned level)',
    ],
  },
  {
    id: 'vip-3m',
    name: '3 Month',
    durationDays: 90,
    priceInr: 499,
    grantedVipLevel: 1,
    perks: [
      'Starts at VIP 1 (90 Days Validity)',
      'Earn 1 VIP Point per 100 Coins spent on eligible gifts',
      'Renewal extends validity & stops decay (preserves earned level)',
    ],
  },
  {
    id: 'vip-6m',
    name: '6 Month',
    durationDays: 180,
    priceInr: 899,
    grantedVipLevel: 1,
    perks: [
      'Starts at VIP 1 (180 Days Validity)',
      'Earn 1 VIP Point per 100 Coins spent on eligible gifts',
      'Renewal extends validity & stops decay (preserves earned level)',
    ],
  },
  {
    id: 'vip-1y',
    name: '1 Years',
    durationDays: 365,
    priceInr: 1699,
    grantedVipLevel: 1,
    perks: [
      'Starts at VIP 1 (365 Days Validity)',
      'Earn 1 VIP Point per 100 Coins spent on eligible gifts',
      'Renewal extends validity & stops decay (preserves earned level)',
    ],
  },
];

export const TOKEN_SHOP_ITEMS: ShopItem[] = [
  {
    id: 'token-1',
    name: 'Paper Airplane Token',
    category: 'token',
    priceCoins: 1_500,
    previewColor: '#38BDF8',
    description: 'Luminous azure paper airplane Tag Token (+300 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_1.webp',
    tokenNumber: 1,
    styleVariant: 'Tag Token',
    sortOrder: 1,
  },
  {
    id: 'token-2',
    name: 'Royal Crown Token',
    category: 'token',
    priceCoins: 5_000,
    previewColor: '#F59E0B',
    description: 'Crimson & gold jeweled Royal Crown Tag Token (+1,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_2.webp',
    tokenNumber: 2,
    styleVariant: 'Tag Token',
    sortOrder: 2,
  },
  {
    id: 'token-3',
    name: 'Winged Heart Crown Token',
    category: 'token',
    priceCoins: 6_000,
    previewColor: '#C084FC',
    description: 'Seraphic white wings with amethyst crystal heart & crown (+1,200 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_3.webp',
    tokenNumber: 3,
    styleVariant: 'Tag Token',
    sortOrder: 3,
  },
  {
    id: 'token-4',
    name: 'Fire Dragon Token',
    category: 'token',
    priceCoins: 8_000,
    previewColor: '#F97316',
    description: 'Blazing obsidian flame dragon Tag Token (+1,600 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_4.webp',
    tokenNumber: 4,
    styleVariant: 'Tag Token',
    sortOrder: 4,
  },
  {
    id: 'token-5',
    name: 'Blue Butterfly Token',
    category: 'token',
    priceCoins: 10_000,
    previewColor: '#60A5FA',
    description: 'Iridescent sapphire morpho butterfly Tag Token (+2,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_5.webp',
    tokenNumber: 5,
    styleVariant: 'Tag Token',
    sortOrder: 5,
  },
  {
    id: 'token-6',
    name: 'Supercar Token',
    category: 'token',
    priceCoins: 15_000,
    previewColor: '#22D3EE',
    description: 'Neon hypercar Tag Token (+3,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_6.webp',
    tokenNumber: 6,
    styleVariant: 'Tag Token',
    sortOrder: 6,
  },
  {
    id: 'token-7',
    name: 'Sportbike Token',
    category: 'token',
    priceCoins: 15_000,
    previewColor: '#EF4444',
    description: 'Blazing scarlet racing superbike Tag Token (+3,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_7.webp',
    tokenNumber: 7,
    styleVariant: 'Tag Token',
    sortOrder: 7,
  },
  {
    id: 'token-8',
    name: 'Fairy Castle Token',
    category: 'token',
    priceCoins: 20_000,
    previewColor: '#A855F7',
    description: 'Starlight sky citadel Tag Token (+4,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_8.webp',
    tokenNumber: 8,
    styleVariant: 'Tag Token',
    sortOrder: 8,
  },
  {
    id: 'token-9',
    name: 'Crowned Lion Token',
    category: 'token',
    priceCoins: 25_000,
    previewColor: '#FBBF24',
    description: 'Roaring sovereign golden lion Tag Token (+5,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_9.webp',
    tokenNumber: 9,
    styleVariant: 'Tag Token',
    sortOrder: 9,
  },
  {
    id: 'token-10',
    name: 'Rainbow Unicorn Token',
    category: 'token',
    priceCoins: 30_000,
    previewColor: '#E879F9',
    description: 'Mythic prismatic Rainbow Unicorn Tag Token (+6,000 Charm when accepted).',
    imageUrl: '/assets/cutouts/tokens/token_10.webp',
    tokenNumber: 10,
    styleVariant: 'Tag Token',
    sortOrder: 10,
  },
];

// 16 Animated Moving Rings (600K-5M, categorized: Royal / Luxury / VIP / Special Rings) + 10 Tag Tokens + 20 Seat Frames + Voice Room Effects
export const SHOP_ITEMS: ShopItem[] = [
  // 16 New Moving Rings (600,000 to 5,000,000 Coins)
  { id: 'ring-1', name: 'Phoenix Crimson Crown Ring', category: 'ring', priceCoins: 600_000, previewColor: '#EF4444', description: 'Golden royal band with blazing crimson phoenix wings and ruby gems.', ringNumber: 1, styleVariant: 'Royal' },
  { id: 'ring-2', name: 'Frost Angel Wing Ring', category: 'ring', priceCoins: 750_000, previewColor: '#38BDF8', description: 'Frost silver crown flanked by luminous azure angel wings.', ringNumber: 2, styleVariant: 'Royal' },
  { id: 'ring-3', name: 'Neon Orbit Heart Ring', category: 'ring', priceCoins: 900_000, previewColor: '#E879F9', description: 'Faceted magenta crystal heart orbited by glowing neon violet rings.', ringNumber: 3, styleVariant: 'Special Rings' },
  { id: 'ring-4', name: 'Obsidian Valkyrie Wing Ring', category: 'ring', priceCoins: 1_050_000, previewColor: '#A855F7', description: 'Obsidian feathered crown ring inlaid with a deep amethyst crest.', ringNumber: 4, styleVariant: 'Royal' },
  { id: 'ring-5', name: 'Velvet Rose Petals Ring', category: 'ring', priceCoins: 1_200_000, previewColor: '#FB7185', description: '24K gold band crowned with a blooming crimson rose and drifting petals.', ringNumber: 5, styleVariant: 'Luxury' },
  { id: 'ring-6', name: 'Neko Paw Amethyst Ring', category: 'ring', priceCoins: 1_400_000, previewColor: '#C084FC', description: 'Playful white kitty cradling a glowing amethyst paw ring.', ringNumber: 6, styleVariant: 'Special Rings' },
  { id: 'ring-7', name: 'Solar Flame Dragon Ring', category: 'ring', priceCoins: 1_600_000, previewColor: '#F97316', description: 'Sculpted golden fire dragon coiling around an eternal solar band.', ringNumber: 7, styleVariant: 'Luxury' },
  { id: 'ring-8', name: 'Azure Morpho Butterfly Ring', category: 'ring', priceCoins: 1_850_000, previewColor: '#3B82F6', description: 'Iridescent cobalt morpho butterfly shimmering on a platinum band.', ringNumber: 8, styleVariant: 'Luxury' },
  { id: 'ring-9', name: 'Cosmic Saturn Nebula Ring', category: 'ring', priceCoins: 2_100_000, previewColor: '#818CF8', description: 'Astral nebula orb encircled by twin golden starlight rings.', ringNumber: 9, styleVariant: 'Special Rings' },
  { id: 'ring-10', name: 'Seraphic Halo Wings Ring', category: 'ring', priceCoins: 2_400_000, previewColor: '#93C5FD', description: 'Radiant seraphic angel wings crowned with a golden halo and sapphire.', ringNumber: 10, styleVariant: 'VIP' },
  { id: 'ring-11', name: 'Royal Amethyst Tiara Ring', category: 'ring', priceCoins: 2_750_000, previewColor: '#A855F7', description: 'Sovereign silver tiara ring crowned with faceted ice sapphires.', ringNumber: 11, styleVariant: 'Royal' },
  { id: 'ring-12', name: 'Glacial Snowflake Crown Ring', category: 'ring', priceCoins: 3_100_000, previewColor: '#67E8F9', description: 'Precision-cut frost snowflake ring radiating winter diamond sparkles.', ringNumber: 12, styleVariant: 'VIP' },
  { id: 'ring-13', name: 'Midnight Thorn Rose Ring', category: 'ring', priceCoins: 3_500_000, previewColor: '#7E22CE', description: 'Thorny silver band blooming with midnight violet roses.', ringNumber: 13, styleVariant: 'Luxury' },
  { id: 'ring-14', name: 'Cyber Equalizer Pulse Ring', category: 'ring', priceCoins: 4_000_000, previewColor: '#22D3EE', description: 'Neon cyan-magenta soundwave equalizer ring with a luminous music note.', ringNumber: 14, styleVariant: 'Special Rings' },
  { id: 'ring-15', name: 'Emerald Bamboo Panda Ring', category: 'ring', priceCoins: 4_500_000, previewColor: '#4ADE80', description: 'Charming panda perched atop a jade-accented silver bamboo band.', ringNumber: 15, styleVariant: 'VIP' },
  { id: 'ring-16', name: 'Shooting Starlight Sovereign Ring', category: 'ring', priceCoins: 5_000_000, previewColor: '#FDE047', description: 'Supreme 5M golden comet starlight ring for eternal CP royalty.', ringNumber: 16, styleVariant: 'VIP' },

  // 10 Tag Tokens (1,500 to 30,000 Coins · 1 Charm per 5 Coins)
  ...TOKEN_SHOP_ITEMS,

  // 20 Seat Frames (transparent cutouts, 3-day duration, 200K to 2M Coins)
  { id: 'frame-1', name: 'Royal Sapphire Crown Frame', category: 'frame', priceCoins: 200_000, previewColor: '#38BDF8', description: 'Blue-winged sovereign crown framing your mic seat & DP.', seatFrameNumber: 1, durationDays: 3 },
  { id: 'frame-2', name: 'Diamond Ice Crystal Frame', category: 'frame', priceCoins: 300_000, previewColor: '#67E8F9', description: 'Glacial crystalline frost halo crowned with an ice diamond.', seatFrameNumber: 2, durationDays: 3 },
  { id: 'frame-3', name: 'Crimson Rose Wreath Frame', category: 'frame', priceCoins: 400_000, previewColor: '#EF4444', description: 'Velvet red roses twined around a golden royal wreath.', seatFrameNumber: 3, durationDays: 3 },
  { id: 'frame-4', name: 'Winged Star Crest Frame', category: 'frame', priceCoins: 500_000, previewColor: '#FBBF24', description: 'Golden laurel & azure wings topped with a champion star.', seatFrameNumber: 4, durationDays: 3 },
  { id: 'frame-5', name: 'Amethyst Dragon Coil Frame', category: 'frame', priceCoins: 600_000, previewColor: '#A855F7', description: 'Fierce neon-purple cyber dragon coiling around your seat.', seatFrameNumber: 5, durationDays: 3 },
  { id: 'frame-6', name: 'Sakura Neko Ears Frame', category: 'frame', priceCoins: 700_000, previewColor: '#F472B6', description: 'Playful glowing pink cat ears and paw gems.', seatFrameNumber: 6, durationDays: 3 },
  { id: 'frame-7', name: 'Solar Flame Dragon Frame', category: 'frame', priceCoins: 800_000, previewColor: '#F97316', description: 'Blazing golden-crimson fire dragon circling your portrait.', seatFrameNumber: 7, durationDays: 3 },
  { id: 'frame-8', name: 'Azure Morpho Garden Frame', category: 'frame', priceCoins: 900_000, previewColor: '#3B82F6', description: 'Luminous blue butterflies & sakura blossoms on your mic.', seatFrameNumber: 8, durationDays: 3 },
  { id: 'frame-9', name: 'Seraphic Halo Wings Frame', category: 'frame', priceCoins: 1_000_000, previewColor: '#FDE68A', description: 'White angel wings and golden star halo.', seatFrameNumber: 9, durationDays: 3 },
  { id: 'frame-10', name: 'Obsidian Ruby Crown Frame', category: 'frame', priceCoins: 1_100_000, previewColor: '#DC2626', description: 'Gothic silver-steel crown encrusted with dark rubies.', seatFrameNumber: 10, durationDays: 3 },
  { id: 'frame-11', name: 'Bamboo Panda Guardian Frame', category: 'frame', priceCoins: 1_200_000, previewColor: '#4ADE80', description: 'Adorable bamboo panda hugging your voice seat.', seatFrameNumber: 11, durationDays: 3 },
  { id: 'frame-12', name: 'Valkyrie Wing Crest Frame', category: 'frame', priceCoins: 1_300_000, previewColor: '#9333EA', description: 'Crystal violet valkyrie wings with silver chains.', seatFrameNumber: 12, durationDays: 3 },
  { id: 'frame-13', name: 'Sovereign Golden Stars Frame', category: 'frame', priceCoins: 1_400_000, previewColor: '#F59E0B', description: 'Radiant constellation of 24K golden stars.', seatFrameNumber: 13, durationDays: 3 },
  { id: 'frame-14', name: 'Tidal Dolphin Wave Frame', category: 'frame', priceCoins: 1_500_000, previewColor: '#0EA5E9', description: 'Ocean crest wave with a leaping luminous dolphin.', seatFrameNumber: 14, durationDays: 3 },
  { id: 'frame-15', name: 'Blossom Sakura Ring Frame', category: 'frame', priceCoins: 1_600_000, previewColor: '#EC4899', description: 'Full ring of radiant spring sakura petals.', seatFrameNumber: 15, durationDays: 3 },
  { id: 'frame-16', name: 'Neon DJ Beats Frame', category: 'frame', priceCoins: 1_700_000, previewColor: '#38BDF8', description: 'Glowing cyber headphones & music equalizer waves.', seatFrameNumber: 16, durationDays: 3 },
  { id: 'frame-17', name: 'Kitsune Blossom Mask Frame', category: 'frame', priceCoins: 1_800_000, previewColor: '#F43F5E', description: 'Mystic scarlet kitsune spirit mask & camellia flowers.', seatFrameNumber: 17, durationDays: 3 },
  { id: 'frame-18', name: 'Imperial Lion Laurel Frame', category: 'frame', priceCoins: 1_900_000, previewColor: '#D97706', description: 'Crowned golden lion crest wreathed in victory laurels.', seatFrameNumber: 18, durationDays: 3 },
  { id: 'frame-19', name: 'Pink Ribbon Heart Frame', category: 'frame', priceCoins: 1_950_000, previewColor: '#F472B6', description: 'Floating heart-shaped pink aura tied with a satin bow.', seatFrameNumber: 19, durationDays: 3 },
  { id: 'frame-20', name: 'Immortal Phoenix Crest Frame', category: 'frame', priceCoins: 2_000_000, previewColor: '#FBBF24', description: 'Supreme blazing golden phoenix wings for room legends.', seatFrameNumber: 20, durationDays: 3 },

  // Voice Room Entrance Effects (Flame, Throne, Crab, Car, River, Golden Place)
  { id: 'entry-golden-flame', name: 'Golden Flame Entry', category: 'entry', priceCoins: 80_000, previewColor: '#FBBF24', description: 'Blazing golden flame ribbon with your VIP badge & colored name.', styleVariant: 'flame' },
  { id: 'entry-throne', name: 'Royal Throne Entry', category: 'entry', priceCoins: 140_000, previewColor: '#EF4444', description: 'Grand imperial throne entrance alert across the room.', styleVariant: 'throne' },
  { id: 'entry-car', name: 'Luxury Car Entry', category: 'entry', priceCoins: 180_000, previewColor: '#38BDF8', description: 'Sleek neon supercar streaks across the stage on VIP entry.', styleVariant: 'car' },
  { id: 'entry-river', name: 'Crystal River Entry', category: 'entry', priceCoins: 160_000, previewColor: '#22D3EE', description: 'Shimmering azure river wave banner announces your arrival.', styleVariant: 'river' },
  { id: 'entry-golden-palace', name: 'Golden Place Entry', category: 'entry', priceCoins: 240_000, previewColor: '#FDE047', description: 'Radiant Golden Place archway entrance with royal sparkles.', styleVariant: 'golden-palace' },
  { id: 'entry-crab', name: 'Red Crab Entry', category: 'entry', priceCoins: 110_000, previewColor: '#F97316', description: 'Playful neon coral crab entrance spectacle.', styleVariant: 'crab' },

  // Seat Effects
  { id: 'seatfx-blazing-fire', name: 'Blazing Fire Seat FX', category: 'seat-fx', priceCoins: 95_000, previewColor: '#F97316', description: 'Blazing amber flames pulsing around your active mic seat.' },
  { id: 'seatfx-astral-halo', name: 'Astral Pulse Seat FX', category: 'seat-fx', priceCoins: 130_000, previewColor: '#38BDF8', description: 'Dual cyan harmonic rings radiating as you speak.' },

  // Premium Room Backgrounds (Shop Purchasable)
  { id: 'room-bg-obsidian-crown', name: 'Obsidian Crown Stage', category: 'room-theme', priceCoins: 180_000, previewColor: '#F59E0B', description: 'Luxury obsidian-gold room stage background usable regardless of Room Level.', durationDays: 7, styleVariant: 'obsidian-gold' },
  { id: 'room-bg-velvet-rose', name: 'Velvet Rose Suite', category: 'room-theme', priceCoins: 240_000, previewColor: '#FB7185', description: 'Deep rose-slate velvet room stage background for intimate voice nights.', durationDays: 15, styleVariant: 'velvet-rose' },
  { id: 'room-bg-imperial-aurora', name: 'Imperial Platinum Lounge', category: 'room-theme', priceCoins: 420_000, previewColor: '#38BDF8', description: 'Permanent luxury platinum marble lounge room theme.', styleVariant: 'platinum-lounge' },

  // Room Chat Bubbles (Voice Room chat)
  { id: 'rbubble-royal-gold', name: 'Royal Gold Room Bubble', category: 'room-bubble', priceCoins: 85_000, previewColor: '#FBBF24', description: 'Gilded metallic trim chat bubble for Voice Room chat.', durationDays: 7, styleVariant: 'royal-gold' },
  { id: 'rbubble-cyber-pulse', name: 'Cyber Pulse Room Bubble', category: 'room-bubble', priceCoins: 110_000, previewColor: '#22D3EE', description: 'Neon cyan luminous border chat bubble in Voice Rooms.', durationDays: 7, styleVariant: 'cyber-pulse' },
  { id: 'rbubble-crimson-velvet', name: 'Crimson Velvet Room Bubble', category: 'room-bubble', priceCoins: 160_000, previewColor: '#FB7185', description: 'Rich dark crimson luxury chat bubble for Room chat.', durationDays: 15, styleVariant: 'crimson-velvet' },
  { id: 'rbubble-obsidian-star', name: 'Obsidian Starlight Bubble', category: 'room-bubble', priceCoins: 280_000, previewColor: '#A855F7', description: 'Permanent animated shimmer Room Chat Bubble.', styleVariant: 'obsidian-star' },

  // Private Chat Bubbles (1-to-1 DM chat)
  { id: 'pbubble-midnight-gold', name: 'Midnight Gold DM Bubble', category: 'private-bubble', priceCoins: 75_000, previewColor: '#F59E0B', description: 'Refined dark gold-edged Private Chat Bubble visible to both sender & receiver.', durationDays: 7, styleVariant: 'midnight-gold' },
  { id: 'pbubble-sapphire-silk', name: 'Sapphire Silk DM Bubble', category: 'private-bubble', priceCoins: 95_000, previewColor: '#38BDF8', description: 'Deep sapphire translucent DM bubble with silver accent.', durationDays: 7, styleVariant: 'sapphire-silk' },
  { id: 'pbubble-rose-quartz', name: 'Rose Quartz DM Bubble', category: 'private-bubble', priceCoins: 140_000, previewColor: '#F472B6', description: 'Velvet rose-gold Private Chat Bubble for DMs.', durationDays: 15, styleVariant: 'rose-quartz' },
  { id: 'pbubble-imperial-prism', name: 'Imperial Prism DM Bubble', category: 'private-bubble', priceCoins: 260_000, previewColor: '#C084FC', description: 'Permanent luminous prism Private Chat Bubble.', styleVariant: 'imperial-prism' },
];

export const DEFAULT_VIP_FEATURE_UNLOCKS = [
  { key: 'customFrame', label: 'Custom Profile Frame', description: 'Allow uploading or equipping custom profile frames.', minVipLevel: 10, enabled: true },
  { key: 'customGifts3Monthly', label: '3 Custom Gifts / Month', description: 'Allow submitting up to 3 custom global gifts per month.', minVipLevel: 12, enabled: true },
  { key: 'customOgPacketCover', label: 'Custom OG Packet Cover', description: 'Allow choosing exclusive & custom OG Packet cover styles.', minVipLevel: 8, enabled: true },
  { key: 'customRainCover', label: 'Custom Rain Cover', description: 'Allow custom OG Packet falling envelope theme in rooms.', minVipLevel: 10, enabled: true },
  { key: 'customUserId', label: 'Custom User ID', description: 'Allow setting a custom vanity numeric/alphanumeric Public ID.', minVipLevel: 14, enabled: true },
  { key: 'customTitleOnProfile', label: 'Custom Title on Profile', description: 'Display VIP custom titles & exclusive profile showcase.', minVipLevel: 9, enabled: true },
  { key: 'hideGuardList', label: 'Hide Guard List', description: 'Privacy option to hide Top Guard supporters list on public profile.', minVipLevel: 11, enabled: true },
  { key: 'create2PermanentRooms', label: 'Create 2 Permanent Rooms', description: 'Create up to 2 permanent personal voice rooms instead of 1.', minVipLevel: 13, enabled: true },
] as const;

export const OFFICIAL_ADMIN_FRAME_ID = 'frame-official-admin';
export const OFFICIAL_ADMIN_FRAME_URL =
  '/assets/aistudio/file_0000000078188211bbce13facdb4083b_d33d80bf.png';
export const OFFICIAL_ADMIN_FRAME_GIF_URL = OFFICIAL_ADMIN_FRAME_URL;

export function isOfficialAppAdminRole(role?: string | null): boolean {
  return role === 'admin' || role === 'super_admin';
}

export const OFFICIAL_ADMIN_FRAME_META: ShopItem = {
  id: OFFICIAL_ADMIN_FRAME_ID,
  name: 'OG VELOCITY Official Frame',
  category: 'frame',
  priceCoins: 0,
  previewColor: '#F59E0B',
  description:
    'Exclusive lifetime OG VELOCITY OFFICIAL emblem permanently assigned to authorized Official Admins and Super Admins.',
  imageUrl: OFFICIAL_ADMIN_FRAME_URL,
  styleVariant: 'official-admin',
  sortOrder: 0,
};

export const NEWBIE_WELCOME_FRAME_ID = 'frame-newbie-welcome';
export const NEWBIE_WELCOME_FRAME_URL =
  '/assets/aistudio/file_00000000300c82118c21d0b99277b1a1_366f583d.png';

export const NEWBIE_WELCOME_FRAME_META: ShopItem = {
  id: NEWBIE_WELCOME_FRAME_ID,
  name: 'Newbie Welcome Frame',
  category: 'frame',
  priceCoins: 0,
  previewColor: '#22D3EE',
  description: 'Exclusive 3-day welcome profile frame automatically gifted to newly registered OG VELOCITY members.',
  imageUrl: NEWBIE_WELCOME_FRAME_URL,
  durationDays: 3,
  styleVariant: 'newbie-welcome',
  sortOrder: 1,
};

const dynamicShopItemImageCache = new Map<string, string>();
const personalCustomFrameCache = new Map<string, string>();

export function registerCustomProfileFrameImage(itemId: string, imageUrl: string) {
  if (itemId && imageUrl) {
    personalCustomFrameCache.set(itemId, imageUrl);
  }
}

export function setDynamicShopItemsCache(items: ShopItem[]) {
  dynamicShopItemImageCache.clear();
  for (const item of items) {
    if (item.id && item.imageUrl && item.id !== OFFICIAL_ADMIN_FRAME_ID) {
      dynamicShopItemImageCache.set(item.id, item.imageUrl);
    }
  }
}

export function getCustomShopItemImage(itemId?: string | null): string | undefined {
  if (!itemId) return undefined;
  if (itemId === OFFICIAL_ADMIN_FRAME_ID) return OFFICIAL_ADMIN_FRAME_URL;
  if (itemId === NEWBIE_WELCOME_FRAME_ID) return NEWBIE_WELCOME_FRAME_URL;
  return personalCustomFrameCache.get(itemId) ?? dynamicShopItemImageCache.get(itemId);
}

export const CUSTOM_TITLE_CACHE_VERSION = '20261217t1';

export const LEGACY_CUSTOM_TITLE_ALIASES: Record<string, string> = {
  owner: 'weekly_star',
  richie_rich: 'rich_user',
  rank_toper: 'ranking_topper',
  rank_topper: 'ranking_topper',
};

export const CUSTOM_TITLE_DEFS: Array<{
  id: CustomTitleId;
  label: string;
  imageUrl: string;
}> = [
  { id: 'pk_king', label: 'PK KING', imageUrl: `/assets/titles/pk_king.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'hoster', label: 'HOSTER', imageUrl: `/assets/titles/hoster.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'singer', label: 'SINGER', imageUrl: `/assets/titles/singer.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'cp_master', label: 'CP MASTER', imageUrl: `/assets/titles/cp_master.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'ranking_topper', label: 'RANKING TOPPER', imageUrl: `/assets/titles/ranking_topper.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'best_couple', label: 'BEST COUPLE', imageUrl: `/assets/titles/best_couple.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'vip_master', label: 'VIP MASTER', imageUrl: `/assets/titles/vip_master.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'pk_queen', label: 'PK QUEEN', imageUrl: `/assets/titles/pk_queen.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'admin', label: 'ADMIN', imageUrl: `/assets/titles/admin.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'official', label: 'OFFICIAL', imageUrl: `/assets/titles/official.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'creater', label: 'CREATER', imageUrl: `/assets/titles/creater.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'influencer', label: 'INFLUENCER', imageUrl: `/assets/titles/influencer.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'weekly_star', label: 'WEEKLY STAR', imageUrl: `/assets/titles/weekly_star.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'rich_user', label: 'RICH USER', imageUrl: `/assets/titles/rich_user.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'vip_legend', label: 'VIP LEGEND', imageUrl: `/assets/titles/vip_legend.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'gold_king', label: 'GOLD KING', imageUrl: `/assets/titles/gold_king.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'room_prince', label: 'ROOM PRINCE', imageUrl: `/assets/titles/room_prince.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'room_princess', label: 'ROOM PRINCESS', imageUrl: `/assets/titles/room_princess.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'the_legend', label: 'THE LEGEND', imageUrl: `/assets/titles/the_legend.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'pk_hoster', label: 'PK HOSTER', imageUrl: `/assets/titles/pk_hoster.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'crown_master', label: 'CROWN MASTER', imageUrl: `/assets/titles/crown_master.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'wanted_user', label: 'WANTED USER', imageUrl: `/assets/titles/wanted_user.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'voice_king', label: 'VOICE KING', imageUrl: `/assets/titles/voice_king.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'best_lover', label: 'BEST LOVER', imageUrl: `/assets/titles/best_lover.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'love_birds', label: 'LOVE BIRDS', imageUrl: `/assets/titles/love_birds.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'best_bro', label: 'BEST BRO', imageUrl: `/assets/titles/best_bro.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'top_gifter', label: 'TOP GIFTER', imageUrl: `/assets/titles/top_gifter.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
  { id: 'loyal_partner', label: 'LOYAL PARTNER', imageUrl: `/assets/titles/loyal_partner.png?v=${CUSTOM_TITLE_CACHE_VERSION}` },
];

export const OG_PACKET_COVERS: Array<{
  id: OgPacketCoverStyle;
  label: string;
  imageUrl: string;
  cardBg: string;
  accentBorder: string;
  textColor: string;
  requiredRoomLevel: number;
}> = [
  {
    id: 'default',
    label: 'Default',
    imageUrl: '/assets/packets/og_packet_default.png',
    cardBg: 'linear-gradient(135deg, #B91C1C 0%, #EA580C 100%)',
    accentBorder: 'rgba(253, 224, 71, 0.72)',
    textColor: '#FEF9C3',
    requiredRoomLevel: 1,
  },
  {
    id: 'royal_purple',
    label: 'Royal',
    imageUrl: '/assets/packets/og_packet_royal_purple.png',
    cardBg: 'linear-gradient(135deg, #B45309 0%, #EAB308 100%)',
    accentBorder: 'rgba(254, 240, 138, 0.85)',
    textColor: '#FEF9C3',
    requiredRoomLevel: 12,
  },
  {
    id: 'ocean_blue',
    label: 'Ocean',
    imageUrl: '/assets/packets/og_packet_ocean_blue.png',
    cardBg: 'linear-gradient(135deg, #0369A1 0%, #0EA5E9 100%)',
    accentBorder: 'rgba(186, 230, 253, 0.75)',
    textColor: '#E0F2FE',
    requiredRoomLevel: 18,
  },
  {
    id: 'pink_love',
    label: 'Pink',
    imageUrl: '/assets/packets/og_packet_pink_love.png',
    cardBg: 'linear-gradient(135deg, #BE185D 0%, #EC4899 100%)',
    accentBorder: 'rgba(251, 207, 232, 0.78)',
    textColor: '#FCE7F3',
    requiredRoomLevel: 23,
  },
  {
    id: 'black_gold',
    label: 'Black',
    imageUrl: '/assets/packets/og_packet_black_gold.png',
    cardBg: 'linear-gradient(135deg, #18181B 0%, #3F3116 100%)',
    accentBorder: 'rgba(251, 191, 36, 0.85)',
    textColor: '#FDE68A',
    requiredRoomLevel: 27,
  },
];

export const OG_PACKET_DEFAULT_PACKAGES: OgPacketPackage[] = [
  { id: 'ogp-2m', label: '2M OG Packet', coinsAmount: 2_000_000, priceInr: 99, coverImageUrl: '/assets/packets/og_packet_default.png', active: true, sortOrder: 1 },
  { id: 'ogp-5m', label: '5M OG Packet', coinsAmount: 5_000_000, priceInr: 199, coverImageUrl: '/assets/packets/og_packet_default.png', active: true, sortOrder: 2 },
  { id: 'ogp-15m', label: '15M OG Packet', coinsAmount: 15_000_000, priceInr: 499, coverImageUrl: '/assets/packets/og_packet_default.png', active: true, sortOrder: 3 },
  { id: 'ogp-33m', label: '33M OG Packet', coinsAmount: 33_000_000, priceInr: 999, coverImageUrl: '/assets/packets/og_packet_default.png', active: true, sortOrder: 4 },
  { id: 'ogp-70m', label: '70M OG Packet', coinsAmount: 70_000_000, priceInr: 1999, coverImageUrl: '/assets/packets/og_packet_default.png', active: true, sortOrder: 5 },
];

export const RELATIONSHIP_TAG_THRESHOLDS = [
  0, 15_000, 40_000, 100_000, 200_000, 350_000, 600_000, 800_000, 1_000_000, 1_200_000,
] as const;

export const RELATIONSHIP_TAG_DEFS: Array<{
  key: 'bro' | 'bestie' | 'sister' | 'soulmate' | 'lover' | 'confident';
  label: string;
  emoji: string;
  color: string;
  gradient: string;
}> = [
  { key: 'bro', label: 'Bro', emoji: '🦁', color: '#38BDF8', gradient: 'from-sky-500 to-blue-600' },
  { key: 'bestie', label: 'Bestie', emoji: '🦋', color: '#F472B6', gradient: 'from-pink-500 to-fuchsia-600' },
  { key: 'sister', label: 'Sister', emoji: '🍀', color: '#22C55E', gradient: 'from-emerald-400 to-green-600' },
  { key: 'soulmate', label: 'Soulmate', emoji: '🌙', color: '#A855F7', gradient: 'from-purple-500 to-amber-400' },
  { key: 'lover', label: 'Lover', emoji: '❤️', color: '#FB7185', gradient: 'from-rose-500 to-amber-400' },
  { key: 'confident', label: 'Guardian', emoji: '🛡️', color: '#38BDF8', gradient: 'from-sky-400 to-indigo-600' },
];

export function getRelationshipTagDef(tagType?: string) {
  const clean = String(tagType || '').trim().toLowerCase();
  const normalized =
    clean === 'cp_partner'
      ? 'lover'
      : clean === 'sis'
        ? 'sister'
        : clean === 'soulmates'
          ? 'soulmate'
          : clean === 'guardian'
            ? 'confident'
            : clean;
  return (
    RELATIONSHIP_TAG_DEFS.find((d) => d.key === normalized) ?? RELATIONSHIP_TAG_DEFS[0]
  );
}

export function getRelationshipTagLevelInfo(charmScore: number = 0) {
  let level = 1;
  for (let i = 0; i < RELATIONSHIP_TAG_THRESHOLDS.length; i++) {
    if (charmScore >= RELATIONSHIP_TAG_THRESHOLDS[i]) level = i + 1;
  }
  const currentMin = RELATIONSHIP_TAG_THRESHOLDS[level - 1] ?? 0;
  const nextMin = level < 10 ? RELATIONSHIP_TAG_THRESHOLDS[level] : null;
  const progress = Math.max(0, charmScore - currentMin);
  const stepTotal = nextMin ? Math.max(1, nextMin - currentMin) : 1;
  const percent = nextMin ? Math.min(100, Math.round((progress / stepTotal) * 100)) : 100;
  return { level, currentMin, nextMin, progress, stepTotal, percent };
}

export const CHAT_STICKERS: Array<{
  id: string;
  stickerNumber: number;
  label: string;
  imageUrl: string;
}> = [
  { id: 'stk-1', stickerNumber: 1, label: 'Wave Hi', imageUrl: '/assets/cutouts/stickers/sticker_1.webp' },
  { id: 'stk-2', stickerNumber: 2, label: 'Cute Blush', imageUrl: '/assets/cutouts/stickers/sticker_2.webp' },
  { id: 'stk-3', stickerNumber: 3, label: 'Heart Hug', imageUrl: '/assets/cutouts/stickers/sticker_3.webp' },
  { id: 'stk-4', stickerNumber: 4, label: 'Cheer', imageUrl: '/assets/cutouts/stickers/sticker_4.webp' },
  { id: 'stk-5', stickerNumber: 5, label: 'Laughing', imageUrl: '/assets/cutouts/stickers/sticker_5.webp' },
  { id: 'stk-6', stickerNumber: 6, label: 'Love Eyes', imageUrl: '/assets/cutouts/stickers/sticker_6.webp' },
  { id: 'stk-7', stickerNumber: 7, label: 'Thumbs Up', imageUrl: '/assets/cutouts/stickers/sticker_7.webp' },
  { id: 'stk-8', stickerNumber: 8, label: 'Cry Cute', imageUrl: '/assets/cutouts/stickers/sticker_8.webp' },
  { id: 'stk-9', stickerNumber: 9, label: 'Sleepy', imageUrl: '/assets/cutouts/stickers/sticker_9.webp' },
  { id: 'stk-10', stickerNumber: 10, label: 'Cool Vibes', imageUrl: '/assets/cutouts/stickers/sticker_10.webp' },
  { id: 'stk-11', stickerNumber: 11, label: 'Shy Peek', imageUrl: '/assets/cutouts/stickers/sticker_11.webp' },
  { id: 'stk-12', stickerNumber: 12, label: 'Sparkle', imageUrl: '/assets/cutouts/stickers/sticker_12.webp' },
  { id: 'stk-13', stickerNumber: 13, label: 'Angry Cute', imageUrl: '/assets/cutouts/stickers/sticker_13.webp' },
  { id: 'stk-14', stickerNumber: 14, label: 'Flower Gift', imageUrl: '/assets/cutouts/stickers/sticker_14.webp' },
  { id: 'stk-15', stickerNumber: 15, label: 'Crown Boss', imageUrl: '/assets/cutouts/stickers/sticker_15.webp' },
];

export const ROOM_EMOTES: Array<{
  id: string;
  emoteNumber: number;
  label: string;
  symbol: string;
  imageUrl: string;
  motion: 'bounce' | 'sway' | 'shake' | 'pulse';
}> = [
  { id: 'em-1', emoteNumber: 1, label: 'Panda Namaste', symbol: '🙏', imageUrl: '/assets/emotes/panda_emote_01.webp', motion: 'pulse' },
  { id: 'em-2', emoteNumber: 2, label: 'Panda Cry Laugh', symbol: '😂', imageUrl: '/assets/emotes/panda_emote_02.webp', motion: 'pulse' },
  { id: 'em-3', emoteNumber: 3, label: 'Panda Glow Cheer', symbol: '🎉', imageUrl: '/assets/emotes/panda_emote_03.webp', motion: 'pulse' },
  { id: 'em-4', emoteNumber: 4, label: 'Panda Blow Kiss', symbol: '😘', imageUrl: '/assets/emotes/panda_emote_04.webp', motion: 'pulse' },
  { id: 'em-5', emoteNumber: 5, label: 'Panda Cool Peace', symbol: '😎', imageUrl: '/assets/emotes/panda_emote_05.webp', motion: 'pulse' },
  { id: 'em-6', emoteNumber: 6, label: 'Panda Sleepy', symbol: '😴', imageUrl: '/assets/emotes/panda_emote_06.webp', motion: 'pulse' },
  { id: 'em-7', emoteNumber: 7, label: 'Panda Confused', symbol: '🤔', imageUrl: '/assets/emotes/panda_emote_07.webp', motion: 'pulse' },
  { id: 'em-8', emoteNumber: 8, label: 'Panda Cheeky', symbol: '😜', imageUrl: '/assets/emotes/panda_emote_08.webp', motion: 'pulse' },
  { id: 'em-9', emoteNumber: 9, label: 'Panda Shocked', symbol: '😱', imageUrl: '/assets/emotes/panda_emote_09.webp', motion: 'pulse' },
  { id: 'em-10', emoteNumber: 10, label: 'Panda Sobbing', symbol: '😭', imageUrl: '/assets/emotes/panda_emote_10.webp', motion: 'pulse' },
  { id: 'em-11', emoteNumber: 11, label: 'Panda Swagger', symbol: '🕶️', imageUrl: '/assets/emotes/panda_emote_11.webp', motion: 'pulse' },
  { id: 'em-12', emoteNumber: 12, label: 'Panda Shy Hearts', symbol: '🥰', imageUrl: '/assets/emotes/panda_emote_12.webp', motion: 'pulse' },
  { id: 'em-13', emoteNumber: 13, label: 'Panda Heart Eyes', symbol: '😍', imageUrl: '/assets/emotes/panda_emote_13.webp', motion: 'pulse' },
  { id: 'em-14', emoteNumber: 14, label: 'Panda Surprised', symbol: '😮', imageUrl: '/assets/emotes/panda_emote_14.webp', motion: 'pulse' },
  { id: 'em-15', emoteNumber: 15, label: 'Panda Fiery Rage', symbol: '🤬', imageUrl: '/assets/emotes/panda_emote_15.webp', motion: 'pulse' },
  { id: 'em-16', emoteNumber: 16, label: 'Panda Thug Life', symbol: '🤙', imageUrl: '/assets/emotes/panda_emote_16.webp', motion: 'pulse' },
  { id: 'em-17', emoteNumber: 17, label: 'Panda HAHAHA', symbol: '🤣', imageUrl: '/assets/emotes/panda_emote_17.webp', motion: 'pulse' },
  { id: 'em-18', emoteNumber: 18, label: 'Panda Champion', symbol: '🏆', imageUrl: '/assets/emotes/panda_emote_18.webp', motion: 'pulse' },
  { id: 'em-19', emoteNumber: 19, label: 'Panda Tears', symbol: '😢', imageUrl: '/assets/emotes/panda_emote_19.webp', motion: 'pulse' },
  { id: 'em-20', emoteNumber: 20, label: 'Panda Teddy Hug', symbol: '🧸', imageUrl: '/assets/emotes/panda_emote_20.webp', motion: 'pulse' },
  { id: 'em-21', emoteNumber: 21, label: 'Panda Hungry', symbol: '🍽️', imageUrl: '/assets/emotes/panda_emote_21.webp', motion: 'pulse' },
  { id: 'em-22', emoteNumber: 22, label: 'Panda Cheers', symbol: '🥤', imageUrl: '/assets/emotes/panda_emote_22.webp', motion: 'pulse' },
  { id: 'em-23', emoteNumber: 23, label: 'Panda Sparkle', symbol: '✨', imageUrl: '/assets/emotes/panda_emote_23.webp', motion: 'pulse' },
  { id: 'em-24', emoteNumber: 24, label: 'Panda Devil', symbol: '😈', imageUrl: '/assets/emotes/panda_emote_24.webp', motion: 'pulse' },
  { id: 'em-25', emoteNumber: 25, label: 'Panda Angel', symbol: '😇', imageUrl: '/assets/emotes/panda_emote_25.webp', motion: 'pulse' },
];

export const DAILY_TASK_COVER_IMAGES: Record<string, string> = {
  'task-checkin': '/assets/tasks/task_checkin.webp',
  'task-moment': '/assets/tasks/task_moment.webp',
  'task-game': '/assets/tasks/task_game.webp',
  'task-gift': '/assets/tasks/task_gift.webp',
  'task-dm': '/assets/tasks/task_dm.webp',
  'task-voice': '/assets/tasks/task_voice.webp',
  'task-emote': '/assets/emotes/panda_emote_03.webp',
  'task-weekly-voice': '/assets/emotes/panda_emote_18.webp',
};

export function getDailyTaskCoverUrl(taskId: string, explicitUrl?: string): string {
  if (explicitUrl) return explicitUrl;
  if (DAILY_TASK_COVER_IMAGES[taskId]) return DAILY_TASK_COVER_IMAGES[taskId];
  const lower = taskId.toLowerCase();
  if (lower.includes('checkin')) return '/assets/tasks/task_checkin.webp';
  if (lower.includes('moment')) return '/assets/tasks/task_moment.webp';
  if (lower.includes('game')) return '/assets/tasks/task_game.webp';
  if (lower.includes('gift')) return '/assets/tasks/task_gift.webp';
  if (lower.includes('dm') || lower.includes('message') || lower.includes('chat')) return '/assets/tasks/task_dm.webp';
  if (lower.includes('emote')) return '/assets/emotes/panda_emote_03.webp';
  if (lower.includes('voice')) return '/assets/tasks/task_voice.webp';
  return '/assets/emotes/panda_emote_18.webp';
}

export const INITIAL_DAILY_TASKS: DailyTaskItem[] = [
  { id: 'task-checkin', title: 'Daily Check-In', subtitle: 'Check in inside OG VELOCITY today', rewardCoins: 200, progress: 1, target: 1, claimed: false, coverImageUrl: '/assets/tasks/task_checkin.webp' },
  { id: 'task-moment', title: 'Share a Moment', subtitle: 'Post a photo, video, or update in Discover', rewardCoins: 300, progress: 0, target: 1, claimed: false, coverImageUrl: '/assets/tasks/task_moment.webp' },
  { id: 'task-game', title: 'Play Multiplayer Arena', subtitle: 'Complete a match in Ludo, Carrom, UNO, or Laser Tag', rewardCoins: 500, progress: 0, target: 1, claimed: false, coverImageUrl: '/assets/tasks/task_game.webp' },
  { id: 'task-gift', title: 'Send a Gift', subtitle: 'Send any gift in a voice room or chat', rewardCoins: 350, progress: 0, target: 1, claimed: false, coverImageUrl: '/assets/tasks/task_gift.webp' },
  { id: 'task-dm', title: 'Send a Direct Message', subtitle: 'Message any player or friend in DM chat', rewardCoins: 250, progress: 0, target: 1, claimed: false, coverImageUrl: '/assets/tasks/task_dm.webp' },
  { id: 'task-voice', title: 'Join a Voice Room', subtitle: 'Enter any live Voice or Action Room', rewardCoins: 350, progress: 0, target: 1, claimed: false, coverImageUrl: '/assets/tasks/task_voice.webp' },
  { id: 'task-emote', title: 'Send a Room Emote', subtitle: 'React with any animated emote in a Voice Room', rewardCoins: 200, progress: 0, target: 1, claimed: false, coverImageUrl: '/assets/emotes/panda_emote_03.webp' },
];

export const INITIAL_ROOM_TASKS: RoomTaskItem[] = [
  { id: 'rt-play', title: 'Playing Voice Room', rule: 'Join (+50 PTS) & Speak 1 Min (+40 PTS, VIP 2x)', progress: 5, target: 5, rewardExp: 50, vipDouble: true, claimed: false },
  { id: 'rt-gift', title: 'Sending Gifts, Chats & Emotes', rule: 'Chat +15 PTS · Emote +10 PTS · Gifts +25 PTS/100c', progress: 0, target: 100, rewardExp: 40, vipDouble: false, claimed: false },
];

// All built-in gifts removed per user request — only user-created & approved custom gifts appear
export const VIRTUAL_GIFTS: VirtualGift[] = [];

