import React from 'react';
import { resolveAssetUrl } from '../utils/assetUrl';

/**
 * High-Definition Royal Palace Graphics for the OG VELOCITY
 * Relationship Advancement stage and 2x4 Ornate Member Pedestals.
 */

export const RoyalPalaceBackdrop: React.FC = () => {
  const uid = React.useId().replace(/:/g, '');

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(ellipse 85% 55% at 50% 24%, #3B0D69 0%, #20063C 45%, #110322 78%, #090114 100%)',
      }}
    >
      {/* Ambient Mid-Stage Royal Magenta-Violet Radiance */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle 260px at 50% 34%, rgba(217,70,239,0.24) 0%, rgba(126,34,206,0.12) 52%, transparent 78%)',
        }}
      />

      {/* Glowing Velvet Side Curtains & Palace Pillars */}
      <svg
        viewBox="0 0 430 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id={`curtainL-${uid}`} x1="0" y1="0" x2="1" y2="0.6">
            <stop offset="0%" stopColor="#9D174D" stopOpacity="0.88" />
            <stop offset="45%" stopColor="#701A75" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#2E064E" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`curtainR-${uid}`} x1="1" y1="0" x2="0" y2="0.6">
            <stop offset="0%" stopColor="#9D174D" stopOpacity="0.88" />
            <stop offset="45%" stopColor="#701A75" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#2E064E" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`pillar-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4A0E6B" />
            <stop offset="32%" stopColor="#C026D3" />
            <stop offset="52%" stopColor="#FDE047" stopOpacity="0.9" />
            <stop offset="72%" stopColor="#86198F" />
            <stop offset="100%" stopColor="#2E064E" />
          </linearGradient>
          <linearGradient id={`curtainEdge-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDE047" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#F472B6" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#C026D3" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Left Velvet Drape */}
        <path
          d="M0 0 L108 0 C92 52, 66 96, 36 132 C22 148, 12 162, 0 185 Z"
          fill={`url(#curtainL-${uid})`}
        />
        <path
          d="M0 0 L80 0 C66 44, 46 84, 18 122 L0 144 Z"
          fill="#A21CAF"
          opacity="0.32"
        />
        <path
          d="M104 0 C88 52, 62 96, 32 132 C18 148, 10 162, 0 185"
          stroke={`url(#curtainEdge-${uid})`}
          strokeWidth="2.2"
          fill="none"
        />

        {/* Right Velvet Drape */}
        <path
          d="M430 0 L322 0 C338 52, 364 96, 394 132 C408 148, 418 162, 430 185 Z"
          fill={`url(#curtainR-${uid})`}
        />
        <path
          d="M430 0 L350 0 C364 44, 384 84, 412 122 L430 144 Z"
          fill="#A21CAF"
          opacity="0.32"
        />
        <path
          d="M326 0 C342 52, 368 96, 398 132 C412 148, 420 162, 430 185"
          stroke={`url(#curtainEdge-${uid})`}
          strokeWidth="2.2"
          fill="none"
        />

        {/* Gilded Palace Side Columns */}
        <g opacity="0.82">
          <rect x="2" y="128" width="16" height="196" rx="4" fill={`url(#pillar-${uid})`} />
          <rect x="22" y="152" width="11" height="162" rx="3" fill={`url(#pillar-${uid})`} opacity="0.65" />
          <rect x="0" y="318" width="42" height="10" rx="3" fill="#701A75" stroke="#FDE047" strokeWidth="0.9" />

          <rect x="412" y="128" width="16" height="196" rx="4" fill={`url(#pillar-${uid})`} />
          <rect x="397" y="152" width="11" height="162" rx="3" fill={`url(#pillar-${uid})`} opacity="0.65" />
          <rect x="388" y="318" width="42" height="10" rx="3" fill="#701A75" stroke="#FDE047" strokeWidth="0.9" />
        </g>
      </svg>

      {/* Subtle Golden Ambient Stars / Sparkles */}
      <svg
        viewBox="0 0 430 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-55"
      >
        <circle cx="62" cy="118" r="1.4" fill="#FEF08A" />
        <circle cx="368" cy="108" r="1.5" fill="#F9A8D4" />
        <circle cx="122" cy="215" r="1.2" fill="#E879F9" />
        <circle cx="312" cy="232" r="1.3" fill="#FEF08A" />
        <circle cx="48" cy="490" r="1.2" fill="#F0ABFC" />
        <circle cx="388" cy="510" r="1.4" fill="#FDE047" />
      </svg>

      {/* Bottom Floor Magenta Horizon Glow + Neon Curved Corner Ribbons (Reference Images 1 & 3) */}
      <div
        className="absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            'radial-gradient(ellipse 72% 60% at 50% 100%, rgba(236,72,153,0.42) 0%, rgba(168,85,247,0.16) 46%, transparent 78%)',
        }}
      />
      <svg
        viewBox="0 0 430 220"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-10 h-40 w-full opacity-90"
      >
        <defs>
          <linearGradient id={`arcL-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D946EF" stopOpacity="0" />
            <stop offset="55%" stopColor="#F0ABFC" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#EC4899" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={`arcR-${uid}`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D946EF" stopOpacity="0" />
            <stop offset="55%" stopColor="#F0ABFC" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#EC4899" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        {/* Bottom-left curved neon light ribbons */}
        <path
          d="M-10 92 C32 118, 56 154, 72 212"
          stroke={`url(#arcL-${uid})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M-10 116 C24 136, 44 166, 56 212"
          stroke={`url(#arcL-${uid})`}
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
          opacity="0.75"
        />
        {/* Bottom-right curved neon light ribbons */}
        <path
          d="M440 92 C398 118, 374 154, 358 212"
          stroke={`url(#arcR-${uid})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M440 116 C406 136, 386 166, 374 212"
          stroke={`url(#arcR-${uid})`}
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
          opacity="0.75"
        />
      </svg>
    </div>
  );
};

/**
 * Top-Left Owner Golden Crowned Medallion.
 */
export const OwnerCrownMedallion: React.FC<{
  children: React.ReactNode;
  label: string;
  showRibbonBanner?: boolean;
  onClick?: () => void;
}> = ({ children, label, showRibbonBanner = false, onClick }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-[56px] shrink-0 flex-col items-center transition active:scale-95"
    >
      {/* Top Faceted Gold Crown */}
      <svg
        width="25"
        height="16"
        viewBox="0 0 36 22"
        className="relative z-20 -mb-1.5 drop-shadow-[0_2px_6px_rgba(251,191,36,0.85)]"
      >
        <defs>
          <linearGradient id={`oc-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <path
          d="M5 19 L2 7 L11 12 L18 2 L25 12 L34 7 L31 19 Z"
          fill={`url(#oc-${uid})`}
          stroke="#78350F"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="13" r="2.6" fill="#F43F5E" stroke="#FEF08A" strokeWidth="0.9" />
        <circle cx="10" cy="14" r="1.4" fill="#FEF08A" />
        <circle cx="26" cy="14" r="1.4" fill="#FEF08A" />
      </svg>

      {/* Ornate Golden Ring */}
      <div
        className="relative flex h-[44px] w-[44px] items-center justify-center rounded-full p-[2px]"
        style={{
          background:
            'linear-gradient(145deg, #FEF9C3 0%, #F59E0B 45%, #B45309 75%, #FDE047 100%)',
          boxShadow:
            '0 0 12px rgba(251,191,36,0.48), inset 0 1px 2px rgba(255,255,255,0.6)',
        }}
      >
        <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#1C0732]">
          {children}
        </div>
      </div>

      {showRibbonBanner ? (
        /* Ornate Hexagonal Gold-Trimmed Owner Banner (Reference Image 2) */
        <div className="relative z-20 -mt-2 flex items-center justify-center">
          <svg width="58" height="19" viewBox="0 0 76 24" className="overflow-visible">
            <defs>
              <linearGradient id={`ob-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="50%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            <path
              d="M11 3 L65 3 L73 12 L65 21 L11 21 L3 12 Z"
              fill="#2B0947"
              stroke={`url(#ob-${uid})`}
              strokeWidth="2.1"
            />
            <polygon points="4,12 9,8 12,12 9,16" fill="#FDE047" />
            <polygon points="72,12 67,8 64,12 67,16" fill="#FDE047" />
          </svg>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[8.5px] font-black tracking-wide text-amber-100">
            {label}
          </span>
        </div>
      ) : (
        <span className="mt-0.5 max-w-[56px] truncate text-[10px] font-bold tracking-tight text-amber-50 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
          {label}
        </span>
      )}
    </button>
  );
};

/**
 * Triple-Diamond Royal Purple-Gold Divider (Relationship Advancement).
 */
export const TripleDiamondGoldDivider: React.FC = () => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <div className="relative mt-1.5 flex w-full items-center justify-center px-2" aria-hidden="true">
      <div className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent via-amber-300/70 to-amber-200" />
      <svg width="64" height="26" viewBox="0 0 72 30" className="mx-0.5 shrink-0 overflow-visible">
        <defs>
          <linearGradient id={`dg-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#F0ABFC" />
            <stop offset="75%" stopColor="#C026D3" />
            <stop offset="100%" stopColor="#6B21A8" />
          </linearGradient>
          <radialGradient id={`dGlow-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F472B6" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#C026D3" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="36" cy="15" rx="28" ry="12" fill={`url(#dGlow-${uid})`} />
        {/* Left mini diamond */}
        <polygon points="14,15 20,10 26,15 20,20" fill="#3B0764" stroke="#FDE047" strokeWidth="1.5" />
        <polygon points="17,15 20,12.5 23,15 20,17.5" fill="#F0ABFC" />
        {/* Right mini diamond */}
        <polygon points="46,15 52,10 58,15 52,20" fill="#3B0764" stroke="#FDE047" strokeWidth="1.5" />
        <polygon points="49,15 52,12.5 55,15 52,17.5" fill="#F0ABFC" />
        {/* Center Hero Faceted Diamond */}
        <polygon points="36,2 49,15 36,28 23,15" fill={`url(#dg-${uid})`} stroke="#FEF08A" strokeWidth="2" />
        <polygon points="36,7 43,15 36,23 29,15" fill="#FFFFFF" opacity="0.45" />
      </svg>
      <div className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent via-amber-300/70 to-amber-200" />
    </div>
  );
};

/**
 * Ornate Fiery Laurel Wreath Relationship Seat (Reference Image 3).
 * side="left": Fiery Gold & Magenta Royal Crown Wreath
 * side="right": Fiery Ice-Blue & Silver Crystal Crown Wreath
 */
export const RelationshipWreathSeat: React.FC<{
  side: 'left' | 'right';
  children: React.ReactNode;
  name: string;
  onClick?: () => void;
  animatedEntrance?: boolean;
}> = ({ side, children, name, onClick, animatedEntrance = false }) => {
  const uid = React.useId().replace(/:/g, '');
  const isGold = side === 'left';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center transition active:scale-95 ${
        animatedEntrance ? 'animate-[slideDownEntrance_950ms_cubic-bezier(0.16,1,0.3,1)]' : ''
      }`}
    >
      <div className="relative flex h-[86px] w-[86px] items-center justify-center">
        <svg
          width="86"
          height="86"
          viewBox="0 0 132 132"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            <linearGradient id={`rwRing-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isGold ? '#FEF9C3' : '#F0F9FF'} />
              <stop offset="45%" stopColor={isGold ? '#FACC15' : '#38BDF8'} />
              <stop offset="100%" stopColor={isGold ? '#C026D3' : '#2563EB'} />
            </linearGradient>
            <linearGradient id={`rwLeaf-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isGold ? '#FEF08A' : '#E0F2FE'} />
              <stop offset="55%" stopColor={isGold ? '#F59E0B' : '#38BDF8'} />
              <stop offset="100%" stopColor={isGold ? '#9333EA' : '#1D4ED8'} />
            </linearGradient>
            <radialGradient id={`rwAura-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor={isGold ? '#F59E0B' : '#38BDF8'} stopOpacity="0.45" />
              <stop offset="100%" stopColor={isGold ? '#D946EF' : '#2563EB'} stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle cx="66" cy="68" r="62" fill={`url(#rwAura-${uid})`} />

          <path
            d="M44 114 C16 104, 6 76, 16 44 C20 32, 30 22, 42 18"
            stroke={`url(#rwRing-${uid})`}
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M16 84 L4 74 L17 72 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M13 66 L3 54 L18 55 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M22 100 L10 95 L26 90 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M32 110 L21 112 L36 102 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M21 46 L14 33 L29 38 Z" fill={`url(#rwLeaf-${uid})`} />

          <path
            d="M88 114 C116 104, 126 76, 116 44 C112 32, 102 22, 90 18"
            stroke={`url(#rwRing-${uid})`}
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M116 84 L128 74 L115 72 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M119 66 L129 54 L114 55 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M110 100 L122 95 L106 90 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M100 110 L111 112 L96 102 Z" fill={`url(#rwLeaf-${uid})`} />
          <path d="M111 46 L118 33 L103 38 Z" fill={`url(#rwLeaf-${uid})`} />

          <circle
            cx="66"
            cy="68"
            r="44"
            fill="#140426"
            stroke={`url(#rwRing-${uid})`}
            strokeWidth="3.8"
          />

          <g transform="translate(42, 0)">
            <path
              d="M6 26 L1 10 L14 16 L24 1 L34 16 L47 10 L42 26 Z"
              fill={`url(#rwLeaf-${uid})`}
              stroke={isGold ? '#78350F' : '#1E3A8A'}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon
              points="24,6 29,15 24,22 19,15"
              fill={isGold ? '#F43F5E' : '#E0F2FE'}
              stroke="#FFFFFF"
              strokeWidth="0.9"
            />
            <circle cx="12" cy="18" r="2" fill={isGold ? '#FEF08A' : '#BAE6FD'} />
            <circle cx="36" cy="18" r="2" fill={isGold ? '#FEF08A' : '#BAE6FD'} />
          </g>

          <polygon
            points="66,104 75,114 66,124 57,114"
            fill={isGold ? '#F472B6' : '#38BDF8'}
            stroke={isGold ? '#FEF08A' : '#E0F2FE'}
            strokeWidth="1.8"
          />
          <polygon points="66,108 70,114 66,120 62,114" fill="#FFFFFF" opacity="0.6" />
        </svg>

        {/* Centered Partner Avatar */}
        <div className="relative z-10 mt-[3px] flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-full">
          {children}
        </div>
      </div>

      {/* Crisp Bold Username Beneath Seat */}
      <span className="mt-0.5 max-w-[92px] truncate font-display text-[10.5px] font-black tracking-wider text-white uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
        {name}
      </span>
    </button>
  );
};

/**
 * Glowing Golden Ribbon Bow connecting both Relationship Seats (Reference Image 2).
 */
export const GoldenBowConnector: React.FC<{
  tagLabel?: string | null;
}> = ({ tagLabel }) => {
  if (!tagLabel) {
    return <div className="w-6 shrink-0" aria-hidden="true" />;
  }
  return (
    <div className="relative mx-1 flex flex-col items-center justify-center select-none">
      <span
        className="rounded-full px-1.5 py-[0.5px] text-[8px] font-black tracking-widest text-amber-100 uppercase"
        style={{
          background: 'linear-gradient(180deg, #6B21A8 0%, #3B0764 100%)',
          border: '1px solid rgba(253,224,71,0.85)',
          boxShadow: '0 0 8px rgba(245,158,11,0.45)',
        }}
      >
        {tagLabel}
      </span>
    </div>
  );
};

/**
 * Exact 3D Ornate Glowing Purple-Gold Circular Pedestal Seat for the 2x4 Member Grid
 * shown across ALL THREE Reference Images (Aarav, Kiara, Kabir, Meher, Naina, Rohan, Isha, Vivan).
 */
export const OrnatePedestalSeatFrame: React.FC<{
  children: React.ReactNode;
  name: string;
  nameStyle?: React.CSSProperties;
  isSpeaking?: boolean;
  isEmpty?: boolean;
  isLocked?: boolean;
  isMuted?: boolean;
  onClick?: () => void;
}> = ({
  children,
  name,
  nameStyle,
  isSpeaking = false,
  isEmpty = false,
  isLocked = false,
  isMuted = false,
  onClick,
}) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex h-[78px] w-full max-w-[78px] shrink-0 flex-col items-center justify-between select-none transition active:scale-95"
    >
      {/* Fixed-Size Compact Avatar + 3D Layered Glowing Pedestal (Never shifts when badges/frames change) */}
      <div className="relative flex h-[60px] w-[68px] shrink-0 items-start justify-center">
        <svg
          width="68"
          height="31"
          viewBox="0 0 92 42"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 overflow-visible"
        >
          <defs>
            <linearGradient id={`pedOuter-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#A21CAF" />
              <stop offset="28%" stopColor="#F0ABFC" />
              <stop offset="50%" stopColor="#E879F9" />
              <stop offset="72%" stopColor="#F0ABFC" />
              <stop offset="100%" stopColor="#86198F" />
            </linearGradient>
            <linearGradient id={`pedGold-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="50%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <radialGradient id={`pedGlow-${uid}`} cx="50%" cy="55%" r="50%">
              <stop offset="0%" stopColor="#F472B6" stopOpacity="0.82" />
              <stop offset="65%" stopColor="#C026D3" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#581C87" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="46" cy="24" rx="44" ry="15" fill={`url(#pedGlow-${uid})`} />
          <ellipse
            cx="46"
            cy="25"
            rx="40"
            ry="11"
            fill="#2E064E"
            stroke={`url(#pedGold-${uid})`}
            strokeWidth="2.2"
          />
          <ellipse
            cx="46"
            cy="20"
            rx="36"
            ry="9.5"
            fill="#4A0E6B"
            stroke={`url(#pedOuter-${uid})`}
            strokeWidth="2.6"
          />
          <ellipse
            cx="46"
            cy="16"
            rx="29"
            ry="7"
            fill="#1D0535"
            stroke="#FDE047"
            strokeOpacity="0.7"
            strokeWidth="1.2"
          />
          <polygon
            points="46,16 53,25 46,34 39,25"
            fill="#F472B6"
            stroke="#FEF9C3"
            strokeWidth="1.6"
          />
          <polygon points="46,19.5 49.5,25 46,30.5 42.5,25" fill="#FFFFFF" opacity="0.7" />
        </svg>

        {/* Fixed-Size Golden Metallic Avatar Ring */}
        <div
          className={`relative z-10 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full p-[2px] transition-transform group-hover:scale-105 ${
            isEmpty ? 'opacity-90' : ''
          }`}
          style={{
            background: isLocked
              ? 'linear-gradient(145deg, #CBD5E1 0%, #64748B 100%)'
              : isMuted
                ? 'linear-gradient(145deg, #FDA4AF 0%, #E11D48 100%)'
                : 'linear-gradient(145deg, #FEF9C3 0%, #FACC15 45%, #B45309 78%, #FDE047 100%)',
            boxShadow: isSpeaking
              ? '0 0 16px rgba(244,114,182,0.85), 0 0 7px rgba(253,224,71,0.7)'
              : '0 2px 10px rgba(245,158,11,0.38)',
          }}
        >
          {isSpeaking && (
            <>
              <span className="voice-speaking-ring" aria-hidden="true" />
              <span className="voice-speaking-ring-2" aria-hidden="true" />
            </>
          )}
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#1C0732]">
            {children}
          </div>
        </div>
      </div>

      {/* Fixed-Height Gold-Bordered Dark Royal Pill Nameplate */}
      <div
        className="flex h-[17px] w-full max-w-[70px] shrink-0 items-center justify-center rounded-full px-1.5"
        style={{
          background: 'linear-gradient(180deg, #1E0735 0%, #110320 100%)',
          border: '1.15px solid rgba(250,204,21,0.85)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.6)',
        }}
      >
        <span
          className="block truncate text-[9.5px] font-bold leading-none text-amber-50"
          style={nameStyle}
        >
          {name}
        </span>
      </div>
    </button>
  );
};
