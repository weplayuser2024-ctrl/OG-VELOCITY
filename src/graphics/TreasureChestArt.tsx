import React from 'react';
import { resolveAssetUrl } from '../utils/assetUrl';

export type ChestPaletteVariant =
  | 'silver_blue'     // Relationship 100K (Normal)
  | 'royal_blue'      // Relationship 500K (Advance)
  | 'amethyst'        // Relationship 1M (Rare)
  | 'crimson_gold'    // Relationship 10M (Epic)
  | 'legendary_gold'  // Relationship 30M (Legendary winged crown)
  | 'violet_spark'    // Room Chest 1 (Claim/Opened radiant crown)
  | 'room_blue'       // Room Chest 2 (Blue silver)
  | 'room_crimson'    // Room Chest 3 (Red gold)
  | 'vip_ivory'       // Room Chest 4 (VIP Exclusive I - Ivory Gold Crown)
  | 'room_amethyst'   // Room Chest 5 (Purple silver)
  | 'emerald_gold'    // Room Chest 6 (Green gold)
  | 'rose_pink'       // Room Chest 7 (Pink gold)
  | 'vip_imperial';   // Room Chest 8 (VIP Exclusive II - Purple Gold Crown)

const CHEST_HD_ASSET_MAP: Record<ChestPaletteVariant, string> = {
  silver_blue: '/assets/auction/rel_chest_100k.png',
  royal_blue: '/assets/auction/rel_chest_500k.png',
  amethyst: '/assets/auction/rel_chest_1m.png',
  crimson_gold: '/assets/auction/rel_chest_10m.png',
  legendary_gold: '/assets/auction/rel_chest_30m.png',
  violet_spark: '/assets/auction/room_chest_1_open.png',
  room_blue: '/assets/auction/room_chest_2.png',
  room_crimson: '/assets/auction/room_chest_3.png',
  vip_ivory: '/assets/auction/room_chest_4_vip.png',
  room_amethyst: '/assets/auction/room_chest_5.png',
  emerald_gold: '/assets/auction/room_chest_6.png',
  rose_pink: '/assets/auction/room_chest_7.png',
  vip_imperial: '/assets/auction/room_chest_8_vip.png',
};

export const TreasureChestArt: React.FC<{
  variant: ChestPaletteVariant;
  state: 'locked' | 'claimable' | 'opened';
  size?: number;
  customImageUrl?: string | null;
  className?: string;
}> = ({ variant, state, size = 56, customImageUrl, className = '' }) => {
  const isOpened = state === 'opened';
  const isClaimable = state === 'claimable';

  // Use admin-uploaded custom image if it's a real custom URL (not legacy generic webp placeholders)
  const isCustomUploaded =
    Boolean(customImageUrl) &&
    !/\/assets\/chests\/chest_[123]_(locked|opened)\.webp/i.test(String(customImageUrl));

  const srcUrl = isCustomUploaded && customImageUrl
    ? resolveAssetUrl(customImageUrl)
    : resolveAssetUrl(CHEST_HD_ASSET_MAP[variant] || CHEST_HD_ASSET_MAP.royal_blue);

  return (
    <div
      style={{ width: size, height: Math.round(size * 0.9) }}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
    >
      {/* Subtle golden aura when claimable or opened */}
      {(isClaimable || isOpened) && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 rounded-full ${
            isClaimable ? 'animate-pulse' : ''
          }`}
          style={{
            background: isClaimable
              ? 'radial-gradient(circle, rgba(253,224,71,0.55) 0%, rgba(245,158,11,0.22) 48%, transparent 74%)'
              : 'radial-gradient(circle, rgba(253,224,71,0.32) 0%, rgba(217,70,239,0.14) 55%, transparent 78%)',
          }}
        />
      )}

      <img
        src={srcUrl}
        alt={variant}
        referrerPolicy="no-referrer"
        draggable={false}
        className={`relative z-10 h-full w-full object-contain transition-transform duration-200 ${
          isClaimable
            ? 'scale-[1.06] drop-shadow-[0_0_12px_rgba(253,224,71,0.75)]'
            : isOpened
              ? 'opacity-90 drop-shadow-[0_0_8px_rgba(253,224,71,0.45)]'
              : 'drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]'
        }`}
      />
    </div>
  );
};
