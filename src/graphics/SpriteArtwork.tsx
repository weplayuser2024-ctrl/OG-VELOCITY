import React from 'react';
import { resolveAssetUrl } from '../utils/assetUrl';
import { formatCompactNumber } from '../utils/numberFormat';

// Clean transparent cutouts extracted from user-provided OG VELOCITY asset sheets
// Only the badge / ring / frame / gift itself is visible with zero background rectangle.

function getVipBadgeGlowColor(level: number): string {
  if (level <= 2) return 'rgba(56, 189, 248, 0.65)';
  if (level <= 4) return 'rgba(52, 211, 153, 0.65)';
  if (level <= 6) return 'rgba(168, 85, 247, 0.7)';
  if (level <= 8) return 'rgba(251, 113, 133, 0.72)';
  if (level <= 10) return 'rgba(251, 191, 36, 0.78)';
  if (level === 11) return 'rgba(255, 107, 53, 0.84)';
  if (level === 12) return 'rgba(0, 229, 255, 0.86)';
  if (level === 13) return 'rgba(255, 46, 147, 0.88)';
  if (level === 14) return 'rgba(124, 58, 237, 0.9)';
  if (level === 15) return 'rgba(16, 185, 129, 0.9)';
  if (level === 16) return 'rgba(59, 130, 246, 0.92)';
  if (level === 17) return 'rgba(239, 68, 68, 0.94)';
  if (level === 18) return 'rgba(6, 182, 212, 0.95)';
  if (level === 19) return 'rgba(220, 38, 38, 0.96)';
  return 'rgba(168, 85, 247, 0.98)';
}

export const VipBadgeArt: React.FC<{ level: number; size?: number; className?: string }> = ({
  level,
  size = 40,
  className = '',
}) => {
  if (level <= 0) return null;
  const clamped = Math.max(1, Math.min(20, Math.round(level)));
  const glowColor = getVipBadgeGlowColor(clamped);
  return (
    <img
      src={resolveAssetUrl(`/assets/cutouts/vip_${clamped}.webp`)}
      alt={`VIP ${clamped} Badge`}
      loading="lazy"
      decoding="async"
      style={{
        height: size,
        width: 'auto',
        filter: `drop-shadow(0 0 ${Math.max(5, Math.round(size * 0.24))}px ${glowColor})`,
      }}
      className={`vip-badge-shine shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const RoomLevelBadgeArt: React.FC<{
  level: number;
  size?: number;
  className?: string;
}> = ({ level, size = 42, className = '' }) => {
  const clamped = Math.max(1, Math.min(30, Math.round(level)));
  return (
    <img
      src={resolveAssetUrl(`/assets/cutouts/room_${clamped}.webp`)}
      alt={`Room Level ${clamped} Badge`}
      loading="lazy"
      decoding="async"
      style={{ height: size, width: 'auto' }}
      className={`shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const CharmBadgeArt: React.FC<{ level: number; size?: number; className?: string }> = ({
  level,
  size = 40,
  className = '',
}) => {
  if (!level || level <= 0) return null;
  const clamped = Math.max(1, Math.min(30, Math.round(level)));
  return (
    <img
      src={resolveAssetUrl(`/assets/cutouts/charm_${clamped}.webp?v=20261214c2`)}
      alt={`Charm Level ${clamped} Badge`}
      loading="lazy"
      decoding="async"
      style={{ height: size, width: 'auto' }}
      className={`shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

// Actual User Charm Badge + Glossy Violet Points Pill (renders only the earned Charm Lv.1..30 HD badge; never a hardcoded crown)
export const ProfileCrownCharmPill: React.FC<{
  level: number;
  pointsLabel: string;
  onClick?: () => void;
  title?: string;
  className?: string;
}> = ({ level, pointsLabel, onClick, title, className = '' }) => {
  const safeLevel = Math.max(0, Math.min(30, Math.round(level || 0)));

  const content = (
    <span
      className={`relative inline-flex h-[32px] items-center select-none ${className}`}
    >
      {safeLevel >= 1 && (
        <span className="relative z-10 -mr-2.5 flex h-[34px] w-[36px] shrink-0 items-center justify-center drop-shadow-[0_2px_6px_rgba(88,28,135,0.5)]">
          <CharmBadgeArt level={safeLevel} size={32} />
        </span>
      )}

      {/* Glossy Metallic Violet Charm Value Bar */}
      <span
        className={`inline-flex h-[24px] min-w-[66px] items-center justify-center border border-purple-200/80 bg-gradient-to-b from-[#9333EA] via-[#6D28D9] to-[#4C1D95] font-mono-tabular text-[12px] font-black tracking-tight text-purple-50 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_2px_8px_rgba(109,40,217,0.38)] ${
          safeLevel >= 1
            ? 'rounded-r-full border-l-0 pr-3 pl-4'
            : 'rounded-full px-3'
        }`}
      >
        <span className="leading-none">
          {safeLevel >= 1 ? pointsLabel : `Charm · ${pointsLabel}`}
        </span>
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className="inline-flex items-center transition hover:brightness-110 active:scale-95"
      >
        {content}
      </button>
    );
  }
  return content;
};

// Active-only Real VIP Level Badge (never displays a generic yellow "VIP" pill or inactive VIP 0 badge)
export const ProfileVipGoldPill: React.FC<{
  level: number;
  label?: string;
  onClick?: () => void;
  className?: string;
}> = ({ level, onClick, className = '' }) => {
  const safeLevel = Math.max(0, Math.min(20, Math.round(level || 0)));
  if (safeLevel < 1) return null;

  const inner = (
    <span className={`inline-flex h-8 items-center select-none ${className}`}>
      <VipBadgeArt level={safeLevel} size={26} />
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={`VIP ${safeLevel}`}
        className="inline-flex items-center transition hover:scale-105 active:scale-95"
      >
        {inner}
      </button>
    );
  }
  return inner;
};

export const RingSpriteArt: React.FC<{
  ringNumber: number;
  size?: number;
  alt?: string;
  imageUrl?: string;
  animated?: boolean;
  className?: string;
}> = ({ ringNumber, size = 64, alt = 'Ring', imageUrl, className = '' }) => {
  const clamped = Math.max(1, Math.min(16, Math.round(ringNumber)));
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ height: size, width: size }}
    >
      <img
        src={resolveAssetUrl(imageUrl || `/assets/cutouts/ring_${clamped}.webp`)}
        alt={alt}
        loading="lazy"
        decoding="async"
        style={{ height: size, width: size }}
        className="relative z-10 shrink-0 bg-transparent object-contain select-none"
        draggable={false}
      />
    </span>
  );
};

export const TokenSpriteArt: React.FC<{
  tokenNumber: number;
  size?: number;
  alt?: string;
  imageUrl?: string;
  className?: string;
}> = ({ tokenNumber, size = 64, alt = 'Tag Token', imageUrl, className = '' }) => {
  const clamped = Math.max(1, Math.min(10, Math.round(tokenNumber)));
  return (
    <img
      src={resolveAssetUrl(imageUrl || `/assets/cutouts/tokens/token_${clamped}.webp`)}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={{ height: size, width: size }}
      className={`shrink-0 rounded-xl bg-transparent object-cover select-none drop-shadow-[0_4px_12px_rgba(56,189,248,0.38)] ${className}`}
      draggable={false}
    />
  );
};

const TITLE_SPRITE_CACHE_VERSION = '20261217t1';

const LEGACY_TITLE_SPRITE_MAP: Record<string, string> = {
  owner: 'weekly_star',
  richie_rich: 'rich_user',
  rank_toper: 'ranking_topper',
  rank_topper: 'ranking_topper',
};

export const CustomTitleBadgeArt: React.FC<{
  titleId?: string | null;
  imageUrl?: string | null;
  label?: string | null;
  size?: number;
  className?: string;
}> = ({ titleId, imageUrl, label, size = 24, className = '' }) => {
  const [failed, setFailed] = React.useState(false);
  const rawId = titleId ? String(titleId).trim().toLowerCase() : '';
  const cleanId = LEGACY_TITLE_SPRITE_MAP[rawId] || rawId;
  if (!cleanId && !imageUrl) return null;

  let rawSrc = imageUrl || `/assets/titles/${cleanId}.png`;
  if (/\/assets\/cutouts\/titles\/(owner)\.webp/i.test(rawSrc)) {
    rawSrc = `/assets/titles/weekly_star.png`;
  } else if (/\/assets\/cutouts\/titles\/richie_rich\.webp/i.test(rawSrc)) {
    rawSrc = `/assets/titles/rich_user.png`;
  } else if (/\/assets\/cutouts\/titles\/rank_toper\.webp/i.test(rawSrc)) {
    rawSrc = `/assets/titles/ranking_topper.png`;
  } else if (/\/assets\/cutouts\/titles\/([a-z0-9_]+)\.webp/i.test(rawSrc)) {
    const match = /\/assets\/cutouts\/titles\/([a-z0-9_]+)\.webp/i.exec(rawSrc);
    if (match?.[1]) {
      const mapped = LEGACY_TITLE_SPRITE_MAP[match[1].toLowerCase()] || match[1].toLowerCase();
      rawSrc = `/assets/titles/${mapped}.png`;
    }
  }

  const versionedSrc =
    rawSrc.startsWith('/assets/titles/') && !rawSrc.includes('?v=')
      ? `${rawSrc}?v=${TITLE_SPRITE_CACHE_VERSION}`
      : rawSrc;
  const resolvedSrc = resolveAssetUrl(versionedSrc);
  const displayLabel = label || cleanId.replace(/_/g, ' ').toUpperCase() || 'Title';

  if (failed) {
    return (
      <span
        style={{ height: size, lineHeight: 1 }}
        className={`inline-flex shrink-0 items-center rounded-full border border-amber-300/60 bg-gradient-to-r from-[#2B144A] to-[#1A1333] px-2 text-[9px] font-black tracking-wide text-amber-200 uppercase select-none ${className}`}
      >
        {displayLabel}
      </span>
    );
  }

  return (
    <span
      className={`og-title-shine relative inline-flex shrink-0 items-center overflow-hidden align-middle select-none ${className}`}
      style={{ height: size }}
      title={displayLabel}
    >
      <img
        src={resolvedSrc}
        alt={displayLabel}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        style={{ height: size, width: 'auto', maxWidth: Math.round(size * 4.5) }}
        className="block shrink-0 bg-transparent object-contain select-none"
        draggable={false}
      />
    </span>
  );
};

export const UserTitlesStrip: React.FC<{
  titles?: Array<{
    id?: string | null;
    titleId?: string | null;
    label?: string | null;
    imageUrl?: string | null;
    expiresAt?: string | null;
  } | null> | null;
  fallbackTitle?: {
    id?: string | null;
    titleId?: string | null;
    label?: string | null;
    imageUrl?: string | null;
    expiresAt?: string | null;
  } | null;
  size?: number;
  className?: string;
}> = ({ titles, fallbackTitle, size = 24, className = '' }) => {
  const nowMs = Date.now();
  const list = React.useMemo(() => {
    const raw = Array.isArray(titles) && titles.length > 0 ? titles : fallbackTitle ? [fallbackTitle] : [];
    const seen = new Set<string>();
    return raw.filter((item): item is NonNullable<typeof item> => {
      if (!item) return false;
      const key = String(item.titleId || item.id || '').trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      if (item.expiresAt) {
        const expMs = new Date(item.expiresAt).getTime();
        if (Number.isFinite(expMs) && expMs <= nowMs) return false;
      }
      seen.add(key);
      return true;
    });
  }, [titles, fallbackTitle, nowMs]);

  if (list.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {list.map((t) => {
        const tid = String(t.titleId || t.id || '');
        return (
          <CustomTitleBadgeArt
            key={tid}
            titleId={tid}
            imageUrl={t.imageUrl}
            label={t.label}
            size={size}
          />
        );
      })}
    </div>
  );
};

export const OgPacketEnvelopeArt: React.FC<{
  coverStyle?: string | null;
  imageUrl?: string | null;
  size?: number;
  alt?: string;
  className?: string;
}> = ({ coverStyle = 'default', imageUrl, size = 64, alt = 'OG Packet', className = '' }) => {
  const styleKey = String(coverStyle || 'default').toLowerCase();
  const mapUrl: Record<string, string> = {
    default: '/assets/packets/og_packet_default.png',
    royal_purple: '/assets/packets/og_packet_royal_purple.png',
    ocean_blue: '/assets/packets/og_packet_ocean_blue.png',
    pink_love: '/assets/packets/og_packet_pink_love.png',
    black_gold: '/assets/packets/og_packet_black_gold.png',
  };
  const src = resolveAssetUrl(imageUrl || mapUrl[styleKey] || mapUrl.default);
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      style={{ height: size, width: 'auto' }}
      className={`shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const OgPacketBannerIconArt: React.FC<{
  imageUrl?: string | null;
  size?: number;
  className?: string;
}> = ({ imageUrl, size = 44, className = '' }) => {
  return (
    <img
      src={resolveAssetUrl(imageUrl || '/assets/packets/og_packet_banner_icon.png')}
      alt="OG Packet Server Notification"
      referrerPolicy="no-referrer"
      loading="eager"
      decoding="async"
      style={{ height: size, width: 'auto' }}
      className={`shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const SeatFrameSpriteArt: React.FC<{
  frameNumber: number;
  size?: number;
  alt?: string;
  imageUrl?: string;
  className?: string;
}> = ({ frameNumber, size = 76, alt = 'Seat Frame', imageUrl, className = '' }) => {
  const clamped = Math.max(1, Math.min(20, Math.round(frameNumber)));
  const resolvedSrc = resolveAssetUrl(imageUrl || `/assets/cutouts/seatframes/seat_frame_${clamped}.webp`);
  const isAnimatedGif = /\.gif(\?|#|$)/i.test(resolvedSrc);
  return (
    <img
      src={resolvedSrc}
      alt={alt}
      width={size}
      height={size}
      loading={isAnimatedGif ? 'eager' : 'lazy'}
      decoding={isAnimatedGif ? 'auto' : 'async'}
      style={{ height: size, width: size }}
      className={`pointer-events-none shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const resolveChatFrameNumber = (frameIdOrBubble?: string): number | undefined => {
  if (!frameIdOrBubble) return undefined;
  const m = /^bubble-(\d+)$/.exec(frameIdOrBubble);
  if (m) return Math.max(1, Math.min(12, Number(m[1])));
  if (frameIdOrBubble === 'bubble-stars') return 4;
  if (frameIdOrBubble === 'bubble-phantom') return 6;
  if (frameIdOrBubble === 'bubble-waves') return 9;
  if (frameIdOrBubble === 'bubble-gold-ribbon') return 1;
  if (frameIdOrBubble === 'bubble-neon-pulse') return 7;
  return undefined;
};

export const ChatFrameMessage: React.FC<{
  frameNumber: number;
  avatarNode?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ frameNumber, avatarNode, children, className = '' }) => {
  const clamped = Math.max(1, Math.min(12, Math.round(frameNumber)));
  const isLightBanner = clamped === 5 || clamped === 8;
  return (
    <div
      className={`relative flex min-h-[56px] w-full max-w-[320px] items-center overflow-visible py-2 pr-8 pl-[27%] ${
        isLightBanner ? 'text-slate-950' : 'text-white'
      } ${className}`}
    >
      <img
        src={resolveAssetUrl(`/assets/cutouts/chatframes/chat_frame_${clamped}.webp`)}
        alt={`Chat Frame ${clamped}`}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-fill select-none"
        draggable={false}
      />
      {avatarNode && (
        <div className="pointer-events-none absolute top-1/2 left-[6.5%] z-10 flex h-[64%] aspect-square -translate-y-1/2 items-center justify-center overflow-hidden rounded-full">
          {avatarNode}
        </div>
      )}
      <div className="relative z-10 min-w-0 flex-1 text-left leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
        {children}
      </div>
    </div>
  );
};

export const OG_COIN_ASSET_URL =
  '/assets/aistudio/file_00000000c9bc8211bdff3c472de45b6c_d5f94042.png';

export const ZayroCoinArt: React.FC<{
  size?: number;
  className?: string;
}> = ({ size = 20, className = '' }) => {
  return (
    <img
      src={resolveAssetUrl(OG_COIN_ASSET_URL)}
      alt="OG Coin"
      loading="lazy"
      decoding="async"
      width={size}
      height={size}
      style={{ height: size, width: size }}
      className={`shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const EmoteSpriteArt: React.FC<{
  emoteNumber: number;
  size?: number;
  imageUrl?: string;
  alt?: string;
  animated?: boolean;
  motion?: 'bounce' | 'sway' | 'shake' | 'pulse';
  className?: string;
}> = ({
  emoteNumber,
  size = 44,
  imageUrl,
  alt = 'Panda Emote',
  className = '',
}) => {
  const clamped = ((Math.max(1, Math.round(emoteNumber || 1)) - 1) % 25) + 1;
  const padded = String(clamped).padStart(2, '0');
  const isLegacyPath =
    !imageUrl ||
    imageUrl.includes('/assets/cutouts/emotes/') ||
    imageUrl.includes('/assets/emotes/live_emote_');
  const resolvedSrc = isLegacyPath ? `/assets/emotes/panda_emote_${padded}.webp` : imageUrl;
  return (
    <img
      src={resolveAssetUrl(resolvedSrc)}
      alt={alt}
      loading="eager"
      decoding="async"
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-xl bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

export const StickerSpriteArt: React.FC<{
  stickerNumber?: number;
  imageUrl?: string;
  size?: number;
  alt?: string;
  className?: string;
}> = ({ stickerNumber = 1, imageUrl, size = 72, alt = 'Sticker', className = '' }) => {
  const clamped = Math.max(1, Math.min(15, Math.round(stickerNumber || 1)));
  return (
    <img
      src={resolveAssetUrl(imageUrl || `/assets/cutouts/stickers/sticker_${clamped}.webp`)}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={{ width: size, height: size }}
      className={`shrink-0 bg-transparent object-contain select-none ${className}`}
      draggable={false}
    />
  );
};

// Actual Earned Charm Badge + Points Pill (respects Lv.0 with no crown)
export const CharmBadgePill: React.FC<{
  level: number;
  charm: number;
  className?: string;
}> = ({ level, charm, className = '' }) => {
  const formatted = formatCompactNumber(Math.max(0, charm));
  const clamped = Math.max(0, Math.min(30, Math.round(level || 0)));
  return <ProfileCrownCharmPill level={clamped} pointsLabel={formatted} className={className} />;
};

const normalizeRelationshipSpriteKey = (
  tagType?: string
): 'bro' | 'bestie' | 'sister' | 'soulmate' | 'lover' | 'guardian' => {
  const clean = String(tagType || '').trim().toLowerCase();
  if (clean === 'cp_partner' || clean === 'lover' || clean === 'couple' || clean === 'love') return 'lover';
  if (clean === 'bestie' || clean === 'besties') return 'bestie';
  if (clean === 'sister' || clean === 'sis' || clean === 'sisters') return 'sister';
  if (clean === 'soulmate' || clean === 'soulmates') return 'soulmate';
  if (clean === 'confident' || clean === 'guardian' || clean === 'guardians') return 'guardian';
  return 'bro';
};

const TAG_SPRITE_CACHE_VERSION = '20261212';

export const RelationshipTagSpriteArt: React.FC<{
  tagType?: string;
  level?: number;
  showCrest?: boolean;
  size?: number;
  className?: string;
}> = ({ tagType = 'bro', level = 1, showCrest = false, size = 44, className = '' }) => {
  const key = normalizeRelationshipSpriteKey(tagType);
  const clamped = Math.max(1, Math.min(10, Math.round(level || 1)));
  const src = resolveAssetUrl(
    showCrest
      ? `/assets/cutouts/tags/${key}/crest.webp?v=${TAG_SPRITE_CACHE_VERSION}`
      : `/assets/cutouts/tags/${key}/lv${clamped}.webp?v=${TAG_SPRITE_CACHE_VERSION}`
  );

  return (
    <img
      src={src}
      alt={`${key} ${showCrest ? 'crest' : `Lv.${clamped}`}`}
      loading="lazy"
      decoding="async"
      style={{
        height: size,
        width: 'auto',
        maxWidth: '100%',
        maxHeight: '100%',
      }}
      className={`inline-block shrink-0 bg-transparent object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
      draggable={false}
    />
  );
};

export const AdjacentTagConnectorArt: React.FC<{
  tagType?: string;
  level?: number;
  label?: string;
  size?: number;
  hideLevelText?: boolean;
  className?: string;
}> = ({ tagType = 'bro', level = 1, label, size = 34, hideLevelText = true, className = '' }) => {
  const key = normalizeRelationshipSpriteKey(tagType);
  const displayLabel = label
    ? label.toLowerCase() === 'confident'
      ? 'Guardian'
      : label
    : key === 'guardian'
      ? 'Guardian'
      : key;
  const tendrilColors: Record<typeof key, [string, string]> = {
    bro: ['#38BDF8', '#22D3EE'],
    bestie: ['#F472B6', '#EC4899'],
    sister: ['#22C55E', '#4ADE80'],
    soulmate: ['#A855F7', '#FBBF24'],
    lover: ['#FB7185', '#FBBF24'],
    guardian: ['#38BDF8', '#60A5FA'],
  };
  const [c1, c2] = tendrilColors[key];

  return (
    <div className={`relative inline-flex flex-col items-center justify-center select-none ${className}`}>
      <div className="relative flex items-center justify-center">
        <svg
          width={Math.round(size * 1.45)}
          height={Math.round(size * 0.65)}
          viewBox="0 0 96 42"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none absolute inset-0 m-auto opacity-85"
          aria-hidden="true"
        >
          <path
            d="M4 21 C18 11, 28 29, 39 21"
            stroke={c1}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M92 21 C78 11, 68 29, 57 21"
            stroke={c2}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <RelationshipTagSpriteArt
          tagType={key}
          level={level}
          size={size}
          className="relative z-10 drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]"
        />
      </div>
      {!hideLevelText && (displayLabel || (level && level >= 1)) && (
        <span className="-mt-1 rounded-full border border-white/25 bg-[#0B142E]/95 px-1.5 py-0.2 font-mono-tabular text-[8px] font-black text-white shadow">
          {displayLabel}{level && level >= 1 ? ` Lv.${level}` : ''}
        </span>
      )}
    </div>
  );
};

export const OfficialBadge: React.FC<{
  size?: 'xs' | 'sm' | 'md';
  showBrand?: boolean;
  label?: string;
  className?: string;
}> = ({ size = 'sm', showBrand = false, label, className = '' }) => {
  const sizeClasses =
    size === 'xs'
      ? 'gap-1 px-1.5 py-[1.5px] text-[8.5px] leading-none'
      : size === 'md'
        ? 'gap-1.5 px-3 py-1 text-[11px] leading-none'
        : 'gap-1 px-2 py-[2.5px] text-[9.5px] leading-none';
  const iconSize = size === 'xs' ? 11 : size === 'md' ? 15 : 13;
  const textLabel = label || (showBrand ? 'OG VELOCITY OFFICIAL' : 'OFFICIAL');

  return (
    <span
      title="OG VELOCITY Verified Official Account"
      aria-label="OG VELOCITY Official"
      className={`relative inline-flex shrink-0 items-center overflow-hidden rounded-full border border-amber-300/95 bg-gradient-to-r from-[#120C04] via-[#2C1E06] to-[#140E04] font-display font-black tracking-[0.11em] text-amber-100 uppercase shadow-[inset_0_1px_0_rgba(254,243,199,0.3)] select-none ${sizeClasses} ${className}`}
      style={{ contain: 'paint' }}
    >
      <span
        aria-hidden="true"
        className="official-badge-sheen pointer-events-none absolute inset-y-0 left-0 w-9 bg-gradient-to-r from-transparent via-amber-100/40 to-transparent"
      />
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ogv-official-seal" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8L14.65 3.62L17.86 3.5L18.88 6.54L21.55 8.35L20.62 11.43L21.55 14.51L18.88 16.32L17.86 19.36L14.65 19.24L12 21.06L9.35 19.24L6.14 19.36L5.12 16.32L2.45 14.51L3.38 11.43L2.45 8.35L5.12 6.54L6.14 3.5L9.35 3.62L12 1.8Z"
          fill="url(#ogv-official-seal)"
          stroke="#FEF9C3"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M8.3 11.6L10.8 14.1L15.9 8.9"
          stroke="#120C04"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="relative z-10 bg-gradient-to-b from-[#FFFDF5] via-[#FDE68A] to-[#F59E0B] bg-clip-text text-transparent">
        {textLabel}
      </span>
    </span>
  );
};

export const StaffRoleBadge: React.FC<{
  role?: 'user' | 'normal_user' | 'admin' | 'game_admin' | 'super_admin' | string | null;
  isOfficialAdmin?: boolean;
  size?: 'xs' | 'sm' | 'md';
  showBrand?: boolean;
  className?: string;
}> = ({ role, isOfficialAdmin, size = 'sm', showBrand = false, className = '' }) => {
  const normalized = String(role || '').toLowerCase();

  // Super Admin -> OFFICIAL badge (and legacy fallback ONLY when role is omitted)
  if (normalized === 'super_admin' || (!normalized && isOfficialAdmin)) {
    return <OfficialBadge size={size} showBrand={showBrand} className={className} />;
  }

  const sizeStyles =
    size === 'xs'
      ? { height: 18, padX: 'px-1.5', text: 'text-[8.5px]', icon: 11, gap: 'gap-1' }
      : size === 'md'
        ? { height: 24, padX: 'px-2.5', text: 'text-[10.5px]', icon: 14, gap: 'gap-1.5' }
        : { height: 20, padX: 'px-2', text: 'text-[9.5px]', icon: 12, gap: 'gap-1' };

  // App Admin -> ADMIN badge (distinct from OFFICIAL)
  if (normalized === 'admin') {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center ${sizeStyles.gap} rounded-full border border-sky-300/80 bg-gradient-to-r from-[#0F2447] via-[#1D4ED8] to-[#0F2447] ${sizeStyles.padX} font-black tracking-[0.07em] uppercase select-none shadow-[0_0_10px_rgba(56,189,248,0.4)] ${sizeStyles.text} ${className}`}
        style={{ height: sizeStyles.height, lineHeight: 1 }}
        title="OG VELOCITY App Admin"
        aria-label="Admin"
      >
        <svg
          width={sizeStyles.icon}
          height={sizeStyles.icon}
          viewBox="0 0 24 24"
          fill="none"
          className="shrink-0"
          aria-hidden="true"
        >
          <path
            d="M12 2.5L4.5 5.8V11.6C4.5 16.5 7.7 20.8 12 22C16.3 20.8 19.5 16.5 19.5 11.6V5.8L12 2.5Z"
            fill="#38BDF8"
            stroke="#E0F2FE"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 12L11 14.2L15.4 9.7"
            stroke="#082F49"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-sky-100">ADMIN</span>
      </span>
    );
  }

  // Game Admin -> GAME ADMIN badge (distinct from OFFICIAL and ADMIN)
  if (normalized === 'game_admin') {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center ${sizeStyles.gap} rounded-full border border-emerald-300/80 bg-gradient-to-r from-[#062E24] via-[#047857] to-[#062E24] ${sizeStyles.padX} font-black tracking-[0.06em] uppercase select-none shadow-[0_0_10px_rgba(16,185,129,0.4)] ${sizeStyles.text} ${className}`}
        style={{ height: sizeStyles.height, lineHeight: 1 }}
        title="OG VELOCITY Game Admin"
        aria-label="Game Admin"
      >
        <svg
          width={sizeStyles.icon}
          height={sizeStyles.icon}
          viewBox="0 0 24 24"
          fill="none"
          className="shrink-0"
          aria-hidden="true"
        >
          <path
            d="M12 2.5L4.5 5.8V11.6C4.5 16.5 7.7 20.8 12 22C16.3 20.8 19.5 16.5 19.5 11.6V5.8L12 2.5Z"
            fill="#34D399"
            stroke="#D1FAE5"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.5L13.3 10.4L16.4 10.8L14.1 12.9L14.7 16L12 14.5L9.3 16L9.9 12.9L7.6 10.8L10.7 10.4L12 7.5Z"
            fill="#022C22"
          />
        </svg>
        <span className="text-emerald-100">GAME ADMIN</span>
      </span>
    );
  }

  return null;
};

type RoomDisplayRole = 'owner' | 'co_owner' | 'admin' | 'member' | 'visitor';

export function resolveRoomRoleForUid(
  room: {
    ownerUid?: string | null;
    coOwnerUids?: string[] | null;
    adminUids?: string[] | null;
    memberUids?: string[] | null;
  } | null | undefined,
  uid?: string | null,
  publicId?: string | null,
  explicitRole?: RoomDisplayRole | 'speaker' | 'listener' | 'empty' | string | null
): RoomDisplayRole {
  if (explicitRole === 'owner' || explicitRole === 'co_owner' || explicitRole === 'admin') {
    return explicitRole;
  }
  if (!room) return 'visitor';
  const keys = [uid, publicId].filter((v): v is string => Boolean(v && v.trim()));
  if (keys.length === 0) return 'visitor';
  if (room.ownerUid && keys.includes(room.ownerUid)) return 'owner';
  if (Array.isArray(room.coOwnerUids) && keys.some((k) => room.coOwnerUids!.includes(k))) {
    return 'co_owner';
  }
  if (Array.isArray(room.adminUids) && keys.some((k) => room.adminUids!.includes(k))) {
    return 'admin';
  }
  if (Array.isArray(room.memberUids) && keys.some((k) => room.memberUids!.includes(k))) {
    return 'member';
  }
  return 'visitor';
}

export const RoomRoleIcon: React.FC<{
  role?: RoomDisplayRole | 'speaker' | 'listener' | 'empty' | string | null;
  size?: number;
  className?: string;
}> = ({ role, size = 13, className = '' }) => {
  if (role !== 'owner' && role !== 'co_owner' && role !== 'admin') {
    return null;
  }
  const palette =
    role === 'owner'
      ? {
          color: '#FFD700',
          stroke: '#B45309',
          label: 'Room Owner',
        }
      : role === 'co_owner'
        ? {
            color: '#A855F7',
            stroke: '#581C87',
            label: 'Room Co-Owner',
          }
        : {
            color: '#2196F3',
            stroke: '#1E3A8A',
            label: 'Room Admin',
          };

  return (
    <span
      title={palette.label}
      aria-label={palette.label}
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center align-middle leading-none select-none ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="block h-full w-full"
      >
        <circle
          cx="12"
          cy="7.5"
          r="4.2"
          fill={palette.color}
          stroke={palette.stroke}
          strokeWidth="1.25"
        />
        <path
          d="M4.2 20.4C4.55 15.85 7.8 13.4 12 13.4C16.2 13.4 19.45 15.85 19.8 20.4C19.85 21.05 19.32 21.6 18.67 21.6H5.33C4.68 21.6 4.15 21.05 4.2 20.4Z"
          fill={palette.color}
          stroke={palette.stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};




