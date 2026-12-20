import React from 'react';
import { X } from 'lucide-react';
import type { OgPacketServerBannerEvent, VipServerNotificationEvent, VirtualGift } from '../types';
import { GiftArtwork } from '../graphics/GiftArtwork';
import { VipBadgeArt } from '../graphics/SpriteArtwork';
import { formatCompactNumber } from '../utils/numberFormat';

export interface GiftServerBannerPayload {
  id: string;
  roomId: string;
  roomCode?: string;
  roomTitle?: string;
  roomLocked?: boolean;
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  senderVipLevel?: number;
  gift: {
    id: string;
    name: string;
    cost: number;
    giftNumber?: number;
    customArtworkUrl?: string | null;
    particleStyle?: string;
  };
  quantity: number;
  recipientUid: string;
  recipientName: string;
  coinsSpent: number;
  charmEarned?: number;
  customMessage?: string | null;
  isSuperBigGift?: boolean;
  bannerDurationMs?: number;
  scrollSpeed?: 'slow' | 'normal' | 'fast';
  customBannerAssetUrl?: string | null;
}

export type UnifiedServerNotification =
  | {
      kind: 'gift';
      id: string;
      durationMs: number;
      payload: GiftServerBannerPayload;
    }
  | {
      kind: 'og_packet';
      id: string;
      packetId: string;
      durationMs: number;
      payload: OgPacketServerBannerEvent;
    }
  | {
      kind: 'vip_level_up';
      id: string;
      durationMs: number;
      payload: VipServerNotificationEvent;
    };

function resolveMarqueeDurationSec(speed?: 'slow' | 'normal' | 'fast'): number {
  if (speed === 'slow') return 16;
  if (speed === 'fast') return 8;
  return 11;
}

interface ServerNotificationBannerProps {
  item: UnifiedServerNotification | null;
  currentRoomId?: string | null;
  inlinePreview?: boolean;
  onJoinRoom: (roomId: string, meta?: { roomLocked?: boolean; roomTitle?: string }) => void;
  onViewProfile?: (publicId: string) => void;
  onDismiss?: () => void;
}

export const ServerNotificationBanner: React.FC<ServerNotificationBannerProps> = ({
  item,
  currentRoomId,
  inlinePreview = false,
  onJoinRoom,
  onViewProfile,
  onDismiss,
}) => {
  if (!item) return null;

  const wrapperClass = inlinePreview
    ? 'relative flex w-full justify-center px-1 py-1'
    : 'pointer-events-none fixed inset-x-0 top-2 z-[95] flex justify-center px-2 transition-all duration-300 ease-out';

  if (item.kind === 'vip_level_up') {
    const v = item.payload;
    return (
      <div className={wrapperClass}>
        <div
          className="pointer-events-auto relative flex h-[48px] w-full max-w-[430px] items-center gap-2 overflow-hidden rounded-full border border-amber-300/80 px-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
          style={{
            background: v.customBannerAssetUrl
              ? `url(${v.customBannerAssetUrl}) center/cover no-repeat`
              : 'linear-gradient(90deg, #160c02 0%, #3d2105 38%, #5b3107 62%, #1a0d02 100%)',
          }}
        >
          <span className="pointer-events-none absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-200 to-transparent" />
          <span className="pointer-events-none absolute inset-x-8 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />
          {v.animationAssetUrl && (
            <img
              src={v.animationAssetUrl}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-screen"
            />
          )}

          {/* Avatar + VIP Crown */}
          <div className="relative flex shrink-0 items-center">
            <div className="h-8 w-8 aspect-square shrink-0 overflow-hidden rounded-full border-2 border-amber-300 bg-amber-500/25">
              {v.userPhotoUrl ? (
                <img
                  src={v.userPhotoUrl}
                  alt={v.userName}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-black text-amber-100">
                  {v.userName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            {v.vipBadgeUrl ? (
              <img
                src={v.vipBadgeUrl}
                alt={`VIP ${v.newVipLevel}`}
                className="-ml-2 h-6 w-6 shrink-0 object-contain drop-shadow"
              />
            ) : (
              <span className="-ml-1.5 rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
                V{v.newVipLevel}
              </span>
            )}
          </div>

          {/* Congratulations Text */}
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <div className="og-banner-marquee flex items-center whitespace-nowrap" style={{ ['--marquee-duration' as string]: '10s' }}>
              {[0, 1].map((dup) => (
                <div key={dup} className="flex items-center gap-1.5 pr-8 text-[12px]">
                  <span className="font-bold text-amber-100/90">Congratulations!</span>
                  <span className="font-black text-amber-300">{v.userName}</span>
                  <span className="text-white/90">upgraded to</span>
                  <span className="rounded-md border border-amber-300/60 bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-black text-amber-200">
                    VIP {v.newVipLevel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* View Profile Button */}
          {onViewProfile && (
            <button
              type="button"
              onClick={() => onViewProfile(v.userPublicId || v.userUid)}
              className="relative shrink-0 rounded-full border border-amber-100/90 bg-gradient-to-b from-yellow-200 via-amber-300 to-amber-500 px-3 py-1 text-[11px] font-black text-[#3a1800] shadow transition active:scale-95"
            >
              View Profile
            </button>
          )}
          {onDismiss && !inlinePreview && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/45 text-white/80 transition hover:bg-black/70 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (item.kind === 'gift') {
    const g = item.payload;
    const isSameRoom = Boolean(currentRoomId && g.roomId && currentRoomId === g.roomId);
    const scrollSec = resolveMarqueeDurationSec(g.scrollSpeed);
    const totalLabel = formatCompactNumber(g.coinsSpent || g.gift.cost * g.quantity);
    const senderVip = Number(g.senderVipLevel ?? 0);
    const roomInfo = g.roomTitle || (g.roomCode ? `ID ${g.roomCode}` : '');
    const customMsg = g.customMessage ? g.customMessage.trim() : '';

    return (
      <div className={wrapperClass}>
        <div
          className="pointer-events-auto relative flex min-h-[46px] w-full max-w-[430px] items-center gap-2 rounded-full border border-amber-300/75 px-2 py-1 shadow-[0_8px_22px_rgba(0,0,0,0.6)]"
          style={{
            background: g.customBannerAssetUrl
              ? `url(${g.customBannerAssetUrl}) center/cover no-repeat`
              : 'linear-gradient(90deg, #160C24 0%, #2C1545 48%, #1A0E2B 100%)',
          }}
        >
          <span className="pointer-events-none absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-200/70 to-transparent" />

          {/* Perfect Circular Sender Avatar */}
          <div className="relative flex shrink-0 items-center gap-1">
            <div className="h-8 w-8 aspect-square shrink-0 overflow-hidden rounded-full border border-amber-300/85 bg-amber-500/20">
              {g.senderPhotoUrl ? (
                <img
                  src={g.senderPhotoUrl}
                  alt={g.senderName}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-amber-200">
                  {g.senderName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            {senderVip >= 1 && (
              <span className="-ml-2.5 shrink-0">
                <VipBadgeArt level={senderVip} size={18} />
              </span>
            )}
          </div>

          {/* Smooth Compact Track */}
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <div
              className="og-banner-marquee flex items-center gap-2 whitespace-nowrap"
              style={{ ['--marquee-duration' as string]: `${scrollSec}s` }}
            >
              {[0, 1].map((dup) => (
                <div key={dup} className="flex items-center gap-1.5 pr-6">
                  <span className="text-[11.5px] font-extrabold text-amber-300">
                    {g.senderName}
                  </span>
                  <span className="text-[10.5px] font-medium text-white/85">sent</span>
                  <GiftArtwork
                    giftId={g.gift.id}
                    gift={g.gift as VirtualGift}
                    size={22}
                  />
                  <span className="text-[11px] font-bold text-white">
                    {g.gift.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10.5px] font-extrabold text-amber-200">
                    <img
                      src="/assets/cutouts/og_coin.png"
                      alt="OG"
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                    />
                    {totalLabel}
                  </span>
                  <span className="text-[10.5px] text-white/80">to</span>
                  <span className="text-[11.5px] font-extrabold text-pink-300">
                    {g.recipientName}
                  </span>
                  {roomInfo && (
                    <span className="text-[10px] font-semibold text-purple-200/80">
                      · {roomInfo}
                    </span>
                  )}
                  {customMsg && (
                    <span className="text-[10.5px] italic text-amber-100/90">
                      &ldquo;{customMsg}&rdquo;
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Join Pill Button */}
          {g.roomId && !isSameRoom && (
            <button
              type="button"
              onClick={() =>
                onJoinRoom(g.roomId, {
                  roomLocked: g.roomLocked,
                  roomTitle: g.roomTitle,
                })
              }
              className="flex shrink-0 items-center rounded-full border border-amber-100/80 bg-gradient-to-b from-amber-300 to-amber-500 px-2.5 py-0.5 text-[10.5px] font-black text-[#3b1a00] shadow-sm transition active:scale-95"
            >
              Join
            </button>
          )}

          {/* Small Local Dismiss Button */}
          {onDismiss && !inlinePreview && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/45 text-white/80 transition hover:bg-black/75 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // OG Packet Server Notification Banner
  const p = item.payload;
  const isSameRoom = Boolean(currentRoomId && p.roomId && currentRoomId === p.roomId);
  const scrollSec = resolveMarqueeDurationSec(p.scrollSpeed);

  return (
    <div className={wrapperClass}>
      <div
        className="pointer-events-auto relative flex h-[42px] w-full max-w-[420px] items-center gap-2 rounded-full border-2 border-amber-200/90 pl-1 pr-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.6)]"
        style={{
          background: p.customBannerAssetUrl
            ? `url(${p.customBannerAssetUrl}) center/cover no-repeat`
            : 'linear-gradient(90deg, #cf1909 0%, #f94d0c 52%, #e11d1d 100%)',
        }}
      >
        {/* Left Double Angled OG Packet Icon */}
        <div className="relative -ml-1 flex h-11 w-11 shrink-0 items-center justify-center">
          <img
            src={p.customIconAssetUrl || '/assets/packets/og_packet_banner_icon.png'}
            alt="OG Packet"
            className="h-11 w-11 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
            draggable={false}
          />
        </div>

        {/* Continuous Marquee Text */}
        <div className="relative flex-1 overflow-hidden">
          <div
            className="og-banner-marquee flex items-center whitespace-nowrap"
            style={{ ['--marquee-duration' as string]: `${scrollSec}s` }}
          >
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-1.5 pr-8 text-[12px] font-bold">
                <span className="font-extrabold italic text-yellow-300">
                  {p.senderName}
                </span>
                <span className="text-white">sent</span>
                <span className="font-black italic text-yellow-300">
                  {p.amountLabel}
                </span>
                <span className="text-white">
                  OG Packet in Voice Room ID: {p.roomCode || p.roomId}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Golden Join Pill Button */}
        {p.roomId && !isSameRoom && (
          <button
            type="button"
            onClick={() =>
              onJoinRoom(p.roomId, {
                roomLocked: p.roomLocked,
                roomTitle: p.roomTitle,
              })
            }
            className="shrink-0 rounded-full border border-amber-100 bg-gradient-to-b from-yellow-200 via-amber-300 to-amber-500 px-3.5 py-1 text-[12px] font-black italic text-[#522100] shadow-sm transition active:scale-95"
          >
            Join
          </button>
        )}
      </div>
    </div>
  );
};
