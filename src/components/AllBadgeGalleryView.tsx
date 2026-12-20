import React, { useState } from 'react';
import { Award, CheckCircle2, ChevronLeft, Crown, Heart, Home, Lock, Shield, Sparkles } from 'lucide-react';
import {
  CHARM_LEVELS,
  ROOM_LEVEL_INFO,
  VIP_TIERS,
  getCharmLevelInfo,
  getRelationshipTagDef,
} from '../data/zayroData';
import {
  CharmBadgeArt,
  CustomTitleBadgeArt,
  RelationshipTagSpriteArt,
  RoomLevelBadgeArt,
  StaffRoleBadge,
  VipBadgeArt,
} from '../graphics/SpriteArtwork';
import type { AvatarConfig, RelationshipTagSummary, UserCustomTitle } from '../types';
import { resolveAssetUrl } from '../utils/assetUrl';
import { formatCompactNumber } from '../utils/numberFormat';

interface AllBadgeGalleryViewProps {
  userProfile: AvatarConfig;
  charm: number;
  vipLevel: number;
  vipEarnedLevel?: number;
  vipGrowth: number;
  highestRoomLevel?: number;
  relationshipTags: RelationshipTagSummary[];
  ownedTitles: UserCustomTitle[];
  onBack: () => void;
}

type GalleryCategory = 'all' | 'charm' | 'vip' | 'profile' | 'room';

const RELATIONSHIP_CREST_KEYS = ['bro', 'bestie', 'sister', 'soulmate', 'lover', 'confident'] as const;

export const AllBadgeGalleryView: React.FC<AllBadgeGalleryViewProps> = ({
  userProfile,
  charm,
  vipLevel,
  vipEarnedLevel = 0,
  vipGrowth,
  highestRoomLevel = 1,
  relationshipTags,
  ownedTitles,
  onBack,
}) => {
  const [category, setCategory] = useState<GalleryCategory>('all');
  const { current: charmInfo, next: nextCharmInfo } = getCharmLevelInfo(charm);
  const currentCharmLevel = charmInfo.level;
  const effectiveOwnedVip = Math.max(vipLevel, vipEarnedLevel);

  const activeRelTypes = new Set(
    relationshipTags
      .filter((t) => t.status === 'active')
      .map((t) => String(t.tagType || '').toLowerCase())
  );
  if (userProfile.cpPartner) {
    activeRelTypes.add('lover');
  }

  const charmOwnedCount = CHARM_LEVELS.filter((tier) => charm >= tier.minCharm).length;
  const vipOwnedCount = VIP_TIERS.filter((tier) => effectiveOwnedVip >= tier.level).length;
  const profileOwnedCount =
    ownedTitles.length +
    RELATIONSHIP_CREST_KEYS.filter((k) => activeRelTypes.has(k)).length +
    (userProfile.isOfficialAdmin ? 1 : 0);
  const roomOwnedCount = ROOM_LEVEL_INFO.filter((r) => highestRoomLevel >= r.level).length;

  const tabs: Array<{ id: GalleryCategory; label: string; count: string }> = [
    { id: 'all', label: 'All', count: `${charmOwnedCount + vipOwnedCount + profileOwnedCount + roomOwnedCount}` },
    { id: 'charm', label: 'Charm', count: `${charmOwnedCount}/30` },
    { id: 'vip', label: 'VIP', count: `${vipOwnedCount}/${VIP_TIERS.length}` },
    { id: 'profile', label: 'Profile', count: `${profileOwnedCount}` },
    { id: 'room', label: 'Room', count: `${roomOwnedCount}/${ROOM_LEVEL_INFO.length}` },
  ];

  return (
    <div className="space-y-3 pb-6">
      {/* Header */}
      <div className="rounded-2xl border border-purple-400/20 bg-[#11152C] p-3.5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Me"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white transition hover:bg-white/10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-lg font-black text-white">All Badge Gallery</h1>
              <p className="text-[11px] text-slate-400">
                Charm, VIP, Profile &amp; Room badge collections
              </p>
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
            <Award className="h-5 w-5" />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {tabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow'
                    : 'border border-white/10 bg-[#181D38] text-slate-300 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono-tabular text-[10px] ${active ? 'text-white/90' : 'text-slate-400'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. CHARM BADGES COLLECTION (EXACT 30 REFERENCE BADGES) */}
      {(category === 'all' || category === 'charm') && (
        <section className="rounded-2xl border border-purple-400/20 bg-[#11152C] p-3.5 shadow-md">
          <div className="flex flex-col items-center text-center">
            <img
              src={resolveAssetUrl('/assets/cutouts/charm_levels_banner.webp?v=20261214c2')}
              alt="Charm Levels"
              className="h-14 w-auto object-contain select-none sm:h-16"
              draggable={false}
            />
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-[#1B1638] px-3 py-1 font-bold text-white">
                {currentCharmLevel >= 1 && <CharmBadgeArt level={currentCharmLevel} size={20} />}
                <span>Lv.{currentCharmLevel}</span>
                <span className="font-mono-tabular text-amber-300">{formatCompactNumber(charm)} Charm</span>
              </span>
              {nextCharmInfo && (
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  Need {formatCompactNumber(Math.max(0, nextCharmInfo.minCharm - charm))} for Lv.{nextCharmInfo.level}
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {CHARM_LEVELS.map((tier) => {
              const owned = charm >= tier.minCharm;
              const isCurrent = currentCharmLevel === tier.level;
              return (
                <div
                  key={tier.level}
                  className={`relative flex flex-col items-center rounded-xl border p-2 text-center transition ${
                    isCurrent
                      ? 'border-amber-400/80 bg-gradient-to-b from-purple-900/60 to-[#141833] ring-1 ring-amber-400/40'
                      : owned
                        ? 'border-emerald-400/30 bg-[#161B36]'
                        : 'border-white/10 bg-[#0D1124]/80 opacity-65'
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[9px] font-bold">
                    <span className="font-mono-tabular text-slate-300">Lv.{tier.level}</span>
                    {isCurrent ? (
                      <span className="rounded bg-amber-400/20 px-1 text-[8px] font-black text-amber-300">
                        ACTIVE
                      </span>
                    ) : owned ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Lock className="h-3 w-3 text-slate-500" />
                    )}
                  </div>
                  <div className="my-1.5 flex h-12 items-center justify-center">
                    <CharmBadgeArt
                      level={tier.level}
                      size={44}
                      className={owned ? '' : 'grayscale-[55%]'}
                    />
                  </div>
                  <div className="w-full truncate text-[10px] font-bold text-white">
                    {tier.series}
                  </div>
                  <div className="font-mono-tabular text-[9px] text-slate-400">
                    {formatCompactNumber(tier.minCharm)}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. VIP BADGES COLLECTION (V1 – V20) */}
      {(category === 'all' || category === 'vip') && (
        <section className="rounded-2xl border border-amber-400/25 bg-[#11152C] p-3.5 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-sm font-black text-white">VIP Badges (V1 – V20)</h2>
            </div>
            <span className="font-mono-tabular text-[11px] font-bold text-amber-300">
              VIP {effectiveOwnedVip} · {formatCompactNumber(vipGrowth)} Pts
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {VIP_TIERS.map((tier) => {
              const owned = effectiveOwnedVip >= tier.level;
              const isCurrent = effectiveOwnedVip === tier.level && effectiveOwnedVip > 0;
              return (
                <div
                  key={tier.level}
                  className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                    isCurrent
                      ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/20 to-[#141833] ring-1 ring-amber-400/40'
                      : owned
                        ? 'border-amber-400/30 bg-[#161B36]'
                        : 'border-white/10 bg-[#0D1124]/80 opacity-65'
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[9px] font-bold">
                    <span className="font-mono-tabular text-amber-300">V{tier.level}</span>
                    {isCurrent ? (
                      <span className="rounded bg-amber-400/25 px-1 text-[8px] font-black text-amber-200">
                        ACTIVE
                      </span>
                    ) : owned ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Lock className="h-3 w-3 text-slate-500" />
                    )}
                  </div>
                  <div className="my-1.5 flex h-11 items-center justify-center">
                    <VipBadgeArt
                      level={tier.level}
                      size={36}
                      className={owned ? '' : 'grayscale-[55%]'}
                    />
                  </div>
                  <div className="w-full truncate text-[10px] font-bold text-white">{tier.title}</div>
                  <div className="font-mono-tabular text-[9px] text-slate-400">
                    {formatCompactNumber(tier.minGrowth)} Pts
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. PROFILE & RELATIONSHIP BADGES */}
      {(category === 'all' || category === 'profile') && (
        <section className="space-y-3 rounded-2xl border border-purple-400/20 bg-[#11152C] p-3.5 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-purple-400" />
              <h2 className="font-display text-sm font-black text-white">Profile &amp; Connection Badges</h2>
            </div>
            <span className="font-mono-tabular text-[11px] font-semibold text-purple-300">
              {profileOwnedCount} Owned
            </span>
          </div>

          {/* Owned Profile Titles */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>My Owned Titles ({ownedTitles.length})</span>
            </div>
            {ownedTitles.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ownedTitles.map((title) => (
                  <div
                    key={title.id}
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-purple-400/40 bg-[#181C3A] p-2.5 text-center"
                  >
                    <CustomTitleBadgeArt
                      titleId={title.id || title.titleId}
                      imageUrl={title.imageUrl}
                      label={title.label}
                      size={28}
                    />
                    <span className="text-[11px] font-bold text-white">{title.label}</span>
                    <span className="text-[9.5px] font-semibold text-emerald-300">
                      {title.expiresAt
                        ? `Valid until ${new Date(title.expiresAt).toLocaleDateString()}`
                        : 'Permanent'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#0D1124] px-3 py-2.5 text-xs text-slate-400">
                No titles earned yet. Titles awarded to your account will appear here.
              </div>
            )}
          </div>

          {/* Official Staff Badge (only if owned) */}
          {userProfile.isOfficialAdmin && (
            <div className="flex items-center justify-between rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-2">
              <div className="flex items-center gap-2">
                <StaffRoleBadge role={userProfile.accountRole} isOfficialAdmin size="sm" />
                <span className="text-xs font-bold text-white">Official Staff Verification</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-300">Owned</span>
            </div>
          )}

          {/* Connection / Relationship Crest Badges */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <Heart className="h-3.5 w-3.5 text-pink-400" />
              <span>Connection Badges</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {RELATIONSHIP_CREST_KEYS.map((key) => {
                const def = getRelationshipTagDef(key);
                const owned = activeRelTypes.has(key);
                return (
                  <div
                    key={key}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center ${
                      owned
                        ? 'border-pink-400/45 bg-[#1B1738]'
                        : 'border-white/10 bg-[#0D1124]/80 opacity-65'
                    }`}
                  >
                    <RelationshipTagSpriteArt
                      tagType={key}
                      level={owned ? 1 : 1}
                      showCrest
                      size={32}
                      className={owned ? '' : 'grayscale-[60%]'}
                    />
                    <span className="text-[10px] font-bold text-white">{def.label}</span>
                    <span className={`text-[9px] font-bold ${owned ? 'text-emerald-300' : 'text-slate-500'}`}>
                      {owned ? 'Owned' : 'Locked'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. ROOM LEVEL BADGES (LV. 1 – 30) */}
      {(category === 'all' || category === 'room') && (
        <section className="rounded-2xl border border-cyan-400/20 bg-[#11152C] p-3.5 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Home className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-sm font-black text-white">Room Level Badges (Lv. 1 – 30)</h2>
            </div>
            <span className="font-mono-tabular text-[11px] font-bold text-cyan-300">
              Highest Lv.{highestRoomLevel}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {ROOM_LEVEL_INFO.map((tier) => {
              const owned = highestRoomLevel >= tier.level;
              return (
                <div
                  key={tier.level}
                  className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                    owned
                      ? 'border-cyan-400/35 bg-[#151D38]'
                      : 'border-white/10 bg-[#0D1124]/80 opacity-65'
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[9px] font-bold">
                    <span className="font-mono-tabular text-cyan-300">Lv.{tier.level}</span>
                    {owned ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Lock className="h-3 w-3 text-slate-500" />
                    )}
                  </div>
                  <div className="my-1 flex h-10 items-center justify-center">
                    <RoomLevelBadgeArt
                      level={tier.level}
                      size={32}
                      className={owned ? '' : 'grayscale-[55%]'}
                    />
                  </div>
                  <div className="font-mono-tabular text-[9px] text-slate-400">
                    {formatCompactNumber(tier.requiredExp)} EXP
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
