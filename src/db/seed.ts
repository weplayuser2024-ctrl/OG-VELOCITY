import { eq, gt } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminPermissionSets,
  animatedSeatStyles,
  charmRecords,
  coinPackages,
  events,
  gifts,
  grandOffers,
  paymentQrVersions,
  platformSettings,
  profiles,
  rankings,
  rolesPermissions,
  roomBackgrounds,
  roomLevelConfigs,
  shopItems,
  tasks,
  users,
  vipMemberships,
  vipPackages,
  vipPointLedger,
  vipProgressionRules,
  voiceRooms,
} from './schema.ts';

export const DEFAULT_VIP_DECAY_CONFIG = {
  enabled: true,
  graceDays: 15,
  mode: 'fixed' as 'fixed' | 'percent',
  dailyAmount: 50,
  dailyPercent: 5,
};

export const PERMANENT_UPI_CONFIG = {
  accountName: 'Imamuddin',
  upiId: '9871913389@yespop',
  provider: 'YesPop',
  customQrDataUrl: null as string | null,
  active: true,
  screens: ['coins', 'vip'] as string[],
  currentVersionId: 1,
  note: 'Scan & Pay via any UPI app (PhonePe, GPay, Paytm, BHIM), then submit your 12-digit UTR & screenshot for verification.',
};

export const DEFAULT_APP_CONFIG = {
  appName: 'OG VELOCITY',
  tagline: '4K Multiplayer Voice Squads, Social Rooms & Arcade',
  maintenanceMode: false,
  maintenanceMessage: 'OG VELOCITY is undergoing scheduled maintenance. Please check back shortly.',
  features: {
    voiceRooms: true,
    games: true,
    moments: true,
    shop: true,
    cpProposals: true,
  },
  voiceRoomLimits: {
    maxRoomsPerUser: 1,
    maxRoomLevel: 30,
    allowedCapacities: [10, 15],
    defaultCapacity: 10,
  },
  voiceRoomPts: {
    enabled: true,
    joinPts: 50,
    activeMinutePts: 40,
    chatPts: 15,
    emotePts: 10,
    giftPtsPer100Coins: 25,
    cooldownSeconds: 15,
    dailyUserCap: 5000,
  },
  charmRankingConfig: {
    weeklyEnabled: true,
    monthlyEnabled: true,
    overallEnabled: true,
    topLimit: 50,
  },
  homeBanner: {
    headline: 'Live Voice Rooms & Multiplayer Arena',
    subheadline: 'Real players, live WebRTC voice stages, and verified community rankings.',
  },
  profileDefaults: {
    defaultCountry: 'India',
    defaultBio: '',
  },
  supportInfo: {
    supportEmail: 'support@ogvelocity.xyz',
    supportNote: 'Report issues or submit payment inquiries through official in-app support.',
  },
  androidApp: {
    apkUrl: '',
    version: '1.0.0',
    fileSize: '28.4 MB',
    minAndroidVersion: 'Android 8.0+ (API 26)',
    releaseNotes: 'Initial OG VELOCITY Android APK release with live Voice Rooms, Multiplayer Games, and synchronized profiles.',
    updatedAt: null as string | null,
  },
};

export const DEFAULT_APP_THEME_CONFIG = {
  light: {
    bgGradient: 'linear-gradient(180deg, #F8F6FF 0%, #F1EEFF 52%, #EAEBF8 100%)',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(139, 92, 246, 0.14)',
    primaryAccent: '#7C3AED',
    secondaryAccent: '#6366F1',
    buttonGradient: 'linear-gradient(90deg, #6D28D9 0%, #8B5CF6 100%)',
    textPrimary: '#1E1B4B',
    textSecondary: '#64748B',
    navbarBg: 'rgba(255, 255, 255, 0.96)',
  },
  dark: {
    bgGradient: 'linear-gradient(180deg, #0D1021 0%, #14172E 52%, #0B0E1A 100%)',
    cardBg: 'rgba(25, 28, 52, 0.92)',
    cardBorder: 'rgba(167, 139, 250, 0.18)',
    primaryAccent: '#A78BFA',
    secondaryAccent: '#38BDF8',
    buttonGradient: 'linear-gradient(90deg, #7C3AED 0%, #6366F1 100%)',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    navbarBg: 'rgba(17, 20, 40, 0.96)',
  },
  publishedAt: null as string | null,
  updatedAt: null as string | null,
  updatedByUid: 'system',
};

export const DEFAULT_HOME_BANNERS = [
  {
    id: 'banner-join-room',
    title: 'Play Together\nMake New Friends',
    badgeText: 'Voice Chat Platform',
    description: 'Join live HD voice stages, team up & vibe together',
    buttonText: 'Join Now',
    imageUrl: '/assets/banners/poster_join_room.jpg',
    destination: 'rooms' as const,
    enabled: true,
    sortOrder: 1,
    startsAt: null as string | null,
    endsAt: null as string | null,
  },
  {
    id: 'banner-grand-offer',
    title: 'Grand Offer\nVIP & Coin Bundles',
    badgeText: 'Limited Time Deal',
    description: 'Exclusive discounted coin packs, VIP & combo rewards',
    buttonText: 'View Offers',
    imageUrl: '/assets/banners/poster_grand_offer.jpg',
    destination: 'grand_offer' as const,
    enabled: true,
    sortOrder: 2,
    startsAt: null as string | null,
    endsAt: null as string | null,
  },
  {
    id: 'banner-events',
    title: 'Festival Events\nWin Exclusive Prizes',
    badgeText: 'Live Events',
    description: 'Join active tournaments & claim rings, frames & coins',
    buttonText: 'Explore Events',
    imageUrl: '/assets/banners/poster_events.jpg',
    destination: 'events' as const,
    enabled: true,
    sortOrder: 3,
    startsAt: null as string | null,
    endsAt: null as string | null,
  },
];

export const DEFAULT_GRAND_OFFERS = [
  {
    id: 'offer-starter-vip-combo',
    title: 'Royal Starter VIP + Coins Combo',
    subtitle: 'Best Value Welcome Bundle',
    description: 'Includes 2,500,000 Coins, 30 Days VIP 1 Activation, plus a 3-day Sapphire Crown Frame!',
    offerType: 'coins_vip_combo',
    posterUrl: '/assets/banners/poster_grand_offer.jpg',
    originalPriceInr: 499,
    priceInr: 249,
    coinsAmount: 2_500_000,
    vipLevel: 1,
    vipDays: 30,
    extraRewards: [
      { id: 'rew-frame-1', rewardType: 'frame', label: 'Royal Sapphire Crown Frame (3d)', itemId: 'frame-1', durationDays: 3 },
    ],
    purchaseLimit: 2,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'offer-super-coins-pack',
    title: 'Mega Festive 10M Coin Vault',
    subtitle: '40% Off Flash Recharge',
    description: 'Massive 10,000,000 Coin drop at special Grand Offer pricing with Royal Crown Tag Token.',
    offerType: 'coins_cosmetics_combo',
    posterUrl: '/assets/banners/poster_grand_offer.jpg',
    originalPriceInr: 999,
    priceInr: 599,
    coinsAmount: 10_000_000,
    vipLevel: 0,
    vipDays: 0,
    extraRewards: [
      { id: 'rew-token-2', rewardType: 'inventory_item', label: 'Royal Crown Tag Token', itemId: 'token-2' },
    ],
    purchaseLimit: 3,
    active: true,
    sortOrder: 2,
  },
];

export const VIP_PROGRESSION_SEED = [
  { level: 1, title: 'Initiate VIP', requiredPoints: 5000, stepPoints: 5000, badgeColor: '#38BDF8', benefits: ['5K VIP Points', 'Active VIP 1 Crest', 'VIP Room Entry Tag'] },
  { level: 2, title: 'Azure Guard', requiredPoints: 15000, stepPoints: 10000, badgeColor: '#60A5FA', benefits: ['15K VIP Points', 'Azure Chat Accent'] },
  { level: 3, title: 'Emerald Noble', requiredPoints: 30000, stepPoints: 15000, badgeColor: '#34D399', benefits: ['30K VIP Points', 'Emerald Aura Frame'] },
  { level: 4, title: 'Amethyst Baron', requiredPoints: 50000, stepPoints: 20000, badgeColor: '#A78BFA', benefits: ['50K VIP Points', 'Amethyst Entrance Ribbon'] },
  { level: 5, title: 'Crimson Knight', requiredPoints: 100000, stepPoints: 50000, badgeColor: '#FB7185', benefits: ['100K VIP Points', 'Crimson Mic Halo'] },
  { level: 6, title: 'Solar Viscount', requiredPoints: 200000, stepPoints: 100000, badgeColor: '#FBBF24', benefits: ['200K VIP Points', 'VIP 6 Priority Seat Entry', 'Golden Profile Showcase'] },
  { level: 7, title: 'Solaris Earl', requiredPoints: 350000, stepPoints: 150000, badgeColor: '#F59E0B', benefits: ['350K VIP Points', 'VIP 7 Animated Crest', 'Custom Name Glow'] },
  { level: 8, title: 'Celestial Marquis', requiredPoints: 500000, stepPoints: 150000, badgeColor: '#22D3EE', benefits: ['500K VIP Points', 'VIP 8 Entrance Banner', 'Room XP Boost 1.5x'] },
  { level: 9, title: 'Starlight Duke', requiredPoints: 750000, stepPoints: 250000, badgeColor: '#818CF8', benefits: ['750K VIP Points', 'VIP 9 Starlight Frame', 'Private Lounge Flair'] },
  { level: 10, title: 'Imperial Crown', requiredPoints: 1000000, stepPoints: 250000, badgeColor: '#F43F5E', benefits: ['1M VIP Points', 'VIP 10 Crown Seal', 'Imperial Seat Highlight'] },
  { level: 11, title: 'Aether Archduke', requiredPoints: 1500000, stepPoints: 500000, badgeColor: '#C084FC', benefits: ['1.5M VIP Points', 'VIP 11 Dual-Glow Name', 'Custom Gift Creation'] },
  { level: 12, title: 'Eclipse Monarch', requiredPoints: 2500000, stepPoints: 1000000, badgeColor: '#FDE047', benefits: ['2.5M VIP Points', 'VIP 12 Dual-Color Nameplate', 'Eclipse Entry Spark'] },
  { level: 13, title: 'Astral Emperor', requiredPoints: 4000000, stepPoints: 1500000, badgeColor: '#38BDF8', benefits: ['4M VIP Points', 'VIP 13 Astral Crest', 'Extended Emote Deck'] },
  { level: 14, title: 'Mythic Overlord', requiredPoints: 6000000, stepPoints: 2000000, badgeColor: '#FB923C', benefits: ['6M VIP Points', 'VIP 14 Mythic Halo', 'Pre-Sovereign Aura'] },
  { level: 15, title: 'Sovereign Apex', requiredPoints: 9000000, stepPoints: 3000000, badgeColor: '#FACC15', benefits: ['9M VIP Points', 'VIP 15 Full-Screen Entrance', 'Guard List Privacy'] },
  { level: 16, title: 'Celestial Sovereign', requiredPoints: 12000000, stepPoints: 3000000, badgeColor: '#A855F7', benefits: ['12M VIP Points', 'VIP 16 Celestial Wings', 'Prismatic Name Aura'] },
  { level: 17, title: 'Eternal Emperor', requiredPoints: 18000000, stepPoints: 6000000, badgeColor: '#EC4899', benefits: ['18M VIP Points', 'VIP 17 Eternal Seal', 'Royal Entrance Fanfare'] },
  { level: 18, title: 'Cosmic Legend', requiredPoints: 25000000, stepPoints: 7000000, badgeColor: '#22D3EE', benefits: ['25M VIP Points', 'VIP 18 Cosmic Legend Crown', 'All High-Tier Perks'] },
  { level: 19, title: 'Royal Crimson', requiredPoints: 35000000, stepPoints: 10000000, badgeColor: '#E11D48', benefits: ['35M VIP Points', 'Royal Crimson & Platinum Gold Crown', 'Global Moment Broadcast'] },
  { level: 20, title: 'Cosmic Sovereign', requiredPoints: 45000000, stepPoints: 10000000, badgeColor: '#A855F7', benefits: ['45M VIP Points', 'Max VIP 20 Cosmic Obsidian Sovereign', 'All Supreme Exclusive Perks'] },
];

export const DEFAULT_SHOP_ITEMS_SEED = [
  { id: 'ring-1', name: 'Phoenix Crimson Crown Ring', category: 'ring', priceCoins: 600_000, previewColor: '#EF4444', description: 'Golden royal band with blazing crimson phoenix wings and ruby gems.', ringNumber: 1, styleVariant: 'Royal', sortOrder: 1 },
  { id: 'ring-2', name: 'Frost Angel Wing Ring', category: 'ring', priceCoins: 750_000, previewColor: '#38BDF8', description: 'Frost silver crown flanked by luminous azure angel wings.', ringNumber: 2, styleVariant: 'Royal', sortOrder: 2 },
  { id: 'ring-3', name: 'Neon Orbit Heart Ring', category: 'ring', priceCoins: 900_000, previewColor: '#E879F9', description: 'Faceted magenta crystal heart orbited by glowing neon violet rings.', ringNumber: 3, styleVariant: 'Special Rings', sortOrder: 3 },
  { id: 'ring-4', name: 'Obsidian Valkyrie Wing Ring', category: 'ring', priceCoins: 1_050_000, previewColor: '#A855F7', description: 'Obsidian feathered crown ring inlaid with a deep amethyst crest.', ringNumber: 4, styleVariant: 'Royal', sortOrder: 4 },
  { id: 'ring-5', name: 'Velvet Rose Petals Ring', category: 'ring', priceCoins: 1_200_000, previewColor: '#FB7185', description: '24K gold band crowned with a blooming crimson rose and drifting petals.', ringNumber: 5, styleVariant: 'Luxury', sortOrder: 5 },
  { id: 'ring-6', name: 'Neko Paw Amethyst Ring', category: 'ring', priceCoins: 1_400_000, previewColor: '#C084FC', description: 'Playful white kitty cradling a glowing amethyst paw ring.', ringNumber: 6, styleVariant: 'Special Rings', sortOrder: 6 },
  { id: 'ring-7', name: 'Solar Flame Dragon Ring', category: 'ring', priceCoins: 1_600_000, previewColor: '#F97316', description: 'Sculpted golden fire dragon coiling around an eternal solar band.', ringNumber: 7, styleVariant: 'Luxury', sortOrder: 7 },
  { id: 'ring-8', name: 'Azure Morpho Butterfly Ring', category: 'ring', priceCoins: 1_850_000, previewColor: '#3B82F6', description: 'Iridescent cobalt morpho butterfly shimmering on a platinum band.', ringNumber: 8, styleVariant: 'Luxury', sortOrder: 8 },
  { id: 'ring-9', name: 'Cosmic Saturn Nebula Ring', category: 'ring', priceCoins: 2_100_000, previewColor: '#818CF8', description: 'Astral nebula orb encircled by twin golden starlight rings.', ringNumber: 9, styleVariant: 'Special Rings', sortOrder: 9 },
  { id: 'ring-10', name: 'Seraphic Halo Wings Ring', category: 'ring', priceCoins: 2_400_000, previewColor: '#93C5FD', description: 'Radiant seraphic angel wings crowned with a golden halo and sapphire.', ringNumber: 10, styleVariant: 'VIP', sortOrder: 10 },
  { id: 'ring-11', name: 'Royal Amethyst Tiara Ring', category: 'ring', priceCoins: 2_750_000, previewColor: '#A855F7', description: 'Sovereign silver tiara ring crowned with faceted ice sapphires.', ringNumber: 11, styleVariant: 'Royal', sortOrder: 11 },
  { id: 'ring-12', name: 'Glacial Snowflake Crown Ring', category: 'ring', priceCoins: 3_100_000, previewColor: '#67E8F9', description: 'Precision-cut frost snowflake ring radiating winter diamond sparkles.', ringNumber: 12, styleVariant: 'VIP', sortOrder: 12 },
  { id: 'ring-13', name: 'Midnight Thorn Rose Ring', category: 'ring', priceCoins: 3_500_000, previewColor: '#7E22CE', description: 'Thorny silver band blooming with midnight violet roses.', ringNumber: 13, styleVariant: 'Luxury', sortOrder: 13 },
  { id: 'ring-14', name: 'Cyber Equalizer Pulse Ring', category: 'ring', priceCoins: 4_000_000, previewColor: '#22D3EE', description: 'Neon cyan-magenta soundwave equalizer ring with a luminous music note.', ringNumber: 14, styleVariant: 'Special Rings', sortOrder: 14 },
  { id: 'ring-15', name: 'Emerald Bamboo Panda Ring', category: 'ring', priceCoins: 4_500_000, previewColor: '#4ADE80', description: 'Charming panda perched atop a jade-accented silver bamboo band.', ringNumber: 15, styleVariant: 'VIP', sortOrder: 15 },
  { id: 'ring-16', name: 'Shooting Starlight Sovereign Ring', category: 'ring', priceCoins: 5_000_000, previewColor: '#FDE047', description: 'Supreme 5M golden comet starlight ring for eternal CP royalty.', ringNumber: 16, styleVariant: 'VIP', sortOrder: 16 },
  { id: 'token-1', name: 'Paper Airplane Token', category: 'token', priceCoins: 1_500, previewColor: '#38BDF8', description: 'Luminous azure paper airplane Tag Token (+300 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_1.webp', styleVariant: 'Tag Token', sortOrder: 17 },
  { id: 'token-2', name: 'Royal Crown Token', category: 'token', priceCoins: 5_000, previewColor: '#F59E0B', description: 'Crimson & gold jeweled Royal Crown Tag Token (+1,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_2.webp', styleVariant: 'Tag Token', sortOrder: 18 },
  { id: 'token-3', name: 'Winged Heart Crown Token', category: 'token', priceCoins: 6_000, previewColor: '#C084FC', description: 'Seraphic white wings with amethyst crystal heart & crown (+1,200 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_3.webp', styleVariant: 'Tag Token', sortOrder: 19 },
  { id: 'token-4', name: 'Fire Dragon Token', category: 'token', priceCoins: 8_000, previewColor: '#F97316', description: 'Blazing obsidian flame dragon Tag Token (+1,600 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_4.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'token-5', name: 'Blue Butterfly Token', category: 'token', priceCoins: 10_000, previewColor: '#60A5FA', description: 'Iridescent sapphire morpho butterfly Tag Token (+2,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_5.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'token-6', name: 'Supercar Token', category: 'token', priceCoins: 15_000, previewColor: '#22D3EE', description: 'Neon hypercar Tag Token (+3,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_6.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'token-7', name: 'Sportbike Token', category: 'token', priceCoins: 15_000, previewColor: '#EF4444', description: 'Blazing scarlet racing superbike Tag Token (+3,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_7.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'token-8', name: 'Fairy Castle Token', category: 'token', priceCoins: 20_000, previewColor: '#A855F7', description: 'Starlight sky citadel Tag Token (+4,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_8.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'token-9', name: 'Crowned Lion Token', category: 'token', priceCoins: 25_000, previewColor: '#FBBF24', description: 'Roaring sovereign golden lion Tag Token (+5,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_9.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'token-10', name: 'Rainbow Unicorn Token', category: 'token', priceCoins: 30_000, previewColor: '#E879F9', description: 'Mythic prismatic Rainbow Unicorn Tag Token (+6,000 Charm when accepted).', imageUrl: '/assets/cutouts/tokens/token_10.webp', styleVariant: 'Tag Token', sortOrder: 20 },
  { id: 'frame-1', name: 'Royal Sapphire Crown Frame', category: 'frame', priceCoins: 200_000, previewColor: '#38BDF8', description: 'Blue-winged sovereign crown framing your mic seat & DP.', seatFrameNumber: 1, durationDays: 3, sortOrder: 21 },
  { id: 'frame-2', name: 'Diamond Ice Crystal Frame', category: 'frame', priceCoins: 300_000, previewColor: '#67E8F9', description: 'Glacial crystalline frost halo crowned with an ice diamond.', seatFrameNumber: 2, durationDays: 3, sortOrder: 22 },
  { id: 'frame-3', name: 'Crimson Rose Wreath Frame', category: 'frame', priceCoins: 400_000, previewColor: '#EF4444', description: 'Velvet red roses twined around a golden royal wreath.', seatFrameNumber: 3, durationDays: 3, sortOrder: 23 },
  { id: 'frame-4', name: 'Winged Star Crest Frame', category: 'frame', priceCoins: 500_000, previewColor: '#FBBF24', description: 'Golden laurel & azure wings topped with a champion star.', seatFrameNumber: 4, durationDays: 3, sortOrder: 24 },
  { id: 'frame-5', name: 'Amethyst Dragon Coil Frame', category: 'frame', priceCoins: 600_000, previewColor: '#A855F7', description: 'Fierce neon-purple cyber dragon coiling around your seat.', seatFrameNumber: 5, durationDays: 3, sortOrder: 25 },
  { id: 'frame-6', name: 'Sakura Neko Ears Frame', category: 'frame', priceCoins: 700_000, previewColor: '#F472B6', description: 'Playful glowing pink cat ears and paw gems.', seatFrameNumber: 6, durationDays: 3, sortOrder: 26 },
  { id: 'frame-7', name: 'Solar Flame Dragon Frame', category: 'frame', priceCoins: 800_000, previewColor: '#F97316', description: 'Blazing golden-crimson fire dragon circling your portrait.', seatFrameNumber: 7, durationDays: 3, sortOrder: 27 },
  { id: 'frame-8', name: 'Azure Morpho Garden Frame', category: 'frame', priceCoins: 900_000, previewColor: '#3B82F6', description: 'Luminous blue butterflies & sakura blossoms on your mic.', seatFrameNumber: 8, durationDays: 3, sortOrder: 28 },
  { id: 'frame-9', name: 'Seraphic Halo Wings Frame', category: 'frame', priceCoins: 1_000_000, previewColor: '#FDE68A', description: 'White angel wings and golden star halo.', seatFrameNumber: 9, durationDays: 3, sortOrder: 29 },
  { id: 'frame-10', name: 'Obsidian Ruby Crown Frame', category: 'frame', priceCoins: 1_100_000, previewColor: '#DC2626', description: 'Gothic silver-steel crown encrusted with dark rubies.', seatFrameNumber: 10, durationDays: 3, sortOrder: 30 },
  { id: 'frame-11', name: 'Bamboo Panda Guardian Frame', category: 'frame', priceCoins: 1_200_000, previewColor: '#4ADE80', description: 'Adorable bamboo panda hugging your voice seat.', seatFrameNumber: 11, durationDays: 3, sortOrder: 31 },
  { id: 'frame-12', name: 'Valkyrie Wing Crest Frame', category: 'frame', priceCoins: 1_300_000, previewColor: '#9333EA', description: 'Crystal violet valkyrie wings with silver chains.', seatFrameNumber: 12, durationDays: 3, sortOrder: 32 },
  { id: 'frame-13', name: 'Sovereign Golden Stars Frame', category: 'frame', priceCoins: 1_400_000, previewColor: '#F59E0B', description: 'Radiant constellation of 24K golden stars.', seatFrameNumber: 13, durationDays: 3, sortOrder: 33 },
  { id: 'frame-14', name: 'Tidal Dolphin Wave Frame', category: 'frame', priceCoins: 1_500_000, previewColor: '#0EA5E9', description: 'Ocean crest wave with a leaping luminous dolphin.', seatFrameNumber: 14, durationDays: 3, sortOrder: 34 },
  { id: 'frame-15', name: 'Blossom Sakura Ring Frame', category: 'frame', priceCoins: 1_600_000, previewColor: '#EC4899', description: 'Full ring of radiant spring sakura petals.', seatFrameNumber: 15, durationDays: 3, sortOrder: 35 },
  { id: 'frame-16', name: 'Neon DJ Beats Frame', category: 'frame', priceCoins: 1_700_000, previewColor: '#38BDF8', description: 'Glowing cyber headphones & music equalizer waves.', seatFrameNumber: 16, durationDays: 3, sortOrder: 36 },
  { id: 'frame-17', name: 'Kitsune Blossom Mask Frame', category: 'frame', priceCoins: 1_800_000, previewColor: '#F43F5E', description: 'Mystic scarlet kitsune spirit mask & camellia flowers.', seatFrameNumber: 17, durationDays: 3, sortOrder: 37 },
  { id: 'frame-18', name: 'Imperial Lion Laurel Frame', category: 'frame', priceCoins: 1_900_000, previewColor: '#D97706', description: 'Crowned golden lion crest wreathed in victory laurels.', seatFrameNumber: 18, durationDays: 3, sortOrder: 38 },
  { id: 'frame-19', name: 'Pink Ribbon Heart Frame', category: 'frame', priceCoins: 1_950_000, previewColor: '#F472B6', description: 'Floating heart-shaped pink aura tied with a satin bow.', seatFrameNumber: 19, durationDays: 3, sortOrder: 39 },
  { id: 'frame-20', name: 'Immortal Phoenix Crest Frame', category: 'frame', priceCoins: 2_000_000, previewColor: '#FBBF24', description: 'Supreme blazing golden phoenix wings for room legends.', seatFrameNumber: 20, durationDays: 3, sortOrder: 40 },
  { id: 'entry-golden-flame', name: 'Golden Flame Entry', category: 'entry', priceCoins: 80_000, previewColor: '#FBBF24', description: 'Blazing golden flame ribbon with your VIP badge & colored name.', styleVariant: 'flame', sortOrder: 41 },
  { id: 'entry-throne', name: 'Royal Throne Entry', category: 'entry', priceCoins: 140_000, previewColor: '#EF4444', description: 'Grand imperial throne entrance alert across the room.', styleVariant: 'throne', sortOrder: 42 },
  { id: 'entry-car', name: 'Luxury Car Entry', category: 'entry', priceCoins: 180_000, previewColor: '#38BDF8', description: 'Sleek neon supercar streaks across the stage on VIP entry.', styleVariant: 'car', sortOrder: 43 },
  { id: 'entry-river', name: 'Crystal River Entry', category: 'entry', priceCoins: 160_000, previewColor: '#22D3EE', description: 'Shimmering azure river wave banner announces your arrival.', styleVariant: 'river', sortOrder: 44 },
  { id: 'entry-golden-palace', name: 'Golden Place Entry', category: 'entry', priceCoins: 240_000, previewColor: '#FDE047', description: 'Radiant Golden Place archway entrance with royal sparkles.', styleVariant: 'golden-palace', sortOrder: 45 },
  { id: 'entry-crab', name: 'Red Crab Entry', category: 'entry', priceCoins: 110_000, previewColor: '#F97316', description: 'Playful neon coral crab entrance spectacle.', styleVariant: 'crab', sortOrder: 46 },
  { id: 'seatfx-blazing-fire', name: 'Blazing Fire Seat FX', category: 'seat-fx', priceCoins: 95_000, previewColor: '#F97316', description: 'Blazing amber flames pulsing around your active mic seat.', sortOrder: 47 },
  { id: 'seatfx-astral-halo', name: 'Astral Pulse Seat FX', category: 'seat-fx', priceCoins: 130_000, previewColor: '#38BDF8', description: 'Dual cyan harmonic rings radiating as you speak.', sortOrder: 48 },
  { id: 'room-bg-obsidian-crown', name: 'Obsidian Crown Stage', category: 'room-theme', priceCoins: 180_000, previewColor: '#F59E0B', description: 'Luxury obsidian-gold room stage background usable regardless of Room Level.', durationDays: 7, styleVariant: 'obsidian-gold', sortOrder: 49 },
  { id: 'room-bg-velvet-rose', name: 'Velvet Rose Suite', category: 'room-theme', priceCoins: 240_000, previewColor: '#FB7185', description: 'Deep rose-slate velvet room stage background for intimate voice nights.', durationDays: 15, styleVariant: 'velvet-rose', sortOrder: 50 },
  { id: 'room-bg-imperial-aurora', name: 'Imperial Platinum Lounge', category: 'room-theme', priceCoins: 420_000, previewColor: '#38BDF8', description: 'Permanent luxury platinum marble lounge room theme.', styleVariant: 'platinum-lounge', sortOrder: 51 },
  { id: 'rbubble-royal-gold', name: 'Royal Gold Room Bubble', category: 'room-bubble', priceCoins: 85_000, previewColor: '#FBBF24', description: 'Gilded metallic trim chat bubble for Voice Room chat.', durationDays: 7, styleVariant: 'royal-gold', sortOrder: 52 },
  { id: 'rbubble-cyber-pulse', name: 'Cyber Pulse Room Bubble', category: 'room-bubble', priceCoins: 110_000, previewColor: '#22D3EE', description: 'Neon cyan luminous border chat bubble in Voice Rooms.', durationDays: 7, styleVariant: 'cyber-pulse', sortOrder: 53 },
  { id: 'rbubble-crimson-velvet', name: 'Crimson Velvet Room Bubble', category: 'room-bubble', priceCoins: 160_000, previewColor: '#FB7185', description: 'Rich dark crimson luxury chat bubble for Room chat.', durationDays: 15, styleVariant: 'crimson-velvet', sortOrder: 54 },
  { id: 'rbubble-obsidian-star', name: 'Obsidian Starlight Bubble', category: 'room-bubble', priceCoins: 280_000, previewColor: '#A855F7', description: 'Permanent animated shimmer Room Chat Bubble.', styleVariant: 'obsidian-star', sortOrder: 55 },
  { id: 'pbubble-midnight-gold', name: 'Midnight Gold DM Bubble', category: 'private-bubble', priceCoins: 75_000, previewColor: '#F59E0B', description: 'Refined dark gold-edged Private Chat Bubble visible to both sender & receiver.', durationDays: 7, styleVariant: 'midnight-gold', sortOrder: 56 },
  { id: 'pbubble-sapphire-silk', name: 'Sapphire Silk DM Bubble', category: 'private-bubble', priceCoins: 95_000, previewColor: '#38BDF8', description: 'Deep sapphire translucent DM bubble with silver accent.', durationDays: 7, styleVariant: 'sapphire-silk', sortOrder: 57 },
  { id: 'pbubble-rose-quartz', name: 'Rose Quartz DM Bubble', category: 'private-bubble', priceCoins: 140_000, previewColor: '#F472B6', description: 'Velvet rose-gold Private Chat Bubble for DMs.', durationDays: 15, styleVariant: 'rose-quartz', sortOrder: 58 },
  { id: 'pbubble-imperial-prism', name: 'Imperial Prism DM Bubble', category: 'private-bubble', priceCoins: 260_000, previewColor: '#C084FC', description: 'Permanent luminous prism Private Chat Bubble.', styleVariant: 'imperial-prism', sortOrder: 59 },
];

export const ROOM_LEVEL_CONFIGS_SEED = [
  { level: 1, title: 'Midnight Hall', requiredExp: 0, seatSlots: 10, adminSlots: 2, bgUnlockCount: 2, coOwnerSlots: 0, tier: 1, unlockSummary: '10 Seats · 2 Admins · 2 Room Backgrounds' },
  { level: 2, title: 'OG Classic Hall', requiredExp: 5_000, seatSlots: 10, adminSlots: 3, bgUnlockCount: 3, coOwnerSlots: 0, tier: 1, unlockSummary: '3 Admins · OG Classic Background' },
  { level: 3, title: 'Deep Ocean Hall', requiredExp: 25_000, seatSlots: 10, adminSlots: 5, bgUnlockCount: 4, coOwnerSlots: 0, tier: 1, unlockSummary: '5 Admins · Deep Ocean & Imperial Grey Backgrounds' },
  { level: 4, title: 'Imperial Lounge', requiredExp: 75_000, seatSlots: 10, adminSlots: 6, bgUnlockCount: 4, coOwnerSlots: 0, tier: 1, unlockSummary: '6 Admins · Priority Voice Quality' },
  { level: 5, title: 'Sovereign Tier 2', requiredExp: 300_000, seatSlots: 10, adminSlots: 6, bgUnlockCount: 4, coOwnerSlots: 1, tier: 2, unlockSummary: 'Tier 2 · 1 Co-Owner Slot' },
  { level: 6, title: 'OG Royal Gold Hall', requiredExp: 500_000, seatSlots: 10, adminSlots: 7, bgUnlockCount: 5, coOwnerSlots: 1, tier: 2, unlockSummary: '7 Admins · OG Royal Gold Background' },
  { level: 7, title: 'Gallery Custom Hall', requiredExp: 875_000, seatSlots: 10, adminSlots: 7, bgUnlockCount: 5, coOwnerSlots: 2, tier: 2, unlockSummary: 'Custom Photo Background Upload & Crop + 2nd Co-Owner Slot' },
  { level: 8, title: 'Velvet Purple Hall', requiredExp: 1_500_000, seatSlots: 10, adminSlots: 8, bgUnlockCount: 6, coOwnerSlots: 2, tier: 2, unlockSummary: '8 Admins · Velvet Purple Background' },
  { level: 9, title: 'Velvet Crest Hall', requiredExp: 2_500_000, seatSlots: 10, adminSlots: 8, bgUnlockCount: 6, coOwnerSlots: 2, tier: 2, unlockSummary: 'Enhanced Room Ranking Priority' },
  { level: 10, title: 'OG Midnight Palace', requiredExp: 4_300_000, seatSlots: 15, adminSlots: 9, bgUnlockCount: 7, coOwnerSlots: 2, tier: 3, unlockSummary: 'Tier 3 · 15 Seats · 9 Admins · OG Midnight Palace BG' },
  { level: 11, title: 'Sapphire Crest', requiredExp: 6_200_000, seatSlots: 15, adminSlots: 9, bgUnlockCount: 7, coOwnerSlots: 2, tier: 3, unlockSummary: '15 Seats · Priority Room Discovery' },
  { level: 12, title: 'Emerald Luxury', requiredExp: 9_000_000, seatSlots: 15, adminSlots: 10, bgUnlockCount: 8, coOwnerSlots: 2, tier: 3, unlockSummary: '10 Admins · Emerald Luxury Background' },
  { level: 13, title: 'Animated Motion Hall', requiredExp: 13_000_000, seatSlots: 15, adminSlots: 10, bgUnlockCount: 8, coOwnerSlots: 2, tier: 3, unlockSummary: 'Animated GIF Room Background Upload Unlocked' },
  { level: 14, title: 'OG Silver Edition', requiredExp: 18_800_000, seatSlots: 15, adminSlots: 11, bgUnlockCount: 9, coOwnerSlots: 2, tier: 3, unlockSummary: '11 Admins · OG Silver Edition Background' },
  { level: 15, title: 'Cinema Video Stage', requiredExp: 27_300_000, seatSlots: 15, adminSlots: 11, bgUnlockCount: 9, coOwnerSlots: 3, tier: 4, unlockSummary: 'Tier 4 · Dedicated Synced Room Video Player + 3rd Co-Owner Slot' },
  { level: 16, title: 'Royal Marble Hall', requiredExp: 35_500_000, seatSlots: 15, adminSlots: 12, bgUnlockCount: 10, coOwnerSlots: 3, tier: 4, unlockSummary: '12 Admins · Royal Marble Background' },
  { level: 17, title: 'Astral Marble Crest', requiredExp: 46_100_000, seatSlots: 15, adminSlots: 12, bgUnlockCount: 10, coOwnerSlots: 3, tier: 4, unlockSummary: 'Enhanced Stage Crest & Discovery Boost' },
  { level: 18, title: 'OG Platinum Hall', requiredExp: 60_000_000, seatSlots: 15, adminSlots: 13, bgUnlockCount: 11, coOwnerSlots: 3, tier: 4, unlockSummary: '13 Admins · OG Platinum Background' },
  { level: 19, title: 'Super Legend Stage', requiredExp: 78_000_000, seatSlots: 15, adminSlots: 13, bgUnlockCount: 11, coOwnerSlots: 3, tier: 4, unlockSummary: 'Tier 4 Peak Prestige Room Aura' },
  { level: 20, title: 'Animated Seats Stage', requiredExp: 101_400_000, seatSlots: 15, adminSlots: 14, bgUnlockCount: 12, coOwnerSlots: 3, tier: 5, unlockSummary: 'Tier 5 · Animated Seats Unlocked · 14 Admins' },
  { level: 21, title: 'Aether Citadel', requiredExp: 131_820_000, seatSlots: 15, adminSlots: 14, bgUnlockCount: 12, coOwnerSlots: 4, tier: 5, unlockSummary: '4th Co-Owner Slot Unlocked' },
  { level: 22, title: 'Dark Sapphire Hall', requiredExp: 171_370_000, seatSlots: 15, adminSlots: 15, bgUnlockCount: 13, coOwnerSlots: 4, tier: 5, unlockSummary: '15 Admins · Dark Sapphire Background' },
  { level: 23, title: 'Sapphire Dominion', requiredExp: 222_780_000, seatSlots: 15, adminSlots: 15, bgUnlockCount: 13, coOwnerSlots: 4, tier: 5, unlockSummary: 'Priority Event & PK Ranking Weight' },
  { level: 24, title: 'OG Imperial Hall', requiredExp: 289_610_000, seatSlots: 15, adminSlots: 16, bgUnlockCount: 14, coOwnerSlots: 4, tier: 5, unlockSummary: '16 Admins · OG Imperial Background' },
  { level: 25, title: 'Diamond Dynasty', requiredExp: 376_490_000, seatSlots: 15, adminSlots: 16, bgUnlockCount: 14, coOwnerSlots: 5, tier: 6, unlockSummary: 'Tier 6 · 5th Co-Owner Slot Unlocked' },
  { level: 26, title: 'Black Diamond Hall', requiredExp: 489_440_000, seatSlots: 15, adminSlots: 17, bgUnlockCount: 15, coOwnerSlots: 5, tier: 6, unlockSummary: '17 Admins · Black Diamond Background' },
  { level: 27, title: 'Violet Winged Empire', requiredExp: 636_270_000, seatSlots: 15, adminSlots: 17, bgUnlockCount: 15, coOwnerSlots: 5, tier: 6, unlockSummary: 'Imperial Winged Shield Discovery Badge' },
  { level: 28, title: 'OG Elite Sanctuary', requiredExp: 827_150_000, seatSlots: 15, adminSlots: 18, bgUnlockCount: 16, coOwnerSlots: 5, tier: 6, unlockSummary: '18 Admins · OG Elite Background' },
  { level: 29, title: 'Royal Obsidian Hall', requiredExp: 1_075_300_000, seatSlots: 15, adminSlots: 19, bgUnlockCount: 17, coOwnerSlots: 5, tier: 6, unlockSummary: '19 Admins · Royal Obsidian Background' },
  { level: 30, title: 'OG Legendary Apex', requiredExp: 1_397_890_000, seatSlots: 15, adminSlots: 20, bgUnlockCount: 18, coOwnerSlots: 6, tier: 7, unlockSummary: 'Tier 7 Ultimate · Custom Room ID · 20 Admins · 6 Co-Owners · OG Legendary BG' },
];

export const CURATED_ROOM_BACKGROUNDS_18 = [
  { id: 'bg-lv1-midnight-black', name: 'Midnight Black', gradient: 'linear-gradient(160deg, #06070B 0%, #0D1017 52%, #050609 100%)', accent: '#94A3B8', ambiance: 'indigo', minRoomLevel: 1, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 1 },
  { id: 'bg-lv1-royal-charcoal', name: 'Royal Charcoal', gradient: 'linear-gradient(160deg, #0B0C10 0%, #171920 52%, #090A0E 100%)', accent: '#CBD5E1', ambiance: 'indigo', minRoomLevel: 1, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 2 },
  { id: 'bg-lv2-og-classic', name: 'OG Classic', gradient: 'linear-gradient(160deg, #08090F 0%, #141824 52%, #07080D 100%)', accent: '#F59E0B', ambiance: 'indigo', minRoomLevel: 2, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 3 },
  { id: 'bg-lv3-deep-ocean', name: 'Deep Ocean', gradient: 'linear-gradient(160deg, #040B16 0%, #0A1D33 52%, #040914 100%)', accent: '#38BDF8', ambiance: 'indigo', minRoomLevel: 3, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 4 },
  { id: 'bg-lv3-imperial-grey', name: 'Imperial Grey', gradient: 'linear-gradient(160deg, #0C0E12 0%, #1D212A 52%, #090B0F 100%)', accent: '#E2E8F0', ambiance: 'indigo', minRoomLevel: 3, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 5 },
  { id: 'bg-lv6-og-royal-gold', name: 'OG Royal Gold', gradient: 'linear-gradient(160deg, #100B05 0%, #261B0A 52%, #0B0804 100%)', accent: '#FBBF24', ambiance: 'saffron', minRoomLevel: 6, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 6 },
  { id: 'bg-lv8-velvet-purple', name: 'Velvet Purple', gradient: 'linear-gradient(160deg, #0D0718 0%, #201038 52%, #090512 100%)', accent: '#A855F7', ambiance: 'indigo', minRoomLevel: 8, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 7 },
  { id: 'bg-lv10-og-midnight-palace', name: 'OG Midnight Palace', gradient: 'linear-gradient(160deg, #060918 0%, #111C3A 52%, #050712 100%)', accent: '#F59E0B', ambiance: 'indigo', minRoomLevel: 10, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 8 },
  { id: 'bg-lv12-emerald-luxury', name: 'Emerald Luxury', gradient: 'linear-gradient(160deg, #04120E 0%, #0A271E 52%, #030D0A 100%)', accent: '#10B981', ambiance: 'emerald', minRoomLevel: 12, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 9 },
  { id: 'bg-lv14-og-silver-edition', name: 'OG Silver Edition', gradient: 'linear-gradient(160deg, #0B0D12 0%, #1F242E 52%, #08090D 100%)', accent: '#E2E8F0', ambiance: 'indigo', minRoomLevel: 14, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 10 },
  { id: 'bg-lv16-royal-marble', name: 'Royal Marble', gradient: 'linear-gradient(160deg, #0A0A0C 0%, #19191E 52%, #070709 100%)', accent: '#D4AF37', ambiance: 'saffron', minRoomLevel: 16, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 11 },
  { id: 'bg-lv18-og-platinum', name: 'OG Platinum', gradient: 'linear-gradient(160deg, #080A10 0%, #1A202C 52%, #06080D 100%)', accent: '#93C5FD', ambiance: 'indigo', minRoomLevel: 18, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 12 },
  { id: 'bg-lv22-dark-sapphire', name: 'Dark Sapphire', gradient: 'linear-gradient(160deg, #040817 0%, #0D1B44 52%, #030612 100%)', accent: '#60A5FA', ambiance: 'indigo', minRoomLevel: 22, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 13 },
  { id: 'bg-lv24-og-imperial', name: 'OG Imperial', gradient: 'linear-gradient(160deg, #12060B 0%, #2C0D18 52%, #0B0407 100%)', accent: '#F59E0B', ambiance: 'crimson', minRoomLevel: 24, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 14 },
  { id: 'bg-lv26-black-diamond', name: 'Black Diamond', gradient: 'linear-gradient(160deg, #050507 0%, #14161D 52%, #040406 100%)', accent: '#67E8F9', ambiance: 'indigo', minRoomLevel: 26, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 15 },
  { id: 'bg-lv28-og-elite', name: 'OG Elite', gradient: 'linear-gradient(160deg, #0D060D 0%, #231026 52%, #08040A 100%)', accent: '#F43F5E', ambiance: 'crimson', minRoomLevel: 28, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 16 },
  { id: 'bg-lv29-royal-obsidian', name: 'Royal Obsidian', gradient: 'linear-gradient(160deg, #040406 0%, #121216 52%, #030305 100%)', accent: '#A1A1AA', ambiance: 'indigo', minRoomLevel: 29, priceCoins: 0, isFreeRoomReward: true, isBranded: false, isAnimated: false, published: true, sortOrder: 17 },
  { id: 'bg-lv30-og-legendary', name: 'OG Legendary', gradient: 'linear-gradient(160deg, #0F0806 0%, #27150E 52%, #090505 100%)', accent: '#FDE047', ambiance: 'saffron', minRoomLevel: 30, priceCoins: 0, isFreeRoomReward: true, isBranded: true, isAnimated: false, published: true, sortOrder: 18 },
];

export const DEFAULT_ANIMATED_SEAT_STYLES_SEED = [
  { id: 'seat-anim-golden-pulse', name: 'Golden Crown Orbit', description: 'Luminous 24K golden pulse halo around Lv20+ seats.', animationUrl: 'preset:golden-pulse', accentColor: '#FBBF24', minRoomLevel: 20, vipOnlyLevel: 0, published: true, active: true, sortOrder: 1 },
  { id: 'seat-anim-sapphire-orbit', name: 'Sapphire Nebula Ring', description: 'Spinning electric sapphire ring for Tier 5 stages.', animationUrl: 'preset:sapphire-orbit', accentColor: '#38BDF8', minRoomLevel: 20, vipOnlyLevel: 0, published: true, active: true, sortOrder: 2 },
  { id: 'seat-anim-royal-dragon', name: 'Imperial Prism Aura', description: 'Regal crimson & gold harmonic aura around active mics.', animationUrl: 'preset:royal-dragon', accentColor: '#F43F5E', minRoomLevel: 22, vipOnlyLevel: 0, published: true, active: true, sortOrder: 3 },
];

export const NEWBIE_WELCOME_FRAME_ID = 'frame-newbie-welcome';
export const NEWBIE_WELCOME_FRAME_URL =
  '/assets/aistudio/file_00000000300c82118c21d0b99277b1a1_366f583d.png';

export const DEFAULT_VIP_FEATURE_UNLOCKS_SEED = [
  {
    key: 'customGifts2Monthly',
    label: 'Custom Gift Creation (2 / Month)',
    description: 'VIP 11+: Create up to 2 custom gifts per calendar month (requires App Admin approval).',
    minVipLevel: 11,
    enabled: true,
  },
  {
    key: 'hideGuardList',
    label: 'Hide Guard List Privacy',
    description: 'VIP 15+: Hide your Guard List from other users while keeping full owner access.',
    minVipLevel: 15,
    enabled: true,
  },
  {
    key: 'customGifts3Monthly',
    label: 'Increased Custom Gift Limit (5 / Month)',
    description: 'VIP 16+: Total monthly custom gift creation limit increases from 2 to 5 per month.',
    minVipLevel: 16,
    enabled: true,
  },
  {
    key: 'create2PermanentRooms',
    label: 'Two Permanent Voice Rooms',
    description: 'VIP 17+: Own and operate up to 2 permanent personal voice rooms simultaneously.',
    minVipLevel: 17,
    enabled: true,
  },
  {
    key: 'customFrame',
    label: 'One-Time Personal Custom Profile Frame',
    description: 'VIP 17+: Customize 1 exclusive personal profile frame (one-time per account, saved in Inventory).',
    minVipLevel: 17,
    enabled: true,
  },
  {
    key: 'customOgPacketCover',
    label: 'Custom OG Packet Cover',
    description: 'VIP 18+: Upload and equip a custom OG Packet cover shown to all room members.',
    minVipLevel: 18,
    enabled: true,
  },
  {
    key: 'customRainCover',
    label: 'Custom Rain Red Packet Design',
    description: 'VIP 18+: Customize falling red packets during OG Packet Rain for all viewers.',
    minVipLevel: 18,
    enabled: true,
  },
  {
    key: 'globalMoments',
    label: 'Global Moments Broadcast',
    description: 'VIP 19+: Publish Moments globally to all eligible users with a Global Moment badge.',
    minVipLevel: 19,
    enabled: true,
  },
  {
    key: 'customTitleOnProfile',
    label: 'Personal Custom Title',
    description: 'VIP 20: Create and display a personalized custom title everywhere titles appear.',
    minVipLevel: 20,
    enabled: true,
  },
  {
    key: 'customUserId',
    label: 'Custom 5-Digit Numeric User ID',
    description: 'VIP 20: Choose any available 5-digit numeric User ID (including leading zeros like 00000).',
    minVipLevel: 20,
    enabled: true,
  },
  {
    key: 'vip20RoomProtection',
    label: 'Voice Room Protection',
    description: 'VIP 20: Protected against force-mute, seat removal, or kicks by room owners, co-owners & admins.',
    minVipLevel: 20,
    enabled: true,
  },
  {
    key: 'vip20DirectMicAccess',
    label: 'Direct Mic Seat Access',
    description: 'VIP 20: Take any open eligible mic seat directly even when Mic Request Mode is enabled.',
    minVipLevel: 20,
    enabled: true,
  },
  {
    key: 'vip20TopUpDiscount10',
    label: 'Permanent 10% Top-Up Discount',
    description: 'VIP 20: Pay 10% less on eligible coin top-ups while receiving 100% of the full coin quantity.',
    minVipLevel: 20,
    enabled: true,
  },
];

export const DEFAULT_VIP_SERVER_NOTIFY_CONFIG = {
  enabled: true,
  minVipLevel: 7,
  maxVipLevel: 18,
  displayDurationMs: 6500,
  animationPreset: 'imperial-gold',
};

export const ROLES_SEED = [
  {
    role: 'super_admin',
    label: 'Super Admin',
    permissions: ['*'],
  },
  {
    role: 'admin',
    label: 'Admin',
    permissions: [
      'users:read',
      'users:manage',
      'payments:review',
      'wallet:adjust',
      'gifts:manage',
      'events:manage',
      'tasks:manage',
      'announcements:manage',
      'reports:manage',
      'audit:read',
    ],
  },
  {
    role: 'game_admin',
    label: 'Game Admin',
    permissions: ['games:manage', 'events:manage', 'tasks:manage', 'rewards:manage'],
  },
  {
    role: 'content_gift_admin',
    label: 'Content & Gift Admin',
    permissions: ['gifts:manage', 'backgrounds:manage', 'events:posters', 'banners:manage'],
  },
  {
    role: 'moderator',
    label: 'Moderator',
    permissions: ['users:read', 'users:moderate', 'reports:manage', 'posts:moderate', 'rooms:moderate'],
  },
  {
    role: 'support_staff',
    label: 'Support Staff',
    permissions: ['users:read', 'payments:read', 'reports:read', 'notifications:send'],
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

const DEFAULT_VIP_PACKAGES = [
  {
    id: 'vip-first-7d',
    name: '7 Days',
    priceInr: 49,
    durationDays: 7,
    grantedVipLevel: 1,
    bonusGrowth: 0,
    perks: ['First VIP Offer · One-Time Only', 'Starts at VIP 1', '7 Days Membership Validity'],
    active: true,
    sortOrder: 1,
  },
  {
    id: 'vip-10d',
    name: '10 Days',
    priceInr: 49,
    durationDays: 10,
    grantedVipLevel: 1,
    bonusGrowth: 0,
    perks: ['Starts at VIP 1', '10 Days Membership Validity', 'Earn 1 VIP Pt / 100 Coins Gifted'],
    active: true,
    sortOrder: 2,
  },
  {
    id: 'vip-1m',
    name: '1 Month',
    priceInr: 199,
    durationDays: 30,
    grantedVipLevel: 1,
    bonusGrowth: 0,
    perks: ['Starts at VIP 1', '30 Days Membership Validity', 'Earn 1 VIP Pt / 100 Coins Gifted'],
    active: true,
    sortOrder: 3,
  },
  {
    id: 'vip-3m',
    name: '3 Month',
    priceInr: 499,
    durationDays: 90,
    grantedVipLevel: 1,
    bonusGrowth: 0,
    perks: ['Starts at VIP 1', '90 Days Membership Validity', 'Earn 1 VIP Pt / 100 Coins Gifted'],
    active: true,
    sortOrder: 4,
  },
  {
    id: 'vip-6m',
    name: '6 Month',
    priceInr: 899,
    durationDays: 180,
    grantedVipLevel: 1,
    bonusGrowth: 0,
    perks: ['Starts at VIP 1', '180 Days Membership Validity', 'Earn 1 VIP Pt / 100 Coins Gifted'],
    active: true,
    sortOrder: 5,
  },
  {
    id: 'vip-1y',
    name: '1 Years',
    priceInr: 1699,
    durationDays: 365,
    grantedVipLevel: 1,
    bonusGrowth: 0,
    perks: ['Starts at VIP 1', '365 Days Membership Validity', 'Earn 1 VIP Pt / 100 Coins Gifted'],
    active: true,
    sortOrder: 6,
  },
];

const DEFAULT_COIN_PACKAGES = [
  { id: 'pkg-first-5m', label: '5 Million', coins: 5_000_000, bonusCoins: 0, priceInr: 99, highlight: 'First Top Up', active: true, sortOrder: 1 },
  { id: 'pkg-2m', label: '2 Million', coins: 2_000_000, bonusCoins: 0, priceInr: 99, highlight: null, active: true, sortOrder: 2 },
  { id: 'pkg-5m', label: '5 Million', coins: 5_000_000, bonusCoins: 0, priceInr: 199, highlight: null, active: true, sortOrder: 3 },
  { id: 'pkg-15m', label: '15 Million', coins: 15_000_000, bonusCoins: 0, priceInr: 499, highlight: null, active: true, sortOrder: 4 },
  { id: 'pkg-33m', label: '33 Million', coins: 33_000_000, bonusCoins: 0, priceInr: 999, highlight: null, active: true, sortOrder: 5 },
  { id: 'pkg-70m', label: '70 Million', coins: 70_000_000, bonusCoins: 0, priceInr: 1999, highlight: null, active: true, sortOrder: 6 },
];

const DEFAULT_PERMISSION_SETS = [
  {
    id: 'set-payment-reviewer',
    name: 'Payment Reviewer',
    description: 'Inspect payment orders, QR history, and approve/reject UTR submissions.',
    permissions: ['users:read', 'payments:read', 'payments:review', 'audit:read'],
  },
  {
    id: 'set-community-moderator',
    name: 'Community Moderator',
    description: 'Moderate voice rooms, moments, user reports, and temporary suspensions.',
    permissions: ['users:read', 'users:moderate', 'reports:manage', 'posts:moderate', 'rooms:moderate'],
  },
  {
    id: 'set-vip-manager',
    name: 'VIP & Economy Operator',
    description: 'Manage VIP packages, coin packages, gifts, and manual coin/VIP adjustments.',
    permissions: ['users:read', 'vip:manage', 'wallet:adjust', 'gifts:manage', 'events:manage', 'tasks:manage'],
  },
  {
    id: 'set-platform-operator',
    name: 'Platform Config Operator',
    description: 'Manage app settings, banners, announcements, and feature switches.',
    permissions: ['users:read', 'config:manage', 'announcements:manage', 'notifications:send'],
  },
];

async function runSeed(): Promise<void> {
  for (const r of ROLES_SEED) {
    await db
      .insert(rolesPermissions)
      .values(r)
      .onConflictDoUpdate({
        target: rolesPermissions.role,
        set: { label: r.label, permissions: r.permissions },
      });
  }

  for (const rule of VIP_PROGRESSION_SEED) {
    await db
      .insert(vipProgressionRules)
      .values(rule)
      .onConflictDoUpdate({
        target: vipProgressionRules.level,
        set: {
          title: rule.title,
          requiredPoints: rule.requiredPoints,
          stepPoints: rule.stepPoints,
          badgeColor: rule.badgeColor,
          benefits: rule.benefits,
        },
      });
  }

  const existingSettings = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'upi_payment_config'));
  let activeUpiVal = PERMANENT_UPI_CONFIG;
  if (existingSettings.length === 0) {
    await db.insert(platformSettings).values({
      key: 'upi_payment_config',
      value: PERMANENT_UPI_CONFIG,
    });
  } else {
    activeUpiVal = { ...PERMANENT_UPI_CONFIG, ...(existingSettings[0].value as Record<string, unknown>) } as typeof PERMANENT_UPI_CONFIG;
  }

  const existingQrVersions = await db.select().from(paymentQrVersions).limit(1);
  if (existingQrVersions.length === 0) {
    const [createdVer] = await db
      .insert(paymentQrVersions)
      .values({
        versionNumber: 1,
        accountName: String(activeUpiVal.accountName || PERMANENT_UPI_CONFIG.accountName),
        upiId: String(activeUpiVal.upiId || PERMANENT_UPI_CONFIG.upiId),
        provider: String(activeUpiVal.provider || PERMANENT_UPI_CONFIG.provider),
        customQrDataUrl: activeUpiVal.customQrDataUrl || null,
        qrPreviewDataUrl: activeUpiVal.customQrDataUrl || null,
        note: String(activeUpiVal.note || PERMANENT_UPI_CONFIG.note),
        active: activeUpiVal.active !== false,
        screens: Array.isArray(activeUpiVal.screens) ? activeUpiVal.screens : ['coins', 'vip'],
        updatedByUid: 'system',
        updatedByName: 'System Baseline',
        changeSummary: 'Initial dynamic payment QR version recorded.',
      })
      .returning();
    if (createdVer) {
      await db
        .update(platformSettings)
        .set({
          value: { ...activeUpiVal, currentVersionId: createdVer.id, active: createdVer.active, screens: createdVer.screens },
          updatedAt: new Date(),
        })
        .where(eq(platformSettings.key, 'upi_payment_config'));
    }
  }

  const existingAppCfg = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'app_config'));
  if (existingAppCfg.length === 0) {
    await db.insert(platformSettings).values({
      key: 'app_config',
      value: DEFAULT_APP_CONFIG,
    });
  }

  for (const pSet of DEFAULT_PERMISSION_SETS) {
    await db
      .insert(adminPermissionSets)
      .values(pSet)
      .onConflictDoNothing();
  }

  const existingDecayCfg = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_decay_config'));
  if (existingDecayCfg.length === 0) {
    await db.insert(platformSettings).values({
      key: 'vip_decay_config',
      value: DEFAULT_VIP_DECAY_CONFIG,
    });
  }

  const [v2Migrated] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_system_v2_migrated'));

  const [v3Migrated] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_system_2plan_v3_migrated'));

  const existingVipPkgs = await db.select().from(vipPackages);
  if (existingVipPkgs.length === 0) {
    await db.insert(vipPackages).values(DEFAULT_VIP_PACKAGES);
  }

  if (!v2Migrated || !v3Migrated) {
    // Keep ONLY the 2 active VIP plans (1 Month ₹200 / 3 Months ₹500) both starting at VIP 1
    for (const pkg of DEFAULT_VIP_PACKAGES) {
      await db
        .insert(vipPackages)
        .values(pkg)
        .onConflictDoUpdate({
          target: vipPackages.id,
          set: {
            name: pkg.name,
            priceInr: pkg.priceInr,
            durationDays: pkg.durationDays,
            grantedVipLevel: 1,
            bonusGrowth: 0,
            perks: pkg.perks,
            active: true,
            sortOrder: pkg.sortOrder,
            updatedAt: new Date(),
          },
        });
    }

    // Deactivate vip-6m, vip-5y, vip-12m and any non-default VIP packages without altering user memberships
    const keepIds = new Set(DEFAULT_VIP_PACKAGES.map((p) => p.id));
    for (const oldPkg of existingVipPkgs) {
      if (!keepIds.has(oldPkg.id)) {
        await db
          .update(vipPackages)
          .set({ active: false, grantedVipLevel: 1, bonusGrowth: 0, updatedAt: new Date() })
          .where(eq(vipPackages.id, oldPkg.id));
      }
    }

    if (!v2Migrated) {
      const vipRows = await db.select().from(vipMemberships);
      for (const row of vipRows) {
        if (Number(row.vipGrowth || 0) > 0) {
          await db
            .insert(vipPointLedger)
            .values({
              userUid: row.userUid,
              delta: Number(row.vipGrowth),
              balanceAfter: Number(row.vipGrowth),
              vipLevelAfter: Math.max(0, Math.min(18, Number(row.vipLevel || 1))),
              source: 'migration',
              referenceId: 'vip_system_v2_migrated',
              idempotencyKey: `migration:${row.userUid}`,
              description: `Preserved existing VIP progression points (${Number(row.vipGrowth).toLocaleString()} pts, VIP ${row.vipLevel})`,
            })
            .onConflictDoNothing();
        }
      }

      await db
        .insert(platformSettings)
        .values({
          key: 'vip_system_v2_migrated',
          value: { migratedAt: new Date().toISOString() },
        })
        .onConflictDoNothing();
    }

    if (!v3Migrated) {
      await db
        .insert(platformSettings)
        .values({
          key: 'vip_system_2plan_v3_migrated',
          value: { migratedAt: new Date().toISOString(), activePlans: ['vip-1m', 'vip-3m'] },
        })
        .onConflictDoNothing();
    }
  }

  const existingCoinPkgs = await db.select().from(coinPackages);
  if (existingCoinPkgs.length === 0) {
    await db.insert(coinPackages).values(DEFAULT_COIN_PACKAGES);
  }

  // Idempotent v4 migration: sync exact Gold Shop Coin packages and VIP Shop packages
  // without altering existing user wallets, memberships, or historical payment orders.
  const [v4ShopMigrated] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'topup_shop_v4_migrated'));
  if (!v4ShopMigrated) {
    for (const pkg of DEFAULT_COIN_PACKAGES) {
      await db
        .insert(coinPackages)
        .values(pkg)
        .onConflictDoUpdate({
          target: coinPackages.id,
          set: {
            label: pkg.label,
            coins: pkg.coins,
            bonusCoins: pkg.bonusCoins,
            priceInr: pkg.priceInr,
            highlight: pkg.highlight,
            active: true,
            sortOrder: pkg.sortOrder,
            updatedAt: new Date(),
          },
        });
    }
    const activeCoinIds = new Set(DEFAULT_COIN_PACKAGES.map((p) => p.id));
    for (const oldCoin of existingCoinPkgs) {
      if (!activeCoinIds.has(oldCoin.id)) {
        await db
          .update(coinPackages)
          .set({ active: false, updatedAt: new Date() })
          .where(eq(coinPackages.id, oldCoin.id));
      }
    }

    for (const pkg of DEFAULT_VIP_PACKAGES) {
      await db
        .insert(vipPackages)
        .values(pkg)
        .onConflictDoUpdate({
          target: vipPackages.id,
          set: {
            name: pkg.name,
            priceInr: pkg.priceInr,
            durationDays: pkg.durationDays,
            grantedVipLevel: 1,
            bonusGrowth: 0,
            perks: pkg.perks,
            active: true,
            sortOrder: pkg.sortOrder,
            updatedAt: new Date(),
          },
        });
    }
    const activeVipIds = new Set(DEFAULT_VIP_PACKAGES.map((p) => p.id));
    for (const oldVip of existingVipPkgs) {
      if (!activeVipIds.has(oldVip.id)) {
        await db
          .update(vipPackages)
          .set({ active: false, updatedAt: new Date() })
          .where(eq(vipPackages.id, oldVip.id));
      }
    }

    await db
      .insert(platformSettings)
      .values({
        key: 'topup_shop_v4_migrated',
        value: {
          migratedAt: new Date().toISOString(),
          coinIds: DEFAULT_COIN_PACKAGES.map((p) => p.id),
          vipIds: DEFAULT_VIP_PACKAGES.map((p) => p.id),
        },
      })
      .onConflictDoNothing();
  }

  const existingGifts = await db.select().from(gifts);
  if (existingGifts.length === 0) {
    await db.insert(gifts).values([
      {
        id: 'rose',
        name: 'Velvet Rose',
        cost: 100,
        charmValue: 100,
        randomCoinsMin: 10,
        randomCoinsMax: 50,
        rarity: 'Standard',
        primaryColor: '#F43F5E',
        secondaryColor: '#FB7185',
        description: 'Classic crimson petal tribute for hosts and friends.',
        particleStyle: 'rose',
        giftNumber: 1,
      },
      {
        id: 'kiss',
        name: 'Neon Heart',
        cost: 200,
        charmValue: 200,
        randomCoinsMin: 20,
        randomCoinsMax: 100,
        rarity: 'Standard',
        primaryColor: '#EC4899',
        secondaryColor: '#F472B6',
        description: 'Electric heart burst across the live room stage.',
        particleStyle: 'heart',
        giftNumber: 2,
      },
      {
        id: 'ring',
        name: 'Lotus Lantern',
        cost: 500,
        charmValue: 500,
        randomCoinsMin: 50,
        randomCoinsMax: 250,
        rarity: 'Signature',
        primaryColor: '#F59E0B',
        secondaryColor: '#FDE047',
        description: 'Radiant golden lantern illuminating the voice sanctuary.',
        particleStyle: 'lantern',
        giftNumber: 3,
      },
      {
        id: 'diamond-ring',
        name: 'Celestial Crown',
        cost: 2000,
        charmValue: 2000,
        randomCoinsMin: 200,
        randomCoinsMax: 1000,
        rarity: 'Signature',
        primaryColor: '#38BDF8',
        secondaryColor: '#818CF8',
        description: 'Sovereign diamond crown honoring top performers.',
        particleStyle: 'crown',
        giftNumber: 4,
      },
      {
        id: 'sports_car',
        name: 'Velocity Hypercar',
        cost: 5000,
        charmValue: 5000,
        randomCoinsMin: 500,
        randomCoinsMax: 2500,
        rarity: 'Mythic',
        primaryColor: '#22D3EE',
        secondaryColor: '#A855F7',
        description: 'Neon turbo supercar drifting across every seat.',
        particleStyle: 'vehicle',
        giftNumber: 5,
      },
      {
        id: 'castle',
        name: 'Astral Citadel',
        cost: 20000,
        charmValue: 20000,
        randomCoinsMin: 2000,
        randomCoinsMax: 10000,
        rarity: 'Mythic',
        primaryColor: '#FACC15',
        secondaryColor: '#F97316',
        description: 'Monumental floating citadel lighting up the whole arena.',
        particleStyle: 'meteor',
        giftNumber: 6,
      },
      {
        id: 'phoenix',
        name: 'Solar Phoenix',
        cost: 50000,
        charmValue: 50000,
        randomCoinsMin: 5000,
        randomCoinsMax: 25000,
        rarity: 'Mythic',
        primaryColor: '#EF4444',
        secondaryColor: '#FDE047',
        description: 'Supreme mythic phoenix sweeping across the entire room.',
        particleStyle: 'phoenix',
        giftNumber: 7,
      },
    ]);
  }

  const existingTasks = await db.select().from(tasks);
  if (existingTasks.length === 0) {
    await db.insert(tasks).values([
      { id: 'task-checkin', title: 'Daily Check-In', subtitle: 'Check in inside OG VELOCITY today', category: 'daily', actionType: 'checkin', targetCount: 1, rewardCoins: 200, sortOrder: 1 },
      { id: 'task-moment', title: 'Share a Moment', subtitle: 'Post a photo, video, or update in Discover', category: 'daily', actionType: 'post_moment', targetCount: 1, rewardCoins: 300, sortOrder: 2 },
      { id: 'task-game', title: 'Play Multiplayer Arena', subtitle: 'Complete a match in Ludo, Carrom, UNO, or Laser Tag', category: 'daily', actionType: 'play_game', targetCount: 1, rewardCoins: 500, sortOrder: 3 },
      { id: 'task-gift', title: 'Send a Gift', subtitle: 'Send any gift in a voice room or chat', category: 'daily', actionType: 'send_gift', targetCount: 1, rewardCoins: 350, sortOrder: 4 },
      { id: 'task-dm', title: 'Send a Direct Message', subtitle: 'Message any player or friend in DM chat', category: 'daily', actionType: 'send_dm', targetCount: 1, rewardCoins: 250, sortOrder: 5 },
      { id: 'task-voice', title: 'Join a Voice Room', subtitle: 'Enter any live Voice or Action Room', category: 'daily', actionType: 'voice_time', targetCount: 1, rewardCoins: 350, sortOrder: 6 },
      { id: 'task-emote', title: 'Send a Room Emote', subtitle: 'React with any animated emote in a Voice Room', category: 'daily', actionType: 'send_emote', targetCount: 1, rewardCoins: 200, sortOrder: 7 },
      { id: 'task-weekly-voice', title: 'Weekly Voice Host', subtitle: 'Host or participate across 5 voice sessions', category: 'weekly', actionType: 'voice_time', targetCount: 5, rewardCoins: 2500, sortOrder: 8 },
    ]);
  }

  // Always ensure legacy 'task-friend' (Add a Friend) is disabled per product spec
  await db.update(tasks).set({ active: false, updatedAt: new Date() }).where(eq(tasks.id, 'task-friend'));

  // Ensure default app_theme, home_banners, and grand_offers exist
  const existingTheme = await db.select().from(platformSettings).where(eq(platformSettings.key, 'app_theme'));
  if (existingTheme.length === 0) {
    await db.insert(platformSettings).values({
      key: 'app_theme',
      value: DEFAULT_APP_THEME_CONFIG,
      updatedByUid: 'system',
    }).onConflictDoNothing();
  }

  const existingBanners = await db.select().from(platformSettings).where(eq(platformSettings.key, 'home_banners'));
  if (existingBanners.length === 0) {
    await db.insert(platformSettings).values({
      key: 'home_banners',
      value: { slides: DEFAULT_HOME_BANNERS },
      updatedByUid: 'system',
    }).onConflictDoNothing();
  }

  const existingGrandOffers = await db.select().from(grandOffers).limit(1);
  if (existingGrandOffers.length === 0) {
    await db.insert(grandOffers).values(DEFAULT_GRAND_OFFERS).onConflictDoNothing();
  }

  const existingShopItems = await db.select().from(shopItems).limit(1);
  if (existingShopItems.length === 0) {
    await db
      .insert(shopItems)
      .values(DEFAULT_SHOP_ITEMS_SEED)
      .onConflictDoNothing();
  }

  // One-time migration: Replace legacy 20 rings with the 16 new transparent rings (700K - 10M Coins)
  const [rings16Migrated] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'shop_rings_16_v2_migrated'));
  if (!rings16Migrated) {
    const newRings = DEFAULT_SHOP_ITEMS_SEED.filter((i) => i.category === 'ring');
    for (const r of newRings) {
      await db
        .insert(shopItems)
        .values(r)
        .onConflictDoUpdate({
          target: shopItems.id,
          set: {
            name: r.name,
            category: r.category,
            priceCoins: r.priceCoins,
            previewColor: r.previewColor,
            description: r.description,
            ringNumber: r.ringNumber,
            sortOrder: r.sortOrder,
            imageUrl: null,
            active: true,
            updatedAt: new Date(),
          },
        });
    }
    for (const legacyId of ['ring-17', 'ring-18', 'ring-19', 'ring-20']) {
      await db
        .update(shopItems)
        .set({ active: false, updatedAt: new Date() })
        .where(eq(shopItems.id, legacyId));
    }
    await db
      .insert(platformSettings)
      .values({
        key: 'shop_rings_16_v2_migrated',
        value: { appliedAt: new Date().toISOString(), count: newRings.length },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  const existingEvents = await db.select().from(events);
  if (existingEvents.length === 0) {
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 86_400_000);
    await db.insert(events).values([
      {
        id: 'evt-velocity-cup',
        title: 'OG VELOCITY Season 1 Cup',
        subtitle: 'Live Carrom, UNO & Laser Tag Championship',
        description: 'Compete in live multiplayer matches and climb the weekly arena standings for bonus coin rewards.',
        eventType: 'tournament',
        rewardCoins: 10000,
        startsAt: now,
        endsAt: inSevenDays,
        status: 'live',
      },
      {
        id: 'evt-voice-gala',
        title: 'Midnight Voice Sanctuary Gala',
        subtitle: '19-Seat Official Audio Room Gathering',
        description: 'Join featured 19-seat official rooms, connect over WebRTC live audio, and celebrate top hosts.',
        eventType: 'voice',
        rewardCoins: 5000,
        startsAt: now,
        endsAt: inSevenDays,
        status: 'live',
      },
    ]);
  }

  for (const bg of CURATED_ROOM_BACKGROUNDS_18) {
    await db
      .insert(roomBackgrounds)
      .values(bg)
      .onConflictDoNothing();
  }

  // One-time cleanup of legacy public/normal rooms, keeping only the permanent Official Room
  const [cleanupFlag] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'migration_v10_keep_official_only'));
  if (!cleanupFlag) {
    await db.delete(voiceRooms).where(eq(voiceRooms.isOfficial, false));
    await db
      .insert(platformSettings)
      .values({
        key: 'migration_v10_keep_official_only',
        value: { appliedAt: new Date().toISOString() },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // Ensure only one single 15-seat Official Room exists (remove legacy room-official-19 once)
  const [singleOfficialFlag] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'migration_v11_single_official_15_seat'));
  if (!singleOfficialFlag) {
    await db.delete(voiceRooms).where(eq(voiceRooms.id, 'room-official-19'));
    await db
      .insert(platformSettings)
      .values({
        key: 'migration_v11_single_official_15_seat',
        value: { appliedAt: new Date().toISOString() },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  const existingOfficial = await db
    .select({ id: voiceRooms.id, seatCapacity: voiceRooms.seatCapacity, status: voiceRooms.status })
    .from(voiceRooms)
    .where(eq(voiceRooms.isOfficial, true));

  if (existingOfficial.length === 0) {
    const [superAdmin] = await db
      .select({ uid: users.uid, name: profiles.displayName })
      .from(users)
      .leftJoin(profiles, eq(users.uid, profiles.userUid))
      .where(eq(users.role, 'super_admin'))
      .limit(1);
    await db
      .insert(voiceRooms)
      .values({
        id: 'room-official-velocity',
        roomCode: 'OFFICIAL-1',
        title: 'OG VELOCITY Official Room',
        topic: 'Permanent 15-Seat Official Voice Stage',
        category: 'Popular',
        ownerUid: superAdmin?.uid || 'system-official',
        hostName: superAdmin?.name || 'OG VELOCITY Official',
        seatCapacity: 15,
        activeSpeakerSlots: 15,
        isOfficial: true,
        isLocked: false,
        status: 'active',
        roomLevel: 1,
        roomXp: 0,
        bgThemeId: 'bg-lv1-midnight-black',
        ambiance: 'indigo',
        roomSettings: {
          roomMode: 'Normal',
          partnerSeatMode: 'Enable All',
          membershipFeeCoins: 0,
        },
      })
      .onConflictDoNothing();
  } else {
    for (const offRoom of existingOfficial) {
      if (offRoom.seatCapacity !== 15) {
        await db
          .update(voiceRooms)
          .set({
            seatCapacity: 15,
            activeSpeakerSlots: 15,
            updatedAt: new Date(),
          })
          .where(eq(voiceRooms.id, offRoom.id));
      }
    }
  }

  // Seed gift return coin tiers (one-time migration flag so admin edits remain preserved)
  const [tiersMigrated] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_return_tiers_v1'));

  if (!tiersMigrated) {
    await db
      .update(gifts)
      .set({ randomCoinsMin: 15, randomCoinsMax: 150, updatedAt: new Date() })
      .where(eq(gifts.id, 'kiss'));
    await db
      .update(gifts)
      .set({ randomCoinsMin: 40, randomCoinsMax: 390, updatedAt: new Date() })
      .where(eq(gifts.id, 'ring'));

    await db
      .insert(gifts)
      .values([
        {
          id: 'gift-star-prism',
          name: 'Starlight Prism',
          cost: 1000,
          charmValue: 1000,
          randomCoinsMin: 80,
          randomCoinsMax: 780,
          rarity: 'Signature',
          primaryColor: '#38BDF8',
          secondaryColor: '#FDE047',
          description: 'Luminous 1,000-coin prism tribute with lucky return coins.',
          particleStyle: 'lantern',
          giftNumber: 8,
          active: true,
        },
        {
          id: 'gift-royal-chariot',
          name: 'Sovereign Chariot',
          cost: 10000,
          charmValue: 10000,
          randomCoinsMin: 800,
          randomCoinsMax: 7500,
          rarity: 'Mythic',
          primaryColor: '#A855F7',
          secondaryColor: '#FBBF24',
          description: 'Grand 10,000-coin celestial chariot with lucky return coins.',
          particleStyle: 'vehicle',
          giftNumber: 9,
          active: true,
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(platformSettings)
      .values({
        key: 'gift_return_tiers_v1',
        value: { appliedAt: new Date().toISOString() },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // Seed & sync dedicated Ring Gifts + Shop Rings strictly to 600K - 5M coins
  const ringGiftDefs = [
    {
      id: 'ring-gift-700k',
      name: 'Emerald Engagement Ring',
      cost: 600_000,
      charmValue: 600_000,
      randomCoinsMin: 30_000,
      randomCoinsMax: 450_000,
      rarity: 'Mythic',
      primaryColor: '#10B981',
      secondaryColor: '#A7F3D0',
      description: 'Radiant emerald engagement ring gift worth 600K coins.',
      particleStyle: 'crown',
      giftNumber: 101,
    },
    {
      id: 'ring-gift-1m',
      name: 'Sapphire Promise Ring',
      cost: 900_000,
      charmValue: 900_000,
      randomCoinsMin: 45_000,
      randomCoinsMax: 675_000,
      rarity: 'Mythic',
      primaryColor: '#38BDF8',
      secondaryColor: '#BAE6FD',
      description: '900K coin ocean sapphire promise ring spectacle.',
      particleStyle: 'crown',
      giftNumber: 102,
    },
    {
      id: 'ring-gift-1_5m',
      name: 'Rose Diamond Ring',
      cost: 1_250_000,
      charmValue: 1_250_000,
      randomCoinsMin: 62_500,
      randomCoinsMax: 937_500,
      rarity: 'Mythic',
      primaryColor: '#F472B6',
      secondaryColor: '#FDE68A',
      description: '1.25M coin sculpted rose diamond ring celebration.',
      particleStyle: 'heart',
      giftNumber: 103,
    },
    {
      id: 'ring-gift-2m',
      name: 'Royal Crown Ring',
      cost: 1_750_000,
      charmValue: 1_750_000,
      randomCoinsMin: 87_500,
      randomCoinsMax: 1_312_500,
      rarity: 'Mythic',
      primaryColor: '#F59E0B',
      secondaryColor: '#FEF08A',
      description: '1.75M coin sovereign royal crown ring.',
      particleStyle: 'crown',
      giftNumber: 104,
    },
    {
      id: 'ring-gift-3m',
      name: 'Imperial Ruby Ring',
      cost: 2_300_000,
      charmValue: 2_300_000,
      randomCoinsMin: 115_000,
      randomCoinsMax: 1_725_000,
      rarity: 'Mythic',
      primaryColor: '#EF4444',
      secondaryColor: '#FBBF24',
      description: '2.3M coin crimson imperial ruby ring showcase.',
      particleStyle: 'heart',
      giftNumber: 105,
    },
    {
      id: 'ring-gift-5m',
      name: 'Celestial Halo Ring',
      cost: 3_000_000,
      charmValue: 3_000_000,
      randomCoinsMin: 150_000,
      randomCoinsMax: 2_250_000,
      rarity: 'Mythic',
      primaryColor: '#A855F7',
      secondaryColor: '#38BDF8',
      description: '3M coin celestial halo ring across the entire room.',
      particleStyle: 'phoenix',
      giftNumber: 106,
    },
    {
      id: 'ring-gift-7m',
      name: 'Eternal Sovereign Ring',
      cost: 4_000_000,
      charmValue: 4_000_000,
      randomCoinsMin: 200_000,
      randomCoinsMax: 3_000_000,
      rarity: 'Mythic',
      primaryColor: '#EC4899',
      secondaryColor: '#FDE047',
      description: '4M coin eternal sovereign diamond band.',
      particleStyle: 'crown',
      giftNumber: 107,
    },
    {
      id: 'ring-gift-10m',
      name: 'OG VELOCITY Mythic Diamond Ring',
      cost: 5_000_000,
      charmValue: 5_000_000,
      randomCoinsMin: 250_000,
      randomCoinsMax: 3_750_000,
      rarity: 'Mythic',
      primaryColor: '#FACC15',
      secondaryColor: '#22D3EE',
      description: 'The pinnacle 5M coin Mythic Diamond Ring gift.',
      particleStyle: 'crown',
      giftNumber: 108,
    },
  ];

  const [ringsSeeded] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'ring_gifts_v1_seeded'));

  if (!ringsSeeded) {
    await db.insert(gifts).values(ringGiftDefs).onConflictDoNothing();

    const [catRow] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'gift_categories'));
    const existingCats = (catRow?.value as Record<string, string>) || {};
    const nextCats: Record<string, string> = { ...existingCats };
    for (const rg of ringGiftDefs) {
      nextCats[rg.id] = 'ring';
    }
    await db
      .insert(platformSettings)
      .values({ key: 'gift_categories', value: nextCats, updatedByUid: 'system', updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: nextCats, updatedAt: new Date() },
      });

    await db
      .insert(platformSettings)
      .values({
        key: 'ring_gifts_v1_seeded',
        value: { appliedAt: new Date().toISOString() },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // One-time migration: Update all Shop Rings (ring-1..ring-16) and Ring Gifts (ring-gift-*) to 600K - 5M coins
  const [rings600k5mMigrated] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'ring_prices_600k_5m_v1'));

  if (!rings600k5mMigrated) {
    const shopRings = DEFAULT_SHOP_ITEMS_SEED.filter((i) => i.category === 'ring');
    for (const r of shopRings) {
      await db
        .insert(shopItems)
        .values(r)
        .onConflictDoUpdate({
          target: shopItems.id,
          set: {
            priceCoins: r.priceCoins,
            description: r.description,
            updatedAt: new Date(),
          },
        });
    }
    for (const rg of ringGiftDefs) {
      await db
        .insert(gifts)
        .values(rg)
        .onConflictDoUpdate({
          target: gifts.id,
          set: {
            cost: rg.cost,
            charmValue: rg.charmValue,
            randomCoinsMin: rg.randomCoinsMin,
            randomCoinsMax: rg.randomCoinsMax,
            description: rg.description,
          },
        });
    }
    await db
      .insert(platformSettings)
      .values({
        key: 'ring_prices_600k_5m_v1',
        value: { appliedAt: new Date().toISOString(), min: 600_000, max: 5_000_000 },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // One-time migration: Guarantee every gift in DB has randomCoinsMax strictly < cost (never >= cost)
  const [giftCapsMigrated] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_return_caps_strict_v2'));

  if (!giftCapsMigrated) {
    const allGifts = await db.select().from(gifts);
    for (const g of allGifts) {
      const cost = Math.max(0, Math.floor(Number(g.cost ?? 0)));
      const curMin = Math.max(0, Math.floor(Number(g.randomCoinsMin ?? 0)));
      const curMax = Math.max(0, Math.floor(Number(g.randomCoinsMax ?? 0)));
      const hardMax = Math.max(0, cost - 1);
      const nextMax =
        cost <= 1
          ? 0
          : Math.max(0, Math.min(curMax >= cost ? Math.floor(cost * 0.78) : curMax, Math.floor(cost * 0.85), hardMax));
      const nextMin = Math.max(0, Math.min(curMin, nextMax));
      if (nextMin !== curMin || nextMax !== curMax) {
        await db
          .update(gifts)
          .set({
            randomCoinsMin: nextMin,
            randomCoinsMax: nextMax,
            updatedAt: new Date(),
          })
          .where(eq(gifts.id, g.id));
      }
    }
    await db
      .insert(platformSettings)
      .values({
        key: 'gift_return_caps_strict_v2',
        value: { appliedAt: new Date().toISOString() },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // Upsert 10 Tag Tokens + Ring categories into shop_items (idempotent)
  const [tokenShopSynced] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'token_shop_seeded_v1'));

  if (!tokenShopSynced) {
    const tokenSeeds = DEFAULT_SHOP_ITEMS_SEED.filter((i) => i.category === 'token');
    for (const item of tokenSeeds) {
      await db
        .insert(shopItems)
        .values({ ...item, active: true })
        .onConflictDoUpdate({
          target: shopItems.id,
          set: {
            name: item.name,
            category: item.category,
            priceCoins: item.priceCoins,
            previewColor: item.previewColor,
            description: item.description,
            imageUrl: item.imageUrl ?? null,
            styleVariant: item.styleVariant ?? null,
            sortOrder: item.sortOrder ?? 20,
            active: true,
            updatedAt: new Date(),
          },
        });
    }
    const ringSeeds = DEFAULT_SHOP_ITEMS_SEED.filter((i) => i.category === 'ring');
    for (const ring of ringSeeds) {
      await db
        .update(shopItems)
        .set({ styleVariant: ring.styleVariant ?? 'Royal', updatedAt: new Date() })
        .where(eq(shopItems.id, ring.id));
    }
    await db
      .insert(platformSettings)
      .values({
        key: 'token_shop_seeded_v1',
        value: { appliedAt: new Date().toISOString(), count: tokenSeeds.length },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // One-time atomic User Level / Charm / VIP reset (strictly preserves accounts, UIDs, wallets & purchased items)
  const [levelResetApplied] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'one_time_full_level_reset_v1'));

  if (!levelResetApplied) {
    await db.transaction(async (tx) => {
      await tx.delete(charmRecords);
      await tx
        .update(rankings)
        .set({ charmScore: 0, giftsSentScore: 0, updatedAt: new Date() });
      await tx
        .update(vipMemberships)
        .set({
          vipLevel: 0,
          vipStatus: 'inactive',
          vipGrowth: 0,
          planLabel: null,
          activatedByOrderId: null,
          activatedByAdminUid: null,
          activatedAt: null,
          expiresAt: null,
          lastDecayDateKey: null,
          lastDecayAt: null,
          updatedAt: new Date(),
        });
      await tx
        .update(profiles)
        .set({ userLevel: 1, userXp: 0, updatedAt: new Date() });
      await tx
        .insert(platformSettings)
        .values({
          key: 'one_time_full_level_reset_v1',
          value: { appliedAt: new Date().toISOString(), preserved: ['users', 'auth_identities', 'wallets', 'user_inventory'] },
          updatedByUid: 'system',
          updatedAt: new Date(),
        })
        .onConflictDoNothing();
    });
  }

  // Master Update v1 idempotent migration:
  // 1) Seed Room Levels 1..30 (cumulative EXP, 20 coins = 1 EXP)
  // 2) Replace old bg-velocity-* themes with 18 curated luxury themes (without overwriting custom bgUrl)
  // 3) Preserve existing rooms' roomLevel & guarantee cumulative roomXp >= level threshold
  // 4) Seed Animated Seat Styles, VIP Feature Unlocks, VIP 7-18 Broadcast Config, & 4 Shop Categories
  const [masterUpgradeApplied] = await db
    .select({ key: platformSettings.key })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'master_upgrade_v1'));

  if (!masterUpgradeApplied) {
    for (const lvlCfg of ROOM_LEVEL_CONFIGS_SEED) {
      await db
        .insert(roomLevelConfigs)
        .values({ ...lvlCfg, enabled: true })
        .onConflictDoUpdate({
          target: roomLevelConfigs.level,
          set: {
            title: lvlCfg.title,
            requiredExp: lvlCfg.requiredExp,
            seatSlots: lvlCfg.seatSlots,
            adminSlots: lvlCfg.adminSlots,
            bgUnlockCount: lvlCfg.bgUnlockCount,
            coOwnerSlots: lvlCfg.coOwnerSlots,
            tier: lvlCfg.tier,
            unlockSummary: lvlCfg.unlockSummary,
            updatedAt: new Date(),
          },
        });
    }

    for (const bg of CURATED_ROOM_BACKGROUNDS_18) {
      await db
        .insert(roomBackgrounds)
        .values({ ...bg, active: true })
        .onConflictDoUpdate({
          target: roomBackgrounds.id,
          set: {
            name: bg.name,
            gradient: bg.gradient,
            accent: bg.accent,
            ambiance: bg.ambiance,
            minRoomLevel: bg.minRoomLevel,
            priceCoins: bg.priceCoins,
            isFreeRoomReward: bg.isFreeRoomReward,
            isBranded: bg.isBranded,
            isAnimated: bg.isAnimated,
            published: true,
            sortOrder: bg.sortOrder,
            active: true,
            updatedAt: new Date(),
          },
        });
    }

    const legacyBgRemap: Record<string, string> = {
      'bg-velocity-royal': 'bg-lv1-midnight-black',
      'bg-velocity-neon': 'bg-lv3-deep-ocean',
      'bg-velocity-gold': 'bg-lv6-og-royal-gold',
      'bg-velocity-cyber': 'bg-lv10-og-midnight-palace',
      'bg-velocity-celestial': 'bg-lv12-emerald-luxury',
    };

    for (const legacyId of Object.keys(legacyBgRemap)) {
      await db
        .update(roomBackgrounds)
        .set({ active: false, published: false, updatedAt: new Date() })
        .where(eq(roomBackgrounds.id, legacyId));
      await db
        .update(voiceRooms)
        .set({ bgThemeId: legacyBgRemap[legacyId], updatedAt: new Date() })
        .where(eq(voiceRooms.bgThemeId, legacyId));
    }

    // Preserve existing rooms at roomLevel > 1 by guaranteeing cumulative floor XP
    const elevatedRooms = await db
      .select({ id: voiceRooms.id, roomLevel: voiceRooms.roomLevel, roomXp: voiceRooms.roomXp })
      .from(voiceRooms)
      .where(gt(voiceRooms.roomLevel, 1));
    for (const er of elevatedRooms) {
      const clampedLvl = Math.max(1, Math.min(30, Number(er.roomLevel || 1)));
      const floorXp = ROOM_LEVEL_CONFIGS_SEED[clampedLvl - 1]?.requiredExp ?? 0;
      const curXp = Math.max(0, Number(er.roomXp || 0));
      if (curXp < floorXp) {
        await db
          .update(voiceRooms)
          .set({ roomXp: floorXp, updatedAt: new Date() })
          .where(eq(voiceRooms.id, er.id));
      }
    }

    // Seed new shop categories ('room-theme', 'room-bubble', 'private-bubble') & deactivate old generic room themes
    const newShopCategories = DEFAULT_SHOP_ITEMS_SEED.filter((s) =>
      ['room-theme', 'room-bubble', 'private-bubble', 'entry'].includes(s.category)
    );
    for (const item of newShopCategories) {
      await db
        .insert(shopItems)
        .values({ ...item, active: true })
        .onConflictDoUpdate({
          target: shopItems.id,
          set: {
            name: item.name,
            category: item.category,
            description: item.description,
            priceCoins: item.priceCoins,
            durationDays: 'durationDays' in item ? (item.durationDays ?? null) : null,
            previewColor: item.previewColor,
            styleVariant: item.styleVariant ?? null,
            sortOrder: item.sortOrder,
            active: true,
            updatedAt: new Date(),
          },
        });
    }
    for (const legacyThemeId of ['theme-aurora', 'theme-golden', 'theme-river']) {
      await db
        .update(shopItems)
        .set({ active: false, updatedAt: new Date() })
        .where(eq(shopItems.id, legacyThemeId));
    }

    for (const seatStyle of DEFAULT_ANIMATED_SEAT_STYLES_SEED) {
      await db.insert(animatedSeatStyles).values(seatStyle).onConflictDoNothing();
    }

    await db
      .insert(platformSettings)
      .values({
        key: 'vip_feature_unlocks',
        value: { rules: DEFAULT_VIP_FEATURE_UNLOCKS_SEED },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();

    await db
      .insert(platformSettings)
      .values({
        key: 'vip_server_notification_config',
        value: DEFAULT_VIP_SERVER_NOTIFY_CONFIG,
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();

    // Update app_config maxRoomLevel to 30 while preserving any existing flags
    const [appCfgRow] = await db.select().from(platformSettings).where(eq(platformSettings.key, 'app_config'));
    if (appCfgRow?.value && typeof appCfgRow.value === 'object') {
      const val = appCfgRow.value as Record<string, any>;
      const nextLimits = { ...(val.voiceRoomLimits || DEFAULT_APP_CONFIG.voiceRoomLimits), maxRoomLevel: 30 };
      await db
        .update(platformSettings)
        .set({ value: { ...val, voiceRoomLimits: nextLimits }, updatedAt: new Date() })
        .where(eq(platformSettings.key, 'app_config'));
    }

    await db
      .insert(platformSettings)
      .values({
        key: 'master_upgrade_v1',
        value: { appliedAt: new Date().toISOString(), version: 'master_update_v1' },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  // Advanced VIP Benefits (VIP 1-20) & Newbie 3-Day Welcome Frame migration (idempotent)
  const [vipUpgradeV2Row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'vip_benefits_upgrade_v2'));
  if (!vipUpgradeV2Row) {
    await db
      .insert(shopItems)
      .values({
        id: NEWBIE_WELCOME_FRAME_ID,
        name: 'Newbie Welcome Frame',
        category: 'frame',
        priceCoins: 0,
        previewColor: '#22D3EE',
        description: 'Exclusive 3-day golden winged welcome frame automatically gifted to new OG VELOCITY members.',
        imageUrl: NEWBIE_WELCOME_FRAME_URL,
        durationDays: 3,
        active: false, // Granted automatically on new registration only — not purchasable in Shop
        sortOrder: 1,
      })
      .onConflictDoUpdate({
        target: shopItems.id,
        set: {
          name: 'Newbie Welcome Frame',
          description: 'Exclusive 3-day golden winged welcome frame automatically gifted to new OG VELOCITY members.',
          imageUrl: NEWBIE_WELCOME_FRAME_URL,
          durationDays: 3,
          active: false,
          updatedAt: new Date(),
        },
      });

    await db
      .insert(platformSettings)
      .values({
        key: 'vip_feature_unlocks',
        value: { rules: DEFAULT_VIP_FEATURE_UNLOCKS_SEED },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: { rules: DEFAULT_VIP_FEATURE_UNLOCKS_SEED },
          updatedByUid: 'system',
          updatedAt: new Date(),
        },
      });

    await db
      .insert(platformSettings)
      .values({
        key: 'vip_benefits_upgrade_v2',
        value: { appliedAt: new Date().toISOString(), version: 'vip_benefits_upgrade_v2' },
        updatedByUid: 'system',
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }
}


