import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  DoorOpen,
  EyeOff,
  Film,
  Frame,
  Gift,
  Globe,
  Hash,
  Image as ImageIcon,
  Lock,
  Mic,
  Percent,
  RefreshCw,
  Shield,
  Sparkles,
  Tag,
  Upload,
  XCircle,
} from 'lucide-react';
import { registerCustomProfileFrameImage } from '../data/zayroData';
import { AvatarArt } from '../graphics/AvatarArt';
import { VipBadgeArt } from '../graphics/SpriteArtwork';
import type { AvatarConfig } from '../types';
import { apiFetch, getApiAuthToken } from '../utils/apiClient';
import { resolveAssetUrl } from '../utils/assetUrl';
import { uploadImageAsset, uploadVideoAsset } from '../utils/mediaUpload';

export interface VipBenefitsSummaryData {
  vipActive: boolean;
  vipLevel: number;
  maxVipLevel: number;
  entitlements: {
    customGifts2Monthly: boolean;
    hideGuardList: boolean;
    customGifts3Monthly: boolean;
    create2PermanentRooms: boolean;
    customFrame: boolean;
    customOgPacketCover: boolean;
    customRainCover: boolean;
    globalMoments: boolean;
    customTitleOnProfile: boolean;
    customUserId: boolean;
    vip20RoomProtection: boolean;
    vip20DirectMicAccess: boolean;
    vip20TopUpDiscount10: boolean;
  };
  customGifts: {
    monthlyLimit: number;
    monthlyUsed: number;
    monthlyRemaining: number;
    resetsAt: string;
    submissions: Array<{
      id: string;
      name: string;
      cost: number;
      status: string;
      reviewNote: string | null;
      artworkUrl: string | null;
      animationVideoUrl: string | null;
      createdAt: string | null;
    }>;
  };
  guardListPrivacy: {
    unlocked: boolean;
    hideGuardList: boolean;
  };
  permanentRooms: {
    maxRooms: number;
    ownedCount: number;
    rooms: Array<{
      id: string;
      roomCode: string;
      title: string;
      status: string;
    }>;
  };
  customFrame: {
    unlocked: boolean;
    redeemed: boolean;
    redeemedAt: string | null;
    frameId: string | null;
    frameName: string | null;
    imageUrl: string | null;
  };
  customPacketDesign: {
    unlocked: boolean;
    customOgPacketCoverUrl: string | null;
    customRainPacketUrl: string | null;
  };
  globalMoments: {
    unlocked: boolean;
  };
  vip20: {
    customTitleUnlocked: boolean;
    customTitle: {
      text: string;
      color: string;
      style: string;
    } | null;
    customUserIdUnlocked: boolean;
    roomProtectionActive: boolean;
    directMicAccessActive: boolean;
    topUpDiscount10Active: boolean;
  };
}

export interface VipBenefitsSectionProps {
  userProfile: AvatarConfig;
  vipLevel: number;
  vipStatus: 'Not Active' | 'Active';
  authToken?: string | null;
  embedded?: boolean;
  onRefreshUserAccount?: () => Promise<void> | void;
  onOpenVipUpgrade?: () => void;
  onOpenTopUp?: () => void;
  onOpenDiscover?: () => void;
  onJoinRoomById?: (roomId: string) => void;
  onOpenRoomsHub?: () => void;
  onToggleHideGuardList?: (hide: boolean) => Promise<void> | void;
}

const TITLE_STYLE_OPTIONS: Array<{
  id: string;
  label: string;
  bgClass: string;
  borderClass: string;
}> = [
  {
    id: 'royal-gold',
    label: 'Royal Gold',
    bgClass: 'bg-gradient-to-r from-[#2D1B06] via-[#4D2E0A] to-[#231404]',
    borderClass: 'border-amber-400/70',
  },
  {
    id: 'neon-crimson',
    label: 'Neon Crimson',
    bgClass: 'bg-gradient-to-r from-[#3B0819] via-[#660D28] to-[#2B0612]',
    borderClass: 'border-rose-400/70',
  },
  {
    id: 'cyber-cyan',
    label: 'Cyber Cyan',
    bgClass: 'bg-gradient-to-r from-[#062436] via-[#0B3C59] to-[#051B29]',
    borderClass: 'border-cyan-400/70',
  },
  {
    id: 'amethyst-glow',
    label: 'Amethyst',
    bgClass: 'bg-gradient-to-r from-[#240B42] via-[#411473] to-[#1A0730]',
    borderClass: 'border-purple-400/70',
  },
  {
    id: 'obsidian-silver',
    label: 'Obsidian',
    bgClass: 'bg-gradient-to-r from-[#111827] via-[#1F2937] to-[#0B0F19]',
    borderClass: 'border-slate-300/60',
  },
];

const TITLE_COLOR_SWATCHES = ['#FBBF24', '#F472B6', '#38BDF8', '#C084FC', '#34D399', '#F8FAFC'];

export function getVipCustomTitleStyleClasses(style?: string | null): string {
  const match = TITLE_STYLE_OPTIONS.find((opt) => opt.id === style) ?? TITLE_STYLE_OPTIONS[0];
  return `${match.bgClass} ${match.borderClass}`;
}

const VIP_ROADMAP_TIERS: Array<{
  level: number;
  title: string;
  summary: string;
}> = [
  { level: 1, title: 'VIP 1 – 10 Core Privileges', summary: 'VIP Badge, Nickname Colors, Chat Bubbles, Entrance Effects, Daily VIP Bonus & VIP Gifts.' },
  { level: 11, title: 'VIP 11 – Custom Gift Creation (2 / Month)', summary: 'Create up to 2 custom gifts each month with image, animation & preview (Admin approval required).' },
  { level: 15, title: 'VIP 15 – Guard List Privacy', summary: 'Hide your Guard List from other users while keeping full owner access & management.' },
  { level: 16, title: 'VIP 16 – Increased Custom Gift Limit (5 / Month)', summary: 'Monthly custom gift creation limit upgrades to 5 total gifts per month.' },
  { level: 17, title: 'VIP 17 – 2 Permanent Rooms & One-Time Custom Frame', summary: 'Own up to 2 permanent voice rooms and forge 1 exclusive permanent personal profile frame.' },
  { level: 18, title: 'VIP 18 – Custom OG Packet Cover & Rain Design', summary: 'Customize your OG Packet cover and falling rain red packet art seen by the entire room.' },
  { level: 19, title: 'VIP 19 – Global Moments Broadcast', summary: 'Publish Global Moments visible to all eligible users across OG VELOCITY with a Global badge.' },
  { level: 20, title: 'VIP 20 – Ultimate Privileges', summary: 'Personal Custom Title, Custom 5-Digit Numeric ID, Room Protection, Direct Mic Seat Access & 10% Permanent Top-Up Discount.' },
];

export const VipBenefitsSection: React.FC<VipBenefitsSectionProps> = ({
  userProfile,
  vipLevel,
  vipStatus,
  authToken,
  embedded = false,
  onRefreshUserAccount,
  onOpenVipUpgrade,
  onOpenTopUp,
  onOpenDiscover,
  onJoinRoomById,
  onOpenRoomsHub,
  onToggleHideGuardList,
}) => {
  const [summary, setSummary] = useState<VipBenefitsSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // VIP 11/16 Custom Gift Form
  const [giftName, setGiftName] = useState('');
  const [giftCost, setGiftCost] = useState('5000');
  const [giftParticle, setGiftParticle] = useState<'heart' | 'sparkle' | 'crown' | 'firework'>('sparkle');
  const [giftArtworkUrl, setGiftArtworkUrl] = useState<string | null>(null);
  const [giftVideoUrl, setGiftVideoUrl] = useState<string | null>(null);
  const [giftVideoName, setGiftVideoName] = useState<string | null>(null);
  const [giftUploading, setGiftUploading] = useState<'image' | 'video' | null>(null);
  const [giftSubmitting, setGiftSubmitting] = useState(false);

  // VIP 15 Guard List Privacy
  const [savingGuardPrivacy, setSavingGuardPrivacy] = useState(false);

  // VIP 17 One-Time Custom Profile Frame
  const [frameName, setFrameName] = useState('');
  const [frameImageUrl, setFrameImageUrl] = useState<string | null>(null);
  const [frameUploading, setFrameUploading] = useState(false);
  const [frameSaving, setFrameSaving] = useState(false);

  // VIP 18 Custom OG Packet Cover & Rain Design
  const [packetCoverUrl, setPacketCoverUrl] = useState<string | null>(null);
  const [rainPacketUrl, setRainPacketUrl] = useState<string | null>(null);
  const [packetUploading, setPacketUploading] = useState<'cover' | 'rain' | null>(null);
  const [packetSaving, setPacketSaving] = useState(false);

  // VIP 20 Personal Custom Title
  const [titleText, setTitleText] = useState('');
  const [titleColor, setTitleColor] = useState('#FBBF24');
  const [titleStyle, setTitleStyle] = useState('royal-gold');
  const [titleSaving, setTitleSaving] = useState(false);

  // VIP 20 Custom 5-Digit Numeric User ID
  const [customIdInput, setCustomIdInput] = useState('');
  const [customIdCheck, setCustomIdCheck] = useState<{
    checking?: boolean;
    available?: boolean;
    reason?: string;
  }>({});
  const [customIdSaving, setCustomIdSaving] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const resolvedToken = authToken || getApiAuthToken();

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await apiFetch('/api/vip/benefits-summary');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        summary?: VipBenefitsSummaryData;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.summary) {
        setErrorMsg(data.error || 'Could not load VIP Benefits.');
        return;
      }
      setSummary(data.summary);
      setPacketCoverUrl(data.summary.customPacketDesign.customOgPacketCoverUrl);
      setRainPacketUrl(data.summary.customPacketDesign.customRainPacketUrl);
      if (data.summary.vip20.customTitle) {
        setTitleText(data.summary.vip20.customTitle.text);
        setTitleColor(data.summary.vip20.customTitle.color || '#FBBF24');
        setTitleStyle(data.summary.vip20.customTitle.style || 'royal-gold');
      }
      if (data.summary.customFrame.frameId && data.summary.customFrame.imageUrl) {
        registerCustomProfileFrameImage(data.summary.customFrame.frameId, data.summary.customFrame.imageUrl);
      }
    } catch {
      setErrorMsg('Network error loading VIP Benefits.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  // Debounced live availability check for VIP 20 5-digit numeric ID
  useEffect(() => {
    const clean = customIdInput.trim();
    if (!clean) {
      setCustomIdCheck({});
      return;
    }
    if (!/^\d{5}$/.test(clean)) {
      setCustomIdCheck({
        available: false,
        reason: 'Must be exactly 5 numeric digits (00000–99999).',
      });
      return;
    }
    let cancelled = false;
    setCustomIdCheck({ checking: true });
    const timer = window.setTimeout(async () => {
      try {
        const resp = await apiFetch(`/api/profile/custom-id/check?code=${encodeURIComponent(clean)}`);
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          available?: boolean;
          reason?: string;
        };
        if (!cancelled) {
          setCustomIdCheck({
            checking: false,
            available: Boolean(data.available),
            reason: data.reason || (data.available ? `ID ${clean} is available!` : 'Unavailable'),
          });
        }
      } catch {
        if (!cancelled) {
          setCustomIdCheck({ checking: false, available: false, reason: 'Unable to check availability.' });
        }
      }
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customIdInput]);

  const effectiveActive = summary ? summary.vipActive : vipStatus === 'Active' && vipLevel > 0;
  const effectiveLevel = summary ? summary.vipLevel : effectiveActive ? vipLevel : 0;

  // --- Handlers ---
  const handleUploadGiftImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGiftUploading('image');
    try {
      const url = await uploadImageAsset(file, { authToken: resolvedToken, maxDim: 768, quality: 0.88 });
      setGiftArtworkUrl(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gift image upload failed.');
    } finally {
      setGiftUploading(null);
    }
  };

  const handleUploadGiftVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGiftUploading('video');
    try {
      const url = await uploadVideoAsset(file, { authToken: resolvedToken });
      setGiftVideoUrl(url);
      setGiftVideoName(file.name);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gift animation upload failed.');
    } finally {
      setGiftUploading(null);
    }
  };

  const handleSubmitCustomGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftName.trim()) {
      showToast('Enter a gift name first.');
      return;
    }
    setGiftSubmitting(true);
    try {
      const resp = await apiFetch('/api/gifts/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: giftName.trim(),
          cost: Math.max(100, Number(giftCost) || 5000),
          charmValue: Math.max(100, Number(giftCost) || 5000),
          particleStyle: giftParticle,
          artworkUrl: giftArtworkUrl,
          animationVideoUrl: giftVideoUrl,
          videoFileName: giftVideoName,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not submit custom gift.');
        return;
      }
      setGiftName('');
      setGiftArtworkUrl(null);
      setGiftVideoUrl(null);
      setGiftVideoName(null);
      showToast('Custom gift submitted for App Admin approval!');
      await loadSummary();
    } catch {
      showToast('Network error submitting custom gift.');
    } finally {
      setGiftSubmitting(false);
    }
  };

  const handleToggleGuardPrivacy = async (nextHide: boolean) => {
    setSavingGuardPrivacy(true);
    try {
      if (onToggleHideGuardList) {
        await onToggleHideGuardList(nextHide);
      } else {
        const resp = await apiFetch('/api/profile/privacy', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hideGuardList: nextHide }),
        });
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!resp.ok || !data.ok) {
          showToast(data.error || 'Unable to update Guard List privacy.');
          return;
        }
      }
      showToast(nextHide ? 'Guard List is now hidden from other users.' : 'Guard List is now visible on your profile.');
      await loadSummary();
      await onRefreshUserAccount?.();
    } finally {
      setSavingGuardPrivacy(false);
    }
  };

  const handleUploadFrameImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFrameUploading(true);
    try {
      const url = await uploadImageAsset(file, { authToken: resolvedToken, maxDim: 768, quality: 0.92 });
      setFrameImageUrl(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Frame image upload failed.');
    } finally {
      setFrameUploading(false);
    }
  };

  const handleCreateCustomFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frameName.trim() || !frameImageUrl) {
      showToast('Enter a frame name and upload a transparent PNG/WEBP frame image.');
      return;
    }
    setFrameSaving(true);
    try {
      const resp = await apiFetch('/api/vip/custom-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frameName: frameName.trim(),
          imageUrl: frameImageUrl,
          autoEquip: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        frame?: { frameId: string; imageUrl: string };
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Could not create custom profile frame.');
        return;
      }
      if (data.frame?.frameId && data.frame?.imageUrl) {
        registerCustomProfileFrameImage(data.frame.frameId, data.frame.imageUrl);
      }
      showToast('Personal VIP 17 Custom Profile Frame forged, saved to Inventory, and equipped!');
      await loadSummary();
      await onRefreshUserAccount?.();
    } catch {
      showToast('Network error creating custom frame.');
    } finally {
      setFrameSaving(false);
    }
  };

  const handleUploadPacketImage = async (
    target: 'cover' | 'rain',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPacketUploading(target);
    try {
      const url = await uploadImageAsset(file, { authToken: resolvedToken, maxDim: 768, quality: 0.9 });
      if (target === 'cover') setPacketCoverUrl(url);
      else setRainPacketUrl(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Packet design upload failed.');
    } finally {
      setPacketUploading(null);
    }
  };

  const handleSavePacketDesign = async (reset = false) => {
    setPacketSaving(true);
    try {
      const resp = await apiFetch('/api/vip/custom-packet-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customOgPacketCoverUrl: reset ? null : packetCoverUrl,
          customRainPacketUrl: reset ? null : rainPacketUrl,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Failed to save custom packet design.');
        return;
      }
      if (reset) {
        setPacketCoverUrl(null);
        setRainPacketUrl(null);
      }
      showToast(reset ? 'Reset OG Packet design to default.' : 'Custom OG Packet & Rain design saved!');
      await loadSummary();
      await onRefreshUserAccount?.();
    } catch {
      showToast('Network error saving packet design.');
    } finally {
      setPacketSaving(false);
    }
  };

  const handleSaveCustomTitle = async (clear = false) => {
    if (!clear && titleText.trim().length < 2) {
      showToast('Custom title must be between 2 and 24 characters.');
      return;
    }
    setTitleSaving(true);
    try {
      const resp = await apiFetch('/api/vip/custom-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          clear
            ? { text: null }
            : { text: titleText.trim(), color: titleColor, style: titleStyle }
        ),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Failed to save Personal Custom Title.');
        return;
      }
      if (clear) setTitleText('');
      showToast(clear ? 'Personal Custom Title cleared.' : 'Personal Custom Title updated!');
      await loadSummary();
      await onRefreshUserAccount?.();
    } catch {
      showToast('Network error saving Personal Custom Title.');
    } finally {
      setTitleSaving(false);
    }
  };

  const handleApplyCustomUserId = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customIdInput.trim();
    if (!/^\d{5}$/.test(clean)) {
      showToast('Enter an exact 5-digit numeric ID (e.g. 00000, 10101, 77777).');
      return;
    }
    setCustomIdSaving(true);
    try {
      const resp = await apiFetch('/api/profile/custom-id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customUserId: clean }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; publicId?: string; error?: string };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Failed to update 5-digit User ID.');
        return;
      }
      setCustomIdInput('');
      setCustomIdCheck({});
      showToast(`Custom 5-Digit User ID updated to ${data.publicId || clean}!`);
      await loadSummary();
      await onRefreshUserAccount?.();
    } catch {
      showToast('Network error applying 5-digit User ID.');
    } finally {
      setCustomIdSaving(false);
    }
  };

  const resetDateLabel = summary?.customGifts.resetsAt
    ? new Date(summary.customGifts.resetsAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : 'Next month';

  const customGiftsUnlocked = Boolean(summary && summary.customGifts.monthlyLimit > 0);

  return (
    <div className={embedded ? 'space-y-4' : 'mx-auto max-w-2xl space-y-4 pb-6'}>
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#1B1035] via-[#2B1754] to-[#0D1326] p-4 text-white shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              <Crown className="h-3.5 w-3.5" />
              <span>VIP BENEFITS · LEVEL 1 – 20</span>
            </div>
            <h2 className="font-display mt-1 text-xl font-black tracking-tight text-white">
              {effectiveActive ? `Active VIP ${effectiveLevel}` : 'VIP Membership Inactive'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Higher VIP levels automatically include every previously unlocked privilege.
            </p>
          </div>
          <div className="shrink-0">
            <VipBadgeArt level={Math.max(1, Math.min(20, effectiveLevel || 1))} size={56} />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-amber-200">
            ID: <strong className="font-mono text-white">{userProfile.publicId || userProfile.uid}</strong>
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-[11px] font-semibold text-slate-300">
            Max Tier: <strong className="text-amber-300">VIP 20</strong>
          </span>
          {onOpenVipUpgrade && (
            <button
              type="button"
              onClick={onOpenVipUpgrade}
              className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F3D58D] to-[#D9A73D] px-3.5 py-1.5 text-xs font-extrabold text-[#3B2504] shadow transition hover:brightness-105"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{effectiveActive ? 'Level Up VIP' : 'Activate VIP'}</span>
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-200">
          {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-200">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* VIP 1–20 Cumulative Unlock Roadmap */}
      <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            VIP 1 – 20 Unlock Roadmap
          </h3>
          <span className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
            Cumulative Perks
          </span>
        </div>
        <div className="space-y-2">
          {VIP_ROADMAP_TIERS.map((tier) => {
            const unlocked = effectiveActive && effectiveLevel >= tier.level;
            return (
              <div
                key={tier.level}
                className={`flex items-start gap-3 rounded-2xl border p-3 transition ${
                  unlocked
                    ? 'border-emerald-400/40 bg-emerald-50/70 dark:bg-emerald-500/10'
                    : 'border-slate-200/80 bg-slate-50/70 dark:border-white/10 dark:bg-white/[0.03]'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    unlocked
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                  }`}
                >
                  {unlocked ? <Check className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {tier.title}
                    </span>
                    <span
                      className={`shrink-0 text-[10px] font-black uppercase ${
                        unlocked ? 'text-emerald-600 dark:text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      {unlocked ? 'Unlocked' : `VIP ${tier.level}`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                    {tier.summary}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {loading && !summary ? (
        <div className="rounded-3xl border border-violet-200/80 bg-white p-6 text-center text-xs font-semibold text-slate-500 dark:border-white/10 dark:bg-[#0D1526] dark:text-slate-400">
          Loading your VIP benefit controls...
        </div>
      ) : (
        summary && (
          <>
            {/* 1. VIP 11 & VIP 16 — CUSTOM GIFT CREATION */}
            <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      Custom Gift Creation
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      VIP 11: 2/month · VIP 16+: 5/month total · Resets {resetDateLabel} (UTC)
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-xl px-2.5 py-1 font-mono text-xs font-black ${
                    customGiftsUnlocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                  }`}
                >
                  {summary.customGifts.monthlyUsed}/{summary.customGifts.monthlyLimit}
                </span>
              </div>

              {customGiftsUnlocked ? (
                <form onSubmit={handleSubmitCustomGift} className="mt-3.5 space-y-3">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={giftName}
                      onChange={(e) => setGiftName(e.target.value)}
                      placeholder="Custom Gift Name"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-violet-500 dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                    <input
                      type="number"
                      min={100}
                      max={10000000}
                      value={giftCost}
                      onChange={(e) => setGiftCost(e.target.value)}
                      placeholder="Coin Cost (e.g. 5000)"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-violet-500 dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-violet-300 bg-violet-50/70 px-3 text-xs font-bold text-violet-700 transition hover:bg-violet-100/70 dark:border-violet-400/35 dark:bg-violet-500/10 dark:text-violet-200">
                      <ImageIcon className="h-4 w-4 shrink-0" />
                      <span>
                        {giftUploading === 'image'
                          ? 'Uploading...'
                          : giftArtworkUrl
                            ? 'Change Gift Image'
                            : 'Upload Gift Image'}
                      </span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleUploadGiftImage} />
                    </label>
                    <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-cyan-300 bg-cyan-50/70 px-3 text-xs font-bold text-cyan-700 transition hover:bg-cyan-100/70 dark:border-cyan-400/35 dark:bg-cyan-500/10 dark:text-cyan-200">
                      <Film className="h-4 w-4 shrink-0" />
                      <span>
                        {giftUploading === 'video'
                          ? 'Uploading...'
                          : giftVideoUrl
                            ? 'Change Animation'
                            : 'Upload Animation'}
                      </span>
                      <input type="file" accept="video/*" className="hidden" onChange={handleUploadGiftVideo} />
                    </label>
                  </div>

                  {/* Preview Row */}
                  {(giftArtworkUrl || giftVideoUrl || giftName.trim()) && (
                    <div className="flex items-center gap-3 rounded-2xl border border-violet-200/70 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900/80">
                        {giftArtworkUrl ? (
                          <img
                            src={resolveAssetUrl(giftArtworkUrl)}
                            alt="Gift Preview"
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <Gift className="h-6 w-6 text-amber-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                          {giftName.trim() || 'Gift Preview'}
                        </div>
                        <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                          {Number(giftCost || 0).toLocaleString()} Coins · {giftParticle} FX
                          {giftVideoUrl ? ' · Animation Attached' : ''}
                        </div>
                      </div>
                      <select
                        value={giftParticle}
                        onChange={(e) =>
                          setGiftParticle(e.target.value as 'heart' | 'sparkle' | 'crown' | 'firework')
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 dark:border-white/15 dark:bg-[#131C33] dark:text-slate-200"
                      >
                        <option value="sparkle">Sparkle</option>
                        <option value="heart">Heart</option>
                        <option value="crown">Crown</option>
                        <option value="firework">Firework</option>
                      </select>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      giftSubmitting ||
                      giftUploading !== null ||
                      summary.customGifts.monthlyRemaining <= 0
                    }
                    className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 px-4 text-xs font-extrabold text-white shadow transition hover:brightness-105 disabled:opacity-50"
                  >
                    {summary.customGifts.monthlyRemaining <= 0
                      ? `Monthly Limit Reached (${summary.customGifts.monthlyUsed}/${summary.customGifts.monthlyLimit})`
                      : giftSubmitting
                        ? 'Submitting to App Admin...'
                        : `Submit for Admin Approval (${summary.customGifts.monthlyRemaining} left this month)`}
                  </button>
                </form>
              ) : (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                  Unlocks at <strong className="text-amber-600 dark:text-amber-300">Active VIP 11</strong> (2/month) and upgrades to <strong>5/month</strong> at VIP 16.
                </div>
              )}

              {/* Submissions Status List */}
              {summary.customGifts.submissions.length > 0 && (
                <div className="mt-3.5 space-y-2 border-t border-slate-200/70 pt-3 dark:border-white/10">
                  <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    Your Custom Gift Submissions
                  </div>
                  {summary.customGifts.submissions.slice(0, 6).map((sub) => {
                    const st = sub.status.toLowerCase();
                    return (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {sub.artworkUrl ? (
                            <img
                              src={resolveAssetUrl(sub.artworkUrl)}
                              alt={sub.name}
                              className="h-9 w-9 shrink-0 rounded-lg object-contain"
                            />
                          ) : (
                            <Gift className="h-5 w-5 shrink-0 text-amber-500" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {sub.name}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {sub.cost.toLocaleString()} Coins
                              {sub.reviewNote ? ` · ${sub.reviewNote}` : ''}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold capitalize ${
                            st === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : st === 'rejected'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {st === 'approved' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : st === 'rejected' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          <span>{sub.status}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 2. VIP 15 — GUARD LIST PRIVACY */}
            <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                    <EyeOff className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      Hide Guard List (VIP 15)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hides your Guard List from other visitors. You keep full access and existing guards are never removed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!summary.guardListPrivacy.unlocked || savingGuardPrivacy}
                  onClick={() => void handleToggleGuardPrivacy(!summary.guardListPrivacy.hideGuardList)}
                  aria-pressed={summary.guardListPrivacy.hideGuardList}
                  className={`min-h-[44px] min-w-[78px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold transition disabled:opacity-45 ${
                    summary.guardListPrivacy.hideGuardList
                      ? 'bg-sky-600 text-white shadow'
                      : 'border border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200'
                  }`}
                >
                  {savingGuardPrivacy
                    ? '...'
                    : summary.guardListPrivacy.unlocked
                      ? summary.guardListPrivacy.hideGuardList
                        ? 'Hidden'
                        : 'Visible'
                      : 'VIP 15'}
                </button>
              </div>
            </section>

            {/* 3. VIP 17 — TWO PERMANENT VOICE ROOMS */}
            <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                    <DoorOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      Two Permanent Voice Rooms (VIP 17)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Own up to 2 permanent personal rooms — kept permanently even if VIP expires.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-black text-indigo-600 dark:text-indigo-300">
                  {summary.permanentRooms.ownedCount}/{summary.permanentRooms.maxRooms}
                </span>
              </div>

              {summary.permanentRooms.rooms.length > 0 && (
                <div className="mt-3 space-y-2">
                  {summary.permanentRooms.rooms.map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {rm.title}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          Room ID: {rm.roomCode}
                        </div>
                      </div>
                      {onJoinRoomById && (
                        <button
                          type="button"
                          onClick={() => onJoinRoomById(rm.id)}
                          className="min-h-[36px] shrink-0 rounded-lg bg-indigo-600 px-3 text-[11px] font-bold text-white transition hover:bg-indigo-500"
                        >
                          Enter Room
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {summary.permanentRooms.ownedCount < summary.permanentRooms.maxRooms && onOpenRoomsHub && (
                <button
                  type="button"
                  onClick={onOpenRoomsHub}
                  className="mt-3 min-h-[44px] w-full rounded-xl border border-indigo-400/40 bg-indigo-500/10 text-xs font-extrabold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-200"
                >
                  Open Voice Rooms to Create Room #{summary.permanentRooms.ownedCount + 1}
                </button>
              )}
            </section>

            {/* 4. VIP 17 — ONE-TIME PERSONAL CUSTOM PROFILE FRAME */}
            <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                    <Frame className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      One-Time Personal Custom Frame (VIP 17)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Strictly one-time per account · Permanent &amp; exclusive to your Inventory.
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-black uppercase ${
                    summary.customFrame.redeemed
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : summary.customFrame.unlocked
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                  }`}
                >
                  {summary.customFrame.redeemed
                    ? 'Redeemed'
                    : summary.customFrame.unlocked
                      ? '1 Available'
                      : 'VIP 17'}
                </span>
              </div>

              {summary.customFrame.redeemed ? (
                <div className="mt-3 flex items-center gap-4 rounded-2xl border border-emerald-400/35 bg-emerald-50/70 p-3 dark:bg-emerald-500/10">
                  <AvatarArt
                    avatar={userProfile}
                    size={56}
                    frameId={summary.customFrame.frameId || undefined}
                    frameImageUrl={summary.customFrame.imageUrl || undefined}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {summary.customFrame.frameName || 'VIP 17 Personal Custom Frame'}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      Permanently saved in your Shop Inventory. You can equip or unequip it anytime.
                    </p>
                  </div>
                </div>
              ) : summary.customFrame.unlocked ? (
                <form onSubmit={handleCreateCustomFrame} className="mt-3.5 space-y-3">
                  <div className="flex items-center gap-4 rounded-2xl border border-amber-300/35 bg-slate-50 p-3 dark:border-amber-400/20 dark:bg-white/[0.04]">
                    <AvatarArt
                      avatar={userProfile}
                      size={60}
                      frameId={frameImageUrl ? 'frame-vip-custom-preview' : undefined}
                      frameImageUrl={frameImageUrl || undefined}
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        type="text"
                        maxLength={40}
                        value={frameName}
                        onChange={(e) => setFrameName(e.target.value)}
                        placeholder="Name your personal frame (e.g. Royal Sovereign)"
                        className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 dark:border-white/15 dark:bg-white/5 dark:text-white"
                      />
                      <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 text-xs font-bold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-200">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{frameUploading ? 'Uploading...' : frameImageUrl ? 'Change Frame PNG' : 'Upload Transparent Frame PNG'}</span>
                        <input type="file" accept="image/png,image/webp,image/*" className="hidden" onChange={handleUploadFrameImage} />
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={frameSaving || frameUploading || !frameImageUrl || !frameName.trim()}
                    className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-[#F3D58D] via-[#E5B84B] to-[#C88D22] px-4 text-xs font-extrabold text-[#3A2302] shadow transition hover:brightness-105 disabled:opacity-50"
                  >
                    {frameSaving ? 'Forging One-Time Frame...' : 'Create & Equip One-Time Personal Frame'}
                  </button>
                </form>
              ) : (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                  Unlocks at <strong className="text-amber-600 dark:text-amber-300">Active VIP 17</strong>.
                </div>
              )}
            </section>

            {/* 5. VIP 18 — CUSTOM OG PACKET COVER & RAIN RED PACKET DESIGN */}
            <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      Custom OG Packet &amp; Rain Design (VIP 18)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Everyone in the room sees your custom packet art during your OG Packet Rain.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[10px] font-black uppercase text-rose-600 dark:text-rose-300">
                  {summary.customPacketDesign.unlocked ? 'Unlocked' : 'VIP 18'}
                </span>
              </div>

              {summary.customPacketDesign.unlocked ? (
                <div className="mt-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    {/* Packet Cover Preview */}
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <div className="flex h-24 w-20 items-center justify-center overflow-hidden rounded-xl border border-amber-400/40 bg-gradient-to-b from-[#E11D48] to-[#9F1239] shadow">
                        {packetCoverUrl ? (
                          <img
                            src={resolveAssetUrl(packetCoverUrl)}
                            alt="Custom OG Packet Cover"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] font-black text-amber-200">Default Cover</span>
                        )}
                      </div>
                      <label className="mt-2.5 inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-rose-500/15 px-2 text-[11px] font-bold text-rose-700 dark:text-rose-200">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{packetUploading === 'cover' ? 'Uploading...' : 'Packet Cover'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleUploadPacketImage('cover', e)}
                        />
                      </label>
                    </div>

                    {/* Rain Packet Design Preview */}
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <div className="flex h-24 w-20 items-center justify-center overflow-hidden rounded-xl border border-amber-400/40 bg-gradient-to-b from-[#EF233C] to-[#C8102E] shadow">
                        {rainPacketUrl ? (
                          <img
                            src={resolveAssetUrl(rainPacketUrl)}
                            alt="Custom Rain Packet Design"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] font-black text-amber-200">Default Rain</span>
                        )}
                      </div>
                      <label className="mt-2.5 inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-amber-500/15 px-2 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{packetUploading === 'rain' ? 'Uploading...' : 'Rain Packet'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleUploadPacketImage('rain', e)}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={packetSaving || packetUploading !== null}
                      onClick={() => void handleSavePacketDesign(false)}
                      className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 px-4 text-xs font-extrabold text-white shadow transition hover:brightness-105 disabled:opacity-50"
                    >
                      {packetSaving ? 'Saving...' : 'Save Custom Packet Design'}
                    </button>
                    {(packetCoverUrl || rainPacketUrl) && (
                      <button
                        type="button"
                        disabled={packetSaving}
                        onClick={() => void handleSavePacketDesign(true)}
                        className="min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-xs font-bold text-slate-600 dark:border-white/15 dark:text-slate-300"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                  Unlocks at <strong className="text-amber-600 dark:text-amber-300">Active VIP 18</strong>.
                </div>
              )}
            </section>

            {/* 6. VIP 19 — GLOBAL MOMENTS */}
            <section className="rounded-3xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0D1526]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300">
                    <Globe className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      Global Moments (VIP 19)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Toggle Global Moment in Discover to reach all eligible users with a Global Moment badge.
                    </p>
                  </div>
                </div>
                {summary.globalMoments.unlocked && onOpenDiscover ? (
                  <button
                    type="button"
                    onClick={onOpenDiscover}
                    className="min-h-[44px] shrink-0 rounded-xl bg-purple-600 px-3.5 text-xs font-extrabold text-white shadow transition hover:bg-purple-500"
                  >
                    Post Global
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] font-black uppercase text-purple-600 dark:text-purple-300">
                    {summary.globalMoments.unlocked ? 'Unlocked' : 'VIP 19'}
                  </span>
                )}
              </div>
            </section>

            {/* 7. VIP 20 — ULTIMATE VIP PRIVILEGES */}
            <section className="space-y-4 rounded-3xl border border-purple-400/40 bg-gradient-to-b from-[#170D2E] to-[#0D1526] p-4 text-white shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-500/25 text-amber-300">
                    <Crown className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-black text-white">
                      VIP 20 Ultimate Privileges
                    </h3>
                    <p className="text-[11px] text-purple-200/80">
                      Pinnacle identity, room protection, direct mic &amp; permanent 10% top-up discount.
                    </p>
                  </div>
                </div>
                <VipBadgeArt level={20} size={36} />
              </div>

              {/* Active Passive Protections & Discount */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                    <Shield className="h-4 w-4" />
                    <span>Room Protection</span>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                    Room owners, co-owners &amp; admins cannot mute, lift or kick you.
                  </p>
                  <div className="mt-1.5 text-[10px] font-black uppercase text-emerald-300">
                    {summary.vip20.roomProtectionActive ? 'Active Protection' : 'Requires VIP 20'}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
                    <Mic className="h-4 w-4" />
                    <span>Direct Mic Seat</span>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                    Take any open eligible mic seat directly even when Mic Request mode is on.
                  </p>
                  <div className="mt-1.5 text-[10px] font-black uppercase text-emerald-300">
                    {summary.vip20.directMicAccessActive ? 'Active Access' : 'Requires VIP 20'}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                    <Percent className="h-4 w-4" />
                    <span>10% Top-Up Discount</span>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                    Permanent 10% off coin packs while VIP 20 is active — full coin amount credited.
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase text-emerald-300">
                      {summary.vip20.topUpDiscount10Active ? 'Active · -10%' : 'Requires VIP 20'}
                    </span>
                    {summary.vip20.topUpDiscount10Active && onOpenTopUp && (
                      <button
                        type="button"
                        onClick={onOpenTopUp}
                        className="text-[10px] font-extrabold text-amber-300 underline"
                      >
                        Top Up
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* VIP 20 Personal Custom Title */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                    <Tag className="h-4 w-4 text-amber-300" />
                    <span>Personal Custom Title</span>
                  </div>
                  <span className="text-[10px] font-bold text-purple-200/80">
                    {summary.vip20.customTitleUnlocked ? 'Exclusive to You' : 'VIP 20'}
                  </span>
                </div>

                {summary.vip20.customTitleUnlocked ? (
                  <div className="mt-3 space-y-2.5">
                    {/* Live Preview */}
                    <div className="flex items-center justify-between rounded-xl bg-black/35 px-3 py-2.5">
                      <span className="text-[11px] font-semibold text-slate-400">Preview:</span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-black tracking-wide shadow ${getVipCustomTitleStyleClasses(
                          titleStyle
                        )}`}
                        style={{ color: titleColor }}
                      >
                        <Award className="h-3 w-3 shrink-0" />
                        <span>{titleText.trim() || 'Your Custom Title'}</span>
                      </span>
                    </div>

                    <input
                      type="text"
                      maxLength={24}
                      value={titleText}
                      onChange={(e) => setTitleText(e.target.value)}
                      placeholder="Enter Personal Title (2–24 chars)"
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-black/30 px-3 text-xs font-semibold text-white placeholder:text-slate-400 outline-none focus:border-amber-400"
                    />

                    <div className="flex flex-wrap items-center gap-1.5">
                      {TITLE_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTitleStyle(opt.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition ${
                            titleStyle === opt.id
                              ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                              : 'border-white/10 bg-white/5 text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      {TITLE_COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Title color ${hex}`}
                          onClick={() => setTitleColor(hex)}
                          className={`h-7 w-7 rounded-full border-2 transition ${
                            titleColor === hex ? 'scale-110 border-white' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>

                    <p className="text-[10px] text-slate-400">
                      Official / Admin / Super Admin / Moderator / Staff / System impersonation terms are automatically blocked.
                    </p>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={titleSaving}
                        onClick={() => void handleSaveCustomTitle(false)}
                        className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-[#F3D58D] to-[#D9A73D] px-4 text-xs font-extrabold text-[#3B2504] shadow transition hover:brightness-105 disabled:opacity-50"
                      >
                        {titleSaving ? 'Saving...' : 'Save Personal Title'}
                      </button>
                      {summary.vip20.customTitle && (
                        <button
                          type="button"
                          disabled={titleSaving}
                          onClick={() => void handleSaveCustomTitle(true)}
                          className="min-h-[44px] rounded-xl border border-white/15 px-3.5 text-xs font-bold text-slate-300"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    Reach active VIP 20 to craft your personal custom title shown across your profile and rooms.
                  </p>
                )}
              </div>

              {/* VIP 20 Custom 5-Digit Numeric User ID */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                    <Hash className="h-4 w-4 text-cyan-300" />
                    <span>Custom 5-Digit Numeric User ID</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-cyan-300">
                    Current: {userProfile.publicId || userProfile.uid}
                  </span>
                </div>

                {summary.vip20.customUserIdUnlocked ? (
                  <form onSubmit={handleApplyCustomUserId} className="mt-3 space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={customIdInput}
                        onChange={(e) => setCustomIdInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
                        placeholder="e.g. 00000, 10101, 77777"
                        className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-black/30 px-3 font-mono text-sm font-bold tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 outline-none focus:border-cyan-400"
                      />
                      <button
                        type="submit"
                        disabled={
                          customIdSaving ||
                          !/^\d{5}$/.test(customIdInput) ||
                          customIdCheck.available === false
                        }
                        className="min-h-[44px] shrink-0 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 text-xs font-extrabold text-white shadow transition hover:brightness-105 disabled:opacity-45"
                      >
                        {customIdSaving ? 'Saving...' : 'Apply ID'}
                      </button>
                    </div>
                    {customIdInput.length > 0 && (
                      <div
                        className={`text-[11px] font-bold ${
                          customIdCheck.checking
                            ? 'text-slate-300'
                            : customIdCheck.available
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {customIdCheck.checking ? 'Checking availability...' : customIdCheck.reason}
                      </div>
                    )}
                    <p className="text-[10px] text-slate-400">
                      Exact 5 digits including leading zeros. Your Firebase UID, coins, VIP, inventory &amp; history stay 100% intact.
                    </p>
                  </form>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    Reach active VIP 20 to choose any available 5-digit numeric ID (including leading zeros like 00000 or 10101).
                  </p>
                )}
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
};
