export const OG_COIN_SRC = '/assets/cutouts/og_coin.png';
export const DEFAULT_FAMILY_EMBLEM = '/assets/family/emblem_default.jpg';
export const THIEF_BANNER_SRC = '/assets/family/thief_banner.jpg';
export const DONATION_CHEST_SRC = '/assets/chests/donation_chest.webp';
export const GACHA_CRYSTAL_SRC = '/assets/chests/gacha_crystal.webp';
export const OPEN_CHEST_SRC = '/assets/chests/open_chest.webp';

export const CHEST_ART_BY_TIER: Record<string, string> = {
  silver: '/assets/family/chest_blue.jpg',
  emerald: '/assets/family/chest_purple.jpg',
  diamond: '/assets/family/chest_gold.jpg',
  legendary: '/assets/family/chest_red.jpg',
};

export const DAILY_CHEST_LOCKED: Record<number, string> = {
  20: '/assets/chests/chest_1_locked.webp',
  60: '/assets/chests/chest_2_locked.webp',
  100: '/assets/chests/chest_3_locked.webp',
};

export const DAILY_CHEST_OPENED: Record<number, string> = {
  20: '/assets/chests/chest_1_opened.webp',
  60: '/assets/chests/chest_2_opened.webp',
  100: '/assets/chests/chest_3_opened.webp',
};

export interface FamilyChestCfg {
  tier: string;
  label: string;
  colorName: string;
  activityRequired: number;
  gachaCards: number;
  protectionPoints: number;
  barriers: number;
  stealAttempts: number;
  coinsBonus: number;
}

export interface FamilyTaskCfg {
  id: string;
  title: string;
  requirement: string;
  target: number;
  gachaCards: number;
  expReward: number;
}

export interface FamilyGachaItemCfg {
  id: string;
  name: string;
  rarity: string;
  type: string;
  amount: number;
  probabilityPercent: number;
  color: string;
}

export interface FamilyPublicConfig {
  creationCost: number;
  maxMembers: number;
  gachaCardCostCoins: number;
  titleChangeCostCoins?: number;
  signChangeCostCoins?: number;
  dailyFreeSpins: number;
  gachaSpinCardCost: number;
  donationPresets: number[];
  stealMaxAttemptsPerTap: number;
  signMilestones: number[];
  chests: FamilyChestCfg[];
  tasks: FamilyTaskCfg[];
  dailyMilestones: Array<{ exp: number; rewardExp: number; gachaCards: number }>;
  gachaPool: FamilyGachaItemCfg[];
  levelRequirements: Array<{ level: number; activityRequired: number; rewardGachaCards: number; rewardBarriers: number }>;
}

export interface FamilySummary {
  id: string;
  familyCode: string;
  name: string;
  sign: string;
  logoUrl?: string | null;
  level: number;
  leaderUid?: string;
  leaderName?: string;
  intro?: string;
  announcement?: string;
  customTitle?: string | null;
  weeklyActivity: number;
  totalActivity: number;
  nextLevelActivity?: number;
  canLevelUp?: boolean;
  treasuryFunds?: number;
  weeklyDonations?: number;
  lifetimeDonations?: number;
  barrierCount?: number;
  protectionPoints?: number;
  maxMembers?: number;
  memberCount?: number;
  signTier?: number;
  eligibleSignTier?: number;
  freeToJoin?: boolean;
  approvalRequired?: boolean;
  acceptApplications?: boolean;
  requiredCharm?: number;
  allowStealAccess?: boolean;
  stealAllowedRoles?: string[];
  claimedLevelRewards?: number[];
}

export interface FamilyMembership {
  role: string;
  gachaCards: number;
  stealAttempts: number;
  weeklyGoldDonated: number;
  lifetimeGoldDonated: number;
  weeklyActivityDonated: number;
  lifetimeActivityDonated: number;
}

export interface FamilyMemberRow {
  userUid: string;
  publicId?: string;
  displayName?: string;
  photoUrl?: string | null;
  role: string;
  isChatMuted?: boolean;
  weeklyGoldDonated: number;
  lifetimeGoldDonated: number;
  weeklyActivityDonated: number;
  lifetimeActivityDonated: number;
}

export interface FamilyTaskState {
  dayKey: string;
  activityToday: number;
  taskCounts: Record<string, number>;
  claimedTasks: string[];
  claimedMilestones: number[];
}

export interface FamilyNewsItem {
  id: number;
  familyName: string;
  familyCode?: string;
  title: string;
  body: string;
  eventType: string;
  createdAt: string;
}

export interface FamilyNewsStats {
  weekly: { activity: number; donation?: number; joined?: number; exited?: number; families?: number; members?: number };
  total: { activity: number; donation?: number; joined?: number; exited?: number; families?: number; members?: number };
}

export interface FamilyMessageRow {
  id: number;
  senderUid: string;
  senderName: string;
  senderAvatar?: string | null;
  senderRole: string;
  kind: string;
  body: string;
  imageUrl?: string | null;
  giftData?: {
    senderName?: string;
    giftName: string;
    giftIcon: string;
    quantity: number;
    receiverName: string;
    goldReward: number;
    charmReward: number;
  } | null;
  createdAt: string;
}

export interface FamilyChatSummary {
  familyId: string;
  familyName: string;
  familyCode: string;
  logoUrl?: string | null;
  sign: string;
  signTier: number;
  memberCount: number;
  role: string;
  latestMessageId: number;
  lastMessagePreview: string;
  lastMessageAt: string | null;
}

export const FAMILY_SIGN_TIERS = [
  { tier: 1, requiredActivity: 50_000, label: 'Silver Crest', color: '#E2E8F0', accent: '#FFFFFF' },
  { tier: 2, requiredActivity: 100_000, label: 'Cyan Wave', color: '#38BDF8', accent: '#22D3EE' },
  { tier: 3, requiredActivity: 200_000, label: 'Crimson Blaze', color: '#F87171', accent: '#EF4444' },
  { tier: 4, requiredActivity: 500_000, label: 'Royal Gold', color: '#F5C451', accent: '#FBBF24' },
  { tier: 5, requiredActivity: 1_000_000, label: 'Imperial Violet', color: '#A78BFA', accent: '#8B5CF6' },
] as const;

export function getRoleMeta(role: string): { label: string; colorClass: string; badgeClass: string } {
  if (role === 'leader') {
    return {
      label: 'Leader',
      colorClass: 'text-amber-300',
      badgeClass: 'text-amber-300 bg-amber-500/15',
    };
  }
  if (role === 'deputy_leader') {
    return {
      label: 'Deputy',
      colorClass: 'text-violet-300',
      badgeClass: 'text-violet-300 bg-violet-500/15',
    };
  }
  if (role === 'elder') {
    return {
      label: 'Admin',
      colorClass: 'text-emerald-300',
      badgeClass: 'text-emerald-300 bg-emerald-500/15',
    };
  }
  return {
    label: 'Member',
    colorClass: 'text-slate-300',
    badgeClass: 'text-slate-400 bg-white/5',
  };
}

export function formatNewsTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
