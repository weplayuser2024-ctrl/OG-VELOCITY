import React, { useMemo, useState } from 'react';
import { ArrowLeft, Clock, Gift, HelpCircle, X } from 'lucide-react';
import { CHARM_LEVELS, getCharmLevelInfo } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { GiftArtwork } from '../graphics/GiftArtwork';
import { CharmBadgeArt, VipBadgeArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig, GiftHistoryItem } from '../types';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface GiftWallSummaryItem {
  giftId: string;
  giftName: string;
  totalQty: number;
  artworkUrl?: string | null;
  giftNumber?: number | null;
  latestSenderPhotoUrl?: string | null;
  latestSenderName?: string | null;
}

interface GiftWallModalViewProps {
  avatar: AvatarConfig;
  displayName: string;
  userId?: string;
  vipLevel: number;
  charm: number;
  giftsReceived?: number;
  equippedFrameId?: string | null;
  frameImageUrl?: string | null;
  giftWall: GiftWallSummaryItem[];
  receivedHistory: GiftHistoryItem[];
  totalCatalogGifts?: number;
  onClose: () => void;
}

function formatReceivedTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const GiftWallModalView: React.FC<GiftWallModalViewProps> = ({
  avatar,
  displayName,
  userId,
  vipLevel,
  charm,
  giftsReceived,
  equippedFrameId,
  frameImageUrl,
  giftWall,
  receivedHistory,
  totalCatalogGifts,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'wall' | 'badge' | 'received'>('wall');
  const [showHelp, setShowHelp] = useState(false);

  const charmInfo = getCharmLevelInfo(charm);
  const currentLevel = charmInfo.current.level;
  const nextThreshold = charmInfo.next?.minCharm ?? charmInfo.current.minCharm;
  const remainingCharm = charmInfo.next ? Math.max(0, charmInfo.next.minCharm - charm) : 0;
  const progressPct = charmInfo.next
    ? Math.max(
        4,
        Math.min(
          100,
          Math.round(
            ((charm - charmInfo.current.minCharm) /
              Math.max(1, charmInfo.next.minCharm - charmInfo.current.minCharm)) *
              100
          )
        )
      )
    : 100;

  const uniqueGiftCount = giftWall.length;
  const catalogDenominator = Math.max(uniqueGiftCount, totalCatalogGifts ?? 50);

  // Actual total number of gifts received on this user's ID (automatically updated from real DB transactions)
  const summedGiftWallQty = useMemo(
    () => giftWall.reduce((acc, item) => acc + Math.max(0, Number(item.totalQty || 0)), 0),
    [giftWall]
  );
  const totalGiftsReceivedCount = Math.max(
    Math.max(0, Number(giftsReceived ?? 0)),
    summedGiftWallQty
  );

  // Strictly display ONLY the latest 10 received gifts (newest first), preserving full DB history
  const latestTenReceived = useMemo(() => {
    return [...receivedHistory]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 10);
  }, [receivedHistory]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[#F7F5FF] text-[#171A2F] dark:bg-[#070710] dark:text-white">
      {/* Subtle Clean Background Accent (no heavy clutter or unnecessary shadows) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(124,58,237,0.09),transparent_55%)] dark:bg-[radial-gradient(ellipse_at_50%_0%,rgba(124,58,237,0.22),transparent_55%)]"
      />

      {/* Scrollable Main Column with BottomNav clearance */}
      <div className="zayro-scroll relative z-10 mx-auto flex h-full w-full max-w-md flex-col overflow-y-auto px-3.5 pt-3.5 pb-24">
        {/* Top Bar matching Reference: ← Gift (left) | (?) (right) */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center gap-2.5 pr-3 text-[#171A2F] transition hover:opacity-80 active:scale-95 dark:text-white"
          >
            <ArrowLeft className="h-5 w-5 stroke-[2.4]" />
            <span className="font-display text-lg font-extrabold tracking-tight">Gift</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            aria-label="Gift Wall Info"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-700 transition hover:bg-violet-100/70 dark:border-white/30 dark:text-white/90 dark:hover:bg-white/10"
          >
            <HelpCircle className="h-4.5 w-4.5" />
          </button>
        </div>

        {showHelp && (
          <div className="mt-2 rounded-2xl border border-violet-200 bg-white p-3 text-[11.5px] leading-relaxed text-slate-700 dark:border-amber-300/35 dark:bg-[#171130] dark:text-violet-100">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-extrabold text-violet-700 dark:text-amber-300">
                About Gift Wall &amp; Charm
              </span>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p>
              <strong>Gift Wall</strong> displays every gift collected on this account and the exact
              total gifts received. <strong>Gift Badge</strong> tracks Charm milestones, and{' '}
              <strong>Received</strong> shows the 10 most recent gifts received.
            </p>
          </div>
        )}

        {/* User Identity Header Row matching Reference: Golden Avatar + Spaced Gold Name + VIP Badge + Crown */}
        <div className="mt-2.5 flex items-center gap-3 px-0.5">
          <div className="relative shrink-0 rounded-full border-2 border-[#E6B84C] p-0.5">
            <AvatarArt
              avatar={avatar}
              size={52}
              frameId={equippedFrameId ?? undefined}
              frameImageUrl={frameImageUrl ?? undefined}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="truncate font-display text-lg font-black tracking-[0.14em] text-[#B47A12] uppercase dark:text-[#F0C352]">
                {displayName}
              </h2>
              {vipLevel > 0 && <VipBadgeArt level={vipLevel} size={23} />}
              {currentLevel >= 1 && <CharmBadgeArt level={currentLevel} size={23} />}
            </div>
            {userId && (
              <div className="mt-0.5 font-mono-tabular text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                ID {userId}
              </div>
            )}
          </div>
        </div>

        {/* Clean Gift Count & Charm Progress Card (No decorative crown or background numbers) */}
        <div className="ogv-profile-reveal relative mt-3.5 rounded-2xl bg-gradient-to-b from-[#FCE38A] via-[#D89D2B] to-[#9E6B13] p-[1.5px]">
          <div className="relative overflow-hidden rounded-[14.5px] bg-gradient-to-br from-[#FFFFFF] via-[#FBF7FF] to-[#F1E8FF] px-4 py-3.5 dark:from-[#26124E] dark:via-[#34186B] dark:to-[#1B0D39]">
            {/* Crisp Subtle Inner Gold Hairline Frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[4px] rounded-[11px] border border-[#D89D2B]/35 dark:border-[#F5CE6B]/30"
            />

            <div className="relative z-10 flex items-center justify-between gap-3">
              <div>
                {/* Exact Total Gifts Received Count on this User's ID */}
                <div className="flex items-baseline gap-1.5 font-mono-tabular">
                  <span className="text-[28px] leading-none font-black text-[#171A2F] dark:text-white">
                    {totalGiftsReceivedCount.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-300/80">
                    / {catalogDenominator.toLocaleString()} types
                  </span>
                </div>
                <div className="mt-1 text-xs font-bold text-violet-700 dark:text-violet-200/90">
                  Total Gifts Received
                  {uniqueGiftCount > 0 ? ` · ${uniqueGiftCount} Unlocked` : ''}
                </div>
              </div>

              {currentLevel >= 1 && (
                <div className="flex shrink-0 flex-col items-center gap-0.5">
                  <CharmBadgeArt level={currentLevel} size={46} />
                  <span className="font-mono-tabular text-[10px] font-bold text-violet-700 dark:text-violet-200">
                    Charm Lv.{currentLevel}
                  </span>
                </div>
              )}
            </div>

            {/* Charm Progress Bar matching Reference Pink-Magenta Bar */}
            <div className="relative z-10 mt-2">
              <div className="flex items-baseline justify-between font-mono-tabular text-xs">
                <span>
                  <strong className="font-black text-[#171A2F] dark:text-white">
                    {charm.toLocaleString()}
                  </strong>
                  <span className="text-slate-500 dark:text-slate-300/80">
                    {' '}
                    / {nextThreshold.toLocaleString()}
                  </span>
                </span>
              </div>

              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-violet-200/80 dark:bg-black/55">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#EC4899] via-[#F472B6] to-[#F9A8D4] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <p className="mt-1.5 text-[11px] font-semibold text-slate-600 dark:text-violet-100/90">
                {charmInfo.next ? (
                  <>
                    Need{' '}
                    <span className="font-mono-tabular font-black text-pink-600 dark:text-[#F472B6]">
                      {remainingCharm.toLocaleString()}
                    </span>{' '}
                    more Charm to level up
                  </>
                ) : (
                  <span className="font-bold text-amber-600 dark:text-amber-300">
                    Max Charm Level Achieved
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Clean 3-Tab Underline Navigation matching Reference: Gift Wall | Gift Badge | Received */}
        <div className="mt-4 grid grid-cols-3 border-b border-violet-200/80 dark:border-white/10">
          {(
            [
              { id: 'wall', label: 'Gift Wall' },
              { id: 'badge', label: 'Gift Badge' },
              { id: 'received', label: 'Received' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-2.5 text-center text-sm font-extrabold transition-colors ${
                  active
                    ? 'text-[#B47A12] dark:text-[#F3C853]'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute right-4 bottom-0 left-4 h-[2.5px] rounded-full bg-gradient-to-r from-amber-400 via-[#F5C542] to-amber-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Exact Reference Gift Wall — 4-Column Golden-Bordered Cards with Royal Purple Footer Plate */}
        {activeTab === 'wall' && (
          <div className="ogv-profile-reveal mt-3.5">
            {giftWall.length === 0 ? (
              <div className="rounded-2xl border border-violet-200/80 bg-white px-5 py-12 text-center dark:border-white/10 dark:bg-white/[0.03]">
                <Gift className="mx-auto mb-2.5 h-9 w-9 text-amber-500 dark:text-amber-300/75" />
                <p className="text-sm font-bold text-[#171A2F] dark:text-white">
                  No Gifts Collected Yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Gifts received in Voice Rooms will automatically appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {giftWall.map((item) => (
                  <div
                    key={item.giftId}
                    className="rounded-2xl bg-gradient-to-b from-[#FCE38A] via-[#D99B26] to-[#9E6B13] p-[1.5px]"
                  >
                    <div className="flex h-full flex-col overflow-hidden rounded-[14.5px] bg-[#160D31] dark:bg-[#0D091E]">
                      {/* Square HD Gift Artwork */}
                      <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#201247] to-[#110926] p-1.5">
                        {item.artworkUrl ? (
                          <img
                            src={resolveAssetUrl(item.artworkUrl)}
                            alt={item.giftName}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full rounded-xl object-cover select-none"
                            draggable={false}
                          />
                        ) : (
                          <GiftArtwork giftId={item.giftId} size={58} />
                        )}
                      </div>

                      {/* Exact Reference Rounded-Top Royal Purple Name + Quantity Plate */}
                      <div className="-mt-2 relative z-10 flex flex-1 flex-col items-center justify-center rounded-t-xl border-t border-[#C084FC]/45 bg-gradient-to-b from-[#49257E] via-[#2B1456] to-[#190B35] px-1.5 py-2 text-center">
                        <span className="line-clamp-1 w-full text-[11px] leading-tight font-bold text-white">
                          {item.giftName}
                        </span>
                        <span className="mt-0.5 font-mono-tabular text-[11px] font-extrabold text-amber-200">
                          x{item.totalQty.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Gift Badge (Charm Badge Progression) */}
        {activeTab === 'badge' && (
          <div className="ogv-profile-reveal mt-3.5 grid grid-cols-3 gap-2.5">
            {CHARM_LEVELS.map((tier) => {
              const unlocked = charm >= tier.minCharm;
              const isCurrent = tier.level === currentLevel;
              return (
                <div
                  key={tier.level}
                  className={`flex flex-col items-center rounded-2xl border p-2.5 text-center transition ${
                    isCurrent
                      ? 'border-amber-400 bg-amber-50 dark:bg-[#23144A]'
                      : unlocked
                        ? 'border-violet-200 bg-white dark:border-violet-400/35 dark:bg-[#140E2C]'
                        : 'border-slate-200 bg-slate-100/70 opacity-60 dark:border-white/10 dark:bg-white/[0.03]'
                  }`}
                >
                  <CharmBadgeArt level={tier.level} size={46} />
                  <span className="mt-1 text-[11px] font-extrabold text-[#171A2F] dark:text-white">
                    Charm Lv.{tier.level}
                  </span>
                  <span className="mt-0.5 font-mono-tabular text-[9.5px] font-semibold text-amber-700 dark:text-amber-200/85">
                    {tier.minCharm.toLocaleString()}
                  </span>
                  <span
                    className={`mt-1 text-[9px] font-black uppercase ${
                      isCurrent
                        ? 'text-amber-600 dark:text-amber-300'
                        : unlocked
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-slate-400'
                    }`}
                  >
                    {isCurrent ? 'Current' : unlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: Received — Strictly Latest 10 Received Gifts Only (Newest First) */}
        {activeTab === 'received' && (
          <div className="ogv-profile-reveal mt-3.5 space-y-2.5">
            <div className="flex items-center justify-between px-1 text-[11px] text-slate-600 dark:text-violet-200/80">
              <span className="font-semibold">Latest 10 Received Gifts</span>
              <span className="font-mono-tabular font-bold text-amber-700 dark:text-amber-200">
                {latestTenReceived.length} / 10
              </span>
            </div>

            {latestTenReceived.length === 0 ? (
              <div className="rounded-2xl border border-violet-200/80 bg-white px-5 py-12 text-center dark:border-white/10 dark:bg-white/[0.03]">
                <Clock className="mx-auto mb-2.5 h-8 w-8 text-violet-500 dark:text-violet-300/70" />
                <p className="text-sm font-bold text-[#171A2F] dark:text-white">
                  No Recent Received Gifts
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Your 10 most recently received gifts will appear here with sender details and
                  timestamps.
                </p>
              </div>
            ) : (
              latestTenReceived.map((entry, idx) => (
                <div
                  key={entry.txId || entry.id || `${entry.giftId}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-white p-3 dark:border-amber-300/30 dark:bg-[#140E2C]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {/* Gift Cover Image */}
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-400/60 bg-[#1B1038] p-1">
                      {entry.artworkUrl ? (
                        <img
                          src={resolveAssetUrl(entry.artworkUrl)}
                          alt={entry.giftName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full rounded-lg object-cover"
                        />
                      ) : (
                        <GiftArtwork giftId={entry.giftId} size={40} />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-[#171A2F] dark:text-white">
                          {entry.giftName}
                        </span>
                        <span className="shrink-0 font-mono-tabular text-[11px] font-black text-amber-600 dark:text-amber-300">
                          x{Math.max(1, Number(entry.quantity || 1))}
                        </span>
                      </div>

                      {/* Sender Avatar + Sender Name */}
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-violet-200/90">
                        <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-violet-300 bg-violet-700 text-[9px] font-black text-white dark:border-white/30">
                          {entry.senderPhotoUrl ? (
                            <img
                              src={resolveAssetUrl(entry.senderPhotoUrl)}
                              alt={entry.senderName || 'Sender'}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>{(entry.senderName || 'U').slice(0, 1).toUpperCase()}</span>
                          )}
                        </span>
                        <span className="truncate">From {entry.senderName || 'User'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Timestamp & Charm */}
                  <div className="shrink-0 text-right">
                    <div className="font-mono-tabular text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                      {formatReceivedTimestamp(entry.createdAt)}
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-[10px] font-bold text-pink-600 dark:text-amber-300/90">
                      +{Number(entry.charmAwarded ?? entry.charmEarned ?? 0).toLocaleString()} Charm
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
