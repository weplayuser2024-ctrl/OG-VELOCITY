export type GraphicsTier = 'high' | 'balanced' | 'battery';

export interface GraphicsProfile {
  tier: GraphicsTier;
  maxDpr: number;
  targetFps: number;
  frameIntervalMs: number;
  giftParticleCount: number;
  ambientOrbCount: number;
  videoMaxWidth: number;
  preferWebGlChroma: boolean;
  reducedMotion: boolean;
}

const STORAGE_KEY = 'zayro_graphics_tier';

let cachedProfile: GraphicsProfile | null = null;
let runtimeDowngradedTier: GraphicsTier | null = null;

function isValidTier(value: unknown): value is GraphicsTier {
  return value === 'high' || value === 'balanced' || value === 'battery';
}

function buildProfile(tier: GraphicsTier, reducedMotion: boolean): GraphicsProfile {
  if (reducedMotion || tier === 'battery') {
    return {
      tier: 'battery',
      maxDpr: 1,
      targetFps: 24,
      frameIntervalMs: 42,
      giftParticleCount: 28,
      ambientOrbCount: 5,
      videoMaxWidth: 288,
      preferWebGlChroma: true,
      reducedMotion,
    };
  }
  if (tier === 'balanced') {
    return {
      tier: 'balanced',
      maxDpr: 1.25,
      targetFps: 30,
      frameIntervalMs: 33,
      giftParticleCount: 48,
      ambientOrbCount: 9,
      videoMaxWidth: 420,
      preferWebGlChroma: true,
      reducedMotion: false,
    };
  }
  return {
    tier: 'high',
    maxDpr: 1.5,
    targetFps: 60,
    frameIntervalMs: 16,
    giftParticleCount: 75,
    ambientOrbCount: 14,
    videoMaxWidth: 640,
    preferWebGlChroma: true,
    reducedMotion: false,
  };
}

function detectHardwareTier(): { tier: GraphicsTier; reducedMotion: boolean } {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { tier: 'balanced', reducedMotion: false };
  }

  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  if (reducedMotion) {
    return { tier: 'battery', reducedMotion: true };
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isValidTier(saved)) {
      return { tier: saved, reducedMotion: false };
    }
  } catch {
    // ignore storage access issues
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isMobile = isAndroid || /iPhone|iPad|iPod|Mobile/i.test(ua);
  const cores = Number(navigator.hardwareConcurrency || 4);
  const deviceMemGb = Number((navigator as unknown as { deviceMemory?: number }).deviceMemory || 4);
  const saveData = Boolean(
    (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData
  );

  if (saveData || deviceMemGb <= 2 || cores <= 2) {
    return { tier: 'battery', reducedMotion: false };
  }
  if (isAndroid && (deviceMemGb <= 4 || cores <= 6)) {
    return { tier: 'balanced', reducedMotion: false };
  }
  if (isMobile) {
    return { tier: 'balanced', reducedMotion: false };
  }
  return { tier: 'high', reducedMotion: false };
}

export function getGraphicsProfile(): GraphicsProfile {
  if (runtimeDowngradedTier) {
    return buildProfile(runtimeDowngradedTier, false);
  }
  if (!cachedProfile) {
    const detected = detectHardwareTier();
    cachedProfile = buildProfile(detected.tier, detected.reducedMotion);
  }
  return cachedProfile;
}

export function setGraphicsTierOverride(tier: GraphicsTier | 'auto'): GraphicsProfile {
  runtimeDowngradedTier = null;
  cachedProfile = null;
  if (typeof window !== 'undefined') {
    try {
      if (tier === 'auto') window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, tier);
    } catch {
      // ignore storage errors
    }
  }
  return getGraphicsProfile();
}

/**
 * Called by canvas/WebGL loops if sustained frame times exceed budget on low-end Android devices.
 * Steps down gracefully from high -> balanced -> battery without interrupting playback.
 */
export function notifyGraphicsFrameDrop(avgFrameMs: number): void {
  if (avgFrameMs < 55) return;
  const current = getGraphicsProfile();
  if (current.tier === 'high') {
    runtimeDowngradedTier = 'balanced';
  } else if (current.tier === 'balanced' && avgFrameMs >= 80) {
    runtimeDowngradedTier = 'battery';
  }
}
