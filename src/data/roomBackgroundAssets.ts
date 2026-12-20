import bgMidnightBlack from '../assets/images/room_bg_velocity_royal_1795771428441.webp';
import bgOgRoyalGold from '../assets/images/room_bg_velocity_gold_1795771427901.webp';
import bgOgMidnightPalace from '../assets/images/room_bg_velocity_cyber_1795771427683.webp';
import bgRoyalMarble from '../assets/images/room_bg_velocity_neon_1795771428635.webp';
import bgEmeraldLuxury from '../assets/images/room_bg_velocity_celestial_1795771427938.webp';
import bgOgLegendary from '../assets/images/room_bg_velocity_gold_1795771427901.webp';

export const LEGACY_BG_THEME_MIGRATION: Record<string, string> = {
  'bg-velocity-royal': 'bg-lv1-midnight-black',
  'bg-velocity-neon': 'bg-lv3-deep-ocean',
  'bg-velocity-gold': 'bg-lv6-og-royal-gold',
  'bg-velocity-cyber': 'bg-lv10-og-midnight-palace',
  'bg-velocity-celestial': 'bg-lv12-emerald-luxury',
  'bg-nebula': 'bg-lv1-midnight-black',
  'bg-aurora': 'bg-lv3-deep-ocean',
  'bg-saffron': 'bg-lv6-og-royal-gold',
  'bg-golden': 'bg-lv6-og-royal-gold',
  'bg-emerald': 'bg-lv12-emerald-luxury',
  'bg-crimson': 'bg-lv8-velvet-purple',
  'bg-river': 'bg-lv14-og-silver-edition',
  'theme-aurora': 'bg-lv3-deep-ocean',
  'theme-golden': 'bg-lv6-og-royal-gold',
  'theme-river': 'bg-lv14-og-silver-edition',
};

const ROOM_BACKGROUND_IMAGES: Record<string, string> = {
  'bg-lv1-midnight-black': bgMidnightBlack,
  'bg-lv1-royal-charcoal': bgMidnightBlack,
  'bg-lv2-og-classic': bgMidnightBlack,
  'bg-lv3-deep-ocean': bgOgMidnightPalace,
  'bg-lv3-imperial-grey': bgRoyalMarble,
  'bg-lv6-og-royal-gold': bgOgRoyalGold,
  'bg-lv8-velvet-purple': bgOgMidnightPalace,
  'bg-lv10-og-midnight-palace': bgOgMidnightPalace,
  'bg-lv12-emerald-luxury': bgEmeraldLuxury,
  'bg-lv14-og-silver-edition': bgRoyalMarble,
  'bg-lv16-royal-marble': bgRoyalMarble,
  'bg-lv18-og-platinum': bgOgLegendary,
  'bg-lv22-dark-sapphire': bgOgMidnightPalace,
  'bg-lv24-og-imperial': bgOgRoyalGold,
  'bg-lv26-black-diamond': bgRoyalMarble,
  'bg-lv28-og-elite': bgOgLegendary,
  'bg-lv29-royal-obsidian': bgMidnightBlack,
  'bg-lv30-og-legendary': bgOgLegendary,
};

export const BRANDED_ROOM_BACKGROUND_IDS = new Set<string>([
  'bg-lv2-og-classic',
  'bg-lv6-og-royal-gold',
  'bg-lv10-og-midnight-palace',
  'bg-lv14-og-silver-edition',
  'bg-lv18-og-platinum',
  'bg-lv24-og-imperial',
  'bg-lv28-og-elite',
  'bg-lv30-og-legendary',
]);

export function normalizeRoomBgThemeId(themeId?: string | null): string {
  if (!themeId) return 'bg-lv1-midnight-black';
  return LEGACY_BG_THEME_MIGRATION[themeId] ?? themeId;
}

export function resolveRoomBackgroundImage(themeId?: string | null, explicitImageUrl?: string | null): string | undefined {
  if (explicitImageUrl && explicitImageUrl.trim()) return explicitImageUrl.trim();
  const normalized = normalizeRoomBgThemeId(themeId);
  return ROOM_BACKGROUND_IMAGES[normalized] ?? bgMidnightBlack;
}

export function isRoomBackgroundBranded(themeId?: string | null, explicitIsBranded?: boolean): boolean {
  if (typeof explicitIsBranded === 'boolean') return explicitIsBranded;
  const normalized = normalizeRoomBgThemeId(themeId);
  return BRANDED_ROOM_BACKGROUND_IDS.has(normalized);
}
