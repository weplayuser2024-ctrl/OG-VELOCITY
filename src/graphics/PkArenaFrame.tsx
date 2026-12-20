import React from 'react';

/**
 * HD ornamental graphics matching the OG VELOCITY Gold & Neon Pink/Blue Crown PK Arena reference.
 * Pure vector multi-stop metallic gradients render razor-sharp on all Android & desktop screens.
 */

export const PkTopCornerBracket: React.FC<{ side: 'left' | 'right' }> = ({ side }) => (
  <svg
    width="26"
    height="34"
    viewBox="0 0 26 34"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none absolute top-[22px] z-30 ${
      side === 'left' ? '-left-[3px]' : '-right-[3px] -scale-x-100'
    }`}
  >
    <defs>
      <linearGradient id={`pkCornerGold-${side}`} x1="0" y1="0" x2="26" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF7C2" />
        <stop offset="45%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <path
      d="M2 2C2 2 10 4 14 10C9 12 6 20 8 31C3 24 1 15 2 2Z"
      fill={`url(#pkCornerGold-${side})`}
      stroke="#FEF08A"
      strokeWidth="1.2"
    />
    <path d="M5 7C8 10 9 14 7 21" stroke="#FFFBEB" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
  </svg>
);

export const PkBlazingVsEmblem: React.FC = () => (
  <div className="pointer-events-none relative flex h-[54px] w-[54px] items-center justify-center">
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true" className="overflow-visible">
      <defs>
        <radialGradient id="pkVsGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDE047" stopOpacity="0.85" />
          <stop offset="48%" stopColor="#F43F5E" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pkVsFlame" x1="32" y1="4" x2="32" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF3B8D" />
          <stop offset="42%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EF4444" />
        </linearGradient>
        <linearGradient id="pkVsGoldText" x1="32" y1="16" x2="32" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDE4" />
          <stop offset="42%" stopColor="#FDE047" />
          <stop offset="78%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#pkVsGlow)" />
      <path
        d="M39 7C37 15 44 19 42 29C47 25 51 28 47 38C44 46 37 51 25 56C29 48 22 46 20 36C16 39 14 34 19 25C23 18 31 15 39 7Z"
        fill="url(#pkVsFlame)"
        opacity="0.92"
      />
      <path
        d="M17 20H24.5L28.5 34.5L34.5 20H41L31.2 44.5H24.6L17 20Z"
        fill="url(#pkVsGoldText)"
        stroke="#7C2D12"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M47.8 25.5C46.2 23.6 43.2 22.8 40.4 23.6C37.5 24.4 36.2 26.8 37.6 29C38.8 30.8 42.4 31.2 45 32.3C48.5 33.8 49.4 37.9 47.4 41.3C45.3 44.8 39.8 45.9 35.1 44.2L36.8 39.2C39.6 40.3 42.6 40 43.4 38.4C44.2 36.9 42.6 35.8 40 34.9C36.4 33.6 33.4 31.6 33.8 27.2C34.2 22.4 38.8 19.3 44.1 19.7C46.8 19.9 49.1 21 50.4 22.5L47.8 25.5Z"
        fill="url(#pkVsGoldText)"
        stroke="#7C2D12"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  </div>
);

export const PkBottomCrownTrim: React.FC = () => (
  <div className="pointer-events-none relative -mt-2 h-[34px] w-full overflow-visible">
    <svg
      viewBox="0 0 600 58"
      preserveAspectRatio="none"
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pkWingPink" x1="0" y1="30" x2="260" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="22%" stopColor="#F43F94" />
          <stop offset="68%" stopColor="#EC4899" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient id="pkWingBlue" x1="340" y1="30" x2="600" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="32%" stopColor="#2563EB" />
          <stop offset="78%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#FDE047" />
        </linearGradient>
        <linearGradient id="pkCrownMetal" x1="300" y1="4" x2="300" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="35%" stopColor="#FDE047" />
          <stop offset="72%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id="pkCrownGem" x1="300" y1="22" x2="300" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBCFE8" />
          <stop offset="50%" stopColor="#EC4899" />
          <stop offset="100%" stopColor="#9D174D" />
        </linearGradient>
      </defs>

      {/* Left Pink/Gold Flame Wing */}
      <path
        d="M6 12C14 34 38 47 76 48C105 49 124 41 142 36C184 36 226 43 262 39L268 48C225 53 182 47 136 48C108 55 56 56 26 45C10 38 4 25 6 12Z"
        fill="url(#pkWingPink)"
        stroke="#FEF08A"
        strokeWidth="1.5"
      />
      {/* Right Blue/Gold Flame Wing */}
      <path
        d="M594 12C586 34 562 47 524 48C495 49 476 41 458 36C416 36 374 43 338 39L332 48C375 53 418 47 464 48C492 55 544 56 574 45C590 38 596 25 594 12Z"
        fill="url(#pkWingBlue)"
        stroke="#FEF08A"
        strokeWidth="1.5"
      />

      {/* Golden Flank Swirls Around Crown */}
      <path
        d="M206 43C230 39 248 28 265 18C262 31 271 39 278 44C256 48 228 50 206 43Z"
        fill="url(#pkCrownMetal)"
        stroke="#78350F"
        strokeWidth="1.2"
      />
      <path
        d="M394 43C370 39 352 28 335 18C338 31 329 39 322 44C344 48 372 50 394 43Z"
        fill="url(#pkCrownMetal)"
        stroke="#78350F"
        strokeWidth="1.2"
      />

      {/* Center Royal Golden Crown with Pink Diamond Gem */}
      <path
        d="M266 44L259 17L277 27L287 10L300 22L313 10L323 27L341 17L334 44H266Z"
        fill="url(#pkCrownMetal)"
        stroke="#78350F"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="259" cy="14" r="3" fill="#FFFBEB" stroke="#D97706" strokeWidth="1" />
      <circle cx="287" cy="7" r="3.4" fill="#FFFBEB" stroke="#D97706" strokeWidth="1" />
      <circle cx="300" cy="4" r="4" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.2" />
      <circle cx="313" cy="7" r="3.4" fill="#FFFBEB" stroke="#D97706" strokeWidth="1" />
      <circle cx="341" cy="14" r="3" fill="#FFFBEB" stroke="#D97706" strokeWidth="1" />
      <rect x="266" y="42" width="68" height="8" rx="4" fill="url(#pkCrownMetal)" stroke="#78350F" strokeWidth="1.5" />
      <polygon
        points="300,21 309,32 300,41 291,32"
        fill="url(#pkCrownGem)"
        stroke="#FFFBEB"
        strokeWidth="1.2"
      />
    </svg>
  </div>
);
