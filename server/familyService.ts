import crypto from 'crypto';
import { and, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  charmRecords,
  families,
  familyApplications,
  familyChallenges,
  familyDonations,
  familyGachaLogs,
  familyMembers,
  familyMessages,
  familyNews,
  familyRewardClaims,
  familySystemConfig,
  familyTaskProgress,
  gifts,
  profiles,
  userInventory,
  users,
  wallets,
  walletTransactions,
} from '../src/db/schema.ts';

export type FamilyRole = 'leader' | 'deputy_leader' | 'elder' | 'member';

export interface FamilyGachaPoolItem {
  id: string;
  name: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Royal' | 'Legendary';
  type: 'activity' | 'barrier' | 'steal' | 'coins' | 'fund' | 'gift' | 'frame' | 'entry';
  amount: number;
  probabilityPercent: number;
  color: string;
}

export interface FamilyChestConfig {
  tier: 'silver' | 'emerald' | 'diamond' | 'legendary';
  label: string;
  colorName: string;
  activityRequired: number;
  gachaCards: number;
  protectionPoints: number;
  barriers: number;
  stealAttempts: number;
  coinsBonus: number;
}

export interface FamilyTaskConfig {
  id: 'got_luck' | 'gacha_expert' | 'send_gifts' | 'love_family' | 'family_hope';
  title: string;
  requirement: string;
  target: number;
  gachaCards: number;
  expReward: number;
}

export interface FamilyDailyMilestoneConfig {
  exp: number;
  rewardExp: number;
  gachaCards: number;
}

export interface FamilyAuditEntry {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface FamilyOfficialEvent {
  id: string;
  title: string;
  body: string;
  createdBy: string;
  createdAt: string;
}

export interface FamilyResolvedConfig {
  creationCost: number;
  maxMembers: number;
  coinsPerActivity: number;
  gachaCardCostCoins: number;
  titleChangeCostCoins: number;
  signChangeCostCoins: number;
  dailyFreeSpins: number;
  gachaSpinCardCost: number;
  donationPresets: number[];
  stealFirstFundPct: number;
  stealSubsequentFundPct: number;
  stealMaxAttemptsPerTap: number;
  signMilestones: number[];
  levelRequirements: Array<{ level: number; activityRequired: number; rewardGachaCards: number; rewardBarriers: number }>;
  chests: FamilyChestConfig[];
  tasks: FamilyTaskConfig[];
  dailyMilestones: FamilyDailyMilestoneConfig[];
  gachaPool: FamilyGachaPoolItem[];
  officialEvents: FamilyOfficialEvent[];
  auditLogs: FamilyAuditEntry[];
}

export const DEFAULT_FAMILY_CONFIG: FamilyResolvedConfig = {
  creationCost: 80_000,
  maxMembers: 50,
  coinsPerActivity: 20,
  gachaCardCostCoins: 10_000,
  titleChangeCostCoins: 1_000,
  signChangeCostCoins: 2_000,
  dailyFreeSpins: 1,
  gachaSpinCardCost: 1,
  donationPresets: [10_000, 50_000, 100_000, 500_000, 1_000_000, 2_500_000],
  stealFirstFundPct: 70,
  stealSubsequentFundPct: 25,
  stealMaxAttemptsPerTap: 5,
  signMilestones: [50_000, 100_000, 200_000, 500_000, 1_000_000],
  levelRequirements: Array.from({ length: 10 }, (_, idx) => {
    const level = idx + 1;
    const activityRequired = idx === 0 ? 0 : idx === 1 ? 50_000 : Math.round(50_000 * Math.pow(level - 1, 1.8));
    return {
      level,
      activityRequired,
      rewardGachaCards: level * 2,
      rewardBarriers: Math.max(1, level),
    };
  }),
  chests: [
    { tier: 'silver', label: '50K', colorName: 'Blue Chest', activityRequired: 50_000, gachaCards: 2, protectionPoints: 25, barriers: 1, stealAttempts: 1, coinsBonus: 5_000 },
    { tier: 'emerald', label: '200K', colorName: 'Purple Chest', activityRequired: 200_000, gachaCards: 4, protectionPoints: 60, barriers: 2, stealAttempts: 2, coinsBonus: 15_000 },
    { tier: 'diamond', label: '500K', colorName: 'Golden Chest', activityRequired: 500_000, gachaCards: 8, protectionPoints: 150, barriers: 3, stealAttempts: 3, coinsBonus: 35_000 },
    { tier: 'legendary', label: '1M', colorName: 'Royal Red Chest', activityRequired: 1_000_000, gachaCards: 15, protectionPoints: 350, barriers: 5, stealAttempts: 5, coinsBonus: 75_000 },
  ],
  tasks: [
    { id: 'got_luck', title: 'Got Luck', requirement: 'Open family Gacha once', target: 1, gachaCards: 1, expReward: 5 },
    { id: 'gacha_expert', title: 'Gacha Expert', requirement: 'Open Gacha 10 times', target: 10, gachaCards: 3, expReward: 15 },
    { id: 'send_gifts', title: 'Send Gifts', requirement: 'Send gifts 3 times in family group', target: 3, gachaCards: 1, expReward: 5 },
    { id: 'love_family', title: 'Love Family', requirement: 'Send gifts worth 100,000 coins in family group', target: 100_000, gachaCards: 5, expReward: 20 },
    { id: 'family_hope', title: 'Family Hope', requirement: 'Donate to Family Fund', target: 1, gachaCards: 1, expReward: 5 },
  ],
  dailyMilestones: [
    { exp: 20, rewardExp: 5, gachaCards: 1 },
    { exp: 60, rewardExp: 10, gachaCards: 2 },
    { exp: 100, rewardExp: 20, gachaCards: 3 },
  ],
  gachaPool: [
    { id: 'barrier_1', name: 'Barrier Shield', rarity: 'Common', type: 'barrier', amount: 1, probabilityPercent: 24, color: '#38BDF8' },
    { id: 'steal_1', name: 'Steal Attempt', rarity: 'Common', type: 'steal', amount: 1, probabilityPercent: 20, color: '#A855F7' },
    { id: 'fund_5k', name: 'Family Fund +5K', rarity: 'Rare', type: 'fund', amount: 5_000, probabilityPercent: 18, color: '#EAB308' },
    { id: 'coins_8k', name: 'OG Coins +8K', rarity: 'Rare', type: 'coins', amount: 8_000, probabilityPercent: 14, color: '#F59E0B' },
    { id: 'gift_pack', name: 'Family Gift Token', rarity: 'Rare', type: 'gift', amount: 1, probabilityPercent: 10, color: '#EC4899' },
    { id: 'barrier_3', name: 'Royal Barrier ×3', rarity: 'Epic', type: 'barrier', amount: 3, probabilityPercent: 6, color: '#60A5FA' },
    { id: 'frame_royal', name: 'Royal Family Frame', rarity: 'Royal', type: 'frame', amount: 1, probabilityPercent: 5, color: '#C084FC' },
    { id: 'entry_crest', name: 'Clan Crest Entry Effect', rarity: 'Legendary', type: 'entry', amount: 1, probabilityPercent: 3, color: '#FBBF24' },
  ],
  officialEvents: [],
  auditLogs: [],
};

const FAMILY_CONFIG_ID = 'default';

function getIstDayKey(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  return ist.toISOString().slice(0, 10);
}

function getIsoWeekKey(now = new Date()): string {
  // Settle strictly every Sunday at 00:00 IST (GMT+5:30)
  const istMs = now.getTime() + 5.5 * 3600_000;
  const ist = new Date(istMs);
  const sundayStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - ist.getUTCDay()));
  return `SUN-${sundayStart.toISOString().slice(0, 10)}`;
}

function computeSignTierFromActivity(weeklyActivity: number, milestones: number[]): number {
  let tier = 0;
  milestones.forEach((req, idx) => {
    if (weeklyActivity >= req) tier = idx + 1;
  });
  return tier;
}

type FamilyMemberPermsExtended = {
  allowMemberInvite: boolean;
  allowElderApprove: boolean;
  allowElderMute: boolean;
  allowMemberChallenge: boolean;
  acceptApplications?: boolean;
  stealAllowedRoles?: FamilyRole[];
};

function readFamilyPerms(raw: unknown): FamilyMemberPermsExtended {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<FamilyMemberPermsExtended>) : {};
  return {
    allowMemberInvite: obj.allowMemberInvite !== false,
    allowElderApprove: obj.allowElderApprove !== false,
    allowElderMute: obj.allowElderMute !== false,
    allowMemberChallenge: Boolean(obj.allowMemberChallenge),
    acceptApplications: obj.acceptApplications !== false,
    stealAllowedRoles: Array.isArray(obj.stealAllowedRoles) && obj.stealAllowedRoles.length > 0
      ? (obj.stealAllowedRoles.filter((r) => ['leader', 'deputy_leader', 'elder', 'member'].includes(String(r))) as FamilyRole[])
      : ['leader', 'deputy_leader', 'elder', 'member'],
  };
}

function isSafeFamilyMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) return trimmed.slice(0, 1000);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 1000);
    }
  } catch {
    return null;
  }
  return null;
}

async function settleFamilyWeekIfNeededTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  familyId: string,
  cfg: FamilyResolvedConfig
) {
  const currentWeek = getIsoWeekKey();
  const [fam] = await tx.select().from(families).where(eq(families.id, familyId)).for('update');
  if (!fam) return null;
  if (fam.weekKey === currentWeek) return fam;

  const earnedTier = computeSignTierFromActivity(Number(fam.weeklyActivity || 0), cfg.signMilestones);
  const [updated] = await tx
    .update(families)
    .set({
      weekKey: currentWeek,
      signTier: earnedTier,
      weeklyActivity: 0,
      weeklyDonations: 0,
      weeklyJoinedCount: 0,
      weeklyExitedCount: 0,
      updatedAt: new Date(),
    })
    .where(eq(families.id, fam.id))
    .returning();

  await tx
    .update(familyMembers)
    .set({ weeklyGoldDonated: 0, weeklyActivityDonated: 0 })
    .where(eq(familyMembers.familyId, fam.id));

  await tx.insert(familyNews).values({
    scope: earnedTier >= 1 ? 'both' : 'family',
    familyId: fam.id,
    familyName: fam.name,
    familyCode: fam.familyCode,
    actorUid: 'system',
    actorName: 'OG Family',
    eventType: 'sign_settled',
    title: earnedTier >= 1 ? `Weekly Family Sign Tier ${earnedTier} Awarded` : 'Weekly Activeness Settled',
    body: earnedTier >= 1
      ? `${fam.name} achieved ${Number(fam.weeklyActivity || 0).toLocaleString()} weekly activeness and earned the Tier ${earnedTier} Family Sign!`
      : `Weekly activeness reset for the new week (lifetime activeness preserved).`,
  });

  if (earnedTier >= 1) {
    await tx.insert(familyMessages).values({
      familyId: fam.id,
      senderUid: 'system',
      senderName: 'OG Family',
      kind: 'activeness',
      body: `Weekly settlement complete! Earned Tier ${earnedTier} Family Sign [${fam.sign}] for this week.`,
    });
  }

  return updated;
}

export function normalizeRoleLabel(role: string): string {
  if (role === 'leader') return 'Leader';
  if (role === 'deputy_leader') return 'Deputy';
  if (role === 'elder') return 'Admin';
  return 'Member';
}

export async function getFamilySystemConfig(): Promise<FamilyResolvedConfig> {
  const [row] = await db
    .select()
    .from(familySystemConfig)
    .where(eq(familySystemConfig.id, FAMILY_CONFIG_ID))
    .limit(1);

  if (!row) return DEFAULT_FAMILY_CONFIG;
  const ext = (row.extendedConfig || {}) as Partial<FamilyResolvedConfig>;
  return {
    creationCost: Number(ext.creationCost ?? DEFAULT_FAMILY_CONFIG.creationCost),
    maxMembers: Number(ext.maxMembers ?? DEFAULT_FAMILY_CONFIG.maxMembers),
    coinsPerActivity: Number(row.coinsPerActivity ?? DEFAULT_FAMILY_CONFIG.coinsPerActivity),
    gachaCardCostCoins: Number(ext.gachaCardCostCoins ?? DEFAULT_FAMILY_CONFIG.gachaCardCostCoins),
    titleChangeCostCoins: Math.max(0, Number(ext.titleChangeCostCoins ?? DEFAULT_FAMILY_CONFIG.titleChangeCostCoins)),
    signChangeCostCoins: Math.max(0, Number(ext.signChangeCostCoins ?? DEFAULT_FAMILY_CONFIG.signChangeCostCoins)),
    dailyFreeSpins: Number(ext.dailyFreeSpins ?? DEFAULT_FAMILY_CONFIG.dailyFreeSpins),
    gachaSpinCardCost: Number(ext.gachaSpinCardCost ?? DEFAULT_FAMILY_CONFIG.gachaSpinCardCost),
    donationPresets: Array.isArray(ext.donationPresets) && ext.donationPresets.length > 0
      ? ext.donationPresets.map(Number).filter((n) => Number.isFinite(n) && n > 0)
      : DEFAULT_FAMILY_CONFIG.donationPresets,
    stealFirstFundPct: Math.min(90, Math.max(10, Number(ext.stealFirstFundPct ?? DEFAULT_FAMILY_CONFIG.stealFirstFundPct))),
    stealSubsequentFundPct: Math.min(50, Math.max(10, Number(ext.stealSubsequentFundPct ?? DEFAULT_FAMILY_CONFIG.stealSubsequentFundPct))),
    stealMaxAttemptsPerTap: Math.min(10, Math.max(1, Number(ext.stealMaxAttemptsPerTap ?? DEFAULT_FAMILY_CONFIG.stealMaxAttemptsPerTap))),
    signMilestones: Array.isArray(ext.signMilestones) && ext.signMilestones.length > 0
      ? ext.signMilestones.map(Number)
      : DEFAULT_FAMILY_CONFIG.signMilestones,
    levelRequirements: Array.isArray(ext.levelRequirements) && ext.levelRequirements.length > 0
      ? ext.levelRequirements
      : DEFAULT_FAMILY_CONFIG.levelRequirements,
    chests: Array.isArray(ext.chests) && ext.chests.length > 0
      ? ext.chests
      : DEFAULT_FAMILY_CONFIG.chests,
    tasks: Array.isArray(ext.tasks) && ext.tasks.length > 0
      ? ext.tasks
      : DEFAULT_FAMILY_CONFIG.tasks,
    dailyMilestones: Array.isArray(ext.dailyMilestones) && ext.dailyMilestones.length > 0
      ? ext.dailyMilestones
      : DEFAULT_FAMILY_CONFIG.dailyMilestones,
    gachaPool: Array.isArray(ext.gachaPool) && ext.gachaPool.length > 0
      ? ext.gachaPool
      : DEFAULT_FAMILY_CONFIG.gachaPool,
    officialEvents: Array.isArray(ext.officialEvents) ? ext.officialEvents : [],
    auditLogs: Array.isArray(ext.auditLogs) ? ext.auditLogs : [],
  };
}

export async function updateFamilySystemConfig(
  patch: Partial<FamilyResolvedConfig>,
  actorUid: string,
  actorName: string
): Promise<FamilyResolvedConfig> {
  const current = await getFamilySystemConfig();
  const nextAudit: FamilyAuditEntry = {
    id: `faud-${crypto.randomBytes(5).toString('hex')}`,
    actorUid,
    actorName,
    action: 'update_config',
    summary: `Updated: ${Object.keys(patch).filter((k) => k !== 'auditLogs').join(', ')}`,
    createdAt: new Date().toISOString(),
  };

  const merged: FamilyResolvedConfig = {
    ...current,
    ...patch,
    creationCost: Math.max(0, Math.floor(Number(patch.creationCost ?? current.creationCost))),
    maxMembers: Math.min(200, Math.max(5, Math.floor(Number(patch.maxMembers ?? current.maxMembers)))),
    coinsPerActivity: Math.max(1, Math.floor(Number(patch.coinsPerActivity ?? current.coinsPerActivity))),
    gachaCardCostCoins: Math.max(100, Math.floor(Number(patch.gachaCardCostCoins ?? current.gachaCardCostCoins))),
    titleChangeCostCoins: Math.max(0, Math.floor(Number(patch.titleChangeCostCoins ?? current.titleChangeCostCoins))),
    signChangeCostCoins: Math.max(0, Math.floor(Number(patch.signChangeCostCoins ?? current.signChangeCostCoins))),
    dailyFreeSpins: Math.min(10, Math.max(0, Math.floor(Number(patch.dailyFreeSpins ?? current.dailyFreeSpins)))),
    gachaSpinCardCost: Math.max(1, Math.floor(Number(patch.gachaSpinCardCost ?? current.gachaSpinCardCost))),
    stealFirstFundPct: Math.min(90, Math.max(10, Number(patch.stealFirstFundPct ?? current.stealFirstFundPct))),
    stealSubsequentFundPct: Math.min(50, Math.max(10, Number(patch.stealSubsequentFundPct ?? current.stealSubsequentFundPct))),
    auditLogs: [nextAudit, ...current.auditLogs].slice(0, 100),
  };

  const extended = { ...merged };
  const [existing] = await db
    .select({ id: familySystemConfig.id })
    .from(familySystemConfig)
    .where(eq(familySystemConfig.id, FAMILY_CONFIG_ID))
    .limit(1);

  if (existing) {
    await db
      .update(familySystemConfig)
      .set({
        coinsPerActivity: merged.coinsPerActivity,
        extendedConfig: extended as unknown as Record<string, unknown>,
        updatedByUid: actorUid,
        updatedAt: new Date(),
      })
      .where(eq(familySystemConfig.id, FAMILY_CONFIG_ID));
  } else {
    await db.insert(familySystemConfig).values({
      id: FAMILY_CONFIG_ID,
      coinsPerActivity: merged.coinsPerActivity,
      extendedConfig: extended as unknown as Record<string, unknown>,
      updatedByUid: actorUid,
      updatedAt: new Date(),
    });
  }

  return merged;
}

export async function publishOfficialFamilyEvent(params: {
  title: string;
  body: string;
  actorUid: string;
  actorName: string;
}) {
  const title = params.title.trim().slice(0, 100);
  const body = params.body.trim().slice(0, 400);
  if (!title || !body) throw new Error('Event title and description are required.');

  const current = await getFamilySystemConfig();
  const ev: FamilyOfficialEvent = {
    id: `fev-${crypto.randomBytes(5).toString('hex')}`,
    title,
    body,
    createdBy: params.actorName,
    createdAt: new Date().toISOString(),
  };

  await updateFamilySystemConfig(
    { officialEvents: [ev, ...current.officialEvents].slice(0, 30) },
    params.actorUid,
    params.actorName
  );

  // Also broadcast to World News if at least one family exists
  const [anyFam] = await db.select({ id: families.id, name: families.name, familyCode: families.familyCode }).from(families).limit(1);
  if (anyFam) {
    await db.insert(familyNews).values({
      scope: 'world',
      familyId: anyFam.id,
      familyName: 'OG VELOCITY',
      familyCode: 'OFFICIAL',
      actorUid: params.actorUid,
      actorName: params.actorName,
      eventType: 'ranking_achievement',
      title,
      body,
    });
  }

  return ev;
}

function getNextLevelInfo(cfg: FamilyResolvedConfig, currentLevel: number) {
  const next = cfg.levelRequirements.find((l) => l.level === currentLevel + 1);
  if (next) return next;
  return {
    level: currentLevel + 1,
    activityRequired: Math.round(50_000 * Math.pow(currentLevel, 1.85)),
    rewardGachaCards: (currentLevel + 1) * 2,
    rewardBarriers: Math.max(1, currentLevel + 1),
  };
}

function getRolePower(role: string): number {
  if (role === 'leader') return 4;
  if (role === 'deputy_leader') return 3;
  if (role === 'elder') return 2;
  return 1;
}

async function ensureTaskRowTx(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], familyId: string, userUid: string, dayKey: string) {
  const [existing] = await tx
    .select()
    .from(familyTaskProgress)
    .where(and(eq(familyTaskProgress.userUid, userUid), eq(familyTaskProgress.dayKey, dayKey)))
    .limit(1);
  if (existing) return existing;
  const [created] = await tx
    .insert(familyTaskProgress)
    .values({
      familyId,
      userUid,
      dayKey,
      activityToday: 0,
      taskCounts: { got_luck: 0, gacha_expert: 0, send_gifts: 0, love_family: 0, family_hope: 0, daily_checkin: 1, voice_room: 0 },
      claimedTasks: [],
      claimedMilestones: [],
    })
    .returning();
  return created;
}

function readTaskCountsExtended(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  return { ...(raw as Record<string, number>) };
}

export async function getPublicFamilyConfig() {
  const cfg = await getFamilySystemConfig();
  return {
    creationCost: cfg.creationCost,
    maxMembers: cfg.maxMembers,
    gachaCardCostCoins: cfg.gachaCardCostCoins,
    titleChangeCostCoins: cfg.titleChangeCostCoins,
    signChangeCostCoins: cfg.signChangeCostCoins,
    dailyFreeSpins: cfg.dailyFreeSpins,
    gachaSpinCardCost: cfg.gachaSpinCardCost,
    donationPresets: cfg.donationPresets,
    stealMaxAttemptsPerTap: cfg.stealMaxAttemptsPerTap,
    signMilestones: cfg.signMilestones,
    chests: cfg.chests,
    tasks: cfg.tasks,
    dailyMilestones: cfg.dailyMilestones,
    gachaPool: cfg.gachaPool,
    levelRequirements: cfg.levelRequirements,
    officialEvents: cfg.officialEvents,
  };
}

export async function getMyFamilyState(userUid: string) {
  const cfg = await getFamilySystemConfig();
  const [membership] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userUid, userUid))
    .limit(1);

  if (!membership) {
    return {
      family: null,
      membership: null,
      members: [],
      tasks: null,
      claimedChests: [],
      pendingApplicationsCount: 0,
      config: await getPublicFamilyConfig(),
      freeSpinsRemaining: 0,
    };
  }

  const [rawFamily] = await db
    .select()
    .from(families)
    .where(eq(families.id, membership.familyId))
    .limit(1);

  if (!rawFamily) {
    return {
      family: null,
      membership: null,
      members: [],
      tasks: null,
      claimedChests: [],
      pendingApplicationsCount: 0,
      config: await getPublicFamilyConfig(),
      freeSpinsRemaining: 0,
    };
  }

  // Lazily settle Sunday 00:00 IST week rollover once per week without touching lifetime activeness
  let family = rawFamily;
  if (rawFamily.weekKey !== getIsoWeekKey()) {
    const settled = await db.transaction((tx) => settleFamilyWeekIfNeededTx(tx, rawFamily.id, cfg));
    if (settled) family = settled;
  }

  const dayKey = getIstDayKey();
  const weekKey = getIsoWeekKey();

  const [memberRows, [taskRow], chestRows, [pendingAppCountRow], [leaderProfile]] = await Promise.all([
    db
      .select({
        userUid: familyMembers.userUid,
        role: familyMembers.role,
        weeklyGoldDonated: familyMembers.weeklyGoldDonated,
        lifetimeGoldDonated: familyMembers.lifetimeGoldDonated,
        weeklyActivityDonated: familyMembers.weeklyActivityDonated,
        lifetimeActivityDonated: familyMembers.lifetimeActivityDonated,
        isChatMuted: familyMembers.isChatMuted,
        joinedAt: familyMembers.joinedAt,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
        publicId: users.publicId,
      })
      .from(familyMembers)
      .leftJoin(profiles, eq(profiles.userUid, familyMembers.userUid))
      .leftJoin(users, eq(users.uid, familyMembers.userUid))
      .where(eq(familyMembers.familyId, family.id)),
    db
      .select()
      .from(familyTaskProgress)
      .where(and(eq(familyTaskProgress.userUid, userUid), eq(familyTaskProgress.dayKey, dayKey)))
      .limit(1),
    db
      .select({ chestTier: familyRewardClaims.chestTier })
      .from(familyRewardClaims)
      .where(
        and(
          eq(familyRewardClaims.familyId, family.id),
          eq(familyRewardClaims.userUid, userUid),
          eq(familyRewardClaims.weekKey, weekKey)
        )
      ),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(familyApplications)
      .where(and(eq(familyApplications.familyId, family.id), eq(familyApplications.status, 'pending'))),
    db
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userUid, family.leaderUid))
      .limit(1),
  ]);

  const counts = readTaskCountsExtended(taskRow?.taskCounts);
  const freeSpinsUsedToday = Number(counts.free_gacha_used || 0);
  const freeSpinsRemaining = Math.max(0, cfg.dailyFreeSpins - freeSpinsUsedToday);
  const nextLvl = getNextLevelInfo(cfg, family.level);

  const perms = readFamilyPerms(family.memberPermissions);
  const eligibleSignTier = computeSignTierFromActivity(Number(family.weeklyActivity || 0), cfg.signMilestones);

  return {
    family: {
      ...family,
      acceptApplications: perms.acceptApplications !== false,
      stealAllowedRoles: perms.stealAllowedRoles || ['leader', 'deputy_leader', 'elder', 'member'],
      eligibleSignTier,
      leaderName: leaderProfile?.displayName || 'Leader',
      maxMembers: cfg.maxMembers,
      memberCount: memberRows.length,
      nextLevelActivity: nextLvl.activityRequired,
      canLevelUp: Number(family.totalActivity || 0) >= nextLvl.activityRequired,
    },
    membership,
    members: memberRows,
    tasks: taskRow
      ? {
          dayKey: taskRow.dayKey,
          activityToday: Number(taskRow.activityToday || 0),
          taskCounts: counts,
          claimedTasks: Array.isArray(taskRow.claimedTasks) ? taskRow.claimedTasks : [],
          claimedMilestones: Array.isArray(taskRow.claimedMilestones) ? taskRow.claimedMilestones : [],
        }
      : {
          dayKey,
          activityToday: 0,
          taskCounts: { got_luck: 0, gacha_expert: 0, send_gifts: 0, love_family: 0, family_hope: 0 },
          claimedTasks: [],
          claimedMilestones: [],
        },
    claimedChests: chestRows.map((c) => c.chestTier),
    pendingApplicationsCount: Number(pendingAppCountRow?.cnt || 0),
    freeSpinsRemaining,
    config: await getPublicFamilyConfig(),
    dayKey,
    weekKey,
  };
}

export async function createFamilyAtomic(params: {
  creatorUid: string;
  creatorName: string;
  name: string;
  sign?: string;
  intro?: string;
  logoUrl?: string;
}) {
  const cfg = await getFamilySystemConfig();
  const cleanName = params.name.trim().slice(0, 32);
  const cleanSign = (params.sign || 'OGFAM').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'OGFAM';
  if (cleanName.length < 2) throw new Error('Family name must be at least 2 characters.');

  return await db.transaction(async (tx) => {
    const [existingMem] = await tx
      .select({ id: familyMembers.id })
      .from(familyMembers)
      .where(eq(familyMembers.userUid, params.creatorUid))
      .limit(1);
    if (existingMem) throw new Error('You already belong to a Family. Leave your current Family first.');

    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, params.creatorUid))
      .for('update');
    if (!wallet || Number(wallet.coins ?? 0) < cfg.creationCost) {
      throw new Error(`Creating a Family costs ${cfg.creationCost.toLocaleString()} OG Coins.`);
    }

    const nextCoins = Number(wallet.coins) - cfg.creationCost;
    await tx
      .update(wallets)
      .set({
        coins: nextCoins,
        totalSpentCoins: Number(wallet.totalSpentCoins ?? 0) + cfg.creationCost,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userUid, params.creatorUid));

    await tx.insert(walletTransactions).values({
      txId: `FAM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.creatorUid,
      type: 'family_creation',
      amount: -cfg.creationCost,
      balanceAfter: nextCoins,
      description: `Created Family: ${cleanName}`,
      createdAt: new Date(),
    });

    const familyId = `fam-${crypto.randomBytes(6).toString('hex')}`;
    const familyCode = String(100_000 + crypto.randomInt(0, 899_999));

    // Strict fresh starting values: Level 1, 0 activity, 0 donation, 0 barrier, 0 fund
    const [fam] = await tx
      .insert(families)
      .values({
        id: familyId,
        familyCode,
        name: cleanName,
        sign: cleanSign,
        logoUrl: params.logoUrl || null,
        intro: (params.intro || 'Welcome to our OG VELOCITY Family!').trim().slice(0, 180),
        announcement: 'Stay active daily, complete tasks and grow together.',
        leaderUid: params.creatorUid,
        level: 1,
        totalActivity: 0,
        weeklyActivity: 0,
        treasuryFunds: 0,
        weeklyDonations: 0,
        lifetimeDonations: 0,
        weekKey: getIsoWeekKey(),
        barrierCount: 0,
        protectionPoints: 0,
        claimedLevelRewards: [1],
        weeklyJoinedCount: 1,
        totalJoinedCount: 1,
      })
      .returning();

    await tx.insert(familyMembers).values({
      familyId: fam.id,
      userUid: params.creatorUid,
      role: 'leader',
      gachaCards: 0,
      stealAttempts: 0,
    });

    await tx.insert(familyNews).values({
      scope: 'both',
      familyId: fam.id,
      familyName: fam.name,
      familyCode: fam.familyCode,
      actorUid: params.creatorUid,
      actorName: params.creatorName,
      eventType: 'family_created',
      title: 'New Family Founded',
      body: `${params.creatorName} founded ${fam.name} [${fam.sign}]!`,
    });

    await tx.insert(familyMessages).values({
      familyId: fam.id,
      senderUid: 'system',
      senderName: 'OG Family',
      kind: 'system',
      body: `Welcome to ${fam.name}! Family ID: ${fam.familyCode}`,
    });

    return { family: fam, balanceAfter: nextCoins };
  });
}

export async function listPublicFamilies(search?: string, excludeFamilyId?: string) {
  const cfg = await getFamilySystemConfig();
  const q = search?.trim();

  const whereClauses = [eq(families.status, 'active')];
  if (excludeFamilyId) whereClauses.push(ne(families.id, excludeFamilyId));
  if (q) {
    whereClauses.push(
      or(ilike(families.name, `%${q}%`), eq(families.familyCode, q), ilike(families.sign, `%${q}%`))!
    );
  }

  // Strictly OMIT private treasuryFunds, barrierCount, and daily activity from public responses!
  const rows = await db
    .select({
      id: families.id,
      familyCode: families.familyCode,
      name: families.name,
      sign: families.sign,
      logoUrl: families.logoUrl,
      level: families.level,
      totalActivity: families.totalActivity,
      freeToJoin: families.freeToJoin,
      approvalRequired: families.approvalRequired,
      requiredCharm: families.requiredCharm,
      signTier: families.signTier,
      leaderUid: families.leaderUid,
      leaderName: profiles.displayName,
      memberCount: sql<number>`(SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = ${families.id})`,
    })
    .from(families)
    .leftJoin(profiles, eq(profiles.userUid, families.leaderUid))
    .where(and(...whereClauses))
    .orderBy(desc(families.totalActivity))
    .limit(50);

  return rows.map((r) => ({
    ...r,
    leaderName: r.leaderName || 'Leader',
    memberCount: Number(r.memberCount || 0),
    maxMembers: cfg.maxMembers,
  }));
}

export async function joinFamilyAtomic(userUid: string, userName: string, familyId: string, message?: string) {
  const cfg = await getFamilySystemConfig();
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: familyMembers.id })
      .from(familyMembers)
      .where(eq(familyMembers.userUid, userUid))
      .limit(1);
    if (existing) throw new Error('You already belong to a Family.');

    const [fam] = await tx.select().from(families).where(eq(families.id, familyId)).limit(1);
    if (!fam || fam.status !== 'active') throw new Error('Family not found or suspended.');
    const joinPerms = readFamilyPerms(fam.memberPermissions);
    if (joinPerms.acceptApplications === false) {
      throw new Error('This Family is not accepting new applications right now.');
    }

    const [{ cnt }] = await tx
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(familyMembers)
      .where(eq(familyMembers.familyId, familyId));
    if (Number(cnt || 0) >= cfg.maxMembers) {
      throw new Error('This Family is currently full (50/50).');
    }

    if (Number(fam.requiredCharm || 0) > 0) {
      const [{ totalCharm }] = await tx
        .select({ totalCharm: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
        .from(charmRecords)
        .where(eq(charmRecords.userUid, userUid));
      if (Number(totalCharm || 0) < Number(fam.requiredCharm)) {
        throw new Error(`Requires at least ${Number(fam.requiredCharm).toLocaleString()} Charm to join.`);
      }
    }

    if (fam.approvalRequired || !fam.freeToJoin) {
      const [pending] = await tx
        .select({ id: familyApplications.id })
        .from(familyApplications)
        .where(
          and(
            eq(familyApplications.familyId, familyId),
            eq(familyApplications.applicantUid, userUid),
            eq(familyApplications.status, 'pending')
          )
        )
        .limit(1);
      if (pending) throw new Error('Application already submitted and pending review.');

      await tx.insert(familyApplications).values({
        familyId,
        applicantUid: userUid,
        type: 'application',
        message: (message || 'I would love to join your Family!').trim().slice(0, 180),
        status: 'pending',
      });
      return { applied: true, familyId, familyName: fam.name };
    }

    await tx.insert(familyMembers).values({
      familyId,
      userUid,
      role: 'member',
      gachaCards: 0,
      stealAttempts: 0,
    });

    await tx
      .update(families)
      .set({
        weeklyJoinedCount: sql`${families.weeklyJoinedCount} + 1`,
        totalJoinedCount: sql`${families.totalJoinedCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(families.id, familyId));

    await tx.insert(familyNews).values({
      scope: 'family',
      familyId,
      familyName: fam.name,
      familyCode: fam.familyCode,
      actorUid: userUid,
      actorName: userName,
      eventType: 'member_joined',
      title: `${userName} joined the family`,
      body: `${userName} became a member of ${fam.name}.`,
    });

    await tx.insert(familyMessages).values({
      familyId,
      senderUid: 'system',
      senderName: 'OG Family',
      kind: 'system',
      body: `${userName} joined the family!`,
    });

    return { joined: true, familyId, familyName: fam.name };
  });
}

export async function leaveFamilyAtomic(userUid: string, userName: string) {
  return await db.transaction(async (tx) => {
    const [mem] = await tx
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.userUid, userUid))
      .limit(1);
    if (!mem) throw new Error('You are not in a Family.');
    if (mem.role === 'leader') {
      throw new Error('Transfer leadership before leaving the Family.');
    }

    const [fam] = await tx.select().from(families).where(eq(families.id, mem.familyId)).limit(1);
    await tx.delete(familyMembers).where(eq(familyMembers.id, mem.id));

    if (fam) {
      await tx
        .update(families)
        .set({
          weeklyExitedCount: sql`${families.weeklyExitedCount} + 1`,
          totalExitedCount: sql`${families.totalExitedCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(families.id, mem.familyId));

      await tx.insert(familyNews).values({
        scope: 'family',
        familyId: mem.familyId,
        familyName: fam.name,
        familyCode: fam.familyCode,
        actorUid: userUid,
        actorName: userName,
        eventType: 'member_exited',
        title: `${userName} exited from the family`,
        body: `${userName} left ${fam.name}.`,
      });
    }

    await tx.insert(familyMessages).values({
      familyId: mem.familyId,
      senderUid: 'system',
      senderName: 'OG Family',
      kind: 'system',
      body: `${userName} left the family.`,
    });

    return { left: true };
  });
}

export async function levelUpFamilyAtomic(userUid: string, userName: string) {
  const cfg = await getFamilySystemConfig();
  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).limit(1);
    if (!mem) throw new Error('Join a Family first.');
    if (getRolePower(mem.role) < 2) throw new Error('Only Leader, Deputy, or Admin can trigger Level Up.');

    const [fam] = await tx.select().from(families).where(eq(families.id, mem.familyId)).for('update');
    if (!fam) throw new Error('Family not found.');
    const nextLvl = getNextLevelInfo(cfg, fam.level);
    if (Number(fam.totalActivity || 0) < nextLvl.activityRequired) {
      throw new Error(`Requires ${nextLvl.activityRequired.toLocaleString()} total Family Activeness to reach Lv.${nextLvl.level}.`);
    }

    await tx
      .update(families)
      .set({
        level: nextLvl.level,
        updatedAt: new Date(),
      })
      .where(eq(families.id, fam.id));

    await tx.insert(familyNews).values({
      scope: 'both',
      familyId: fam.id,
      familyName: fam.name,
      familyCode: fam.familyCode,
      actorUid: userUid,
      actorName: userName,
      eventType: 'level_up',
      title: `Level Upgraded to Lv.${nextLvl.level}`,
      body: `${fam.name} reached Family Level ${nextLvl.level}!`,
    });

    return { newLevel: nextLvl.level };
  });
}

export async function claimLevelChestAtomic(userUid: string, level: number) {
  const cfg = await getFamilySystemConfig();
  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).for('update');
    if (!mem) throw new Error('Join a Family first.');
    const [fam] = await tx.select().from(families).where(eq(families.id, mem.familyId)).for('update');
    if (!fam || fam.level < level) throw new Error(`Family must reach Lv.${level} first.`);
    const claimed = Array.isArray(fam.claimedLevelRewards) ? fam.claimedLevelRewards : [];
    if (claimed.includes(level)) throw new Error('Level chest already claimed.');

    const def = cfg.levelRequirements.find((l) => l.level === level) || { rewardGachaCards: level * 2, rewardBarriers: level };
    await tx
      .update(families)
      .set({
        claimedLevelRewards: [...claimed, level],
        barrierCount: sql`${families.barrierCount} + ${def.rewardBarriers}`,
      })
      .where(eq(families.id, fam.id));

    await tx
      .update(familyMembers)
      .set({ gachaCards: sql`${familyMembers.gachaCards} + ${def.rewardGachaCards}` })
      .where(eq(familyMembers.id, mem.id));

    return { level, rewardGachaCards: def.rewardGachaCards, rewardBarriers: def.rewardBarriers };
  });
}

export async function donateToFamilyAtomic(params: {
  userUid: string;
  userName: string;
  coins: number;
  idempotencyKey?: string;
}) {
  const cfg = await getFamilySystemConfig();
  const amount = Math.floor(Number(params.coins || 0));
  if (!Number.isFinite(amount) || amount < 1_000) throw new Error('Minimum donation is 1,000 OG Coins.');

  const idemKey = params.idempotencyKey?.trim() || `fdon-${params.userUid}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  return await db.transaction(async (tx) => {
    const [dup] = await tx
      .select({ id: familyDonations.id, coinsDonated: familyDonations.coinsDonated, activityGenerated: familyDonations.activityGenerated })
      .from(familyDonations)
      .where(eq(familyDonations.idempotencyKey, idemKey))
      .limit(1);
    if (dup) {
      return { amount: Number(dup.coinsDonated), activityAdded: Number(dup.activityGenerated), duplicate: true };
    }

    const [mem] = await tx
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.userUid, params.userUid))
      .limit(1);
    if (!mem) throw new Error('Join a Family first.');

    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, params.userUid))
      .for('update');
    if (!wallet || Number(wallet.coins ?? 0) < amount) {
      throw new Error('Insufficient OG Coins balance.');
    }

    const activityAdded = Math.max(1, Math.floor(amount / cfg.coinsPerActivity));
    const cardsAwarded = Math.floor(amount / 100_000);
    const nextCoins = Number(wallet.coins) - amount;

    await tx
      .update(wallets)
      .set({
        coins: nextCoins,
        totalSpentCoins: Number(wallet.totalSpentCoins ?? 0) + amount,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userUid, params.userUid));

    await tx.insert(walletTransactions).values({
      txId: `FDON-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.userUid,
      type: 'family_donation',
      amount: -amount,
      balanceAfter: nextCoins,
      referenceId: mem.familyId,
      description: 'Family Fund Donation',
      createdAt: new Date(),
    });

    const [fam] = await tx.select().from(families).where(eq(families.id, mem.familyId)).for('update');
    await tx
      .update(families)
      .set({
        treasuryFunds: sql`${families.treasuryFunds} + ${amount}`,
        weeklyDonations: sql`${families.weeklyDonations} + ${amount}`,
        lifetimeDonations: sql`${families.lifetimeDonations} + ${amount}`,
        totalActivity: sql`${families.totalActivity} + ${activityAdded}`,
        weeklyActivity: sql`${families.weeklyActivity} + ${activityAdded}`,
        updatedAt: new Date(),
      })
      .where(eq(families.id, mem.familyId));

    await tx
      .update(familyMembers)
      .set({
        weeklyGoldDonated: sql`${familyMembers.weeklyGoldDonated} + ${amount}`,
        lifetimeGoldDonated: sql`${familyMembers.lifetimeGoldDonated} + ${amount}`,
        weeklyActivityDonated: sql`${familyMembers.weeklyActivityDonated} + ${activityAdded}`,
        lifetimeActivityDonated: sql`${familyMembers.lifetimeActivityDonated} + ${activityAdded}`,
        gachaCards: sql`${familyMembers.gachaCards} + ${cardsAwarded}`,
      })
      .where(eq(familyMembers.id, mem.id));

    await tx.insert(familyDonations).values({
      idempotencyKey: idemKey,
      familyId: mem.familyId,
      userUid: params.userUid,
      coinsDonated: amount,
      activityGenerated: activityAdded,
      treasuryAdded: amount,
      gachaCardsAwarded: cardsAwarded,
    });

    // Advance family_hope daily task
    const dayKey = getIstDayKey();
    const taskRow = await ensureTaskRowTx(tx, mem.familyId, params.userUid, dayKey);
    const counts = readTaskCountsExtended(taskRow.taskCounts);
    counts.family_hope = Number(counts.family_hope || 0) + 1;
    await tx
      .update(familyTaskProgress)
      .set({
        taskCounts: counts as typeof taskRow.taskCounts,
        fundContributedToday: sql`${familyTaskProgress.fundContributedToday} + ${amount}`,
        updatedAt: new Date(),
      })
      .where(eq(familyTaskProgress.id, taskRow.id));

    await tx.insert(familyNews).values({
      scope: amount >= 100_000 ? 'both' : 'family',
      familyId: mem.familyId,
      familyName: fam.name,
      familyCode: fam.familyCode,
      actorUid: params.userUid,
      actorName: params.userName,
      eventType: 'major_donation',
      title: `${params.userName} donated ${amount.toLocaleString()} Family Fund`,
      body: `Added +${activityAdded.toLocaleString()} Family Activity.`,
    });

    await tx.insert(familyMessages).values({
      familyId: mem.familyId,
      senderUid: 'system',
      senderName: params.userName,
      kind: 'donation',
      body: `${params.userName} donated ${amount.toLocaleString()} Family Fund.|+${amount.toLocaleString()}`,
    });

    return { amount, activityAdded, cardsAwarded, balanceAfter: nextCoins };
  });
}

function pickWeightedReward(pool: FamilyGachaPoolItem[]): FamilyGachaPoolItem {
  const total = pool.reduce((sum, item) => sum + Math.max(0, Number(item.probabilityPercent || 0)), 0);
  if (total <= 0) return pool[0];
  let roll = Math.random() * total;
  for (const item of pool) {
    roll -= Math.max(0, Number(item.probabilityPercent || 0));
    if (roll <= 0) return item;
  }
  return pool[pool.length - 1];
}

export async function rollFamilyGachaAtomic(params: {
  userUid: string;
  userName: string;
  count?: number;
  useCoins?: boolean;
}) {
  const cfg = await getFamilySystemConfig();
  const spinCount = params.count === 10 ? 10 : 1;
  const dayKey = getIstDayKey();

  return await db.transaction(async (tx) => {
    const [mem] = await tx
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.userUid, params.userUid))
      .for('update');
    if (!mem) throw new Error('Join a Family first.');

    const taskRow = await ensureTaskRowTx(tx, mem.familyId, params.userUid, dayKey);
    const counts = readTaskCountsExtended(taskRow.taskCounts);
    const freeUsed = Number(counts.free_gacha_used || 0);
    const freeAvailable = spinCount === 1 ? Math.max(0, cfg.dailyFreeSpins - freeUsed) : 0;
    const paidSpins = Math.max(0, spinCount - freeAvailable);
    const cardCost = paidSpins * cfg.gachaSpinCardCost;

    if (paidSpins > 0) {
      if (params.useCoins) {
        const coinTotal = paidSpins * cfg.gachaCardCostCoins;
        const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, params.userUid)).for('update');
        if (!wallet || Number(wallet.coins ?? 0) < coinTotal) {
          throw new Error(`Need ${coinTotal.toLocaleString()} OG Coins for ${paidSpins} spin(s).`);
        }
        const nextCoins = Number(wallet.coins) - coinTotal;
        await tx
          .update(wallets)
          .set({ coins: nextCoins, totalSpentCoins: Number(wallet.totalSpentCoins ?? 0) + coinTotal, updatedAt: new Date() })
          .where(eq(wallets.userUid, params.userUid));
        await tx.insert(walletTransactions).values({
          txId: `FGAC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          userUid: params.userUid,
          type: 'family_gacha',
          amount: -coinTotal,
          balanceAfter: nextCoins,
          referenceId: mem.familyId,
          description: `Family Gacha ×${paidSpins}`,
          createdAt: new Date(),
        });
      } else {
        if (Number(mem.gachaCards ?? 0) < cardCost) {
          throw new Error(`Need ${cardCost} Gacha Card(s). You have ${mem.gachaCards ?? 0}.`);
        }
        await tx
          .update(familyMembers)
          .set({ gachaCards: Number(mem.gachaCards) - cardCost })
          .where(eq(familyMembers.id, mem.id));
      }
    }

    const rewards: FamilyGachaPoolItem[] = [];
    let barriersWon = 0;
    let stealsWon = 0;
    let fundWon = 0;
    let coinsWon = 0;
    let activityWon = 0;

    for (let i = 0; i < spinCount; i++) {
      const r = pickWeightedReward(cfg.gachaPool);
      rewards.push(r);
      if (r.type === 'barrier') barriersWon += r.amount;
      else if (r.type === 'steal') stealsWon += r.amount;
      else if (r.type === 'fund') fundWon += r.amount;
      else if (r.type === 'coins') coinsWon += r.amount;
      else if (r.type === 'activity') activityWon += r.amount;
      else if (r.type === 'frame' || r.type === 'entry') {
        const invId = r.type === 'frame' ? 'family_royal_frame' : 'family_crest_entry';
        const [inv] = await tx
          .select({ id: userInventory.id })
          .from(userInventory)
          .where(and(eq(userInventory.userUid, params.userUid), eq(userInventory.itemId, invId)))
          .limit(1);
        if (!inv) {
          await tx.insert(userInventory).values({
            userUid: params.userUid,
            itemId: invId,
            category: r.type === 'frame' ? 'frame' : 'entry',
            quantity: 1,
          });
        } else {
          // Duplicate cosmetic converts gracefully to bonus Family Fund
          fundWon += 2_500;
        }
      }
    }

    if (barriersWon > 0 || fundWon > 0 || activityWon > 0) {
      await tx
        .update(families)
        .set({
          barrierCount: sql`${families.barrierCount} + ${barriersWon}`,
          treasuryFunds: sql`${families.treasuryFunds} + ${fundWon}`,
          totalActivity: sql`${families.totalActivity} + ${activityWon}`,
          weeklyActivity: sql`${families.weeklyActivity} + ${activityWon}`,
        })
        .where(eq(families.id, mem.familyId));
    }

    if (stealsWon > 0) {
      await tx
        .update(familyMembers)
        .set({ stealAttempts: sql`${familyMembers.stealAttempts} + ${stealsWon}` })
        .where(eq(familyMembers.id, mem.id));
    }

    if (coinsWon > 0) {
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, params.userUid)).for('update');
      if (wallet) {
        const nextCoins = Number(wallet.coins) + coinsWon;
        await tx.update(wallets).set({ coins: nextCoins, updatedAt: new Date() }).where(eq(wallets.userUid, params.userUid));
        await tx.insert(walletTransactions).values({
          txId: `FGRW-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          userUid: params.userUid,
          type: 'family_gacha_reward',
          amount: coinsWon,
          balanceAfter: nextCoins,
          referenceId: mem.familyId,
          description: 'Family Gacha Coin Prize',
          createdAt: new Date(),
        });
      }
    }

    await tx.insert(familyGachaLogs).values({
      familyId: mem.familyId,
      userUid: params.userUid,
      rollCount: spinCount,
      rewards: rewards.map((r) => ({
        id: r.id,
        name: r.name,
        rarity: r.rarity,
        type: r.type === 'steal' ? 'protection' : r.type === 'coins' || r.type === 'fund' || r.type === 'gift' ? 'honour' : r.type === 'entry' ? 'badge' : r.type,
        amount: r.amount,
        color: r.color,
      })),
    });

    counts.got_luck = Number(counts.got_luck || 0) + spinCount;
    counts.gacha_expert = Number(counts.gacha_expert || 0) + spinCount;
    if (freeAvailable > 0) counts.free_gacha_used = freeUsed + freeAvailable;
    await tx
      .update(familyTaskProgress)
      .set({
        taskCounts: counts as typeof taskRow.taskCounts,
        updatedAt: new Date(),
      })
      .where(eq(familyTaskProgress.id, taskRow.id));

    return { rewards, freeUsed: freeAvailable, spinCount, barriersWon, stealsWon, fundWon, coinsWon };
  });
}

export async function buyStealAttemptsAtomic(userUid: string, count: number) {
  const qty = Math.min(20, Math.max(1, Math.floor(Number(count || 1))));
  const cost = qty * 10_000;
  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).for('update');
    if (!mem) throw new Error('Join a Family first.');
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, userUid)).for('update');
    if (!wallet || Number(wallet.coins ?? 0) < cost) {
      throw new Error(`Need ${cost.toLocaleString()} OG Coins for ${qty} Steal Attempt(s).`);
    }
    const nextCoins = Number(wallet.coins) - cost;
    await tx.update(wallets).set({ coins: nextCoins, totalSpentCoins: Number(wallet.totalSpentCoins ?? 0) + cost }).where(eq(wallets.userUid, userUid));
    await tx.insert(walletTransactions).values({
      txId: `FSTL-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid,
      type: 'family_steal_pass',
      amount: -cost,
      balanceAfter: nextCoins,
      referenceId: mem.familyId,
      description: `Purchased ${qty} Family Steal Attempt(s)`,
      createdAt: new Date(),
    });
    await tx.update(familyMembers).set({ stealAttempts: sql`${familyMembers.stealAttempts} + ${qty}` }).where(eq(familyMembers.id, mem.id));
    return { added: qty, cost, balanceAfter: nextCoins };
  });
}

export async function stealFromFamilyAtomic(params: {
  attackerUid: string;
  attackerName: string;
  targetFamilyId: string;
  attempts?: number;
}) {
  const cfg = await getFamilySystemConfig();
  const requestedAttempts = Math.min(cfg.stealMaxAttemptsPerTap, Math.max(1, Math.floor(Number(params.attempts || 1))));

  return await db.transaction(async (tx) => {
    const [attMem] = await tx
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.userUid, params.attackerUid))
      .for('update');
    if (!attMem) throw new Error('Join a Family first.');
    if (attMem.familyId === params.targetFamilyId) throw new Error('You cannot steal from your own Family.');
    if (Number(attMem.stealAttempts || 0) < requestedAttempts) {
      throw new Error(`Need ${requestedAttempts} Steal Attempt(s). Spin Gacha or tap + to add attempts.`);
    }

    const [[attFam], [defFam]] = await Promise.all([
      tx.select().from(families).where(eq(families.id, attMem.familyId)).for('update'),
      tx.select().from(families).where(eq(families.id, params.targetFamilyId)).for('update'),
    ]);
    if (!attFam || !defFam) throw new Error('Family not found.');
    if (!attFam.allowStealAccess) {
      throw new Error('Steal access is disabled by your Family management settings.');
    }
    const stealPerms = readFamilyPerms(attFam.memberPermissions);
    const allowedRoles = stealPerms.stealAllowedRoles || ['leader', 'deputy_leader', 'elder', 'member'];
    if (!allowedRoles.includes(attMem.role as FamilyRole)) {
      throw new Error(`Your role (${normalizeRoleLabel(attMem.role)}) does not have permission to use Steal.`);
    }

    await tx
      .update(familyMembers)
      .set({ stealAttempts: Number(attMem.stealAttempts) - requestedAttempts })
      .where(eq(familyMembers.id, attMem.id));

    let barriersBroken = 0;
    let totalFundStolen = 0;
    let remainingBarriers = Math.max(0, Number(defFam.barrierCount || 0));
    let remainingFund = Math.max(0, Number(defFam.treasuryFunds || 0));

    // Check if this is the first fund steal after breaking all barriers
    const [{ priorWins }] = await tx
      .select({ priorWins: sql<number>`COUNT(*)` })
      .from(familyChallenges)
      .where(
        and(
          eq(familyChallenges.defenderFamilyId, defFam.id),
          eq(familyChallenges.result, 'victory'),
          sql`${familyChallenges.createdAt} > NOW() - INTERVAL '24 hours'`
        )
      );
    let isFirstFundSteal = Number(priorWins || 0) === 0;

    for (let i = 0; i < requestedAttempts; i++) {
      if (remainingBarriers > 0) {
        remainingBarriers -= 1;
        barriersBroken += 1;
      } else if (remainingFund > 0) {
        const pct = isFirstFundSteal ? cfg.stealFirstFundPct / 100 : cfg.stealSubsequentFundPct / 100;
        const take = Math.min(remainingFund, Math.max(1, Math.floor(remainingFund * pct)));
        remainingFund -= take;
        totalFundStolen += take;
        isFirstFundSteal = false;
      }
    }

    await tx
      .update(families)
      .set({
        barrierCount: remainingBarriers,
        treasuryFunds: remainingFund,
        updatedAt: new Date(),
      })
      .where(eq(families.id, defFam.id));

    if (totalFundStolen > 0) {
      await tx
        .update(families)
        .set({
          treasuryFunds: sql`${families.treasuryFunds} + ${totalFundStolen}`,
          updatedAt: new Date(),
        })
        .where(eq(families.id, attFam.id));
    }

    const result = totalFundStolen > 0 ? 'victory' : 'defended';
    await tx.insert(familyChallenges).values({
      attackerFamilyId: attFam.id,
      attackerFamilyName: attFam.name,
      defenderFamilyId: defFam.id,
      defenderFamilyName: defFam.name,
      initiatedByUid: params.attackerUid,
      initiatedByName: params.attackerName,
      barrierDamage: barriersBroken,
      protectionPointsWon: 0,
      activityWon: totalFundStolen,
      result,
    });

    // Notify both families in private Family News + defending family chat alert
    await tx.insert(familyNews).values([
      {
        scope: 'family',
        familyId: defFam.id,
        familyName: defFam.name,
        familyCode: defFam.familyCode,
        actorUid: params.attackerUid,
        actorName: attFam.name,
        eventType: totalFundStolen > 0 ? 'challenge_result' : 'barrier_event',
        title: totalFundStolen > 0 ? 'Steal Attack Succeeded' : 'Steal Attack Received',
        body: totalFundStolen > 0
          ? `${attFam.name} raided your Family Fund and took ${totalFundStolen.toLocaleString()} coins!`
          : `${attFam.name} attacked your family barrier.`,
      },
      {
        scope: 'family',
        familyId: attFam.id,
        familyName: attFam.name,
        familyCode: attFam.familyCode,
        actorUid: params.attackerUid,
        actorName: params.attackerName,
        eventType: totalFundStolen > 0 ? 'challenge_result' : 'barrier_event',
        title: totalFundStolen > 0 ? 'Successful Steal' : 'Barrier Attack',
        body: totalFundStolen > 0
          ? `${params.attackerName} stole ${totalFundStolen.toLocaleString()} coins from ${defFam.name}!`
          : `${params.attackerName} struck ${defFam.name}'s defense barrier.`,
      },
    ]);

    await tx.insert(familyMessages).values({
      familyId: defFam.id,
      senderUid: 'system',
      senderName: 'Security Alert',
      kind: 'system',
      body: totalFundStolen > 0
        ? `Alert: ${attFam.name} broke through and stole ${totalFundStolen.toLocaleString()} Family Fund!`
        : `Alert: ${attFam.name} attacked our Family Barrier.`,
    });

    // NEVER return opponent remaining barrierCount or remaining treasuryFunds!
    return {
      result,
      fundStolen: totalFundStolen,
      attemptsUsed: requestedAttempts,
      message:
        totalFundStolen > 0
          ? `Raided ${defFam.name}! +${totalFundStolen.toLocaleString()} Family Fund.`
          : `Attacked ${defFam.name}'s barrier defense!`,
    };
  });
}

export async function claimFamilyChestAtomic(userUid: string, chestTier: string) {
  const cfg = await getFamilySystemConfig();
  const def = cfg.chests.find((c) => c.tier === chestTier);
  if (!def) throw new Error('Invalid chest tier.');
  const weekKey = getIsoWeekKey();

  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).for('update');
    if (!mem) throw new Error('Join a Family first.');
    const [fam] = await tx.select().from(families).where(eq(families.id, mem.familyId)).limit(1);
    if (!fam || Number(fam.weeklyActivity || 0) < def.activityRequired) {
      throw new Error(`Requires ${def.activityRequired.toLocaleString()} weekly Family Activity.`);
    }
    const [existing] = await tx
      .select({ id: familyRewardClaims.id })
      .from(familyRewardClaims)
      .where(
        and(
          eq(familyRewardClaims.familyId, fam.id),
          eq(familyRewardClaims.userUid, userUid),
          eq(familyRewardClaims.weekKey, weekKey),
          eq(familyRewardClaims.chestTier, chestTier)
        )
      )
      .limit(1);
    if (existing) throw new Error('Already opened this chest this week.');

    await tx.insert(familyRewardClaims).values({
      familyId: fam.id,
      userUid,
      weekKey,
      chestTier,
      rewardSummary: {
        gachaCards: def.gachaCards,
        protectionPoints: def.protectionPoints,
        activityBonus: 0,
        badgeLabel: def.colorName,
      },
    });
    await tx
      .update(familyMembers)
      .set({
        gachaCards: sql`${familyMembers.gachaCards} + ${def.gachaCards}`,
        stealAttempts: sql`${familyMembers.stealAttempts} + ${def.stealAttempts}`,
      })
      .where(eq(familyMembers.id, mem.id));
    await tx
      .update(families)
      .set({
        protectionPoints: sql`${families.protectionPoints} + ${def.protectionPoints}`,
        barrierCount: sql`${families.barrierCount} + ${def.barriers}`,
      })
      .where(eq(families.id, fam.id));

    await tx.insert(familyNews).values({
      scope: 'both',
      familyId: fam.id,
      familyName: fam.name,
      familyCode: fam.familyCode,
      actorUid: userUid,
      eventType: 'chest_claimed',
      title: `Chest Unlocked: ${def.colorName}`,
      body: `${fam.name} reached ${def.activityRequired.toLocaleString()} Weekly Activeness and opened ${def.colorName}!`,
    });

    return { reward: def };
  });
}

export async function claimFamilyTaskAtomic(userUid: string, taskId: string) {
  const cfg = await getFamilySystemConfig();
  const def = cfg.tasks.find((t) => t.id === taskId);
  if (!def) throw new Error('Invalid task.');
  const dayKey = getIstDayKey();

  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).for('update');
    if (!mem) throw new Error('Join a Family first.');

    const row = await ensureTaskRowTx(tx, mem.familyId, userUid, dayKey);
    const claimed = Array.isArray(row.claimedTasks) ? row.claimedTasks : [];
    if (claimed.includes(taskId)) throw new Error('Task already claimed today.');
    const counts = readTaskCountsExtended(row.taskCounts);
    const countVal = Number(counts[taskId] || 0);
    if (countVal < def.target) throw new Error(`Progress ${countVal}/${def.target} not reached yet.`);

    await tx
      .update(familyTaskProgress)
      .set({
        claimedTasks: [...claimed, taskId],
        activityToday: sql`${familyTaskProgress.activityToday} + ${def.expReward}`,
        updatedAt: new Date(),
      })
      .where(eq(familyTaskProgress.id, row.id));
    await tx
      .update(familyMembers)
      .set({ gachaCards: sql`${familyMembers.gachaCards} + ${def.gachaCards}` })
      .where(eq(familyMembers.id, mem.id));
    await tx
      .update(families)
      .set({
        totalActivity: sql`${families.totalActivity} + ${def.expReward * 100}`,
        weeklyActivity: sql`${families.weeklyActivity} + ${def.expReward * 100}`,
      })
      .where(eq(families.id, mem.familyId));

    return { gachaCards: def.gachaCards, expReward: def.expReward };
  });
}

export async function claimDailyMilestoneChestAtomic(userUid: string, milestoneExp: number) {
  const cfg = await getFamilySystemConfig();
  const def = cfg.dailyMilestones.find((m) => m.exp === milestoneExp);
  if (!def) throw new Error('Invalid daily milestone chest.');
  const dayKey = getIstDayKey();

  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).for('update');
    if (!mem) throw new Error('Join a Family first.');

    const row = await ensureTaskRowTx(tx, mem.familyId, userUid, dayKey);
    const claimed = Array.isArray(row.claimedMilestones) ? row.claimedMilestones : [];
    if (claimed.includes(milestoneExp)) throw new Error('Daily chest already claimed today.');
    if (Number(row.activityToday || 0) < milestoneExp) {
      throw new Error(`Reach ${milestoneExp} EXP today to unlock this chest.`);
    }

    await tx
      .update(familyTaskProgress)
      .set({
        claimedMilestones: [...claimed, milestoneExp],
        activityToday: sql`${familyTaskProgress.activityToday} + ${def.rewardExp}`,
        updatedAt: new Date(),
      })
      .where(eq(familyTaskProgress.id, row.id));
    await tx
      .update(familyMembers)
      .set({ gachaCards: sql`${familyMembers.gachaCards} + ${def.gachaCards}` })
      .where(eq(familyMembers.id, mem.id));

    return { milestoneExp, rewardExp: def.rewardExp, gachaCards: def.gachaCards };
  });
}

export async function updateFamilySettingsAtomic(
  userUid: string,
  userName: string,
  patch: {
    name?: string;
    logoUrl?: string | null;
    customTitle?: string | null;
    intro?: string;
    announcement?: string;
    sign?: string;
    freeToJoin?: boolean;
    approvalRequired?: boolean;
    acceptApplications?: boolean;
    requiredCharm?: number;
    allowStealAccess?: boolean;
    stealAllowedRoles?: FamilyRole[];
    frameId?: string;
    decorationId?: string;
  }
) {
  const cfg = await getFamilySystemConfig();
  return await db.transaction(async (tx) => {
    const [mem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).limit(1);
    if (!mem) throw new Error('Join a Family first.');
    if (getRolePower(mem.role) < 2) throw new Error('Only Leader, Deputy, or Admin can change settings.');

    const [fam] = await tx.select().from(families).where(eq(families.id, mem.familyId)).for('update');
    if (!fam) throw new Error('Family not found.');

    const updates: Partial<typeof families.$inferInsert> = { updatedAt: new Date() };
    const nextPerms: FamilyMemberPermsExtended = { ...readFamilyPerms(fam.memberPermissions) };
    let totalCoinFee = 0;
    const feeParts: string[] = [];

    if (typeof patch.name === 'string') {
      const nextName = patch.name.trim().slice(0, 32);
      if (nextName.length < 2) throw new Error('Family name must be at least 2 characters.');
      if (nextName !== fam.name) {
        if (mem.role !== 'leader') throw new Error('Only the Family Leader can change the Family name.');
        totalCoinFee += cfg.titleChangeCostCoins;
        feeParts.push(`Title change (${cfg.titleChangeCostCoins.toLocaleString()})`);
        updates.name = nextName;
      }
    }
    if (patch.logoUrl !== undefined) {
      updates.logoUrl = isSafeFamilyMediaUrl(patch.logoUrl);
    }
    if (patch.customTitle !== undefined) {
      updates.customTitle = patch.customTitle ? String(patch.customTitle).trim().slice(0, 40) : null;
    }
    if (typeof patch.intro === 'string') updates.intro = patch.intro.trim().slice(0, 600);
    if (typeof patch.announcement === 'string') updates.announcement = patch.announcement.trim().slice(0, 240);
    if (typeof patch.sign === 'string') {
      const cleanSign = patch.sign.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanSign.length < 4 || cleanSign.length > 7) {
        throw new Error('Family Sign text must be 4–7 letters or numbers.');
      }
      if (cleanSign !== fam.sign) {
        if (mem.role !== 'leader') throw new Error('Only the Family Leader can customize the Family Sign.');
        totalCoinFee += cfg.signChangeCostCoins;
        feeParts.push(`Family Sign (${cfg.signChangeCostCoins.toLocaleString()})`);
        const unlockedTier = computeSignTierFromActivity(Number(fam.weeklyActivity || 0), cfg.signMilestones);
        updates.sign = cleanSign;
        updates.signTier = Math.max(Number(fam.signTier || 0), unlockedTier);
      }
    }

    if (totalCoinFee > 0) {
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, userUid)).for('update');
      if (!wallet || Number(wallet.coins ?? 0) < totalCoinFee) {
        throw new Error(`Insufficient OG Coins. Requires ${totalCoinFee.toLocaleString()} coins.`);
      }
      const nextCoins = Number(wallet.coins) - totalCoinFee;
      await tx
        .update(wallets)
        .set({
          coins: nextCoins,
          totalSpentCoins: Number(wallet.totalSpentCoins ?? 0) + totalCoinFee,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userUid, userUid));
      await tx.insert(walletTransactions).values({
        txId: `FMG-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        userUid,
        type: 'family_manage_fee',
        amount: -totalCoinFee,
        balanceAfter: nextCoins,
        referenceId: fam.id,
        description: `Family update: ${feeParts.join(', ')}`,
        createdAt: new Date(),
      });
    }

    if (typeof patch.freeToJoin === 'boolean') {
      updates.freeToJoin = patch.freeToJoin;
      updates.approvalRequired = !patch.freeToJoin;
    }
    if (typeof patch.approvalRequired === 'boolean') {
      updates.approvalRequired = patch.approvalRequired;
      updates.freeToJoin = !patch.approvalRequired;
    }
    if (typeof patch.acceptApplications === 'boolean') {
      nextPerms.acceptApplications = patch.acceptApplications;
    }
    if (patch.requiredCharm !== undefined) {
      updates.requiredCharm = Math.max(0, Math.floor(Number(patch.requiredCharm || 0)));
    }
    if (typeof patch.allowStealAccess === 'boolean') {
      if (mem.role !== 'leader') throw new Error('Only the Family Leader can change Steal permissions.');
      updates.allowStealAccess = patch.allowStealAccess;
    }
    if (Array.isArray(patch.stealAllowedRoles)) {
      if (mem.role !== 'leader') throw new Error('Only the Family Leader can change Steal permissions.');
      const valid = patch.stealAllowedRoles.filter((r) =>
        ['leader', 'deputy_leader', 'elder', 'member'].includes(String(r))
      ) as FamilyRole[];
      nextPerms.stealAllowedRoles = valid.length > 0 ? valid : ['leader'];
    }
    updates.memberPermissions = nextPerms;
    if (typeof patch.frameId === 'string') updates.frameId = patch.frameId.slice(0, 60);
    if (typeof patch.decorationId === 'string') updates.decorationId = patch.decorationId.slice(0, 60);

    const [updated] = await tx.update(families).set(updates).where(eq(families.id, fam.id)).returning();

    if (typeof patch.allowStealAccess === 'boolean' && patch.allowStealAccess !== fam.allowStealAccess) {
      await tx.insert(familyNews).values({
        scope: 'family',
        familyId: fam.id,
        familyName: fam.name,
        familyCode: fam.familyCode,
        actorUid: userUid,
        actorName: userName,
        eventType: 'role_change',
        title: `Access to Steal: ${patch.allowStealAccess ? 'ON' : 'OFF'}`,
        body: `${userName} updated Steal permission.`,
      });
    }

    return {
      ...updated,
      acceptApplications: nextPerms.acceptApplications !== false,
      stealAllowedRoles: nextPerms.stealAllowedRoles || ['leader', 'deputy_leader', 'elder', 'member'],
    };
  });
}

export async function listFamilyApplications(userUid: string) {
  const [mem] = await db.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).limit(1);
  if (!mem || getRolePower(mem.role) < 2) return [];

  return await db
    .select({
      id: familyApplications.id,
      applicantUid: familyApplications.applicantUid,
      message: familyApplications.message,
      status: familyApplications.status,
      createdAt: familyApplications.createdAt,
      displayName: profiles.displayName,
      photoUrl: profiles.photoUrl,
      publicId: users.publicId,
    })
    .from(familyApplications)
    .leftJoin(profiles, eq(profiles.userUid, familyApplications.applicantUid))
    .leftJoin(users, eq(users.uid, familyApplications.applicantUid))
    .where(and(eq(familyApplications.familyId, mem.familyId), eq(familyApplications.status, 'pending')))
    .orderBy(desc(familyApplications.createdAt));
}

export async function reviewFamilyApplicationAtomic(
  reviewerUid: string,
  reviewerName: string,
  applicationId: number,
  action: 'accept' | 'reject'
) {
  const cfg = await getFamilySystemConfig();
  return await db.transaction(async (tx) => {
    const [revMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, reviewerUid)).limit(1);
    if (!revMem || getRolePower(revMem.role) < 2) throw new Error('Insufficient permissions to review applications.');

    const [app] = await tx
      .select()
      .from(familyApplications)
      .where(and(eq(familyApplications.id, applicationId), eq(familyApplications.familyId, revMem.familyId)))
      .for('update');
    if (!app || app.status !== 'pending') throw new Error('Application not found or already reviewed.');

    await tx
      .update(familyApplications)
      .set({ status: action === 'accept' ? 'accepted' : 'rejected', reviewedByUid: reviewerUid, updatedAt: new Date() })
      .where(eq(familyApplications.id, app.id));

    if (action === 'accept') {
      const [{ cnt }] = await tx
        .select({ cnt: sql<number>`COUNT(*)` })
        .from(familyMembers)
        .where(eq(familyMembers.familyId, revMem.familyId));
      if (Number(cnt || 0) >= cfg.maxMembers) throw new Error('Family is already full.');

      const [alreadyIn] = await tx
        .select({ id: familyMembers.id })
        .from(familyMembers)
        .where(eq(familyMembers.userUid, app.applicantUid))
        .limit(1);
      if (!alreadyIn) {
        await tx.insert(familyMembers).values({
          familyId: revMem.familyId,
          userUid: app.applicantUid,
          role: 'member',
          gachaCards: 0,
          stealAttempts: 0,
        });
        await tx
          .update(families)
          .set({
            weeklyJoinedCount: sql`${families.weeklyJoinedCount} + 1`,
            totalJoinedCount: sql`${families.totalJoinedCount} + 1`,
          })
          .where(eq(families.id, revMem.familyId));
      }
      const [fam] = await tx.select().from(families).where(eq(families.id, revMem.familyId)).limit(1);
      if (fam) {
        await tx.insert(familyNews).values({
          scope: 'family',
          familyId: fam.id,
          familyName: fam.name,
          familyCode: fam.familyCode,
          actorUid: reviewerUid,
          actorName: reviewerName,
          eventType: 'member_joined',
          title: 'Application Approved',
          body: `${reviewerName} accepted a new member into ${fam.name}.`,
        });
      }
    }

    return { action };
  });
}

export async function changeFamilyMemberRoleAtomic(
  actorUid: string,
  actorName: string,
  targetUid: string,
  newRole: FamilyRole
) {
  return await db.transaction(async (tx) => {
    const [actorMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, actorUid)).for('update');
    const [targetMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, targetUid)).for('update');
    if (!actorMem || !targetMem || actorMem.familyId !== targetMem.familyId) {
      throw new Error('Member not found in your Family.');
    }
    if (actorUid === targetUid) throw new Error('Cannot change your own role.');
    if (actorMem.role === 'leader') {
      if (newRole === 'leader') {
        // Transfer leadership atomically
        await tx.update(familyMembers).set({ role: 'deputy_leader' }).where(eq(familyMembers.id, actorMem.id));
        await tx.update(familyMembers).set({ role: 'leader' }).where(eq(familyMembers.id, targetMem.id));
        await tx.update(families).set({ leaderUid: targetUid, updatedAt: new Date() }).where(eq(families.id, actorMem.familyId));
      } else {
        await tx.update(familyMembers).set({ role: newRole }).where(eq(familyMembers.id, targetMem.id));
      }
    } else if (actorMem.role === 'deputy_leader') {
      if (targetMem.role === 'leader' || targetMem.role === 'deputy_leader') {
        throw new Error('Deputies cannot modify the Leader or another Deputy.');
      }
      if (newRole !== 'elder' && newRole !== 'member') {
        throw new Error('Deputies can only appoint or remove Admins.');
      }
      await tx.update(familyMembers).set({ role: newRole }).where(eq(familyMembers.id, targetMem.id));
    } else {
      throw new Error('You do not have permission to change member roles.');
    }

    const [fam] = await tx.select().from(families).where(eq(families.id, actorMem.familyId)).limit(1);
    const [targetProf] = await tx.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, targetUid)).limit(1);
    if (fam) {
      await tx.insert(familyNews).values({
        scope: 'family',
        familyId: fam.id,
        familyName: fam.name,
        familyCode: fam.familyCode,
        actorUid,
        actorName,
        eventType: 'role_change',
        title: 'Role Changed',
        body: `${targetProf?.displayName || 'Member'} is now ${normalizeRoleLabel(newRole)}.`,
      });
    }

    return { role: newRole };
  });
}

export async function kickFamilyMemberAtomic(actorUid: string, actorName: string, targetUid: string) {
  return await db.transaction(async (tx) => {
    const [actorMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, actorUid)).limit(1);
    const [targetMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, targetUid)).limit(1);
    if (!actorMem || !targetMem || actorMem.familyId !== targetMem.familyId) {
      throw new Error('Member not found in your Family.');
    }
    if (getRolePower(actorMem.role) <= getRolePower(targetMem.role)) {
      throw new Error('You do not have permission to remove this member.');
    }

    await tx.delete(familyMembers).where(eq(familyMembers.id, targetMem.id));
    const [fam] = await tx.select().from(families).where(eq(families.id, actorMem.familyId)).limit(1);
    const [targetProf] = await tx.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, targetUid)).limit(1);

    await tx
      .update(families)
      .set({
        weeklyExitedCount: sql`${families.weeklyExitedCount} + 1`,
        totalExitedCount: sql`${families.totalExitedCount} + 1`,
      })
      .where(eq(families.id, actorMem.familyId));

    if (fam) {
      await tx.insert(familyNews).values({
        scope: 'family',
        familyId: fam.id,
        familyName: fam.name,
        familyCode: fam.familyCode,
        actorUid,
        actorName,
        eventType: 'member_exited',
        title: `${targetProf?.displayName || 'Member'} exited from the family`,
        body: `Removed by ${actorName}.`,
      });
    }

    return { removed: true };
  });
}

export async function listFamilyMessages(familyId: string) {
  return await db
    .select()
    .from(familyMessages)
    .where(eq(familyMessages.familyId, familyId))
    .orderBy(desc(familyMessages.createdAt))
    .limit(80);
}

export async function getFamilyIdForUser(userUid: string): Promise<string | null> {
  const [mem] = await db
    .select({ familyId: familyMembers.familyId })
    .from(familyMembers)
    .where(eq(familyMembers.userUid, userUid))
    .limit(1);
  return mem?.familyId ?? null;
}

export async function getFamilyChatSummary(userUid: string) {
  const [mem] = await db.select().from(familyMembers).where(eq(familyMembers.userUid, userUid)).limit(1);
  if (!mem) return null;

  const [fam] = await db
    .select({
      id: families.id,
      name: families.name,
      familyCode: families.familyCode,
      logoUrl: families.logoUrl,
      sign: families.sign,
      signTier: families.signTier,
      status: families.status,
    })
    .from(families)
    .where(eq(families.id, mem.familyId))
    .limit(1);
  if (!fam || fam.status !== 'active') return null;

  const [[{ cnt }], [latest]] = await Promise.all([
    db.select({ cnt: sql<number>`COUNT(*)` }).from(familyMembers).where(eq(familyMembers.familyId, fam.id)),
    db
      .select({
        id: familyMessages.id,
        senderName: familyMessages.senderName,
        kind: familyMessages.kind,
        body: familyMessages.body,
        createdAt: familyMessages.createdAt,
      })
      .from(familyMessages)
      .where(eq(familyMessages.familyId, fam.id))
      .orderBy(desc(familyMessages.createdAt))
      .limit(1),
  ]);

  let preview = 'Say hello to your family!';
  if (latest) {
    if (latest.kind === 'voice') preview = `${latest.senderName}: Voice message`;
    else if (latest.kind === 'image') preview = `${latest.senderName}: Photo`;
    else if (latest.kind === 'donation') preview = latest.body.split('|')[0];
    else if (latest.kind === 'gift') preview = latest.body;
    else if (latest.kind === 'system' || latest.kind === 'activeness') preview = latest.body;
    else preview = `${latest.senderName}: ${latest.body}`;
  }

  return {
    familyId: fam.id,
    familyName: fam.name,
    familyCode: fam.familyCode,
    logoUrl: fam.logoUrl,
    sign: fam.sign,
    signTier: fam.signTier,
    memberCount: Number(cnt || 0),
    role: mem.role,
    latestMessageId: latest?.id ?? 0,
    lastMessagePreview: preview.slice(0, 90),
    lastMessageAt: latest?.createdAt ? latest.createdAt.toISOString() : null,
  };
}

export async function postFamilyMessage(params: {
  userUid: string;
  userName: string;
  userAvatar?: string | null;
  vipLevel?: number;
  kind?: 'text' | 'image' | 'voice';
  body: string;
  imageUrl?: string | null;
}) {
  const [mem] = await db.select().from(familyMembers).where(eq(familyMembers.userUid, params.userUid)).limit(1);
  if (!mem) throw new Error('Join a Family first.');
  if (mem.isChatMuted) throw new Error('You are muted in Family chat.');

  const kind: 'text' | 'image' | 'voice' =
    params.kind === 'image' ? 'image' : params.kind === 'voice' ? 'voice' : 'text';
  const safeMedia = isSafeFamilyMediaUrl(params.imageUrl);
  if ((kind === 'image' || kind === 'voice') && !safeMedia) {
    throw new Error('Invalid media URL.');
  }

  const clean = (params.body || '').trim().slice(0, 500);
  if (kind === 'text' && !clean) throw new Error('Message cannot be empty.');

  const [msg] = await db
    .insert(familyMessages)
    .values({
      familyId: mem.familyId,
      senderUid: params.userUid,
      senderName: params.userName,
      senderAvatar: params.userAvatar || null,
      senderRole: mem.role,
      senderVipLevel: Number(params.vipLevel ?? 0),
      kind,
      body: clean || (kind === 'image' ? 'Photo' : 'Voice message'),
      imageUrl: safeMedia,
    })
    .returning();

  return msg;
}

export async function sendFamilyChatGiftAtomic(params: {
  senderUid: string;
  senderName: string;
  senderAvatar?: string | null;
  senderVipLevel?: number;
  receiverUid: string;
  giftId: string;
  quantity?: number;
}) {
  const qty = Math.min(99, Math.max(1, Math.floor(Number(params.quantity || 1))));
  const dayKey = getIstDayKey();

  return await db.transaction(async (tx) => {
    const [senderMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, params.senderUid)).limit(1);
    const [recvMem] = await tx.select().from(familyMembers).where(eq(familyMembers.userUid, params.receiverUid)).limit(1);
    if (!senderMem || !recvMem || senderMem.familyId !== recvMem.familyId) {
      throw new Error('Both sender and receiver must belong to the same Family.');
    }

    const [gift] = await tx.select().from(gifts).where(eq(gifts.id, params.giftId)).limit(1);
    if (!gift || !gift.active) throw new Error('Gift not available.');

    const totalCost = gift.cost * qty;
    const totalCharm = gift.charmValue * qty;
    const goldReward = Math.floor(totalCost * 0.5);
    const activityGain = Math.max(1, Math.floor(totalCost / 20));

    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userUid, params.senderUid)).for('update');
    if (!wallet || Number(wallet.coins ?? 0) < totalCost) {
      throw new Error('Insufficient OG Coins.');
    }

    const nextCoins = Number(wallet.coins) - totalCost;
    await tx
      .update(wallets)
      .set({ coins: nextCoins, totalSpentCoins: Number(wallet.totalSpentCoins ?? 0) + totalCost, updatedAt: new Date() })
      .where(eq(wallets.userUid, params.senderUid));

    await tx.insert(walletTransactions).values({
      txId: `FGFT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      userUid: params.senderUid,
      type: 'family_gift_spend',
      amount: -totalCost,
      balanceAfter: nextCoins,
      referenceId: senderMem.familyId,
      description: `Family gift: ${gift.name} ×${qty}`,
      createdAt: new Date(),
    });

    const [{ prevCharm }] = await tx
      .select({ prevCharm: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
      .from(charmRecords)
      .where(eq(charmRecords.userUid, params.receiverUid));

    await tx.insert(charmRecords).values({
      userUid: params.receiverUid,
      delta: totalCharm,
      totalAfter: Number(prevCharm || 0) + totalCharm,
      source: 'family_gift',
      referenceId: gift.id,
    });

    const [recvProf] = await tx.select({ displayName: profiles.displayName }).from(profiles).where(eq(profiles.userUid, params.receiverUid)).limit(1);

    await tx
      .update(families)
      .set({
        totalActivity: sql`${families.totalActivity} + ${activityGain}`,
        weeklyActivity: sql`${families.weeklyActivity} + ${activityGain}`,
      })
      .where(eq(families.id, senderMem.familyId));

    await tx
      .update(familyMembers)
      .set({
        weeklyActivityDonated: sql`${familyMembers.weeklyActivityDonated} + ${activityGain}`,
        lifetimeActivityDonated: sql`${familyMembers.lifetimeActivityDonated} + ${activityGain}`,
      })
      .where(eq(familyMembers.id, senderMem.id));

    // Update Send Gifts & Love Family daily tasks!
    const taskRow = await ensureTaskRowTx(tx, senderMem.familyId, params.senderUid, dayKey);
    const counts = readTaskCountsExtended(taskRow.taskCounts);
    counts.send_gifts = Number(counts.send_gifts || 0) + 1;
    counts.love_family = Number(counts.love_family || 0) + totalCost;
    await tx
      .update(familyTaskProgress)
      .set({
        taskCounts: counts as typeof taskRow.taskCounts,
        updatedAt: new Date(),
      })
      .where(eq(familyTaskProgress.id, taskRow.id));

    const [msg] = await tx
      .insert(familyMessages)
      .values({
        familyId: senderMem.familyId,
        senderUid: params.senderUid,
        senderName: params.senderName,
        senderAvatar: params.senderAvatar || null,
        senderRole: senderMem.role,
        senderVipLevel: Number(params.senderVipLevel ?? 0),
        kind: 'gift',
        body: `Sent ${gift.name} ×${qty} to ${recvProf?.displayName || 'Member'}`,
        giftData: {
          senderUid: params.senderUid,
          senderName: params.senderName,
          receiverUid: params.receiverUid,
          receiverName: recvProf?.displayName || 'Member',
          giftId: gift.id,
          giftName: gift.name,
          giftIcon: gift.artworkUrl || '/assets/cutouts/og_coin.png',
          quantity: qty,
          goldReward,
          charmReward: totalCharm,
        },
      })
      .returning();

    return { msg, balanceAfter: nextCoins, activityGain, totalCost };
  });
}

export async function listFamilyNews(scope: 'world' | 'family', familyId?: string) {
  if (scope === 'world') {
    const [items, [agg]] = await Promise.all([
      db
        .select({
          id: familyNews.id,
          familyName: familyNews.familyName,
          familyCode: familyNews.familyCode,
          eventType: familyNews.eventType,
          title: familyNews.title,
          body: familyNews.body,
          createdAt: familyNews.createdAt,
        })
        .from(familyNews)
        .where(or(eq(familyNews.scope, 'world'), eq(familyNews.scope, 'both')))
        .orderBy(desc(familyNews.createdAt))
        .limit(40),
      // World stats expose ONLY aggregate public metrics — NO private treasuryFunds/barriers/daily activity
      db
        .select({
          totalFamilies: sql<number>`COUNT(*)`,
          totalActivity: sql<number>`COALESCE(SUM(${families.totalActivity}), 0)`,
          weeklyActivity: sql<number>`COALESCE(SUM(${families.weeklyActivity}), 0)`,
          totalMembers: sql<number>`COALESCE(SUM(${families.totalJoinedCount} - ${families.totalExitedCount}), 0)`,
        })
        .from(families)
        .where(eq(families.status, 'active')),
    ]);

    return {
      items,
      stats: {
        weekly: {
          activity: Number(agg?.weeklyActivity || 0),
          families: Number(agg?.totalFamilies || 0),
          members: Math.max(0, Number(agg?.totalMembers || 0)),
        },
        total: {
          activity: Number(agg?.totalActivity || 0),
          families: Number(agg?.totalFamilies || 0),
          members: Math.max(0, Number(agg?.totalMembers || 0)),
        },
      },
    };
  }

  if (!familyId) {
    return { items: [], stats: null };
  }

  const [items, [fam]] = await Promise.all([
    db
      .select()
      .from(familyNews)
      .where(eq(familyNews.familyId, familyId))
      .orderBy(desc(familyNews.createdAt))
      .limit(50),
    db.select().from(families).where(eq(families.id, familyId)).limit(1),
  ]);

  return {
    items,
    stats: fam
      ? {
          weekly: {
            activity: Number(fam.weeklyActivity || 0),
            donation: Number(fam.weeklyDonations || 0),
            joined: Number(fam.weeklyJoinedCount || 0),
            exited: Number(fam.weeklyExitedCount || 0),
          },
          total: {
            activity: Number(fam.totalActivity || 0),
            donation: Number(fam.lifetimeDonations || 0),
            joined: Number(fam.totalJoinedCount || 0),
            exited: Number(fam.totalExitedCount || 0),
          },
        }
      : null,
  };
}

export async function suspendOrRestoreFamily(familyId: string, status: 'active' | 'suspended', actorUid: string, actorName: string, reason?: string) {
  const [updated] = await db
    .update(families)
    .set({
      status,
      suspendedReason: status === 'suspended' ? (reason || 'Moderated by Super Admin').slice(0, 200) : null,
      updatedAt: new Date(),
    })
    .where(eq(families.id, familyId))
    .returning();
  if (!updated) throw new Error('Family not found.');

  const cfg = await getFamilySystemConfig();
  await updateFamilySystemConfig(
    {
      auditLogs: [
        {
          id: `faud-${crypto.randomBytes(5).toString('hex')}`,
          actorUid,
          actorName,
          action: status === 'suspended' ? 'suspend_family' : 'restore_family',
          summary: `${status === 'suspended' ? 'Suspended' : 'Restored'} ${updated.name} (${updated.familyCode})`,
          createdAt: new Date().toISOString(),
        },
        ...cfg.auditLogs,
      ].slice(0, 100),
    },
    actorUid,
    actorName
  );

  return updated;
}
