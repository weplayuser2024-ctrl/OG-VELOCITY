import React from 'react';

export interface FamilySignBadgeProps {
  text: string;
  tier?: number;
  size?: 'xs' | 'sm' | 'md';
  locked?: boolean;
  className?: string;
}

const TIER_STYLES: Record<
  number,
  {
    border: string;
    wing: string;
    wingInner: string;
    bg: string;
    text: string;
    shadow: string;
    gem: string;
  }
> = {
  0: {
    border: '#64748B',
    wing: '#475569',
    wingInner: '#94A3B8',
    bg: '#171B29',
    text: '#CBD5E1',
    shadow: '0 0 0 rgba(0,0,0,0)',
    gem: '#94A3B8',
  },
  1: {
    border: '#E2E8F0',
    wing: '#CBD5E1',
    wingInner: '#F8FAFC',
    bg: '#1E2433',
    text: '#FFFFFF',
    shadow: '0 0 8px rgba(255,255,255,0.38)',
    gem: '#F8FAFC',
  },
  2: {
    border: '#38BDF8',
    wing: '#0EA5E9',
    wingInner: '#67E8F9',
    bg: '#0E2238',
    text: '#E0F2FE',
    shadow: '0 0 10px rgba(34,211,238,0.48)',
    gem: '#22D3EE',
  },
  3: {
    border: '#F87171',
    wing: '#DC2626',
    wingInner: '#FCA5A5',
    bg: '#2A1218',
    text: '#FEE2E2',
    shadow: '0 0 10px rgba(248,113,113,0.48)',
    gem: '#EF4444',
  },
  4: {
    border: '#F5C451',
    wing: '#D97706',
    wingInner: '#FDE68A',
    bg: '#2A1F0B',
    text: '#FEF3C7',
    shadow: '0 0 12px rgba(245,196,81,0.58)',
    gem: '#FBBF24',
  },
  5: {
    border: '#A78BFA',
    wing: '#7C3AED',
    wingInner: '#DDD6FE',
    bg: '#1E1136',
    text: '#F5F3FF',
    shadow: '0 0 14px rgba(139,92,246,0.68)',
    gem: '#C084FC',
  },
};

export const FamilySignBadge: React.FC<FamilySignBadgeProps> = ({
  text,
  tier = 1,
  size = 'sm',
  locked = false,
  className = '',
}) => {
  const safeTier = Math.max(0, Math.min(5, Math.floor(Number(tier || 0))));
  const st = TIER_STYLES[safeTier] || TIER_STYLES[1];
  const display = (text || 'OGFAM').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7) || 'OGFAM';

  const dims =
    size === 'xs'
      ? { w: 78, h: 20, font: 8.5, wingOffset: 10 }
      : size === 'md'
        ? { w: 122, h: 28, font: 11.5, wingOffset: 15 }
        : { w: 96, h: 24, font: 9.5, wingOffset: 12 };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center align-middle select-none ${
        locked ? 'opacity-55 grayscale-[30%]' : ''
      } ${className}`}
      style={{
        filter: locked ? undefined : `drop-shadow(${st.shadow})`,
        width: dims.w,
        height: dims.h,
      }}
      title={display}
    >
      <svg viewBox="0 0 124 30" className="h-full w-full overflow-visible" aria-label={`Family Sign ${display}`}>
        {/* Compact sleek left & right chevrons (no oversized wings) */}
        <path
          d="M2 7 L18 11 L18 19 L2 23 L7 15 Z"
          fill={st.wing}
          stroke={st.border}
          strokeWidth="1"
        />
        <path d="M5 10 L15 12.5 L15 17.5 L5 20 L8.5 15 Z" fill={st.wingInner} opacity="0.6" />
        <path
          d="M122 7 L106 11 L106 19 L122 23 L117 15 Z"
          fill={st.wing}
          stroke={st.border}
          strokeWidth="1"
        />
        <path d="M119 10 L109 12.5 L109 17.5 L119 20 L115.5 15 Z" fill={st.wingInner} opacity="0.6" />

        {/* Horizontal main plate */}
        <path
          d="M19 6 L105 6 L110 15 L105 24 L19 24 L14 15 Z"
          fill={st.bg}
          stroke={st.border}
          strokeWidth="1.5"
        />
        <path
          d="M22 8.5 L102 8.5 L105.5 15 L102 21.5 L22 21.5 L18.5 15 Z"
          fill="none"
          stroke={st.wingInner}
          strokeWidth="0.6"
          opacity="0.55"
        />

        {/* Subtle diamond rivets for higher tiers */}
        {safeTier >= 3 && (
          <>
            <polygon points="15,15 18,12 21,15 18,18" fill={st.gem} />
            <polygon points="103,15 106,12 109,15 106,18" fill={st.gem} />
          </>
        )}
        {safeTier >= 4 && (
          <polygon points="62,2 65.5,6 62,8.5 58.5,6" fill={st.gem} stroke={st.bg} strokeWidth="0.6" />
        )}

        <text
          x="62"
          y="18.3"
          textAnchor="middle"
          fill={st.text}
          fontSize="10.2"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        >
          {display}
        </text>
      </svg>
    </span>
  );
};
