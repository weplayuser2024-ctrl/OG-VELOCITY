import React, { useEffect, useRef, useState } from 'react';
import { SkipForward } from 'lucide-react';
import type { ActiveGiftEvent } from '../types';
import { ChromaKeyVideo, GiftArtwork } from './GiftArtwork';
import { ZayroCoinArt } from './SpriteArtwork';
import { getGraphicsProfile } from '../utils/graphicsQuality';
import { soundFx } from '../utils/soundFx';

interface GiftStageCanvasProps {
  activeEvent: ActiveGiftEvent | null;
  soundMuted?: boolean;
  onComboSend?: (event: ActiveGiftEvent) => void;
  onPlaybackComplete?: (eventId: string) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  angle: number;
  spin: number;
  shape: 'plus' | 'spark' | 'heart' | 'dot';
}

const STANDARD_COMBO_WINDOW_MS = 4000;

export const GiftStageCanvas: React.FC<GiftStageCanvasProps> = ({
  activeEvent,
  soundMuted = false,
  onComboSend,
  onPlaybackComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [detectedVideoDurationMs, setDetectedVideoDurationMs] = useState<number>(0);
  const [comboProgress, setComboProgress] = useState<number>(1);
  const lastSoundBeatRef = useRef<string>('');

  const comboCount = Math.max(
    1,
    Number(activeEvent?.comboCount ?? activeEvent?.quantity ?? 1)
  );
  const comboSeq = Math.max(1, Number(activeEvent?.comboSeq ?? 1));
  const hasCustomVideo = Boolean(activeEvent?.gift.customVideoUrl);

  useEffect(() => {
    setDetectedVideoDurationMs(0);
  }, [activeEvent?.eventId]);

  // Synchronized gift animation sound playback (once per gift event / combo beat)
  useEffect(() => {
    if (!activeEvent) {
      lastSoundBeatRef.current = '';
      return;
    }
    const beatKey = `${activeEvent.eventId}:${comboSeq}`;
    if (lastSoundBeatRef.current === beatKey) return;
    lastSoundBeatRef.current = beatKey;

    if (!soundMuted && soundFx.enabled) {
      soundFx.playGiftEffect(activeEvent.gift, comboCount, beatKey);
    }
  }, [activeEvent, comboCount, comboSeq, soundMuted]);

  // Active playback / combo timeout window — resets cleanly on every consecutive combo hit
  useEffect(() => {
    if (!activeEvent || !onPlaybackComplete) return;

    const totalMs = hasCustomVideo
      ? Math.min(
          45_000,
          Math.max(
            6500,
            Number(activeEvent.gift.animationDurationMs ?? 7000),
            detectedVideoDurationMs
          )
        )
      : STANDARD_COMBO_WINDOW_MS;

    const startedAt = performance.now();
    setComboProgress(1);

    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - startedAt;
      const remaining = Math.max(0, 1 - elapsed / totalMs);
      setComboProgress(remaining);
      if (remaining > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    const timer = window.setTimeout(() => {
      onPlaybackComplete(activeEvent.eventId);
    }, totalMs);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [
    activeEvent?.eventId,
    comboSeq,
    activeEvent?.updatedAt,
    hasCustomVideo,
    detectedVideoDurationMs,
    onPlaybackComplete,
    activeEvent,
  ]);

  // Compact sparkle/plus particle burst around the floating gift icon (re-triggers on each combo beat)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!activeEvent || activeEvent.gift.customVideoUrl) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const gfx = getGraphicsProfile();
    const dpr = Math.min(window.devicePixelRatio || 1, gfx.maxDpr);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width * 0.5;
    const cy = height * 0.56;
    const primary = activeEvent.gift.primaryColor || '#F472B6';
    const secondary = activeEvent.gift.secondaryColor || '#38BDF8';
    const count = Math.min(28, Math.max(14, Math.round(gfx.giftParticleCount * 0.5)));
    const colors = [primary, secondary, '#FDE047', '#F9A8D4', '#93C5FD', '#FFFFFF'];

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const speed = 1.6 + Math.random() * 4.4;
      const shape: Particle['shape'] =
        idx % 3 === 0 ? 'plus' : idx % 3 === 1 ? 'spark' : 'dot';

      return {
        x: cx + (Math.random() - 0.5) * 44,
        y: cy + (Math.random() - 0.5) * 44,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        size: 3.5 + Math.random() * 4.5,
        alpha: 0.95,
        decay: 0.015 + Math.random() * 0.014,
        color: colors[idx % colors.length],
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.08,
        shape,
      };
    });

    let frame = 0;
    let rafId = 0;
    let lastDrawAt = 0;

    const animate = (now = 0) => {
      if (lastDrawAt > 0 && now - lastDrawAt < gfx.frameIntervalMs) {
        rafId = requestAnimationFrame(animate);
        return;
      }
      lastDrawAt = now;
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        if (p.alpha <= 0.02) continue;
        alive += 1;

        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.alpha -= p.decay;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);

        if (p.shape === 'plus') {
          const arm = p.size * 1.15;
          const thick = Math.max(2, p.size * 0.42);
          ctx.fillRect(-arm, -thick / 2, arm * 2, thick);
          ctx.fillRect(-thick / 2, -arm, thick, arm * 2);
        } else if (p.shape === 'spark') {
          ctx.rotate(p.angle);
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 1.2);
          ctx.lineTo(p.size * 0.35, 0);
          ctx.lineTo(0, p.size * 1.2);
          ctx.lineTo(-p.size * 0.35, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0 && frame < 95) {
        rafId = requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [activeEvent, comboSeq]);

  if (!activeEvent) return null;

  const totalCoinsSpent = Number(
    activeEvent.coinsSpent ??
      Number(activeEvent.gift.cost || 0) * comboCount
  );
  const isSuperBigGift = Boolean(activeEvent.isSuperBigGift || totalCoinsSpent >= 130_000);
  const formattedCoins = totalCoinsSpent.toLocaleString('en-IN');

  // SVG countdown circle geometry for COMBO button
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - comboProgress);

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div
        key={activeEvent.eventId}
        className="relative flex h-full w-full flex-col items-center justify-center"
      >
        {/* Optional Super-Big Gift Top Marquee (>=130K Coins) */}
        {isSuperBigGift && !hasCustomVideo && (
          <div className="pointer-events-none absolute top-11 left-1/2 z-30 flex w-[94vw] max-w-xl -translate-x-1/2 items-center">
            <div className="relative flex w-full items-center gap-2 rounded-full border-2 border-[#FBBF24] bg-gradient-to-r from-[#0B0F1E]/95 via-[#161224]/95 to-[#0B0F1E]/95 py-1.5 pr-4 pl-14 shadow-[0_0_24px_rgba(251,191,36,0.45)] backdrop-blur-md">
              <div className="absolute -left-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center overflow-hidden rounded-xl border-2 border-[#FBBF24] bg-[#132038]">
                {activeEvent.senderPhotoUrl ? (
                  <img
                    src={activeEvent.senderPhotoUrl}
                    alt={activeEvent.senderName}
                    className="h-full w-full object-cover"
                    draggable={false}
                  />
                ) : (
                  <GiftArtwork
                    giftId={activeEvent.gift.id}
                    gift={{ ...activeEvent.gift, customVideoUrl: undefined }}
                    size={36}
                  />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-bold text-white">
                <span className="max-w-[110px] truncate font-black">{activeEvent.senderName}</span>
                <span className="font-medium text-slate-300">sent</span>
                <span className="font-black text-[#FCD34D]">{activeEvent.gift.name}</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/70 bg-[#271C07]/90 px-2 py-0.5 font-mono-tabular text-[10.5px] font-black text-[#FDE68A]">
                  <ZayroCoinArt size={13} />
                  <span>{formattedCoins}</span>
                </span>
                <span className="font-medium text-slate-300">to</span>
                <span className="max-w-[110px] truncate font-black text-cyan-200">
                  {activeEvent.recipientName}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Upper-Left Emerging Gift Toast Pill matching Reference Screenshot */}
        <div
          key={`toast-${activeEvent.eventId}-${comboSeq}`}
          className="pointer-events-none absolute top-[35%] left-0 z-30 flex items-center gap-2"
        >
          <div className="flex items-center gap-2.5 rounded-r-full bg-gradient-to-r from-[#C026D3]/88 via-[#EC4899]/82 to-[#F472B6]/45 py-2 pr-3.5 pl-3 shadow-[0_6px_22px_rgba(236,72,153,0.35)] backdrop-blur-xs">
            <div className="min-w-0 max-w-[138px] text-left leading-tight">
              <p className="truncate text-[12px] font-extrabold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]">
                {activeEvent.senderName}{' '}
                <span className="font-semibold text-white/95">send</span>
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                to {activeEvent.recipientName}
              </p>
            </div>
            <div className="shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]">
              <GiftArtwork
                giftId={activeEvent.gift.id}
                gift={{ ...activeEvent.gift, customVideoUrl: undefined }}
                size={34}
              />
            </div>
          </div>
          <span
            key={`x-${comboCount}-${comboSeq}`}
            className="font-display animate-bounce text-[26px] leading-none font-black italic text-[#FEF08A] drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]"
            style={{ animationIterationCount: 1, animationDuration: '280ms' }}
          >
            ×{comboCount}
          </span>
        </div>

        {/* Gift Center Visual — Custom MP4 Video OR Compact Floating Gift Artwork (No Dark Box/Overlay) */}
        {hasCustomVideo ? (
          <div className="relative z-10 flex h-full w-full items-center justify-center">
            <div className="h-full w-full sm:h-[90dvh] sm:w-[94vw] sm:max-w-5xl">
              <ChromaKeyVideo
                src={activeEvent.gift.customVideoUrl!}
                responsive
                loop={detectedVideoDurationMs < 6500}
                onVideoDuration={(ms) => setDetectedVideoDurationMs(ms)}
                className="h-full w-full"
              />
            </div>
          </div>
        ) : (
          <div
            key={`burst-${activeEvent.eventId}-${comboSeq}`}
            className="pointer-events-none relative z-10 mt-14 flex items-center justify-center"
          >
            <div
              className="animate-bounce transition-transform"
              style={{
                animationIterationCount: 1,
                animationDuration: '420ms',
                filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.35))',
              }}
            >
              {activeEvent.gift.customArtworkUrl ? (
                <img
                  src={activeEvent.gift.customArtworkUrl}
                  alt={activeEvent.gift.name}
                  className="h-28 w-28 object-contain sm:h-32 sm:w-32"
                  draggable={false}
                />
              ) : (
                <GiftArtwork
                  giftId={activeEvent.gift.id}
                  gift={activeEvent.gift}
                  size={isSuperBigGift ? 132 : 112}
                />
              )}
            </div>
          </div>
        )}

        {/* Top-right Skip button for custom video or big animations */}
        {onPlaybackComplete && hasCustomVideo && (
          <button
            type="button"
            onClick={() => onPlaybackComplete(activeEvent.eventId)}
            aria-label="Skip gift animation"
            className="pointer-events-auto fixed top-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0A101D]/80 px-3 py-1.5 text-xs font-extrabold text-white shadow-lg backdrop-blur-md transition hover:bg-[#132038] active:scale-95"
          >
            <span>Skip</span>
            <SkipForward className="h-3.5 w-3.5 text-amber-300" />
          </button>
        )}

        {/* Bottom-right Circular COMBO Timer Button matching Reference Screenshot */}
        {onComboSend && activeEvent.isSelfSender !== false && (
          <button
            type="button"
            onClick={() => onComboSend(activeEvent)}
            aria-label={`Send combo ${activeEvent.gift.name}`}
            className="pointer-events-auto fixed right-4 bottom-20 z-40 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#FB7185] via-[#F43F5E] to-[#EC4899] text-white shadow-[0_6px_24px_rgba(244,63,94,0.55)] transition active:scale-90 hover:scale-105"
          >
            {/* Circular Countdown Ring */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
              viewBox="0 0 74 74"
              aria-hidden="true"
            >
              <circle
                cx="37"
                cy="37"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="3.5"
              />
              <circle
                cx="37"
                cy="37"
                r={ringRadius}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
              />
            </svg>

            {/* Small Top-Right Multiplier Pill */}
            <span className="absolute -top-1 -right-1 rounded-full border border-amber-200 bg-white px-1.5 py-0.5 font-mono-tabular text-[10px] leading-none font-black text-amber-600 shadow-sm">
              ×{comboCount}
            </span>

            <div className="relative z-10 flex flex-col items-center justify-center">
              <GiftArtwork
                giftId={activeEvent.gift.id}
                gift={{ ...activeEvent.gift, customVideoUrl: undefined }}
                size={28}
              />
              <span className="font-display mt-0.5 text-[10px] leading-none font-black tracking-wider text-white drop-shadow">
                COMBO
              </span>
            </div>
          </button>
        )}
      </div>
    </div>
  );
};
