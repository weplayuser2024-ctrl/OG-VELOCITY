import crypto from 'node:crypto';
import { and, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  auditLogs,
  charmRecords,
  cpHistoryEvents,
  cpProposals,
  cpRelationships,
  cpSoulRealmActivities,
  cpSoulRealmClaims,
  cpSoulRealmExpLedger,
  friends,
  gifts,
  giftTransactions,
  messages,
  notifications,
  platformSettings,
  profiles,
  shopItems,
  userInventory,
  users,
  vipMemberships,
  wallets,
  walletTransactions,
} from '../src/db/schema.ts';
import { makeDmThreadId, mapUidsToPublicIds, resolveUserByUidOrPublicId } from '../src/db/repository.ts';

// ─────────────────────────────────────────────────────────────────────────────
// Types & Default Configs (Admin-configurable in platform_settings)
// ─────────────────────────────────────────────────────────────────────────────

export interface CpFindConfig {
  enabled: boolean;
  minGuardCharm: number;
  proposalExpiryHours: number;
}

export interface SoulRealmLevelConfig {
  level: number;
  title: string;
  islandStageName: string;
  islandAssetUrl?: string | null;
  requiredExp: number;
  unlockSummary: string;
  rewardKey: string;
  rewardTitle: string;
  rewardCoins: number;
  rewardCharm: number;
  unlockThemeId?: string | null;
  unlockPetId?: string | null;
  unlockDecorId?: string | null;
}

export interface SoulRealmUnlockableItem {
  id: string;
  kind: 'theme' | 'pet' | 'decor';
  name: string;
  description: string;
  requiredLevel: number;
  accentHex: string;
}

export interface PlayTogetherActivityConfig {
  id: string;
  title: string;
  description: string;
  rewardExp: number;
  dailyLimit: number;
  minLevel: number;
  enabled: boolean;
}

export interface CpSoulRealmConfig {
  dailyCheckinExp: number;
  giftCoinsPerExp: number;
  giftExpEnabled: boolean;
  momentPostExp: number;
  waterTreeEnabled: boolean;
  waterTreeMinLevel: number;
  waterTreeExp: number;
  waterTreeCooldownHours: number;
  petFeedEnabled: boolean;
  petFeedMinLevel: number;
  petFeedExp: number;
  petFeedCostCoins: number;
  petFeedDailyLimit: number;
  playTogetherActivities: PlayTogetherActivityConfig[];
  levels: SoulRealmLevelConfig[];
  unlockables: SoulRealmUnlockableItem[];
}

export const CP_FIND_CONFIG_KEY = 'cp_find_config';
export const CP_SOUL_REALM_CONFIG_KEY = 'cp_soul_realm_config';

export const DEFAULT_CP_FIND_CONFIG: CpFindConfig = {
  enabled: true,
  minGuardCharm: 1000,
  proposalExpiryHours: 168, // 7 days
};

export const DEFAULT_SOUL_REALM_UNLOCKABLES: SoulRealmUnlockableItem[] = [
  // Island Themes
  {
    id: 'celestial_meadow',
    kind: 'theme',
    name: 'Celestial Meadow',
    description: 'Sunlit floating sanctuary wrapped in emerald moss and golden clouds.',
    requiredLevel: 1,
    accentHex: '#34D399',
  },
  {
    id: 'twilight_bloom',
    kind: 'theme',
    name: 'Twilight Sakura',
    description: 'Warm sunset skies with drifting pink sakura petals over still waters.',
    requiredLevel: 3,
    accentHex: '#F472B6',
  },
  {
    id: 'aurora_sanctuary',
    kind: 'theme',
    name: 'Aurora Sanctuary',
    description: 'Northern lights shimmering above luminous crystal cliffs.',
    requiredLevel: 5,
    accentHex: '#38BDF8',
  },
  {
    id: 'rose_nebula',
    kind: 'theme',
    name: 'Rose Nebula',
    description: 'Cosmic rose-violet sky with starlit waterfalls and drifting stardust.',
    requiredLevel: 7,
    accentHex: '#C084FC',
  },
  {
    id: 'golden_empyrean',
    kind: 'theme',
    name: 'Golden Empyrean',
    description: 'Imperial celestial sanctuary bathed in warm astral gold.',
    requiredLevel: 9,
    accentHex: '#FBBF24',
  },

  // Companion Pets (first pet unlocks at Level 3 Blossom Garden)
  {
    id: 'pet_starlight_fox',
    kind: 'pet',
    name: 'Starlight Fox',
    description: 'A glowing celestial kitsune orbiting your Couple Sanctuary.',
    requiredLevel: 3,
    accentHex: '#F472B6',
  },
  {
    id: 'pet_crystal_owl',
    kind: 'pet',
    name: 'Crystal Owl',
    description: 'Moonlit crystal guardian watching over your bond.',
    requiredLevel: 4,
    accentHex: '#38BDF8',
  },
  {
    id: 'pet_aurora_deer',
    kind: 'pet',
    name: 'Aurora Stag',
    description: 'Graceful antlered spirit leaving aurora trails across the meadow.',
    requiredLevel: 6,
    accentHex: '#2DD4BF',
  },
  {
    id: 'pet_phoenix_chick',
    kind: 'pet',
    name: 'Solar Phoenix',
    description: 'Radiant golden ember bird symbolizing an unbreakable vow.',
    requiredLevel: 8,
    accentHex: '#FB923C',
  },
  {
    id: 'pet_celestial_dragon',
    kind: 'pet',
    name: 'Eternal Sky Dragon',
    description: 'Mythic astral dragon spiraling around the Level 10 Celestial Palace.',
    requiredLevel: 10,
    accentHex: '#FACC15',
  },

  // Island Decorations
  {
    id: 'decor_cherry_arch',
    kind: 'decor',
    name: 'Sakura Vow Arch',
    description: 'Twin blossom pillars framing the entrance to your island.',
    requiredLevel: 2,
    accentHex: '#F9A8D4',
  },
  {
    id: 'decor_lantern_bridge',
    kind: 'decor',
    name: 'Moonlit Lanterns',
    description: 'Floating amber sky-lanterns drifting gently above the sanctuary.',
    requiredLevel: 3,
    accentHex: '#FCD34D',
  },
  {
    id: 'decor_crystal_fountain',
    kind: 'decor',
    name: 'Crystal Cascade',
    description: 'Luminous azure crystal spires channeling starry mist.',
    requiredLevel: 4,
    accentHex: '#60A5FA',
  },
  {
    id: 'decor_pavilion_shrine',
    kind: 'decor',
    name: 'Starlit Pavilion',
    description: 'Marble gazebo where partner vows shimmer at twilight.',
    requiredLevel: 5,
    accentHex: '#E879F9',
  },
  {
    id: 'decor_floating_crystals',
    kind: 'decor',
    name: 'Levitation Monoliths',
    description: 'Orbiting prism runes radiating resonant CP energy.',
    requiredLevel: 6,
    accentHex: '#22D3EE',
  },
  {
    id: 'decor_celestial_telescope',
    kind: 'decor',
    name: 'Lotus Observatory',
    description: 'Golden astrolabe rings aligning the stars above your realm.',
    requiredLevel: 7,
    accentHex: '#A78BFA',
  },
  {
    id: 'decor_twin_statues',
    kind: 'decor',
    name: 'Twin Soul Pillars',
    description: 'Harmonic golden obelisks honoring both CP partners.',
    requiredLevel: 8,
    accentHex: '#F59E0B',
  },
  {
    id: 'decor_ring_monument',
    kind: 'decor',
    name: 'Astral Ring Halo',
    description: 'Colossal spinning diamond halo crowning the sky sanctuary.',
    requiredLevel: 9,
    accentHex: '#F43F5E',
  },
  {
    id: 'decor_eternal_palace',
    kind: 'decor',
    name: 'Eternal Crown Spire',
    description: 'Grand floating citadel beacon reserved for Level 10 Soulmates.',
    requiredLevel: 10,
    accentHex: '#FDE047',
  },
];

export const DEFAULT_PLAY_TOGETHER_ACTIVITIES: PlayTogetherActivityConfig[] = [
  {
    id: 'heart_resonance',
    title: 'Heart Resonance Sync',
    description: 'Send a synchronized golden heartbeat pulse across your Soul Island.',
    rewardExp: 90,
    dailyLimit: 1,
    minLevel: 1,
    enabled: true,
  },
  {
    id: 'twin_vow_harmony',
    title: 'Twin Vow Harmony',
    description: 'Renew your couple bond pledge together beneath the sanctuary sky.',
    rewardExp: 110,
    dailyLimit: 1,
    minLevel: 1,
    enabled: true,
  },
  {
    id: 'starlight_lantern_wish',
    title: 'Starlight Lantern Wish',
    description: 'Release a glowing couple wish lantern above your evolving island.',
    rewardExp: 140,
    dailyLimit: 1,
    minLevel: 2,
    enabled: true,
  },
];

export const DEFAULT_CP_SOUL_REALM_CONFIG: CpSoulRealmConfig = {
  dailyCheckinExp: 120,
  giftCoinsPerExp: 20,
  giftExpEnabled: true,
  momentPostExp: 60,
  waterTreeEnabled: true,
  waterTreeMinLevel: 2,
  waterTreeExp: 80,
  waterTreeCooldownHours: 12,
  petFeedEnabled: true,
  petFeedMinLevel: 3,
  petFeedExp: 100,
  petFeedCostCoins: 100,
  petFeedDailyLimit: 3,
  playTogetherActivities: DEFAULT_PLAY_TOGETHER_ACTIVITIES,
  levels: [
    {
      level: 1,
      title: 'Spark of Resonance',
      islandStageName: 'Seedling Isle',
      islandAssetUrl: null,
      requiredExp: 0,
      unlockSummary: 'Celestial Meadow 3D Island · Wooden Bench & Sapling (Water Tree unlocks Lv.2)',
      rewardKey: 'sr_lvl_1',
      rewardTitle: 'Seedling Isle Founder Pack',
      rewardCoins: 100,
      rewardCharm: 100,
      unlockThemeId: 'celestial_meadow',
      unlockPetId: null,
      unlockDecorId: null,
    },
    {
      level: 2,
      title: 'Kindred Bloom',
      islandStageName: 'Growing Isle',
      islandAssetUrl: null,
      requiredExp: 500,
      unlockSummary: 'Water Love Tree Unlocked + Expanded Flower Meadow & Sakura Arch',
      rewardKey: 'sr_lvl_2',
      rewardTitle: 'Growing Isle Blossom Bundle',
      rewardCoins: 200,
      rewardCharm: 250,
      unlockThemeId: null,
      unlockPetId: null,
      unlockDecorId: 'decor_cherry_arch',
    },
    {
      level: 3,
      title: 'Moonlit Vow',
      islandStageName: 'Blossom Garden',
      islandAssetUrl: null,
      requiredExp: 1500,
      unlockSummary: 'First Pet Unlocked (Starlight Fox) + Cherry Blossom Pond + Twilight Theme',
      rewardKey: 'sr_lvl_3',
      rewardTitle: 'Blossom Garden Pet Chest',
      rewardCoins: 350,
      rewardCharm: 450,
      unlockThemeId: 'twilight_bloom',
      unlockPetId: 'pet_starlight_fox',
      unlockDecorId: 'decor_lantern_bridge',
    },
    {
      level: 4,
      title: 'Crystal Harmony',
      islandStageName: 'Dream Garden',
      islandAssetUrl: null,
      requiredExp: 3500,
      unlockSummary: 'Romantic Garden Bridge & Lanterns + Crystal Owl Pet Unlocked',
      rewardKey: 'sr_lvl_4',
      rewardTitle: 'Dream Garden Sanctuary Box',
      rewardCoins: 500,
      rewardCharm: 700,
      unlockThemeId: null,
      unlockPetId: 'pet_crystal_owl',
      unlockDecorId: 'decor_crystal_fountain',
    },
    {
      level: 5,
      title: 'Starlit Sanctuary',
      islandStageName: 'Crystal Island',
      islandAssetUrl: null,
      requiredExp: 7000,
      unlockSummary: 'Crystal Falls Waterfall + Aurora Sanctuary Theme + Starlit Pavilion',
      rewardKey: 'sr_lvl_5',
      rewardTitle: 'Crystal Island Cascade Pack',
      rewardCoins: 800,
      rewardCharm: 1100,
      unlockThemeId: 'aurora_sanctuary',
      unlockPetId: null,
      unlockDecorId: 'decor_pavilion_shrine',
    },
    {
      level: 6,
      title: 'Aurora Ascent',
      islandStageName: 'Starlight Villa',
      islandAssetUrl: null,
      requiredExp: 12000,
      unlockSummary: 'Multi-Floor Romantic Villa + Aurora Stag Pet + Levitation Monoliths',
      rewardKey: 'sr_lvl_6',
      rewardTitle: 'Starlight Villa Estate Key',
      rewardCoins: 1200,
      rewardCharm: 1600,
      unlockThemeId: null,
      unlockPetId: 'pet_aurora_deer',
      unlockDecorId: 'decor_floating_crystals',
    },
    {
      level: 7,
      title: 'Nebula Devotion',
      islandStageName: 'Moonlight Realm',
      islandAssetUrl: null,
      requiredExp: 20000,
      unlockSummary: 'Crescent Moonlight Aura + Rose Nebula Theme + Lotus Observatory',
      rewardKey: 'sr_lvl_7',
      rewardTitle: 'Moonlight Realm Relic',
      rewardCoins: 1800,
      rewardCharm: 2300,
      unlockThemeId: 'rose_nebula',
      unlockPetId: null,
      unlockDecorId: 'decor_celestial_telescope',
    },
    {
      level: 8,
      title: 'Sovereign Hearts',
      islandStageName: 'Royal Paradise',
      islandAssetUrl: null,
      requiredExp: 32000,
      unlockSummary: 'Golden Royal Courtyard + Couple Throne + Solar Phoenix Pet',
      rewardKey: 'sr_lvl_8',
      rewardTitle: 'Royal Paradise Throne Crown',
      rewardCoins: 2500,
      rewardCharm: 3400,
      unlockThemeId: null,
      unlockPetId: 'pet_phoenix_chick',
      unlockDecorId: 'decor_twin_statues',
    },
    {
      level: 9,
      title: 'Astral Crown',
      islandStageName: 'Eternal Kingdom',
      islandAssetUrl: null,
      requiredExp: 50000,
      unlockSummary: 'Multi-Tower Floating Kingdom + Golden Empyrean Theme + Ring Halo',
      rewardKey: 'sr_lvl_9',
      rewardTitle: 'Eternal Kingdom Charter',
      rewardCoins: 4000,
      rewardCharm: 4800,
      unlockThemeId: 'golden_empyrean',
      unlockPetId: null,
      unlockDecorId: 'decor_ring_monument',
    },
    {
      level: 10,
      title: 'Eternal Soul-Realm',
      islandStageName: 'Celestial Palace',
      islandAssetUrl: null,
      requiredExp: 80000,
      unlockSummary: 'Grand Celestial Golden Palace + Eternal Sky Dragon + Luminous Aurora',
      rewardKey: 'sr_lvl_10',
      rewardTitle: 'Celestial Palace Sovereign Crown',
      rewardCoins: 7500,
      rewardCharm: 7500,
      unlockThemeId: null,
      unlockPetId: 'pet_celestial_dragon',
      unlockDecorId: 'decor_eternal_palace',
    },
  ],
  unlockables: DEFAULT_SOUL_REALM_UNLOCKABLES,
};

// ─────────────────────────────────────────────────────────────────────────────
// Config Helpers (cached briefly in memory; invalidated immediately on admin save)
// ─────────────────────────────────────────────────────────────────────────────

let cachedCpFindConfig: { value: CpFindConfig; at: number } | null = null;
let cachedSoulRealmConfig: { value: CpSoulRealmConfig; at: number } | null = null;
const CONFIG_CACHE_TTL_MS = 15_000;

export async function getCpFindConfig(): Promise<CpFindConfig> {
  if (cachedCpFindConfig && Date.now() - cachedCpFindConfig.at < CONFIG_CACHE_TTL_MS) {
    return cachedCpFindConfig.value;
  }
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, CP_FIND_CONFIG_KEY))
    .limit(1);
  const raw = (row?.value ?? {}) as Partial<CpFindConfig>;
  const normalized: CpFindConfig = {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_CP_FIND_CONFIG.enabled,
    minGuardCharm: Math.max(
      0,
      Math.min(10_000_000, Math.floor(Number(raw.minGuardCharm ?? DEFAULT_CP_FIND_CONFIG.minGuardCharm)))
    ),
    proposalExpiryHours: Math.max(
      1,
      Math.min(720, Math.floor(Number(raw.proposalExpiryHours ?? DEFAULT_CP_FIND_CONFIG.proposalExpiryHours)))
    ),
  };
  cachedCpFindConfig = { value: normalized, at: Date.now() };
  return normalized;
}

export async function getCpSoulRealmConfig(): Promise<CpSoulRealmConfig> {
  if (cachedSoulRealmConfig && Date.now() - cachedSoulRealmConfig.at < CONFIG_CACHE_TTL_MS) {
    return cachedSoulRealmConfig.value;
  }
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, CP_SOUL_REALM_CONFIG_KEY))
    .limit(1);
  const raw = (row?.value ?? {}) as Partial<CpSoulRealmConfig>;
  const levels =
    Array.isArray(raw.levels) && raw.levels.length === 10
      ? raw.levels.map((lvl, idx) => ({
          ...DEFAULT_CP_SOUL_REALM_CONFIG.levels[idx],
          ...lvl,
          level: idx + 1,
          requiredExp: Math.max(0, Math.floor(Number(lvl.requiredExp ?? DEFAULT_CP_SOUL_REALM_CONFIG.levels[idx].requiredExp))),
          rewardCoins: Math.max(0, Math.floor(Number(lvl.rewardCoins ?? DEFAULT_CP_SOUL_REALM_CONFIG.levels[idx].rewardCoins))),
          rewardCharm: Math.max(0, Math.floor(Number(lvl.rewardCharm ?? DEFAULT_CP_SOUL_REALM_CONFIG.levels[idx].rewardCharm))),
        }))
      : DEFAULT_CP_SOUL_REALM_CONFIG.levels;
  const unlockables =
    Array.isArray(raw.unlockables) && raw.unlockables.length > 0
      ? raw.unlockables
      : DEFAULT_CP_SOUL_REALM_CONFIG.unlockables;
  const playTogetherActivities =
    Array.isArray(raw.playTogetherActivities) && raw.playTogetherActivities.length > 0
      ? raw.playTogetherActivities.map((act, idx) => ({
          ...DEFAULT_PLAY_TOGETHER_ACTIVITIES[idx % DEFAULT_PLAY_TOGETHER_ACTIVITIES.length],
          ...act,
          id: String(act.id || `activity_${idx + 1}`),
          rewardExp: Math.max(5, Math.floor(Number(act.rewardExp ?? 80))),
          dailyLimit: Math.max(1, Math.min(20, Math.floor(Number(act.dailyLimit ?? 1)))),
          minLevel: Math.max(1, Math.min(10, Math.floor(Number(act.minLevel ?? 1)))),
          enabled: typeof act.enabled === 'boolean' ? act.enabled : true,
        }))
      : DEFAULT_PLAY_TOGETHER_ACTIVITIES;
  const normalized: CpSoulRealmConfig = {
    dailyCheckinExp: Math.max(10, Math.floor(Number(raw.dailyCheckinExp ?? DEFAULT_CP_SOUL_REALM_CONFIG.dailyCheckinExp))),
    giftCoinsPerExp: Math.max(1, Math.floor(Number(raw.giftCoinsPerExp ?? DEFAULT_CP_SOUL_REALM_CONFIG.giftCoinsPerExp))),
    giftExpEnabled: typeof raw.giftExpEnabled === 'boolean' ? raw.giftExpEnabled : DEFAULT_CP_SOUL_REALM_CONFIG.giftExpEnabled,
    momentPostExp: Math.max(5, Math.floor(Number(raw.momentPostExp ?? DEFAULT_CP_SOUL_REALM_CONFIG.momentPostExp))),
    waterTreeEnabled: typeof raw.waterTreeEnabled === 'boolean' ? raw.waterTreeEnabled : DEFAULT_CP_SOUL_REALM_CONFIG.waterTreeEnabled,
    waterTreeMinLevel: Math.max(1, Math.min(10, Math.floor(Number(raw.waterTreeMinLevel ?? DEFAULT_CP_SOUL_REALM_CONFIG.waterTreeMinLevel)))),
    waterTreeExp: Math.max(5, Math.floor(Number(raw.waterTreeExp ?? DEFAULT_CP_SOUL_REALM_CONFIG.waterTreeExp))),
    waterTreeCooldownHours: Math.max(1, Math.min(72, Math.floor(Number(raw.waterTreeCooldownHours ?? DEFAULT_CP_SOUL_REALM_CONFIG.waterTreeCooldownHours)))),
    petFeedEnabled: typeof raw.petFeedEnabled === 'boolean' ? raw.petFeedEnabled : DEFAULT_CP_SOUL_REALM_CONFIG.petFeedEnabled,
    petFeedMinLevel: Math.max(1, Math.min(10, Math.floor(Number(raw.petFeedMinLevel ?? DEFAULT_CP_SOUL_REALM_CONFIG.petFeedMinLevel)))),
    petFeedExp: Math.max(5, Math.floor(Number(raw.petFeedExp ?? DEFAULT_CP_SOUL_REALM_CONFIG.petFeedExp))),
    petFeedCostCoins: Math.max(0, Math.floor(Number(raw.petFeedCostCoins ?? DEFAULT_CP_SOUL_REALM_CONFIG.petFeedCostCoins))),
    petFeedDailyLimit: Math.max(1, Math.min(50, Math.floor(Number(raw.petFeedDailyLimit ?? DEFAULT_CP_SOUL_REALM_CONFIG.petFeedDailyLimit)))),
    playTogetherActivities,
    levels,
    unlockables,
  };
  cachedSoulRealmConfig = { value: normalized, at: Date.now() };
  return normalized;
}

export function computeSoulRealmLevelFromExp(exp: number, config: CpSoulRealmConfig): {
  level: number;
  currentStage: SoulRealmLevelConfig;
  nextStage: SoulRealmLevelConfig | null;
  progressPercent: number;
} {
  const safeExp = Math.max(0, Math.floor(Number(exp || 0)));
  let current = config.levels[0];
  for (const lvl of config.levels) {
    if (safeExp >= lvl.requiredExp) {
      current = lvl;
    } else {
      break;
    }
  }
  const next = config.levels.find((l) => l.level === current.level + 1) ?? null;
  let progressPercent = 100;
  if (next) {
    const span = Math.max(1, next.requiredExp - current.requiredExp);
    progressPercent = Math.max(0, Math.min(100, Math.round(((safeExp - current.requiredExp) / span) * 100)));
  }
  return { level: current.level, currentStage: current, nextStage: next, progressPercent };
}

async function writeCpAudit(
  actorUid: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown>
) {
  await db
    .insert(auditLogs)
    .values({
      actorUid,
      actorRole,
      action,
      targetType,
      targetId,
      details,
    })
    .catch(() => {});
}

function deriveRingRarity(ring: { styleVariant?: string | null; ringNumber?: number | null }): string {
  if (ring.styleVariant && ring.styleVariant.trim()) return ring.styleVariant.trim();
  const num = Number(ring.ringNumber ?? 1);
  if (num >= 16) return 'Mythic';
  if (num >= 11) return 'Legendary';
  if (num >= 6) return 'Epic';
  return 'Royal';
}

async function awardUserCharmTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userUid: string,
  delta: number,
  source: string,
  referenceId: string
) {
  if (!delta || delta <= 0) return;
  const [existing] = await tx
    .select({ total: sql<number>`COALESCE(SUM(${charmRecords.delta}), 0)` })
    .from(charmRecords)
    .where(eq(charmRecords.userUid, userUid));
  const totalAfter = Number(existing?.total ?? 0) + delta;
  await tx.insert(charmRecords).values({
    userUid,
    delta,
    totalAfter,
    source,
    referenceId,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Authoritative Bidirectional Pair Guard Charm Calculation
// Only gifts strictly between User A and User B (no self-gifts, no 3rd parties)
// ─────────────────────────────────────────────────────────────────────────────

export async function computePairGuardCharm(uidA: string, uidB: string): Promise<number> {
  if (!uidA || !uidB || uidA === uidB) return 0;
  const result = await db
    .select({
      totalCharm: sql<number>`COALESCE(SUM(${giftTransactions.charmAwarded}), 0)::bigint`,
    })
    .from(giftTransactions)
    .where(
      and(
        ne(giftTransactions.senderUid, giftTransactions.recipientUid),
        or(
          and(eq(giftTransactions.senderUid, uidA), eq(giftTransactions.recipientUid, uidB)),
          and(eq(giftTransactions.senderUid, uidB), eq(giftTransactions.recipientUid, uidA))
        )
      )
    );
  return Math.max(0, Number(result[0]?.totalCharm ?? 0));
}

export async function computePairGuardCharmMap(
  viewerUid: string,
  friendUids: string[]
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const uniqueFriends = Array.from(new Set(friendUids.filter((u) => u && u !== viewerUid)));
  if (uniqueFriends.length === 0) return map;

  const sentRows = await db
    .select({
      peerUid: giftTransactions.recipientUid,
      total: sql<number>`COALESCE(SUM(${giftTransactions.charmAwarded}), 0)::bigint`,
    })
    .from(giftTransactions)
    .where(
      and(
        eq(giftTransactions.senderUid, viewerUid),
        inArray(giftTransactions.recipientUid, uniqueFriends),
        ne(giftTransactions.senderUid, giftTransactions.recipientUid)
      )
    )
    .groupBy(giftTransactions.recipientUid);

  const recvRows = await db
    .select({
      peerUid: giftTransactions.senderUid,
      total: sql<number>`COALESCE(SUM(${giftTransactions.charmAwarded}), 0)::bigint`,
    })
    .from(giftTransactions)
    .where(
      and(
        eq(giftTransactions.recipientUid, viewerUid),
        inArray(giftTransactions.senderUid, uniqueFriends),
        ne(giftTransactions.senderUid, giftTransactions.recipientUid)
      )
    )
    .groupBy(giftTransactions.senderUid);

  for (const r of sentRows) {
    map.set(r.peerUid, (map.get(r.peerUid) ?? 0) + Math.max(0, Number(r.total ?? 0)));
  }
  for (const r of recvRows) {
    map.set(r.peerUid, (map.get(r.peerUid) ?? 0) + Math.max(0, Number(r.total ?? 0)));
  }
  return map;
}

function deterministicRadarCoords(uid: string, charm: number, minCharm: number, idx: number, total: number) {
  const hash = crypto.createHash('sha256').update(uid).digest();
  const baseStep = total > 0 ? (360 / Math.max(total, 1)) * idx : 0;
  const jitter = ((hash[0] % 34) - 17);
  const angleDeg = (Math.round(baseStep + jitter + (hash[1] % 360) * 0.15) % 360 + 360) % 360;
  // Higher pair guard charm places the friend closer to the resonant heart of the radar (0.28..0.82)
  const excessRatio = Math.min(1, Math.log10(1 + Math.max(0, charm - minCharm) / Math.max(100, minCharm)) / 2.2);
  const radiusRatio = Number((0.80 - excessRatio * 0.46 + ((hash[2] % 9) - 4) * 0.012).toFixed(3));
  return {
    angleDeg,
    radiusRatio: Math.max(0.24, Math.min(0.84, radiusRatio)),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Expire Stale Pending Proposals Safely (with gift refund + DM card update)
// ─────────────────────────────────────────────────────────────────────────────

async function refundReservedProposalGiftTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  proposal: {
    id: string;
    fromUid: string;
    giftId: string | null;
    giftName: string | null;
    giftQuantity: number;
    giftReserved: boolean;
  },
  reason: 'rejected' | 'cancelled' | 'expired' | 'auto_rejected'
) {
  if (!proposal.giftReserved || !proposal.giftId || proposal.giftQuantity <= 0) return;

  const [giftRow] = await tx.select().from(gifts).where(eq(gifts.id, proposal.giftId)).limit(1);
  if (giftRow && giftRow.cost > 0) {
    const refundCoins = giftRow.cost * Math.max(1, proposal.giftQuantity);
    const [senderWallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userUid, proposal.fromUid))
      .for('update');
    if (senderWallet) {
      const nextCoins = Number(senderWallet.coins) + refundCoins;
      await tx
        .update(wallets)
        .set({ coins: nextCoins, updatedAt: new Date() })
        .where(eq(wallets.userUid, proposal.fromUid));
      await tx
        .insert(walletTransactions)
        .values({
          txId: `wtx_${crypto.randomUUID()}`,
          idempotencyKey: `cp_prop_gift_refund:${proposal.id}:${reason}`,
          userUid: proposal.fromUid,
          type: 'refund_reversal',
          amount: refundCoins,
          balanceAfter: nextCoins,
          referenceType: 'cp_proposal',
          referenceId: proposal.id,
          description: `CP Proposal gift refund (${proposal.giftName || proposal.giftId}, ${reason})`,
        })
        .onConflictDoNothing();
    }
  }

  await tx
    .update(cpProposals)
    .set({ giftReserved: false })
    .where(eq(cpProposals.id, proposal.id));
}

async function updateProposalDmCardStatusTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  chatMessageId: number | null | undefined,
  nextStatus: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired',
  respondedAtIso: string
) {
  if (!chatMessageId) return;
  const [msgRow] = await tx.select().from(messages).where(eq(messages.id, chatMessageId)).limit(1);
  if (!msgRow) return;
  let existingMeta: Record<string, unknown> = {};
  if (msgRow.metadata && typeof msgRow.metadata === 'object') {
    existingMeta = { ...(msgRow.metadata as Record<string, unknown>) };
  } else if (typeof msgRow.body === 'string' && msgRow.body.startsWith('{')) {
    try {
      existingMeta = JSON.parse(msgRow.body) as Record<string, unknown>;
    } catch {
      existingMeta = {};
    }
  }
  const updatedMeta = {
    ...existingMeta,
    status: nextStatus,
    respondedAt: respondedAtIso,
  };
  await tx
    .update(messages)
    .set({
      metadata: updatedMeta,
      body: JSON.stringify(updatedMeta),
    })
    .where(eq(messages.id, chatMessageId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. SOUL-RESONANCE RADAR API
// ─────────────────────────────────────────────────────────────────────────────

export async function getSoulResonanceRadar(
  viewerUid: string,
  isUserOnline: (uid: string) => boolean
) {
  const config = await getCpFindConfig();

  // Check if viewer already has an active CP relationship
  const [viewerActiveRel] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(eq(cpRelationships.userAUid, viewerUid), eq(cpRelationships.userBUid, viewerUid))
      )
    )
    .limit(1);

  if (viewerActiveRel) {
    return {
      ok: true,
      enabled: config.enabled,
      minGuardCharm: config.minGuardCharm,
      viewerStatus: 'coupled' as const,
      relationshipId: viewerActiveRel.id,
      candidates: [],
      belowThresholdFriends: [],
      totalFriendsCount: 0,
      eligibleCount: 0,
    };
  }

  // Accepted friends only
  const friendRows = await db
    .select({
      requesterUid: friends.requesterUid,
      addresseeUid: friends.addresseeUid,
    })
    .from(friends)
    .where(
      and(
        eq(friends.status, 'accepted'),
        or(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, viewerUid))
      )
    );

  const friendUidsRaw = Array.from(
    new Set(
      friendRows
        .map((r) => (r.requesterUid === viewerUid ? r.addresseeUid : r.requesterUid))
        .filter((u) => u && u !== viewerUid)
    )
  );

  if (friendUidsRaw.length === 0) {
    return {
      ok: true,
      enabled: config.enabled,
      minGuardCharm: config.minGuardCharm,
      viewerStatus: 'single' as const,
      candidates: [],
      belowThresholdFriends: [],
      totalFriendsCount: 0,
      eligibleCount: 0,
    };
  }

  // Filter out blocked relationships (stored in friends table with status = 'blocked')
  const blockRows = await db
    .select({ requesterUid: friends.requesterUid, addresseeUid: friends.addresseeUid })
    .from(friends)
    .where(
      and(
        eq(friends.status, 'blocked'),
        or(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, viewerUid))
      )
    );
  const blockedSet = new Set<string>();
  for (const b of blockRows) {
    blockedSet.add(b.requesterUid === viewerUid ? b.addresseeUid : b.requesterUid);
  }

  const unblockedFriends = friendUidsRaw.filter((u) => !blockedSet.has(u));
  if (unblockedFriends.length === 0) {
    return {
      ok: true,
      enabled: config.enabled,
      minGuardCharm: config.minGuardCharm,
      viewerStatus: 'single' as const,
      candidates: [],
      belowThresholdFriends: [],
      totalFriendsCount: 0,
      eligibleCount: 0,
    };
  }

  // Find which friends already have an active CP relationship
  const activePartnerRows = await db
    .select({ userAUid: cpRelationships.userAUid, userBUid: cpRelationships.userBUid })
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(inArray(cpRelationships.userAUid, unblockedFriends), inArray(cpRelationships.userBUid, unblockedFriends))
      )
    );
  const coupledFriendSet = new Set<string>();
  for (const r of activePartnerRows) {
    coupledFriendSet.add(r.userAUid);
    coupledFriendSet.add(r.userBUid);
  }

  const singleFriends = unblockedFriends.filter((u) => !coupledFriendSet.has(u));

  // Pending CP proposals involving viewer or single friends
  const now = new Date();
  const pendingRows = singleFriends.length > 0
    ? await db
        .select()
        .from(cpProposals)
        .where(
          and(
            eq(cpProposals.status, 'pending'),
            or(
              eq(cpProposals.fromUid, viewerUid),
              eq(cpProposals.toUid, viewerUid),
              inArray(cpProposals.fromUid, singleFriends),
              inArray(cpProposals.toUid, singleFriends)
            )
          )
        )
    : [];

  // Map active (non-expired) pending proposals between viewer & friend, plus incompatible proposals
  const pendingWithViewerByFriend = new Map<string, { proposalId: string; direction: 'outgoing' | 'incoming'; ringName: string }>();
  const friendHasOtherPendingSet = new Set<string>();
  for (const p of pendingRows) {
    if (p.expiresAt && p.expiresAt.getTime() <= now.getTime()) continue;
    if (p.fromUid === viewerUid && singleFriends.includes(p.toUid)) {
      pendingWithViewerByFriend.set(p.toUid, { proposalId: p.id, direction: 'outgoing', ringName: p.ringName });
    } else if (p.toUid === viewerUid && singleFriends.includes(p.fromUid)) {
      pendingWithViewerByFriend.set(p.fromUid, { proposalId: p.id, direction: 'incoming', ringName: p.ringName });
    } else {
      // Pending proposal with someone else — incompatible
      if (singleFriends.includes(p.fromUid)) friendHasOtherPendingSet.add(p.fromUid);
      if (singleFriends.includes(p.toUid)) friendHasOtherPendingSet.add(p.toUid);
    }
  }

  // Batch fetch profiles, users, VIP levels, and exact bidirectional Guard Charm
  const [charmMap, userRows, profileRows, vipRows] = await Promise.all([
    computePairGuardCharmMap(viewerUid, singleFriends),
    singleFriends.length > 0
      ? db
          .select({
            uid: users.uid,
            publicId: users.publicId,
            accountStatus: users.accountStatus,
            lastSeenAt: users.lastSeenAt,
          })
          .from(users)
          .where(inArray(users.uid, singleFriends))
      : Promise.resolve([]),
    singleFriends.length > 0
      ? db
          .select({
            userUid: profiles.userUid,
            displayName: profiles.displayName,
            handle: profiles.handle,
            photoUrl: profiles.photoUrl,
            equippedFrameId: profiles.equippedFrameId,
            userLevel: profiles.userLevel,
            gender: profiles.gender,
            country: profiles.country,
            bio: profiles.bio,
          })
          .from(profiles)
          .where(inArray(profiles.userUid, singleFriends))
      : Promise.resolve([]),
    singleFriends.length > 0
      ? db
          .select({
            userUid: vipMemberships.userUid,
            vipLevel: vipMemberships.vipLevel,
            vipStatus: vipMemberships.vipStatus,
          })
          .from(vipMemberships)
          .where(inArray(vipMemberships.userUid, singleFriends))
      : Promise.resolve([]),
  ]);

  const userByUid = new Map(userRows.map((u) => [u.uid, u]));
  const profileByUid = new Map(profileRows.map((p) => [p.userUid, p]));
  const vipByUid = new Map(vipRows.map((v) => [v.userUid, v]));

  type RadarFriendRaw = {
    uid: string;
    publicId: string;
    name: string;
    handle: string;
    photoUrl: string | null;
    equippedFrameId: string | null;
    level: number;
    vipLevel: number;
    gender: string;
    country: string;
    bio: string;
    online: boolean;
    pairGuardCharm: number;
    pendingProposal: { proposalId: string; direction: 'outgoing' | 'incoming'; ringName: string } | null;
  };

  const eligibleRaw: RadarFriendRaw[] = [];
  const belowThresholdRaw: RadarFriendRaw[] = [];

  for (const fUid of singleFriends) {
    if (friendHasOtherPendingSet.has(fUid)) continue;
    const u = userByUid.get(fUid);
    const p = profileByUid.get(fUid);
    if (!u || !p) continue;
    if (u.accountStatus === 'banned' || u.accountStatus === 'suspended') continue;

    const vipRec = vipByUid.get(fUid);
    const activeVipLevel = vipRec && vipRec.vipStatus === 'active' ? Number(vipRec.vipLevel ?? 0) : 0;
    const pairGuardCharm = charmMap.get(fUid) ?? 0;
    const entry: RadarFriendRaw = {
      uid: u.publicId, // Always expose publicId to client
      publicId: u.publicId,
      name: p.displayName,
      handle: p.handle,
      photoUrl: p.photoUrl ?? null,
      equippedFrameId: p.equippedFrameId ?? null,
      level: p.userLevel ?? 1,
      vipLevel: activeVipLevel,
      gender: p.gender ?? 'Male',
      country: p.country ?? 'India',
      bio: p.bio ?? '',
      online: isUserOnline(fUid),
      pairGuardCharm,
      pendingProposal: pendingWithViewerByFriend.get(fUid) ?? null,
    };

    if (pairGuardCharm >= config.minGuardCharm) {
      eligibleRaw.push(entry);
    } else {
      belowThresholdRaw.push(entry);
    }
  }

  // Sort eligible by online first, then highest pairGuardCharm
  eligibleRaw.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    return b.pairGuardCharm - a.pairGuardCharm;
  });

  belowThresholdRaw.sort((a, b) => b.pairGuardCharm - a.pairGuardCharm);

  const candidates = eligibleRaw.map((item, idx) => {
    const coords = deterministicRadarCoords(item.publicId, item.pairGuardCharm, config.minGuardCharm, idx, eligibleRaw.length);
    return {
      ...item,
      angleDeg: coords.angleDeg,
      radiusRatio: coords.radiusRatio,
    };
  });

  return {
    ok: true,
    enabled: config.enabled,
    minGuardCharm: config.minGuardCharm,
    viewerStatus: 'single' as const,
    candidates,
    belowThresholdFriends: belowThresholdRaw.slice(0, 12).map((f) => ({
      publicId: f.publicId,
      name: f.name,
      photoUrl: f.photoUrl,
      online: f.online,
      pairGuardCharm: f.pairGuardCharm,
      remainingCharm: Math.max(0, config.minGuardCharm - f.pairGuardCharm),
    })),
    totalFriendsCount: unblockedFriends.length,
    eligibleCount: candidates.length,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. CP FRIEND PROFILE PREVIEW (with live Ring Shop + Owned Rings + Gifts)
// ─────────────────────────────────────────────────────────────────────────────

export async function getCpFriendPreview(
  viewerUid: string,
  targetIdentifier: string,
  isUserOnline: (uid: string) => boolean
) {
  const config = await getCpFindConfig();
  const targetUser = await resolveUserByUidOrPublicId(targetIdentifier);
  if (!targetUser) {
    return { ok: false as const, status: 404, error: 'Friend profile not found.' };
  }
  if (targetUser.uid === viewerUid) {
    return { ok: false as const, status: 400, error: 'You cannot select yourself as a CP partner.' };
  }

  const [
    targetProfileRows,
    targetVipRows,
    friendshipRows,
    blockRows,
    activeRels,
    pairGuardCharm,
    ringCatalogRows,
    viewerRingInvRows,
    viewerWalletRows,
    giftCatalogRows,
    existingPendingRows,
  ] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userUid, targetUser.uid)).limit(1),
    db
      .select({ vipLevel: vipMemberships.vipLevel, vipStatus: vipMemberships.vipStatus })
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, targetUser.uid))
      .limit(1),
    db
      .select()
      .from(friends)
      .where(
        and(
          eq(friends.status, 'accepted'),
          or(
            and(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, targetUser.uid)),
            and(eq(friends.requesterUid, targetUser.uid), eq(friends.addresseeUid, viewerUid))
          )
        )
      )
      .limit(1),
    db
      .select()
      .from(friends)
      .where(
        and(
          eq(friends.status, 'blocked'),
          or(
            and(eq(friends.requesterUid, viewerUid), eq(friends.addresseeUid, targetUser.uid)),
            and(eq(friends.requesterUid, targetUser.uid), eq(friends.addresseeUid, viewerUid))
          )
        )
      )
      .limit(1),
    db
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(
            eq(cpRelationships.userAUid, viewerUid),
            eq(cpRelationships.userBUid, viewerUid),
            eq(cpRelationships.userAUid, targetUser.uid),
            eq(cpRelationships.userBUid, targetUser.uid)
          )
        )
      ),
    computePairGuardCharm(viewerUid, targetUser.uid),
    db
      .select()
      .from(shopItems)
      .where(and(eq(shopItems.category, 'ring'), eq(shopItems.active, true))),
    db
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, viewerUid), eq(userInventory.category, 'ring'))),
    db.select({ coins: wallets.coins }).from(wallets).where(eq(wallets.userUid, viewerUid)).limit(1),
    db.select().from(gifts).where(eq(gifts.active, true)),
    db
      .select()
      .from(cpProposals)
      .where(
        and(
          eq(cpProposals.status, 'pending'),
          or(
            and(eq(cpProposals.fromUid, viewerUid), eq(cpProposals.toUid, targetUser.uid)),
            and(eq(cpProposals.fromUid, targetUser.uid), eq(cpProposals.toUid, viewerUid))
          )
        )
      )
      .limit(1),
  ]);

  const targetProfile = targetProfileRows[0];
  if (!targetProfile) {
    return { ok: false as const, status: 404, error: 'Friend profile not found.' };
  }

  const isFriend = friendshipRows.length > 0;
  const isBlocked = blockRows.length > 0;
  const viewerHasCp = activeRels.some((r) => r.userAUid === viewerUid || r.userBUid === viewerUid);
  const targetHasCp = activeRels.some((r) => r.userAUid === targetUser.uid || r.userBUid === targetUser.uid);

  const ringInvById = new Map(viewerRingInvRows.map((inv) => [inv.itemId, inv]));
  const sortedRings = [...ringCatalogRows].sort((a, b) => (a.ringNumber ?? 0) - (b.ringNumber ?? 0) || a.priceCoins - b.priceCoins);

  const ringPackages = sortedRings.map((ring) => {
    const inv = ringInvById.get(ring.id);
    const owned = Boolean(inv);
    const cpUsesRemaining = inv ? Number(inv.cpUsesRemaining ?? 0) : 0;
    const cpConsumedCount = inv ? Number(inv.cpConsumedCount ?? 0) : 0;
    const usableForProposal = owned && cpUsesRemaining > 0 && cpConsumedCount === 0;
    return {
      id: ring.id,
      name: ring.name,
      description: ring.description,
      priceCoins: Number(ring.priceCoins),
      ringNumber: ring.ringNumber ?? 1,
      imageUrl: ring.imageUrl ?? null,
      rarity: deriveRingRarity(ring),
      owned,
      usableForProposal,
      cpUsesRemaining,
    };
  });

  const usableOwnedRings = ringPackages.filter((r) => r.usableForProposal);

  const selectableGifts = [...giftCatalogRows]
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 36)
    .map((g) => ({
      id: g.id,
      name: g.name,
      cost: g.cost,
      charmValue: g.charmValue,
      rarity: g.rarity,
      artworkUrl: g.artworkUrl ?? null,
      primaryColor: g.primaryColor,
      secondaryColor: g.secondaryColor,
    }));

  const eligible =
    config.enabled &&
    isFriend &&
    !isBlocked &&
    !viewerHasCp &&
    !targetHasCp &&
    pairGuardCharm >= config.minGuardCharm;

  let ineligibleReason: string | null = null;
  if (!config.enabled) ineligibleReason = 'CP Find is temporarily paused by administration.';
  else if (isBlocked) ineligibleReason = 'Unable to propose because a block is active.';
  else if (!isFriend) ineligibleReason = 'You must be accepted friends first.';
  else if (viewerHasCp) ineligibleReason = 'You already have an active CP partner.';
  else if (targetHasCp) ineligibleReason = `${targetProfile.displayName} is already in an active CP relationship.`;
  else if (pairGuardCharm < config.minGuardCharm) {
    ineligibleReason = `Requires at least ${config.minGuardCharm.toLocaleString()} mutual Guard Charm (current: ${pairGuardCharm.toLocaleString()}).`;
  }

  return {
    ok: true as const,
    config,
    friend: {
      publicId: targetUser.publicId,
      name: targetProfile.displayName,
      handle: targetProfile.handle,
      photoUrl: targetProfile.photoUrl ?? null,
      coverUrl: targetProfile.coverUrl ?? null,
      equippedFrameId: targetProfile.equippedFrameId ?? null,
      bio: targetProfile.bio ?? '',
      level: targetProfile.userLevel ?? 1,
      vipLevel:
        targetVipRows[0] && targetVipRows[0].vipStatus === 'active'
          ? Number(targetVipRows[0].vipLevel ?? 0)
          : 0,
      gender: targetProfile.gender ?? 'Male',
      age: targetProfile.age ?? 21,
      country: targetProfile.country ?? 'India',
      online: isUserOnline(targetUser.uid),
      isFriend,
      hasActiveCp: targetHasCp,
    },
    pairGuardCharm,
    minGuardCharm: config.minGuardCharm,
    eligible,
    ineligibleReason,
    hasUsableRing: usableOwnedRings.length > 0,
    usableOwnedRings,
    ringPackages,
    selectableGifts,
    viewerCoins: Number(viewerWalletRows[0]?.coins ?? 0),
    existingPendingProposal: existingPendingRows[0]
      ? {
          id: existingPendingRows[0].id,
          direction: existingPendingRows[0].fromUid === viewerUid ? ('outgoing' as const) : ('incoming' as const),
          ringName: existingPendingRows[0].ringName,
          ringNumber: existingPendingRows[0].ringNumber,
          note: existingPendingRows[0].note ?? '',
          createdAt: existingPendingRows[0].createdAt.toISOString(),
        }
      : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CREATE CP PROPOSAL + INTERACTIVE 1-TO-1 CHAT PROPOSAL CARD (ATOMIC)
// ─────────────────────────────────────────────────────────────────────────────

export interface CreateCpProposalInput {
  fromUid: string;
  targetIdentifier: string;
  ringItemId?: string;
  ringNumber?: number;
  note?: string;
  giftId?: string | null;
  idempotencyKey?: string;
}

export async function createCpProposalWithChatAtomic(input: CreateCpProposalInput) {
  const config = await getCpFindConfig();
  if (!config.enabled) {
    throw new Error('CP Find is currently disabled by administrators.');
  }

  const targetUser = await resolveUserByUidOrPublicId(input.targetIdentifier);
  if (!targetUser) {
    throw new Error('Target friend could not be found.');
  }
  const fromUid = input.fromUid;
  const toUid = targetUser.uid;
  if (fromUid === toUid) {
    throw new Error('You cannot send a CP proposal to yourself.');
  }

  const cleanNote = String(input.note ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 240);

  const cleanGiftId = input.giftId ? String(input.giftId).trim() : null;
  const idempotencyKey =
    input.idempotencyKey && input.idempotencyKey.trim().length > 4
      ? input.idempotencyKey.trim().slice(0, 120)
      : `cp_prop:${fromUid}:${toUid}:${crypto.randomUUID()}`;

  // Compute bidirectional pair guard charm outside/before lock, then re-verify
  const pairGuardCharm = await computePairGuardCharm(fromUid, toUid);

  return db.transaction(async (tx) => {
    // 0. Idempotency check
    const [existingByIdem] = await tx
      .select()
      .from(cpProposals)
      .where(eq(cpProposals.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existingByIdem) {
      const uidMap = await mapUidsToPublicIds([fromUid, toUid]);
      return {
        idempotentReplay: true,
        proposal: existingByIdem,
        dmMessage: null,
        fromPublicId: uidMap[fromUid] || fromUid,
        toPublicId: uidMap[toUid] || toUid,
        fromUid,
        toUid,
        fromName: '',
        toName: '',
      };
    }

    // 1. Deterministic lock on both users to prevent race conditions
    const lockUids = [fromUid, toUid].sort();
    await tx.execute(
      sql`SELECT uid FROM users WHERE uid IN (${lockUids[0]}, ${lockUids[1]}) ORDER BY uid FOR UPDATE`
    );

    // 2. Verify accepted friendship & no blocks
    const [friendship] = await tx
      .select()
      .from(friends)
      .where(
        and(
          eq(friends.status, 'accepted'),
          or(
            and(eq(friends.requesterUid, fromUid), eq(friends.addresseeUid, toUid)),
            and(eq(friends.requesterUid, toUid), eq(friends.addresseeUid, fromUid))
          )
        )
      )
      .limit(1);
    if (!friendship) {
      throw new Error('You must be accepted friends to send a CP proposal.');
    }

    const [block] = await tx
      .select()
      .from(friends)
      .where(
        and(
          eq(friends.status, 'blocked'),
          or(
            and(eq(friends.requesterUid, fromUid), eq(friends.addresseeUid, toUid)),
            and(eq(friends.requesterUid, toUid), eq(friends.addresseeUid, fromUid))
          )
        )
      )
      .limit(1);
    if (block) {
      throw new Error('Cannot send a CP proposal while a block is active.');
    }

    // 3. Enforce minimum Guard Charm threshold
    if (pairGuardCharm < config.minGuardCharm) {
      throw new Error(
        `Mutual Guard Charm must be at least ${config.minGuardCharm.toLocaleString()} (current: ${pairGuardCharm.toLocaleString()}).`
      );
    }

    // 4. Verify BOTH users are Single (no active CP)
    const activeRels = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(
            eq(cpRelationships.userAUid, fromUid),
            eq(cpRelationships.userBUid, fromUid),
            eq(cpRelationships.userAUid, toUid),
            eq(cpRelationships.userBUid, toUid)
          )
        )
      );
    if (activeRels.some((r) => r.userAUid === fromUid || r.userBUid === fromUid)) {
      throw new Error('You already have an active CP partner.');
    }
    if (activeRels.length > 0) {
      throw new Error('This friend is already in an active CP relationship.');
    }

    // 5. Prevent duplicate pending proposals between the same pair
    const existingPending = await tx
      .select()
      .from(cpProposals)
      .where(
        and(
          eq(cpProposals.status, 'pending'),
          or(
            and(eq(cpProposals.fromUid, fromUid), eq(cpProposals.toUid, toUid)),
            and(eq(cpProposals.fromUid, toUid), eq(cpProposals.toUid, fromUid))
          )
        )
      );
    const now = new Date();
    const stillActivePending = existingPending.find((p) => !p.expiresAt || p.expiresAt.getTime() > now.getTime());
    if (stillActivePending) {
      throw new Error('A pending CP proposal already exists between you two.');
    }

    // 6. Verify sender owns selected ring & it has an unused CP charge
    let ringShopRow: typeof shopItems.$inferSelect | undefined;
    if (input.ringItemId) {
      const [found] = await tx
        .select()
        .from(shopItems)
        .where(and(eq(shopItems.id, input.ringItemId), eq(shopItems.category, 'ring')))
        .limit(1);
      ringShopRow = found;
    } else if (Number.isFinite(Number(input.ringNumber))) {
      const [found] = await tx
        .select()
        .from(shopItems)
        .where(and(eq(shopItems.ringNumber, Number(input.ringNumber)), eq(shopItems.category, 'ring')))
        .limit(1);
      ringShopRow = found;
    }

    if (!ringShopRow) {
      throw new Error('Please select a valid Ring from the Ring Shop.');
    }

    const [ownedRing] = await tx
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, fromUid), eq(userInventory.itemId, ringShopRow.id)))
      .for('update');
    if (!ownedRing) {
      throw new Error(`You need to buy ${ringShopRow.name} from the Ring Shop before proposing.`);
    }
    if (Number(ownedRing.cpUsesRemaining ?? 0) <= 0 || Number(ownedRing.cpConsumedCount ?? 0) > 0) {
      throw new Error(`${ringShopRow.name} has already been used for a CP bond. Purchase another ring to propose.`);
    }

    // 7. Optional Game Gift reservation (atomic coin escrow -> delivered on Accept, refunded on Reject/Cancel/Expiry)
    let giftMeta: {
      id: string;
      name: string;
      imageUrl: string | null;
      cost: number;
      charmValue: number;
    } | null = null;
    const proposalId = `cpp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    if (cleanGiftId) {
      const [giftRow] = await tx
        .select()
        .from(gifts)
        .where(and(eq(gifts.id, cleanGiftId), eq(gifts.active, true)))
        .limit(1);
      if (!giftRow) {
        throw new Error('Selected gift is no longer available.');
      }
      if (giftRow.cost > 0) {
        const [senderWallet] = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.userUid, fromUid))
          .for('update');
        if (!senderWallet || senderWallet.isFrozen) {
          throw new Error('Wallet is unavailable or frozen.');
        }
        if (Number(senderWallet.coins) < giftRow.cost) {
          throw new Error(
            `Not enough coins for the attached gift (${giftRow.name} costs ${giftRow.cost.toLocaleString()} coins).`
          );
        }
        const nextCoins = Number(senderWallet.coins) - giftRow.cost;
        await tx
          .update(wallets)
          .set({ coins: nextCoins, updatedAt: now })
          .where(eq(wallets.userUid, fromUid));
        await tx.insert(walletTransactions).values({
          txId: `wtx_${crypto.randomUUID()}`,
          idempotencyKey: `cp_prop_gift_reserve:${proposalId}`,
          userUid: fromUid,
          type: 'gift_spend',
          amount: -giftRow.cost,
          balanceAfter: nextCoins,
          referenceType: 'cp_proposal',
          referenceId: proposalId,
          description: `Reserved CP proposal gift (${giftRow.name})`,
        });
      }
      giftMeta = {
        id: giftRow.id,
        name: giftRow.name,
        imageUrl: giftRow.artworkUrl ?? null,
        cost: giftRow.cost,
        charmValue: giftRow.charmValue,
      };
    }

    // 8. Fetch both profiles & public IDs for DM Card & Notifications
    const [fromProfRows, toProfRows, uidMap] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.userUid, fromUid)).limit(1),
      db.select().from(profiles).where(eq(profiles.userUid, toUid)).limit(1),
      mapUidsToPublicIds([fromUid, toUid]),
    ]);
    const fromName = fromProfRows[0]?.displayName || 'Player';
    const fromPhotoUrl = fromProfRows[0]?.photoUrl ?? null;
    const toName = toProfRows[0]?.displayName || 'Player';
    const toPhotoUrl = toProfRows[0]?.photoUrl ?? null;
    const fromPublicId = uidMap[fromUid] || fromUid;
    const toPublicId = uidMap[toUid] || toUid;

    const expiresAt = new Date(now.getTime() + config.proposalExpiryHours * 60 * 60 * 1000);

    // 9. Insert interactive 1-to-1 Chat Proposal Message Card in DM thread
    const threadId = makeDmThreadId(fromUid, toUid);
    const cardPayload = {
      proposalId,
      status: 'pending' as const,
      fromUid: fromPublicId,
      fromName,
      fromPhotoUrl,
      toUid: toPublicId,
      toName,
      toPhotoUrl,
      ringItemId: ringShopRow.id,
      ringNumber: ringShopRow.ringNumber ?? 1,
      ringName: ringShopRow.name,
      ringImageUrl: ringShopRow.imageUrl ?? null,
      note: cleanNote,
      giftId: giftMeta?.id ?? null,
      giftName: giftMeta?.name ?? null,
      giftImageUrl: giftMeta?.imageUrl ?? null,
      giftCost: giftMeta?.cost ?? 0,
      pairGuardCharm,
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    const [insertedDm] = await tx
      .insert(messages)
      .values({
        scope: 'dm',
        threadId,
        senderUid: fromUid,
        recipientUid: toUid,
        body: JSON.stringify(cardPayload),
        imageUrl: ringShopRow.imageUrl ?? null,
        kind: 'cp_proposal',
        metadata: cardPayload,
        createdAt: now,
      })
      .returning();

    // 10. Insert CP Proposal record linked to chatMessageId
    const [insertedProposal] = await tx
      .insert(cpProposals)
      .values({
        id: proposalId,
        fromUid,
        toUid,
        ringNumber: ringShopRow.ringNumber ?? 1,
        ringName: ringShopRow.name,
        ringItemId: ringShopRow.id,
        note: cleanNote || null,
        giftId: giftMeta?.id ?? null,
        giftName: giftMeta?.name ?? null,
        giftImageUrl: giftMeta?.imageUrl ?? null,
        giftQuantity: giftMeta ? 1 : 0,
        giftReserved: Boolean(giftMeta),
        pairGuardCharm,
        chatMessageId: insertedDm.id,
        expiresAt,
        idempotencyKey,
        status: 'pending',
        createdAt: now,
      })
      .returning();

    // 11. Notification & CP History event
    await tx.insert(notifications).values({
      userUid: toUid,
      type: 'cp_proposal',
      title: '💍 New CP Proposal!',
      body: `${fromName} proposed to you with ${ringShopRow.name}${giftMeta ? ` & ${giftMeta.name}` : ''}! Open your chat to respond.`,
      metadata: {
        proposalId,
        fromUid: fromPublicId,
        fromName,
        ringItemId: ringShopRow.id,
        ringNumber: ringShopRow.ringNumber ?? 1,
        ringName: ringShopRow.name,
      },
    });

    await tx.insert(cpHistoryEvents).values({
      relationshipId: null,
      actorUid: fromUid,
      partnerUid: toUid,
      eventType: 'proposal_sent',
      title: `Sent CP Proposal (${ringShopRow.name})`,
      detail: `${fromName} sent a CP proposal to ${toName} with ${ringShopRow.name}.`,
      metadata: {
        proposalId,
        ringNumber: ringShopRow.ringNumber ?? 1,
        ringName: ringShopRow.name,
        pairGuardCharm,
        giftId: giftMeta?.id ?? null,
      },
    });

    return {
      idempotentReplay: false,
      proposal: insertedProposal,
      dmMessage: {
        id: String(insertedDm.id),
        threadId,
        senderUid: fromPublicId,
        recipientUid: toPublicId,
        senderName: fromName,
        body: `💍 CP Proposal: ${ringShopRow.name}`,
        kind: 'cp_proposal' as const,
        cpProposalMeta: cardPayload,
        createdAt: now.toISOString(),
      },
      fromPublicId,
      toPublicId,
      fromUid,
      toUid,
      fromName,
      toName,
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. RESPOND TO CP PROPOSAL (ACCEPT / REJECT) — ATOMIC & CONCURRENCY-SAFE
// ─────────────────────────────────────────────────────────────────────────────

export async function respondCpProposalWithChatAtomic(
  proposalId: string,
  responderUid: string,
  action: 'accept' | 'reject'
) {
  const srConfig = await getCpSoulRealmConfig();

  return db.transaction(async (tx) => {
    // 1. Lock the proposal row
    const [proposal] = await tx
      .select()
      .from(cpProposals)
      .where(eq(cpProposals.id, proposalId))
      .for('update');
    if (!proposal) {
      throw new Error('CP proposal not found.');
    }

    // 2. Deterministic user row locks on BOTH partners
    const lockUids = [proposal.fromUid, proposal.toUid].sort();
    await tx.execute(
      sql`SELECT uid FROM users WHERE uid IN (${lockUids[0]}, ${lockUids[1]}) ORDER BY uid FOR UPDATE`
    );

    if (proposal.toUid !== responderUid) {
      throw new Error('Only the proposal receiver can accept or reject this proposal.');
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (proposal.status !== 'pending') {
      throw new Error(`This CP proposal has already been ${proposal.status}.`);
    }

    // Check expiry
    if (proposal.expiresAt && proposal.expiresAt.getTime() <= now.getTime()) {
      await tx
        .update(cpProposals)
        .set({ status: 'expired', respondedAt: now })
        .where(eq(cpProposals.id, proposal.id));
      await refundReservedProposalGiftTx(tx, proposal, 'expired');
      await updateProposalDmCardStatusTx(tx, proposal.chatMessageId, 'expired', nowIso);
      throw new Error('This CP proposal has expired.');
    }

    const [fromProfRows, toProfRows, uidMap] = await Promise.all([
      tx.select().from(profiles).where(eq(profiles.userUid, proposal.fromUid)).limit(1),
      tx.select().from(profiles).where(eq(profiles.userUid, proposal.toUid)).limit(1),
      mapUidsToPublicIds([proposal.fromUid, proposal.toUid]),
    ]);
    const fromName = fromProfRows[0]?.displayName || 'Player';
    const toName = toProfRows[0]?.displayName || 'Player';
    const fromPublicId = uidMap[proposal.fromUid] || proposal.fromUid;
    const toPublicId = uidMap[proposal.toUid] || proposal.toUid;
    const threadId = makeDmThreadId(proposal.fromUid, proposal.toUid);

    // ─── REJECT FLOW ──────────────────────────────────────────────────────────
    if (action === 'reject') {
      await tx
        .update(cpProposals)
        .set({ status: 'rejected', respondedAt: now })
        .where(eq(cpProposals.id, proposal.id));

      // Refund reserved gift (if any) back to sender
      await refundReservedProposalGiftTx(tx, proposal, 'rejected');

      // Update original DM proposal card status
      await updateProposalDmCardStatusTx(tx, proposal.chatMessageId, 'rejected', nowIso);

      // Insert required system chat message
      const sysText = `Your CP proposal was rejected by ${toName}.`;
      const [sysDm] = await tx
        .insert(messages)
        .values({
          scope: 'dm',
          threadId,
          senderUid: responderUid,
          recipientUid: proposal.fromUid,
          body: sysText,
          kind: 'cp_system',
          metadata: {
            event: 'cp_proposal_rejected',
            proposalId: proposal.id,
            rejectedByPublicId: toPublicId,
            rejectedByName: toName,
          },
          createdAt: now,
        })
        .returning();

      await tx.insert(notifications).values({
        userUid: proposal.fromUid,
        type: 'cp_rejected',
        title: 'CP Proposal Declined',
        body: sysText,
        metadata: { proposalId: proposal.id, toUid: toPublicId },
      });

      await tx.insert(cpHistoryEvents).values({
        relationshipId: null,
        actorUid: responderUid,
        partnerUid: proposal.fromUid,
        eventType: 'proposal_rejected',
        title: `CP Proposal Declined (${proposal.ringName})`,
        detail: `${toName} declined ${fromName}'s CP proposal.`,
        metadata: {
          proposalId: proposal.id,
          ringNumber: proposal.ringNumber,
          ringName: proposal.ringName,
        },
      });

      return {
        action: 'rejected' as const,
        proposalId: proposal.id,
        fromUid: proposal.fromUid,
        toUid: proposal.toUid,
        fromPublicId,
        toPublicId,
        fromName,
        toName,
        relationship: null,
        systemMessage: {
          id: String(sysDm.id),
          threadId,
          senderUid: toPublicId,
          recipientUid: fromPublicId,
          senderName: toName,
          body: sysText,
          kind: 'cp_system' as const,
          createdAt: nowIso,
        },
        affectedOtherUsers: [] as string[],
      };
    }

    // ─── ACCEPT FLOW ──────────────────────────────────────────────────────────
    // Verify neither user already has an active CP relationship (strict race guard)
    const activeConflicts = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(
            eq(cpRelationships.userAUid, proposal.fromUid),
            eq(cpRelationships.userBUid, proposal.fromUid),
            eq(cpRelationships.userAUid, proposal.toUid),
            eq(cpRelationships.userBUid, proposal.toUid)
          )
        )
      );
    if (activeConflicts.length > 0) {
      // Auto-reject this proposal and refund gift since one partner is already coupled
      await tx
        .update(cpProposals)
        .set({ status: 'rejected', respondedAt: now })
        .where(eq(cpProposals.id, proposal.id));
      await refundReservedProposalGiftTx(tx, proposal, 'auto_rejected');
      await updateProposalDmCardStatusTx(tx, proposal.chatMessageId, 'rejected', nowIso);
      throw new Error('One of the users is already in an active CP relationship.');
    }

    // Resolve and lock sender's ring inventory item
    const ringItemId = proposal.ringItemId || `ring-${proposal.ringNumber}`;
    const [senderRingInv] = await tx
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, proposal.fromUid), eq(userInventory.itemId, ringItemId)))
      .for('update');
    if (!senderRingInv || Number(senderRingInv.cpUsesRemaining ?? 0) <= 0 || Number(senderRingInv.cpConsumedCount ?? 0) > 0) {
      throw new Error('The proposal ring is no longer available for activation.');
    }

    const relationshipId = `cpr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const livePairCharm = Math.max(
      proposal.pairGuardCharm || 0,
      await computePairGuardCharm(proposal.fromUid, proposal.toUid)
    );

    // Consume sender's ring CP charge
    await tx
      .update(userInventory)
      .set({
        cpUsesRemaining: 0,
        cpConsumedCount: Number(senderRingInv.cpConsumedCount ?? 0) + 1,
        lastCpRelationshipId: relationshipId,
        lastCpPartnerUid: proposal.toUid,
        lastCpUsedAt: now,
      })
      .where(eq(userInventory.id, senderRingInv.id));

    // Ensure receiver also holds the couple ring visually (with 0 CP proposal uses remaining)
    const [receiverRingInv] = await tx
      .select()
      .from(userInventory)
      .where(and(eq(userInventory.userUid, proposal.toUid), eq(userInventory.itemId, ringItemId)))
      .limit(1);
    if (!receiverRingInv) {
      await tx.insert(userInventory).values({
        userUid: proposal.toUid,
        itemId: ringItemId,
        category: 'ring',
        quantity: 1,
        cpUsesRemaining: 0,
        cpConsumedCount: 1,
        lastCpRelationshipId: relationshipId,
        lastCpPartnerUid: proposal.fromUid,
        lastCpUsedAt: now,
      });
    }

    // Mark proposal accepted
    await tx
      .update(cpProposals)
      .set({ status: 'accepted', respondedAt: now })
      .where(eq(cpProposals.id, proposal.id));

    // Transfer reserved gift (if any) to receiver & compute initial bonus Soul-Realm EXP
    let initialSoulRealmExp = 0;
    if (proposal.giftReserved && proposal.giftId) {
      const [giftRow] = await tx.select().from(gifts).where(eq(gifts.id, proposal.giftId)).limit(1);
      if (giftRow) {
        const txId = `cpgift_${proposal.id}`;
        const charmAwarded = giftRow.charmValue * Math.max(1, proposal.giftQuantity || 1);
        const coinsSpent = giftRow.cost * Math.max(1, proposal.giftQuantity || 1);
        await tx
          .insert(giftTransactions)
          .values({
            txId,
            senderUid: proposal.fromUid,
            recipientUid: proposal.toUid,
            roomId: null,
            giftId: giftRow.id,
            giftName: giftRow.name,
            quantity: Math.max(1, proposal.giftQuantity || 1),
            coinsSpent,
            coinsCreditedToRecipient: 0,
            charmAwarded,
            vipGrowthAwarded: 0,
            customMessage: `CP Proposal Gift: ${proposal.note || proposal.ringName}`,
          })
          .onConflictDoNothing();

        // Increment receiver charm in charm_records ledger
        await awardUserCharmTx(tx, proposal.toUid, charmAwarded, 'gift_received', txId);

        initialSoulRealmExp = Math.max(50, Math.floor(coinsSpent / Math.max(1, srConfig.giftCoinsPerExp)));
      }
      await tx
        .update(cpProposals)
        .set({ giftReserved: false })
        .where(eq(cpProposals.id, proposal.id));
    }

    const levelInfo = computeSoulRealmLevelFromExp(initialSoulRealmExp, srConfig);

    // Create active CP Relationship initialized at Soul-Realm Level 1 (or higher if huge proposal gift)
    const [createdRel] = await tx
      .insert(cpRelationships)
      .values({
        id: relationshipId,
        userAUid: proposal.fromUid,
        userBUid: proposal.toUid,
        proposalId: proposal.id,
        ringNumber: proposal.ringNumber,
        ringName: proposal.ringName,
        ringItemId,
        cpCharm: livePairCharm,
        soulRealmExp: initialSoulRealmExp,
        soulRealmLevel: levelInfo.level,
        islandTheme: 'celestial_meadow',
        equippedPetId: null,
        equippedDecorIds: [],
        status: 'active',
        startedAt: now,
      })
      .returning();

    if (initialSoulRealmExp > 0) {
      await tx
        .insert(cpSoulRealmExpLedger)
        .values({
          relationshipId,
          actorUid: proposal.fromUid,
          delta: initialSoulRealmExp,
          expAfter: initialSoulRealmExp,
          levelAfter: levelInfo.level,
          source: 'cp_gift',
          referenceId: proposal.id,
          idempotencyKey: `cp_accept_gift_exp:${proposal.id}`,
        })
        .onConflictDoNothing();
    }

    // Equip the Couple Ring & sync cpPartnerUid on BOTH profiles
    await tx
      .update(profiles)
      .set({
        cpPartnerUid: proposal.toUid,
        equippedRingId: ringItemId,
        updatedAt: now,
      })
      .where(eq(profiles.userUid, proposal.fromUid));

    await tx
      .update(profiles)
      .set({
        cpPartnerUid: proposal.fromUid,
        equippedRingId: ringItemId,
        updatedAt: now,
      })
      .where(eq(profiles.userUid, proposal.toUid));

    // Auto-reject all competing pending proposals involving either partner (and refund their gifts!)
    const competingPending = await tx
      .select()
      .from(cpProposals)
      .where(
        and(
          eq(cpProposals.status, 'pending'),
          ne(cpProposals.id, proposal.id),
          or(
            eq(cpProposals.fromUid, proposal.fromUid),
            eq(cpProposals.toUid, proposal.fromUid),
            eq(cpProposals.fromUid, proposal.toUid),
            eq(cpProposals.toUid, proposal.toUid)
          )
        )
      )
      .for('update');

    const affectedOtherUsers = new Set<string>();
    for (const comp of competingPending) {
      await tx
        .update(cpProposals)
        .set({ status: 'rejected', respondedAt: now })
        .where(eq(cpProposals.id, comp.id));
      await refundReservedProposalGiftTx(tx, comp, 'auto_rejected');
      await updateProposalDmCardStatusTx(tx, comp.chatMessageId, 'rejected', nowIso);
      if (comp.fromUid !== proposal.fromUid && comp.fromUid !== proposal.toUid) {
        affectedOtherUsers.add(comp.fromUid);
      }
      if (comp.toUid !== proposal.fromUid && comp.toUid !== proposal.toUid) {
        affectedOtherUsers.add(comp.toUid);
      }
    }

    // Update original DM proposal card metadata to accepted
    await updateProposalDmCardStatusTx(tx, proposal.chatMessageId, 'accepted', nowIso);

    // Insert exact required celebratory system chat message in 1-to-1 DM
    const acceptSysText = `❤️ CP Proposal Accepted! ${fromName} and ${toName} are now officially CP Partners!`;
    const [sysDm] = await tx
      .insert(messages)
      .values({
        scope: 'dm',
        threadId,
        senderUid: responderUid,
        recipientUid: proposal.fromUid,
        body: acceptSysText,
        kind: 'cp_system',
        metadata: {
          event: 'cp_proposal_accepted',
          proposalId: proposal.id,
          relationshipId,
          ringItemId,
          ringName: proposal.ringName,
          ringNumber: proposal.ringNumber,
        },
        createdAt: now,
      })
      .returning();

    // Notifications for both partners
    await tx.insert(notifications).values([
      {
        userUid: proposal.fromUid,
        type: 'cp_accepted',
        title: '❤️ CONGRATULATIONS! You are now CP Couples!',
        body: `${toName} accepted your ${proposal.ringName} proposal! Enter your CP Soul-Realm now.`,
        metadata: { relationshipId, partnerUid: toPublicId, ringItemId, ringName: proposal.ringName },
      },
      {
        userUid: proposal.toUid,
        type: 'cp_accepted',
        title: '❤️ CONGRATULATIONS! You are now CP Couples!',
        body: `You and ${fromName} are now official CP Partners! Enter your CP Soul-Realm now.`,
        metadata: { relationshipId, partnerUid: fromPublicId, ringItemId, ringName: proposal.ringName },
      },
    ]);

    await tx.insert(cpHistoryEvents).values({
      relationshipId,
      actorUid: responderUid,
      partnerUid: proposal.fromUid,
      eventType: 'couple_formed',
      title: `Formed CP Couple (${proposal.ringName})`,
      detail: `${fromName} and ${toName} became CP Partners with ${proposal.ringName}!`,
      metadata: {
        proposalId: proposal.id,
        ringItemId,
        ringNumber: proposal.ringNumber,
        ringName: proposal.ringName,
        pairGuardCharm: livePairCharm,
      },
    });

    return {
      action: 'accepted' as const,
      proposalId: proposal.id,
      fromUid: proposal.fromUid,
      toUid: proposal.toUid,
      fromPublicId,
      toPublicId,
      fromName,
      toName,
      relationship: createdRel,
      systemMessage: {
        id: String(sysDm.id),
        threadId,
        senderUid: toPublicId,
        recipientUid: fromPublicId,
        senderName: toName,
        body: acceptSysText,
        kind: 'cp_system' as const,
        createdAt: nowIso,
      },
      affectedOtherUsers: Array.from(affectedOtherUsers),
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. GET PROPOSAL DETAIL (Strictly scoped to sender, receiver, or admin)
// ─────────────────────────────────────────────────────────────────────────────

export async function getCpProposalDetailForUser(
  proposalId: string,
  viewerUid: string,
  isAdmin: boolean
) {
  const [proposal] = await db
    .select()
    .from(cpProposals)
    .where(eq(cpProposals.id, proposalId))
    .limit(1);
  if (!proposal) {
    return { ok: false as const, status: 404, error: 'CP proposal not found.' };
  }
  if (!isAdmin && proposal.fromUid !== viewerUid && proposal.toUid !== viewerUid) {
    return { ok: false as const, status: 403, error: 'You are not authorized to view this CP proposal.' };
  }

  const [fromProf, toProf, ringItem, uidMap] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userUid, proposal.fromUid)).limit(1),
    db.select().from(profiles).where(eq(profiles.userUid, proposal.toUid)).limit(1),
    proposal.ringItemId
      ? db.select().from(shopItems).where(eq(shopItems.id, proposal.ringItemId)).limit(1)
      : Promise.resolve([]),
    mapUidsToPublicIds([proposal.fromUid, proposal.toUid]),
  ]);

  const isExpired =
    proposal.status === 'pending' && Boolean(proposal.expiresAt && proposal.expiresAt.getTime() <= Date.now());
  const effectiveStatus = isExpired ? 'expired' : proposal.status;

  return {
    ok: true as const,
    proposal: {
      id: proposal.id,
      status: effectiveStatus,
      fromUid: uidMap[proposal.fromUid] || proposal.fromUid,
      fromName: fromProf[0]?.displayName || 'Player',
      fromPhotoUrl: fromProf[0]?.photoUrl ?? null,
      toUid: uidMap[proposal.toUid] || proposal.toUid,
      toName: toProf[0]?.displayName || 'Player',
      toPhotoUrl: toProf[0]?.photoUrl ?? null,
      ringItemId: proposal.ringItemId ?? `ring-${proposal.ringNumber}`,
      ringNumber: proposal.ringNumber,
      ringName: proposal.ringName,
      ringImageUrl: ringItem[0]?.imageUrl ?? null,
      note: proposal.note ?? '',
      giftId: proposal.giftId ?? null,
      giftName: proposal.giftName ?? null,
      giftImageUrl: proposal.giftImageUrl ?? null,
      pairGuardCharm: proposal.pairGuardCharm ?? 0,
      createdAt: proposal.createdAt.toISOString(),
      expiresAt: proposal.expiresAt ? proposal.expiresAt.toISOString() : null,
      respondedAt: proposal.respondedAt ? proposal.respondedAt.toISOString() : null,
      canRespond: effectiveStatus === 'pending' && proposal.toUid === viewerUid,
      canCancel: effectiveStatus === 'pending' && proposal.fromUid === viewerUid,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. CP SOUL-REALM ENGINE (Levels 1–10, Shared EXP, Daily Check-In, Rewards, 3D Island)
// ─────────────────────────────────────────────────────────────────────────────

export async function addCpSoulRealmExpAtomic(params: {
  relationshipId: string;
  actorUid: string;
  delta: number;
  source:
    | 'daily_checkin'
    | 'cp_gift'
    | 'cp_moment'
    | 'anniversary'
    | 'water_tree'
    | 'feed_pet'
    | 'play_together'
    | 'admin_adjust';
  referenceId?: string | null;
  idempotencyKey: string;
}) {
  const safeDelta = Math.floor(Number(params.delta || 0));
  if (safeDelta === 0) {
    return { applied: false, leveledUp: false, relationshipId: params.relationshipId };
  }

  const config = await getCpSoulRealmConfig();

  return db.transaction(async (tx) => {
    // Check idempotency ledger first
    const [existing] = await tx
      .select()
      .from(cpSoulRealmExpLedger)
      .where(eq(cpSoulRealmExpLedger.idempotencyKey, params.idempotencyKey))
      .limit(1);
    if (existing) {
      return {
        applied: false,
        duplicate: true,
        leveledUp: false,
        relationshipId: params.relationshipId,
        expAfter: Number(existing.expAfter),
        levelAfter: existing.levelAfter,
      };
    }

    const [rel] = await tx
      .select()
      .from(cpRelationships)
      .where(eq(cpRelationships.id, params.relationshipId))
      .for('update');
    if (!rel || rel.status !== 'active') {
      return { applied: false, leveledUp: false, relationshipId: params.relationshipId };
    }

    const prevExp = Number(rel.soulRealmExp ?? 0);
    const prevLevel = Number(rel.soulRealmLevel ?? 1);
    const nextExp = Math.max(0, prevExp + safeDelta);
    const computed = computeSoulRealmLevelFromExp(nextExp, config);
    const nextLevel = computed.level;
    const leveledUp = nextLevel > prevLevel;

    // Auto-equip newly unlocked pet if couple currently has no equipped pet and just reached >= Lv.3
    let autoEquippedPetId = rel.equippedPetId ?? null;
    if (leveledUp && !autoEquippedPetId) {
      const unlockedPet = config.unlockables.find(
        (u) => u.kind === 'pet' && u.requiredLevel <= nextLevel
      );
      if (unlockedPet) {
        autoEquippedPetId = unlockedPet.id;
      }
    }

    await tx
      .update(cpRelationships)
      .set({
        soulRealmExp: nextExp,
        soulRealmLevel: nextLevel,
        equippedPetId: autoEquippedPetId,
      })
      .where(eq(cpRelationships.id, rel.id));

    await tx.insert(cpSoulRealmExpLedger).values({
      relationshipId: rel.id,
      actorUid: params.actorUid,
      delta: safeDelta,
      expAfter: nextExp,
      levelAfter: nextLevel,
      source: params.source,
      referenceId: params.referenceId ?? null,
      idempotencyKey: params.idempotencyKey,
    });

    const newlyUnlockedLevels = leveledUp
      ? config.levels.filter((l) => l.level > prevLevel && l.level <= nextLevel)
      : [];

    if (leveledUp) {
      await tx.insert(cpHistoryEvents).values({
        relationshipId: rel.id,
        actorUid: params.actorUid,
        partnerUid: rel.userAUid === params.actorUid ? rel.userBUid : rel.userAUid,
        eventType: 'soul_realm_level_up',
        title: `Soul-Realm Level ${nextLevel}`,
        detail: `CP Soul-Realm ascended to Level ${nextLevel} (${computed.currentStage.islandStageName})!`,
        metadata: { prevLevel, nextLevel, nextExp, ringNumber: rel.ringNumber, ringName: rel.ringName },
      });
    }

    return {
      applied: true,
      leveledUp,
      relationshipId: rel.id,
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      delta: safeDelta,
      expAfter: nextExp,
      prevLevel,
      levelAfter: nextLevel,
      stageName: computed.currentStage.islandStageName,
      autoEquippedPetId,
      newlyUnlockedLevels,
    };
  });
}

export async function awardSoulRealmExpForCoupleGift(
  senderUid: string,
  recipientUid: string,
  coinsSpent: number,
  txId: string
) {
  if (!senderUid || !recipientUid || senderUid === recipientUid || coinsSpent <= 0) return null;
  const config = await getCpSoulRealmConfig();
  if (!config.giftExpEnabled) return null;
  const [rel] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(
          and(eq(cpRelationships.userAUid, senderUid), eq(cpRelationships.userBUid, recipientUid)),
          and(eq(cpRelationships.userAUid, recipientUid), eq(cpRelationships.userBUid, senderUid))
        )
      )
    )
    .limit(1);
  if (!rel) return null;
  const expGain = Math.max(10, Math.floor(coinsSpent / Math.max(1, config.giftCoinsPerExp)));
  return addCpSoulRealmExpAtomic({
    relationshipId: rel.id,
    actorUid: senderUid,
    delta: expGain,
    source: 'cp_gift',
    referenceId: txId,
    idempotencyKey: `cp_gift_exp:${txId}`,
  });
}

export async function awardSoulRealmExpForCoupleActivity(
  actorUid: string,
  source: 'cp_moment' | 'anniversary',
  referenceId: string
) {
  if (!actorUid) return null;
  const [rel] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(eq(cpRelationships.userAUid, actorUid), eq(cpRelationships.userBUid, actorUid))
      )
    )
    .limit(1);
  if (!rel) return null;
  const config = await getCpSoulRealmConfig();
  const delta = source === 'anniversary' ? Math.max(100, config.momentPostExp * 2) : config.momentPostExp;
  return addCpSoulRealmExpAtomic({
    relationshipId: rel.id,
    actorUid,
    delta,
    source,
    referenceId,
    idempotencyKey: `cp_act_exp:${rel.id}:${source}:${referenceId}`,
  });
}

export async function getCpSoulRealmState(uid: string, isUserOnline?: (u: string) => boolean) {
  const config = await getCpSoulRealmConfig();
  const [rel] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
      )
    )
    .limit(1);

  if (!rel) {
    return {
      ok: true as const,
      hasActiveCp: false,
      soulRealm: null,
      config,
    };
  }

  const partnerUid = rel.userAUid === uid ? rel.userBUid : rel.userAUid;
  const ringItemId = rel.ringItemId || `ring-${rel.ringNumber}`;

  const [
    selfProfRows,
    selfWalletRows,
    partnerProfRows,
    partnerUserRows,
    partnerVipRows,
    ringRows,
    claimsRows,
    recentExpRows,
    activityRows,
    uidMap,
    livePairGuardCharm,
  ] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userUid, uid)).limit(1),
    db.select({ coins: wallets.coins }).from(wallets).where(eq(wallets.userUid, uid)).limit(1),
    db.select().from(profiles).where(eq(profiles.userUid, partnerUid)).limit(1),
    db.select({ uid: users.uid, publicId: users.publicId }).from(users).where(eq(users.uid, partnerUid)).limit(1),
    db
      .select({ vipLevel: vipMemberships.vipLevel, vipStatus: vipMemberships.vipStatus })
      .from(vipMemberships)
      .where(eq(vipMemberships.userUid, partnerUid))
      .limit(1),
    db.select().from(shopItems).where(eq(shopItems.id, ringItemId)).limit(1),
    db.select().from(cpSoulRealmClaims).where(eq(cpSoulRealmClaims.relationshipId, rel.id)),
    db
      .select()
      .from(cpSoulRealmExpLedger)
      .where(eq(cpSoulRealmExpLedger.relationshipId, rel.id))
      .orderBy(desc(cpSoulRealmExpLedger.createdAt))
      .limit(20),
    db
      .select()
      .from(cpSoulRealmActivities)
      .where(eq(cpSoulRealmActivities.relationshipId, rel.id))
      .orderBy(desc(cpSoulRealmActivities.createdAt))
      .limit(40),
    mapUidsToPublicIds([uid, partnerUid]),
    computePairGuardCharm(uid, partnerUid),
  ]);

  const exp = Number(rel.soulRealmExp ?? 0);
  const levelCalc = computeSoulRealmLevelFromExp(exp, config);
  const remainingExpToNext = levelCalc.nextStage
    ? Math.max(0, levelCalc.nextStage.requiredExp - exp)
    : 0;

  // Sync stored level if admin edited EXP thresholds
  if (levelCalc.level !== rel.soulRealmLevel) {
    await db
      .update(cpRelationships)
      .set({ soulRealmLevel: levelCalc.level })
      .where(eq(cpRelationships.id, rel.id))
      .catch(() => {});
  }

  const startedAt = rel.startedAt ?? new Date();
  const daysTogether = Math.max(
    1,
    Math.floor((Date.now() - startedAt.getTime()) / (24 * 60 * 60 * 1000)) + 1
  );
  const todayUtc = new Date().toISOString().slice(0, 10);
  const lastCheckinDay = rel.lastDailyCheckinAt
    ? rel.lastDailyCheckinAt.toISOString().slice(0, 10)
    : null;
  const checkedInToday = lastCheckinDay === todayUtc;

  const selfClaimedSet = new Set(
    claimsRows.filter((c) => c.claimedByUid === uid).map((c) => c.rewardKey)
  );
  const partnerClaimedSet = new Set(
    claimsRows.filter((c) => c.claimedByUid === partnerUid).map((c) => c.rewardKey)
  );

  const levelsWithStatus = config.levels.map((lvl) => ({
    ...lvl,
    unlocked: levelCalc.level >= lvl.level,
    claimed: selfClaimedSet.has(lvl.rewardKey),
    partnerClaimed: partnerClaimedSet.has(lvl.rewardKey),
  }));

  const unlockablesWithStatus = config.unlockables.map((item) => ({
    ...item,
    unlocked: levelCalc.level >= item.requiredLevel,
    equipped:
      (item.kind === 'theme' && rel.islandTheme === item.id) ||
      (item.kind === 'pet' && rel.equippedPetId === item.id) ||
      (item.kind === 'decor' &&
        Array.isArray(rel.equippedDecorIds) &&
        rel.equippedDecorIds.includes(item.id)),
  }));

  // Interactive Love Tree cooldown & lock status
  const cooldownMs = config.waterTreeCooldownHours * 3600 * 1000;
  const lastWaterMs = rel.lastTreeWateredAt ? rel.lastTreeWateredAt.getTime() : 0;
  const nextWaterAvailableAtMs = lastWaterMs > 0 ? lastWaterMs + cooldownMs : 0;
  const treeCooldownRemainingMs = Math.max(0, nextWaterAvailableAtMs - Date.now());
  const treeUnlocked = levelCalc.level >= config.waterTreeMinLevel;

  // Pet stats & today's feed count
  const petUnlocked = levelCalc.level >= config.petFeedMinLevel;
  const todayActivities = activityRows.filter(
    (a) => a.createdAt.toISOString().slice(0, 10) === todayUtc
  );
  const feedsToday = todayActivities.filter((a) => a.activityType === 'feed_pet').length;
  const activePetId =
    rel.equippedPetId ||
    unlockablesWithStatus.find((u) => u.kind === 'pet' && u.unlocked)?.id ||
    null;

  // Play Together daily usage map
  const playTogether = config.playTogetherActivities.map((act) => {
    const completedToday = todayActivities.filter(
      (a) => a.activityType === 'play_together' && a.activityKey === act.id
    ).length;
    return {
      ...act,
      unlocked: levelCalc.level >= act.minLevel,
      completedToday,
      remainingToday: Math.max(0, act.dailyLimit - completedToday),
    };
  });

  const actorNameByUid = new Map<string, string>([
    [uid, selfProfRows[0]?.displayName || 'You'],
    [partnerUid, partnerProfRows[0]?.displayName || 'CP Partner'],
  ]);

  return {
    ok: true as const,
    hasActiveCp: true,
    config,
    soulRealm: {
      relationshipId: rel.id,
      startedAt: startedAt.toISOString(),
      daysTogether,
      ringItemId,
      ringNumber: rel.ringNumber,
      ringName: rel.ringName,
      ringImageUrl: ringRows[0]?.imageUrl ?? null,
      cpCharm: Math.max(rel.cpCharm ?? 0, livePairGuardCharm),
      pairGuardCharm: livePairGuardCharm,
      soulRealmExp: exp,
      soulRealmLevel: levelCalc.level,
      currentStage: levelCalc.currentStage,
      nextStage: levelCalc.nextStage,
      remainingExpToNext,
      progressPercent: levelCalc.progressPercent,
      islandTheme: rel.islandTheme || 'celestial_meadow',
      equippedPetId: rel.equippedPetId ?? null,
      equippedDecorIds: Array.isArray(rel.equippedDecorIds) ? rel.equippedDecorIds : [],
      checkedInToday,
      checkinStreak: rel.checkinStreak ?? 0,
      dailyCheckinExp: config.dailyCheckinExp,
      giftExpConfig: {
        enabled: config.giftExpEnabled,
        giftCoinsPerExp: config.giftCoinsPerExp,
      },
      loveTree: {
        enabled: config.waterTreeEnabled,
        unlocked: treeUnlocked,
        minLevel: config.waterTreeMinLevel,
        level: rel.loveTreeLevel ?? 1,
        waterCount: rel.loveTreeWaterCount ?? 0,
        rewardExp: config.waterTreeExp,
        cooldownHours: config.waterTreeCooldownHours,
        lastWateredAt: rel.lastTreeWateredAt ? rel.lastTreeWateredAt.toISOString() : null,
        nextWaterAvailableAt:
          nextWaterAvailableAtMs > Date.now()
            ? new Date(nextWaterAvailableAtMs).toISOString()
            : null,
        canWater: config.waterTreeEnabled && treeUnlocked && treeCooldownRemainingMs === 0,
      },
      pet: {
        enabled: config.petFeedEnabled,
        unlocked: petUnlocked,
        minLevel: config.petFeedMinLevel,
        activePetId,
        level: rel.petLevel ?? 1,
        exp: rel.petExp ?? 0,
        nextLevelExp: (rel.petLevel ?? 1) * 150,
        happiness: rel.petHappiness ?? 100,
        feedCount: rel.petFeedCount ?? 0,
        feedsToday,
        dailyLimit: config.petFeedDailyLimit,
        costCoins: config.petFeedCostCoins,
        rewardExp: config.petFeedExp,
        lastFedAt: rel.lastPetFedAt ? rel.lastPetFedAt.toISOString() : null,
        canFeed:
          config.petFeedEnabled &&
          petUnlocked &&
          feedsToday < config.petFeedDailyLimit,
      },
      playTogether,
      self: {
        publicId: uidMap[uid] || uid,
        name: selfProfRows[0]?.displayName || 'You',
        photoUrl: selfProfRows[0]?.photoUrl ?? null,
        equippedFrameId: selfProfRows[0]?.equippedFrameId ?? null,
        coins: Number(selfWalletRows[0]?.coins ?? 0),
      },
      partner: {
        publicId: partnerUserRows[0]?.publicId || uidMap[partnerUid] || partnerUid,
        name: partnerProfRows[0]?.displayName || 'CP Partner',
        photoUrl: partnerProfRows[0]?.photoUrl ?? null,
        equippedFrameId: partnerProfRows[0]?.equippedFrameId ?? null,
        level: partnerProfRows[0]?.userLevel ?? 1,
        vipLevel:
          partnerVipRows[0] && partnerVipRows[0].vipStatus === 'active'
            ? Number(partnerVipRows[0].vipLevel ?? 0)
            : 0,
        online: isUserOnline ? isUserOnline(partnerUid) : false,
      },
      levels: levelsWithStatus,
      unlockables: unlockablesWithStatus,
      recentExpEvents: recentExpRows.map((e) => ({
        id: e.id,
        delta: Number(e.delta),
        expAfter: Number(e.expAfter),
        levelAfter: e.levelAfter,
        source: e.source,
        actorName: actorNameByUid.get(e.actorUid) || 'Partner',
        createdAt: e.createdAt.toISOString(),
      })),
      recentActivities: activityRows.slice(0, 15).map((a) => ({
        id: a.id,
        activityType: a.activityType,
        activityKey: a.activityKey,
        expAwarded: a.expAwarded,
        coinCost: a.coinCost,
        actorName: actorNameByUid.get(a.actorUid) || 'Partner',
        metadata: a.metadata ?? {},
        createdAt: a.createdAt.toISOString(),
      })),
    },
  };
}

export async function performDailyCoupleCheckinAtomic(uid: string) {
  const config = await getCpSoulRealmConfig();
  const [rel] = await db
    .select()
    .from(cpRelationships)
    .where(
      and(
        eq(cpRelationships.status, 'active'),
        or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
      )
    )
    .limit(1);

  if (!rel) {
    throw new Error('You must be in an active CP relationship to check in.');
  }

  const now = new Date();
  const todayUtc = now.toISOString().slice(0, 10);
  const idempotencyKey = `cp_daily_checkin:${rel.id}:${todayUtc}`;

  const lastDay = rel.lastDailyCheckinAt ? rel.lastDailyCheckinAt.toISOString().slice(0, 10) : null;
  if (lastDay === todayUtc) {
    throw new Error('Your couple has already completed today’s Soul-Realm Check-In!');
  }

  const yesterdayUtc = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const nextStreak = lastDay === yesterdayUtc ? (rel.checkinStreak ?? 0) + 1 : 1;

  const expResult = await addCpSoulRealmExpAtomic({
    relationshipId: rel.id,
    actorUid: uid,
    delta: config.dailyCheckinExp,
    source: 'daily_checkin',
    referenceId: todayUtc,
    idempotencyKey,
  });

  if (!expResult.applied) {
    throw new Error('Your couple has already completed today’s Soul-Realm Check-In!');
  }

  await db
    .update(cpRelationships)
    .set({
      lastDailyCheckinAt: now,
      checkinStreak: nextStreak,
    })
    .where(eq(cpRelationships.id, rel.id));

  await db
    .insert(cpSoulRealmActivities)
    .values({
      relationshipId: rel.id,
      actorUid: uid,
      activityType: 'daily_checkin',
      activityKey: todayUtc,
      expAwarded: config.dailyCheckinExp,
      coinCost: 0,
      metadata: { streak: nextStreak },
      idempotencyKey: `act_${idempotencyKey}`,
    })
    .onConflictDoNothing();

  return {
    ...expResult,
    checkinStreak: nextStreak,
    partnerUid: rel.userAUid === uid ? rel.userBUid : rel.userAUid,
  };
}

export async function waterLoveTreeAtomic(uid: string) {
  const config = await getCpSoulRealmConfig();
  if (!config.waterTreeEnabled) {
    throw new Error('Love Tree watering is currently paused by administration.');
  }

  const result = await db.transaction(async (tx) => {
    const [rel] = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .for('update');
    if (!rel) {
      throw new Error('Active CP relationship required to water the Love Tree.');
    }

    const levelCalc = computeSoulRealmLevelFromExp(Number(rel.soulRealmExp ?? 0), config);
    if (levelCalc.level < config.waterTreeMinLevel) {
      throw new Error(
        `Water Love Tree unlocks at Soul-Realm Level ${config.waterTreeMinLevel}.`
      );
    }

    const now = new Date();
    const cooldownMs = config.waterTreeCooldownHours * 3600 * 1000;
    if (rel.lastTreeWateredAt && now.getTime() - rel.lastTreeWateredAt.getTime() < cooldownMs) {
      const remMins = Math.ceil(
        (cooldownMs - (now.getTime() - rel.lastTreeWateredAt.getTime())) / 60_000
      );
      const hrs = Math.floor(remMins / 60);
      const mins = remMins % 60;
      throw new Error(
        `Love Tree was recently watered. Next watering ready in ${hrs > 0 ? `${hrs}h ` : ''}${mins}m.`
      );
    }

    const nextWaterCount = (rel.loveTreeWaterCount ?? 0) + 1;
    const nextTreeLevel = Math.min(10, 1 + Math.floor(nextWaterCount / 3));
    const windowKey = `${Math.floor(now.getTime() / Math.max(60_000, cooldownMs))}`;
    const activityIdem = `water_tree:${rel.id}:${windowKey}:${nextWaterCount}`;

    await tx
      .update(cpRelationships)
      .set({
        loveTreeWaterCount: nextWaterCount,
        loveTreeLevel: nextTreeLevel,
        lastTreeWateredAt: now,
      })
      .where(eq(cpRelationships.id, rel.id));

    await tx.insert(cpSoulRealmActivities).values({
      relationshipId: rel.id,
      actorUid: uid,
      activityType: 'water_tree',
      activityKey: `tree_water_${nextWaterCount}`,
      expAwarded: config.waterTreeExp,
      coinCost: 0,
      metadata: {
        loveTreeLevel: nextTreeLevel,
        loveTreeWaterCount: nextWaterCount,
      },
      idempotencyKey: activityIdem,
    });

    return {
      relationshipId: rel.id,
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      loveTreeLevel: nextTreeLevel,
      loveTreeWaterCount: nextWaterCount,
      activityIdem,
    };
  });

  const expResult = await addCpSoulRealmExpAtomic({
    relationshipId: result.relationshipId,
    actorUid: uid,
    delta: config.waterTreeExp,
    source: 'water_tree',
    referenceId: String(result.loveTreeWaterCount),
    idempotencyKey: `exp_${result.activityIdem}`,
  });

  return {
    ok: true as const,
    ...result,
    ...expResult,
  };
}

export async function feedSoulRealmPetAtomic(uid: string) {
  const config = await getCpSoulRealmConfig();
  if (!config.petFeedEnabled) {
    throw new Error('Pet feeding is currently paused by administration.');
  }

  const todayUtc = new Date().toISOString().slice(0, 10);

  const txResult = await db.transaction(async (tx) => {
    const [rel] = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .for('update');
    if (!rel) {
      throw new Error('Active CP relationship required to feed your Companion Pet.');
    }

    const levelCalc = computeSoulRealmLevelFromExp(Number(rel.soulRealmExp ?? 0), config);
    if (levelCalc.level < config.petFeedMinLevel) {
      throw new Error(
        `Companion Pets unlock at Soul-Realm Level ${config.petFeedMinLevel}.`
      );
    }

    const unlockedPets = config.unlockables.filter(
      (u) => u.kind === 'pet' && u.requiredLevel <= levelCalc.level
    );
    const activePetId = rel.equippedPetId || unlockedPets[0]?.id || null;
    if (!activePetId) {
      throw new Error('Unlock your first Companion Pet at Level 3 to feed it.');
    }

    const todayFeedsRows = await tx
      .select({ id: cpSoulRealmActivities.id })
      .from(cpSoulRealmActivities)
      .where(
        and(
          eq(cpSoulRealmActivities.relationshipId, rel.id),
          eq(cpSoulRealmActivities.activityType, 'feed_pet'),
          sql`TO_CHAR(${cpSoulRealmActivities.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ${todayUtc}`
        )
      );
    if (todayFeedsRows.length >= config.petFeedDailyLimit) {
      throw new Error(
        `Daily Pet feeding limit reached (${config.petFeedDailyLimit}/${config.petFeedDailyLimit} today). Come back tomorrow!`
      );
    }

    const feedCost = Math.max(0, config.petFeedCostCoins);
    const nextFeedNumber = todayFeedsRows.length + 1;
    const activityIdem = `feed_pet:${rel.id}:${todayUtc}:${nextFeedNumber}`;

    if (feedCost > 0) {
      const [wallet] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userUid, uid))
        .for('update');
      if (!wallet || Number(wallet.coins) < feedCost) {
        throw new Error(`Not enough Coins to feed Pet (requires ${feedCost} Coins).`);
      }
      const nextCoins = Number(wallet.coins) - feedCost;
      await tx
        .update(wallets)
        .set({ coins: nextCoins, updatedAt: new Date() })
        .where(eq(wallets.userUid, uid));
      await tx
        .insert(walletTransactions)
        .values({
          txId: `wtx_${crypto.randomUUID()}`,
          idempotencyKey: `wallet_${activityIdem}`,
          userUid: uid,
          type: 'shop_purchase',
          amount: -feedCost,
          balanceAfter: nextCoins,
          referenceType: 'cp_soul_realm',
          referenceId: rel.id,
          description: `Fed CP Soul-Realm Pet (${activePetId})`,
        })
        .onConflictDoNothing();
    }

    const nextPetFeedCount = (rel.petFeedCount ?? 0) + 1;
    const nextPetExp = (rel.petExp ?? 0) + 50;
    const nextPetLevel = Math.min(20, 1 + Math.floor(nextPetExp / 150));
    const nextPetHappiness = Math.min(100, (rel.petHappiness ?? 85) + 15);
    const now = new Date();

    await tx
      .update(cpRelationships)
      .set({
        equippedPetId: activePetId,
        petFeedCount: nextPetFeedCount,
        petExp: nextPetExp,
        petLevel: nextPetLevel,
        petHappiness: nextPetHappiness,
        lastPetFedAt: now,
      })
      .where(eq(cpRelationships.id, rel.id));

    await tx.insert(cpSoulRealmActivities).values({
      relationshipId: rel.id,
      actorUid: uid,
      activityType: 'feed_pet',
      activityKey: activePetId,
      expAwarded: config.petFeedExp,
      coinCost: feedCost,
      metadata: {
        petId: activePetId,
        petLevel: nextPetLevel,
        petExp: nextPetExp,
        petHappiness: nextPetHappiness,
        feedsToday: nextFeedNumber,
      },
      idempotencyKey: activityIdem,
    });

    return {
      relationshipId: rel.id,
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      activePetId,
      petLevel: nextPetLevel,
      petExp: nextPetExp,
      petHappiness: nextPetHappiness,
      petFeedCount: nextPetFeedCount,
      feedsToday: nextFeedNumber,
      coinCost: feedCost,
      activityIdem,
    };
  });

  const expResult = await addCpSoulRealmExpAtomic({
    relationshipId: txResult.relationshipId,
    actorUid: uid,
    delta: config.petFeedExp,
    source: 'feed_pet',
    referenceId: txResult.activePetId,
    idempotencyKey: `exp_${txResult.activityIdem}`,
  });

  return {
    ok: true as const,
    ...txResult,
    ...expResult,
  };
}

export async function completePlayTogetherActivityAtomic(uid: string, activityId: string) {
  const config = await getCpSoulRealmConfig();
  const actDef = config.playTogetherActivities.find((a) => a.id === activityId);
  if (!actDef || !actDef.enabled) {
    throw new Error('This couple activity is currently unavailable.');
  }

  const todayUtc = new Date().toISOString().slice(0, 10);

  const txResult = await db.transaction(async (tx) => {
    const [rel] = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .for('update');
    if (!rel) {
      throw new Error('Active CP relationship required to play together.');
    }

    const levelCalc = computeSoulRealmLevelFromExp(Number(rel.soulRealmExp ?? 0), config);
    if (levelCalc.level < actDef.minLevel) {
      throw new Error(
        `"${actDef.title}" unlocks at Soul-Realm Level ${actDef.minLevel}.`
      );
    }

    const existingToday = await tx
      .select({ id: cpSoulRealmActivities.id })
      .from(cpSoulRealmActivities)
      .where(
        and(
          eq(cpSoulRealmActivities.relationshipId, rel.id),
          eq(cpSoulRealmActivities.activityType, 'play_together'),
          eq(cpSoulRealmActivities.activityKey, actDef.id),
          sql`TO_CHAR(${cpSoulRealmActivities.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ${todayUtc}`
        )
      );
    if (existingToday.length >= actDef.dailyLimit) {
      throw new Error(
        `Your couple already completed "${actDef.title}" (${actDef.dailyLimit}/${actDef.dailyLimit} today).`
      );
    }

    const seq = existingToday.length + 1;
    const activityIdem = `play_together:${rel.id}:${actDef.id}:${todayUtc}:${seq}`;

    await tx.insert(cpSoulRealmActivities).values({
      relationshipId: rel.id,
      actorUid: uid,
      activityType: 'play_together',
      activityKey: actDef.id,
      expAwarded: actDef.rewardExp,
      coinCost: 0,
      metadata: { title: actDef.title, seq },
      idempotencyKey: activityIdem,
    });

    return {
      relationshipId: rel.id,
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      activityId: actDef.id,
      activityTitle: actDef.title,
      activityIdem,
    };
  });

  const expResult = await addCpSoulRealmExpAtomic({
    relationshipId: txResult.relationshipId,
    actorUid: uid,
    delta: actDef.rewardExp,
    source: 'play_together',
    referenceId: actDef.id,
    idempotencyKey: `exp_${txResult.activityIdem}`,
  });

  return {
    ok: true as const,
    ...txResult,
    ...expResult,
  };
}

export async function claimSoulRealmRewardAtomic(uid: string, rewardKey: string) {
  const config = await getCpSoulRealmConfig();
  const levelReward = config.levels.find((l) => l.rewardKey === rewardKey);
  if (!levelReward) {
    throw new Error('Unknown Soul-Realm reward.');
  }

  return db.transaction(async (tx) => {
    const [rel] = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .for('update');

    if (!rel) {
      throw new Error('Active CP relationship required to claim Soul-Realm rewards.');
    }

    const computed = computeSoulRealmLevelFromExp(Number(rel.soulRealmExp ?? 0), config);
    if (computed.level < levelReward.level) {
      throw new Error(`Requires CP Soul-Realm Level ${levelReward.level} to claim this reward.`);
    }

    const [existingClaim] = await tx
      .select()
      .from(cpSoulRealmClaims)
      .where(
        and(
          eq(cpSoulRealmClaims.relationshipId, rel.id),
          eq(cpSoulRealmClaims.rewardKey, rewardKey),
          eq(cpSoulRealmClaims.claimedByUid, uid)
        )
      )
      .limit(1);
    if (existingClaim) {
      throw new Error('You have already claimed this Soul-Realm reward.');
    }

    const idempotencyKey = `cp_sr_claim:${rel.id}:${rewardKey}:${uid}`;
    await tx.insert(cpSoulRealmClaims).values({
      relationshipId: rel.id,
      rewardKey,
      levelRequired: levelReward.level,
      claimedByUid: uid,
      rewardPayload: {
        rewardTitle: levelReward.rewardTitle,
        rewardCoins: levelReward.rewardCoins,
        rewardCharm: levelReward.rewardCharm,
        unlockThemeId: levelReward.unlockThemeId ?? null,
        unlockPetId: levelReward.unlockPetId ?? null,
        unlockDecorId: levelReward.unlockDecorId ?? null,
      },
      idempotencyKey,
    });

    // Apply Charm bonus to claiming user + couple relationship score
    if (levelReward.rewardCharm > 0) {
      await tx
        .update(cpRelationships)
        .set({ cpCharm: sql`${cpRelationships.cpCharm} + ${levelReward.rewardCharm}` })
        .where(eq(cpRelationships.id, rel.id));
      await awardUserCharmTx(tx, uid, levelReward.rewardCharm, 'event_bonus', `${rel.id}:${rewardKey}:${uid}`);
    }

    // Apply Coin bonus to claiming partner's wallet
    if (levelReward.rewardCoins > 0) {
      const [w] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userUid, uid))
        .for('update');
      if (w) {
        const nextCoins = Number(w.coins) + levelReward.rewardCoins;
        await tx
          .update(wallets)
          .set({ coins: nextCoins, updatedAt: new Date() })
          .where(eq(wallets.userUid, uid));
        await tx
          .insert(walletTransactions)
          .values({
            txId: `wtx_${crypto.randomUUID()}`,
            idempotencyKey: `cp_sr_reward_coins:${rel.id}:${rewardKey}:${uid}`,
            userUid: uid,
            type: 'task_reward',
            amount: levelReward.rewardCoins,
            balanceAfter: nextCoins,
            referenceType: 'cp_soul_realm',
            referenceId: rel.id,
            description: `CP Soul-Realm Lv.${levelReward.level} reward (${levelReward.rewardTitle})`,
          })
          .onConflictDoNothing();
      }
    }

    return {
      ok: true as const,
      relationshipId: rel.id,
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      claimedByUid: uid,
      rewardKey,
      level: levelReward.level,
      rewardTitle: levelReward.rewardTitle,
      rewardCharm: levelReward.rewardCharm,
      rewardCoins: levelReward.rewardCoins,
    };
  });
}

export async function getCpSoulRealmArenaState(uid: string) {
  const activeRels = await db
    .select()
    .from(cpRelationships)
    .where(eq(cpRelationships.status, 'active'))
    .orderBy(desc(cpRelationships.soulRealmLevel), desc(cpRelationships.soulRealmExp), desc(cpRelationships.cpCharm))
    .limit(25);

  if (activeRels.length === 0) {
    return {
      ok: true as const,
      myCoupleRank: null,
      myPower: 0,
      entries: [],
    };
  }

  const allUids = Array.from(new Set(activeRels.flatMap((r) => [r.userAUid, r.userBUid])));
  const [uidMap, profRows, ringRows] = await Promise.all([
    mapUidsToPublicIds(allUids),
    db
      .select({
        userUid: profiles.userUid,
        displayName: profiles.displayName,
        photoUrl: profiles.photoUrl,
      })
      .from(profiles)
      .where(inArray(profiles.userUid, allUids)),
    db.select().from(shopItems).where(eq(shopItems.category, 'ring')),
  ]);
  const profByUid = new Map(profRows.map((p) => [p.userUid, p]));
  const ringByNumber = new Map<number, typeof shopItems.$inferSelect>();
  for (const r of ringRows) {
    if (typeof r.ringNumber === 'number' && !ringByNumber.has(r.ringNumber)) {
      ringByNumber.set(r.ringNumber, r);
    }
  }

  let myCoupleRank: number | null = null;
  let myPower = 0;

  const entries = activeRels.map((rel, idx) => {
    const rank = idx + 1;
    const isMine = rel.userAUid === uid || rel.userBUid === uid;
    const powerRating = Number(rel.soulRealmExp ?? 0) + Number(rel.cpCharm ?? 0);
    if (isMine) {
      myCoupleRank = rank;
      myPower = powerRating;
    }
    const pA = profByUid.get(rel.userAUid);
    const pB = profByUid.get(rel.userBUid);
    const ring = ringByNumber.get(rel.ringNumber);
    return {
      rank,
      relationshipId: rel.id,
      isCurrentUserCouple: isMine,
      soulRealmLevel: rel.soulRealmLevel ?? 1,
      soulRealmExp: Number(rel.soulRealmExp ?? 0),
      cpCharm: Number(rel.cpCharm ?? 0),
      powerRating,
      ringName: ring?.name || rel.ringName,
      ringNumber: rel.ringNumber,
      userA: {
        publicId: uidMap[rel.userAUid] || rel.userAUid,
        name: pA?.displayName || 'Player',
        photoUrl: pA?.photoUrl ?? null,
      },
      userB: {
        publicId: uidMap[rel.userBUid] || rel.userBUid,
        name: pB?.displayName || 'Player',
        photoUrl: pB?.photoUrl ?? null,
      },
    };
  });

  return {
    ok: true as const,
    myCoupleRank,
    myPower,
    entries,
  };
}

export async function updateSoulRealmCustomizationAtomic(
  uid: string,
  patch: {
    islandTheme?: string;
    equippedPetId?: string | null;
    equippedDecorIds?: string[];
  }
) {
  const config = await getCpSoulRealmConfig();

  return db.transaction(async (tx) => {
    const [rel] = await tx
      .select()
      .from(cpRelationships)
      .where(
        and(
          eq(cpRelationships.status, 'active'),
          or(eq(cpRelationships.userAUid, uid), eq(cpRelationships.userBUid, uid))
        )
      )
      .for('update');

    if (!rel) {
      throw new Error('Active CP relationship required to customize your 3D Island.');
    }

    const currentLevel = computeSoulRealmLevelFromExp(Number(rel.soulRealmExp ?? 0), config).level;
    const itemMap = new Map(config.unlockables.map((u) => [u.id, u]));

    let nextTheme = rel.islandTheme || 'celestial_meadow';
    if (patch.islandTheme !== undefined) {
      const themeItem = itemMap.get(patch.islandTheme);
      if (!themeItem || themeItem.kind !== 'theme') {
        throw new Error('Invalid island theme selected.');
      }
      if (currentLevel < themeItem.requiredLevel) {
        throw new Error(`Theme "${themeItem.name}" unlocks at Soul-Realm Level ${themeItem.requiredLevel}.`);
      }
      nextTheme = themeItem.id;
    }

    let nextPetId = rel.equippedPetId ?? null;
    if (patch.equippedPetId !== undefined) {
      if (patch.equippedPetId === null || patch.equippedPetId === '') {
        nextPetId = null;
      } else {
        const petItem = itemMap.get(patch.equippedPetId);
        if (!petItem || petItem.kind !== 'pet') {
          throw new Error('Invalid companion pet selected.');
        }
        if (currentLevel < petItem.requiredLevel) {
          throw new Error(`Pet "${petItem.name}" unlocks at Soul-Realm Level ${petItem.requiredLevel}.`);
        }
        nextPetId = petItem.id;
      }
    }

    let nextDecors = Array.isArray(rel.equippedDecorIds) ? rel.equippedDecorIds : [];
    if (patch.equippedDecorIds !== undefined) {
      const uniqueIds = Array.from(new Set(patch.equippedDecorIds.filter(Boolean))).slice(0, 9);
      for (const decorId of uniqueIds) {
        const dItem = itemMap.get(decorId);
        if (!dItem || dItem.kind !== 'decor') {
          throw new Error(`Invalid decoration "${decorId}".`);
        }
        if (currentLevel < dItem.requiredLevel) {
          throw new Error(`Decoration "${dItem.name}" unlocks at Soul-Realm Level ${dItem.requiredLevel}.`);
        }
      }
      nextDecors = uniqueIds;
    }

    await tx
      .update(cpRelationships)
      .set({
        islandTheme: nextTheme,
        equippedPetId: nextPetId,
        equippedDecorIds: nextDecors,
      })
      .where(eq(cpRelationships.id, rel.id));

    return {
      ok: true as const,
      relationshipId: rel.id,
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      islandTheme: nextTheme,
      equippedPetId: nextPetId,
      equippedDecorIds: nextDecors,
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. ADMIN CP MANAGEMENT SERVICES (RBAC-guarded at route level + Audit Logged)
// ─────────────────────────────────────────────────────────────────────────────

export async function getAdminCpOverview() {
  const [cpFindConfig, soulRealmConfig, relCounts, propCounts, claimCountRows, ringRows] = await Promise.all([
    getCpFindConfig(),
    getCpSoulRealmConfig(),
    db
      .select({
        status: cpRelationships.status,
        count: sql<number>`count(*)::int`,
      })
      .from(cpRelationships)
      .groupBy(cpRelationships.status),
    db
      .select({
        status: cpProposals.status,
        count: sql<number>`count(*)::int`,
      })
      .from(cpProposals)
      .groupBy(cpProposals.status),
    db.select({ count: sql<number>`count(*)::int` }).from(cpSoulRealmClaims),
    db
      .select()
      .from(shopItems)
      .where(eq(shopItems.category, 'ring')),
  ]);

  const activeCouples = relCounts.find((r) => r.status === 'active')?.count ?? 0;
  const endedCouples = relCounts.find((r) => r.status === 'ended')?.count ?? 0;
  const pendingProposals = propCounts.find((p) => p.status === 'pending')?.count ?? 0;
  const acceptedProposals = propCounts.find((p) => p.status === 'accepted')?.count ?? 0;
  const rejectedProposals = propCounts.find((p) => p.status === 'rejected')?.count ?? 0;
  const expiredProposals = propCounts.find((p) => p.status === 'expired')?.count ?? 0;
  const cancelledProposals = propCounts.find((p) => p.status === 'cancelled')?.count ?? 0;

  return {
    ok: true,
    cpFindConfig,
    soulRealmConfig,
    stats: {
      activeCouples,
      endedCouples,
      pendingProposals,
      acceptedProposals,
      rejectedProposals,
      expiredProposals,
      cancelledProposals,
      totalRewardsClaimed: claimCountRows[0]?.count ?? 0,
      totalRingPackages: ringRows.length,
      activeRingPackages: ringRows.filter((r) => r.active).length,
    },
    rings: [...ringRows]
      .sort((a, b) => (a.ringNumber ?? 0) - (b.ringNumber ?? 0))
      .map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        priceCoins: Number(r.priceCoins),
        ringNumber: r.ringNumber ?? 1,
        imageUrl: r.imageUrl ?? null,
        rarity: deriveRingRarity(r),
        active: r.active,
      })),
  };
}

export async function updateAdminCpFindConfig(
  actorUid: string,
  actorRole: string,
  patch: Partial<CpFindConfig>
) {
  const current = await getCpFindConfig();
  const next: CpFindConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    minGuardCharm:
      patch.minGuardCharm !== undefined
        ? Math.max(0, Math.min(10_000_000, Math.floor(Number(patch.minGuardCharm))))
        : current.minGuardCharm,
    proposalExpiryHours:
      patch.proposalExpiryHours !== undefined
        ? Math.max(1, Math.min(720, Math.floor(Number(patch.proposalExpiryHours))))
        : current.proposalExpiryHours,
  };

  await db
    .insert(platformSettings)
    .values({
      key: CP_FIND_CONFIG_KEY,
      value: next as unknown as Record<string, unknown>,
      updatedByUid: actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: next as unknown as Record<string, unknown>,
        updatedByUid: actorUid,
        updatedAt: new Date(),
      },
    });

  cachedCpFindConfig = { value: next, at: Date.now() };
  await writeCpAudit(actorUid, actorRole, 'cp_find_config_updated', 'platform_setting', CP_FIND_CONFIG_KEY, {
    previous: current,
    next,
  });

  return { ok: true, cpFindConfig: next };
}

export async function updateAdminCpRingPackage(
  actorUid: string,
  actorRole: string,
  ringId: string,
  patch: { name?: string; priceCoins?: number; active?: boolean; description?: string }
) {
  const [existing] = await db
    .select()
    .from(shopItems)
    .where(and(eq(shopItems.id, ringId), eq(shopItems.category, 'ring')))
    .limit(1);
  if (!existing) {
    throw new Error('Ring package not found.');
  }

  const nextValues: Partial<typeof shopItems.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (typeof patch.name === 'string' && patch.name.trim()) nextValues.name = patch.name.trim().slice(0, 80);
  if (typeof patch.description === 'string') nextValues.description = patch.description.trim().slice(0, 240);
  if (patch.priceCoins !== undefined && Number.isFinite(Number(patch.priceCoins))) {
    nextValues.priceCoins = Math.max(1, Math.floor(Number(patch.priceCoins)));
  }
  if (typeof patch.active === 'boolean') nextValues.active = patch.active;

  const [updated] = await db
    .update(shopItems)
    .set(nextValues)
    .where(eq(shopItems.id, ringId))
    .returning();

  await writeCpAudit(actorUid, actorRole, 'cp_ring_package_updated', 'shop_item', ringId, {
    before: { name: existing.name, priceCoins: Number(existing.priceCoins), active: existing.active },
    after: { name: updated.name, priceCoins: Number(updated.priceCoins), active: updated.active },
  });

  return {
    ok: true,
    ring: {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      priceCoins: Number(updated.priceCoins),
      ringNumber: updated.ringNumber ?? 1,
      imageUrl: updated.imageUrl ?? null,
      rarity: deriveRingRarity(updated),
      active: updated.active,
    },
  };
}

export async function updateAdminSoulRealmConfig(
  actorUid: string,
  actorRole: string,
  patch: Partial<CpSoulRealmConfig>
) {
  const current = await getCpSoulRealmConfig();
  const nextLevels =
    Array.isArray(patch.levels) && patch.levels.length === 10
      ? patch.levels.map((lvl, idx) => ({
          ...current.levels[idx],
          ...lvl,
          level: idx + 1,
          islandAssetUrl:
            lvl.islandAssetUrl !== undefined
              ? (lvl.islandAssetUrl ? String(lvl.islandAssetUrl).trim().slice(0, 500) : null)
              : current.levels[idx].islandAssetUrl ?? null,
          requiredExp:
            idx === 0
              ? 0
              : Math.max(1, Math.floor(Number(lvl.requiredExp ?? current.levels[idx].requiredExp))),
          rewardCoins: Math.max(0, Math.floor(Number(lvl.rewardCoins ?? current.levels[idx].rewardCoins))),
          rewardCharm: Math.max(0, Math.floor(Number(lvl.rewardCharm ?? current.levels[idx].rewardCharm))),
        }))
      : current.levels;

  // Ensure monotonic EXP progression
  for (let i = 1; i < nextLevels.length; i++) {
    if (nextLevels[i].requiredExp < nextLevels[i - 1].requiredExp) {
      nextLevels[i].requiredExp = nextLevels[i - 1].requiredExp + 100;
    }
  }

  const nextPlayActivities =
    Array.isArray(patch.playTogetherActivities) && patch.playTogetherActivities.length > 0
      ? patch.playTogetherActivities.map((act, idx) => ({
          ...current.playTogetherActivities[idx % current.playTogetherActivities.length],
          ...act,
          id: String(act.id || `activity_${idx + 1}`).trim().slice(0, 64),
          title: String(act.title || `Activity ${idx + 1}`).trim().slice(0, 80),
          description: String(act.description || '').trim().slice(0, 200),
          rewardExp: Math.max(5, Math.min(50_000, Math.floor(Number(act.rewardExp ?? 80)))),
          dailyLimit: Math.max(1, Math.min(20, Math.floor(Number(act.dailyLimit ?? 1)))),
          minLevel: Math.max(1, Math.min(10, Math.floor(Number(act.minLevel ?? 1)))),
          enabled: typeof act.enabled === 'boolean' ? act.enabled : true,
        }))
      : current.playTogetherActivities;

  const nextUnlockables =
    Array.isArray(patch.unlockables) && patch.unlockables.length > 0
      ? patch.unlockables.map((u, idx) => ({
          ...u,
          id: String(u.id || `unlockable_${idx}`).trim().slice(0, 80),
          requiredLevel: Math.max(1, Math.min(10, Math.floor(Number(u.requiredLevel ?? 1)))),
        }))
      : current.unlockables;

  const next: CpSoulRealmConfig = {
    dailyCheckinExp:
      patch.dailyCheckinExp !== undefined
        ? Math.max(10, Math.min(100_000, Math.floor(Number(patch.dailyCheckinExp))))
        : current.dailyCheckinExp,
    giftCoinsPerExp:
      patch.giftCoinsPerExp !== undefined
        ? Math.max(1, Math.min(10_000, Math.floor(Number(patch.giftCoinsPerExp))))
        : current.giftCoinsPerExp,
    giftExpEnabled:
      typeof patch.giftExpEnabled === 'boolean' ? patch.giftExpEnabled : current.giftExpEnabled,
    momentPostExp:
      patch.momentPostExp !== undefined
        ? Math.max(5, Math.min(50_000, Math.floor(Number(patch.momentPostExp))))
        : current.momentPostExp,
    waterTreeEnabled:
      typeof patch.waterTreeEnabled === 'boolean'
        ? patch.waterTreeEnabled
        : current.waterTreeEnabled,
    waterTreeMinLevel:
      patch.waterTreeMinLevel !== undefined
        ? Math.max(1, Math.min(10, Math.floor(Number(patch.waterTreeMinLevel))))
        : current.waterTreeMinLevel,
    waterTreeExp:
      patch.waterTreeExp !== undefined
        ? Math.max(5, Math.min(50_000, Math.floor(Number(patch.waterTreeExp))))
        : current.waterTreeExp,
    waterTreeCooldownHours:
      patch.waterTreeCooldownHours !== undefined
        ? Math.max(1, Math.min(72, Math.floor(Number(patch.waterTreeCooldownHours))))
        : current.waterTreeCooldownHours,
    petFeedEnabled:
      typeof patch.petFeedEnabled === 'boolean' ? patch.petFeedEnabled : current.petFeedEnabled,
    petFeedMinLevel:
      patch.petFeedMinLevel !== undefined
        ? Math.max(1, Math.min(10, Math.floor(Number(patch.petFeedMinLevel))))
        : current.petFeedMinLevel,
    petFeedExp:
      patch.petFeedExp !== undefined
        ? Math.max(5, Math.min(50_000, Math.floor(Number(patch.petFeedExp))))
        : current.petFeedExp,
    petFeedCostCoins:
      patch.petFeedCostCoins !== undefined
        ? Math.max(0, Math.min(100_000, Math.floor(Number(patch.petFeedCostCoins))))
        : current.petFeedCostCoins,
    petFeedDailyLimit:
      patch.petFeedDailyLimit !== undefined
        ? Math.max(1, Math.min(50, Math.floor(Number(patch.petFeedDailyLimit))))
        : current.petFeedDailyLimit,
    playTogetherActivities: nextPlayActivities,
    levels: nextLevels,
    unlockables: nextUnlockables,
  };

  await db
    .insert(platformSettings)
    .values({
      key: CP_SOUL_REALM_CONFIG_KEY,
      value: next as unknown as Record<string, unknown>,
      updatedByUid: actorUid,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: next as unknown as Record<string, unknown>,
        updatedByUid: actorUid,
        updatedAt: new Date(),
      },
    });

  cachedSoulRealmConfig = { value: next, at: Date.now() };
  await writeCpAudit(actorUid, actorRole, 'cp_soul_realm_config_updated', 'platform_setting', CP_SOUL_REALM_CONFIG_KEY, {
    dailyCheckinExp: next.dailyCheckinExp,
    giftCoinsPerExp: next.giftCoinsPerExp,
    giftExpEnabled: next.giftExpEnabled,
    waterTreeExp: next.waterTreeExp,
    petFeedExp: next.petFeedExp,
    levelThresholds: next.levels.map((l) => ({ level: l.level, requiredExp: l.requiredExp })),
  });

  return { ok: true, soulRealmConfig: next };
}

export async function listAdminSoulRealmClaimsAndActivities(limit = 60) {
  const safeLimit = Math.min(200, Math.max(10, Math.floor(limit)));
  const [claimRows, activityRows] = await Promise.all([
    db.select().from(cpSoulRealmClaims).orderBy(desc(cpSoulRealmClaims.claimedAt)).limit(safeLimit),
    db.select().from(cpSoulRealmActivities).orderBy(desc(cpSoulRealmActivities.createdAt)).limit(safeLimit),
  ]);

  const uids = Array.from(
    new Set([
      ...claimRows.map((c) => c.claimedByUid),
      ...activityRows.map((a) => a.actorUid),
    ])
  );
  const [uidMap, profRows] = await Promise.all([
    uids.length > 0 ? mapUidsToPublicIds(uids) : Promise.resolve({} as Record<string, string>),
    uids.length > 0
      ? db
          .select({ userUid: profiles.userUid, displayName: profiles.displayName })
          .from(profiles)
          .where(inArray(profiles.userUid, uids))
      : Promise.resolve([]),
  ]);
  const nameByUid = new Map(profRows.map((p) => [p.userUid, p.displayName]));

  return {
    ok: true as const,
    claims: claimRows.map((c) => ({
      id: c.id,
      relationshipId: c.relationshipId,
      rewardKey: c.rewardKey,
      levelRequired: c.levelRequired,
      claimedByPublicId: uidMap[c.claimedByUid] || c.claimedByUid,
      claimedByName: nameByUid.get(c.claimedByUid) || 'Player',
      rewardPayload: c.rewardPayload ?? {},
      claimedAt: c.claimedAt.toISOString(),
    })),
    activities: activityRows.map((a) => ({
      id: a.id,
      relationshipId: a.relationshipId,
      actorPublicId: uidMap[a.actorUid] || a.actorUid,
      actorName: nameByUid.get(a.actorUid) || 'Player',
      activityType: a.activityType,
      activityKey: a.activityKey,
      expAwarded: a.expAwarded,
      coinCost: a.coinCost,
      metadata: a.metadata ?? {},
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

export async function listAdminCpProposals(statusFilter?: string, limit = 80) {
  const safeLimit = Math.min(200, Math.max(10, Math.floor(limit)));
  const rows = await db
    .select()
    .from(cpProposals)
    .where(statusFilter && statusFilter !== 'all' ? eq(cpProposals.status, statusFilter) : undefined)
    .orderBy(desc(cpProposals.createdAt))
    .limit(safeLimit);

  const uids = Array.from(new Set(rows.flatMap((r) => [r.fromUid, r.toUid])));
  const [uidMap, profRows] = await Promise.all([
    uids.length > 0 ? mapUidsToPublicIds(uids) : Promise.resolve({} as Record<string, string>),
    uids.length > 0
      ? db.select({ userUid: profiles.userUid, displayName: profiles.displayName, photoUrl: profiles.photoUrl }).from(profiles).where(inArray(profiles.userUid, uids))
      : Promise.resolve([]),
  ]);
  const profByUid = new Map(profRows.map((p) => [p.userUid, p]));

  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    fromPublicId: uidMap[r.fromUid] || r.fromUid,
    fromName: profByUid.get(r.fromUid)?.displayName || 'Player',
    fromPhotoUrl: profByUid.get(r.fromUid)?.photoUrl ?? null,
    toPublicId: uidMap[r.toUid] || r.toUid,
    toName: profByUid.get(r.toUid)?.displayName || 'Player',
    toPhotoUrl: profByUid.get(r.toUid)?.photoUrl ?? null,
    ringItemId: r.ringItemId ?? `ring-${r.ringNumber}`,
    ringNumber: r.ringNumber,
    ringName: r.ringName,
    note: r.note ?? '',
    giftId: r.giftId ?? null,
    giftName: r.giftName ?? null,
    giftReserved: r.giftReserved,
    pairGuardCharm: r.pairGuardCharm ?? 0,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    respondedAt: r.respondedAt ? r.respondedAt.toISOString() : null,
  }));
}

export async function listAdminCpRelationships(statusFilter?: string, limit = 80) {
  const safeLimit = Math.min(200, Math.max(10, Math.floor(limit)));
  const rows = await db
    .select()
    .from(cpRelationships)
    .where(statusFilter && statusFilter !== 'all' ? eq(cpRelationships.status, statusFilter) : undefined)
    .orderBy(desc(cpRelationships.startedAt))
    .limit(safeLimit);

  const uids = Array.from(new Set(rows.flatMap((r) => [r.userAUid, r.userBUid])));
  const [uidMap, profRows] = await Promise.all([
    uids.length > 0 ? mapUidsToPublicIds(uids) : Promise.resolve({} as Record<string, string>),
    uids.length > 0
      ? db.select({ userUid: profiles.userUid, displayName: profiles.displayName, photoUrl: profiles.photoUrl }).from(profiles).where(inArray(profiles.userUid, uids))
      : Promise.resolve([]),
  ]);
  const profByUid = new Map(profRows.map((p) => [p.userUid, p]));

  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    userAPublicId: uidMap[r.userAUid] || r.userAUid,
    userAName: profByUid.get(r.userAUid)?.displayName || 'Player',
    userAPhotoUrl: profByUid.get(r.userAUid)?.photoUrl ?? null,
    userBPublicId: uidMap[r.userBUid] || r.userBUid,
    userBName: profByUid.get(r.userBUid)?.displayName || 'Player',
    userBPhotoUrl: profByUid.get(r.userBUid)?.photoUrl ?? null,
    ringNumber: r.ringNumber,
    ringName: r.ringName,
    cpCharm: r.cpCharm ?? 0,
    soulRealmExp: Number(r.soulRealmExp ?? 0),
    soulRealmLevel: r.soulRealmLevel ?? 1,
    islandTheme: r.islandTheme ?? 'celestial_meadow',
    equippedPetId: r.equippedPetId ?? null,
    checkinStreak: r.checkinStreak ?? 0,
    startedAt: r.startedAt.toISOString(),
    endedAt: r.endedAt ? r.endedAt.toISOString() : null,
  }));
}

export async function adminInterveneCpRelationship(
  actorUid: string,
  actorRole: string,
  relationshipId: string,
  payload: { action: 'adjust_exp' | 'end_relationship'; expDelta?: number; reason?: string }
) {
  const [rel] = await db
    .select()
    .from(cpRelationships)
    .where(eq(cpRelationships.id, relationshipId))
    .limit(1);
  if (!rel) {
    throw new Error('CP relationship not found.');
  }

  const reason = String(payload.reason ?? '').trim().slice(0, 200) || 'Admin intervention';

  if (payload.action === 'adjust_exp') {
    const delta = Math.floor(Number(payload.expDelta ?? 0));
    if (!Number.isFinite(delta) || delta === 0) {
      throw new Error('Provide a non-zero EXP delta.');
    }
    const res = await addCpSoulRealmExpAtomic({
      relationshipId: rel.id,
      actorUid,
      delta,
      source: 'admin_adjust',
      referenceId: reason,
      idempotencyKey: `admin_exp:${rel.id}:${Date.now()}:${crypto.randomBytes(3).toString('hex')}`,
    });
    await writeCpAudit(actorUid, actorRole, 'cp_relationship_exp_adjusted', 'cp_relationship', rel.id, {
      delta,
      reason,
      expAfter: res.expAfter,
      levelAfter: res.levelAfter,
    });
    return { ok: true, action: 'adjust_exp' as const, result: res, userAUid: rel.userAUid, userBUid: rel.userBUid };
  }

  if (payload.action === 'end_relationship') {
    if (rel.status !== 'active') {
      throw new Error('This CP relationship is already ended.');
    }
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(cpRelationships)
        .set({ status: 'ended', endedByUid: actorUid, endedAt: now })
        .where(eq(cpRelationships.id, rel.id));
      await tx
        .update(profiles)
        .set({ cpPartnerUid: null, updatedAt: now })
        .where(inArray(profiles.userUid, [rel.userAUid, rel.userBUid]));
      await tx.insert(cpHistoryEvents).values({
        relationshipId: rel.id,
        actorUid,
        partnerUid: rel.userBUid,
        eventType: 'admin_ended',
        title: 'CP Ended by Admin',
        detail: `CP relationship ended by Admin (${reason}).`,
        metadata: { reason, ringNumber: rel.ringNumber, ringName: rel.ringName },
      });
    });
    await writeCpAudit(actorUid, actorRole, 'cp_relationship_ended_by_admin', 'cp_relationship', rel.id, {
      userAUid: rel.userAUid,
      userBUid: rel.userBUid,
      reason,
    });
    return { ok: true, action: 'end_relationship' as const, userAUid: rel.userAUid, userBUid: rel.userBUid };
  }

  throw new Error('Unsupported intervention action.');
}

export async function listAdminCpAuditLogs(limit = 60) {
  const rows = await db
    .select()
    .from(auditLogs)
    .where(sql`${auditLogs.action} LIKE 'cp_%'`)
    .orderBy(desc(auditLogs.createdAt))
    .limit(Math.min(200, Math.max(10, limit)));

  return rows.map((r) => ({
    id: r.id,
    actorUid: r.actorUid,
    actorRole: r.actorRole,
    action: r.action,
    targetType: r.targetType,
    targetId: r.targetId,
    details: r.details ?? {},
    createdAt: r.createdAt.toISOString(),
  }));
}
