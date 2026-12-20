import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Gift,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Ticket,
  Trophy,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { VirtualGift } from '../types';
import { apiFetch } from '../utils/apiClient';
import { uploadImageAsset } from '../utils/mediaUpload';
import { ogRealtime } from '../utils/realtimeClient';
import { formatCompactNumber } from '../utils/numberFormat';
import { ImageCropperModal } from './ImageCropperModal';
import {
  FamilyDonationView,
  FamilyGachaView,
  FamilyStealView,
} from './family/FamilyActionViews';
import { FamilyChatScreen } from './family/FamilyChatScreen';
import { FamilySignBadge } from './family/FamilySignBadge';
import { FamilySignPage } from './family/FamilySignPage';
import {
  CHEST_ART_BY_TIER,
  DAILY_CHEST_LOCKED,
  DAILY_CHEST_OPENED,
  DEFAULT_FAMILY_EMBLEM,
  OG_COIN_SRC,
  OPEN_CHEST_SRC,
  formatNewsTime,
  getRoleMeta,
  type FamilyMemberRow,
  type FamilyMembership,
  type FamilyNewsItem,
  type FamilyNewsStats,
  type FamilyPublicConfig,
  type FamilySummary,
  type FamilyTaskState,
} from './family/familyTypes';

type MainTab = 'profile' | 'tasks' | 'members' | 'news' | 'manage';
type SubView = null | 'gacha' | 'donation' | 'steal' | 'chat' | 'sign';

interface FamilyApplicationRow {
  id: number;
  applicantUid: string;
  message: string;
  displayName?: string;
  photoUrl?: string | null;
  publicId?: string;
  createdAt: string;
}

interface FamilySystemProps {
  coins: number;
  currentUserUid?: string;
  authToken?: string | null;
  gifts?: VirtualGift[];
  initialTab?: MainTab;
  fullScreen?: boolean;
  onBack?: () => void;
  onInspectUser?: (uid: string) => void;
  onRefreshAccount?: () => void;
}

export const FamilySystem: React.FC<FamilySystemProps> = ({
  coins,
  currentUserUid,
  authToken = null,
  gifts = [],
  initialTab = 'profile',
  fullScreen = false,
  onBack,
  onInspectUser,
  onRefreshAccount,
}) => {
  const [tab, setTab] = useState<MainTab>(initialTab);
  const [subView, setSubView] = useState<SubView>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [myFamily, setMyFamily] = useState<FamilySummary | null>(null);
  const [myMembership, setMyMembership] = useState<FamilyMembership | null>(null);
  const [members, setMembers] = useState<FamilyMemberRow[]>([]);
  const [tasks, setTasks] = useState<FamilyTaskState | null>(null);
  const [claimedChests, setClaimedChests] = useState<string[]>([]);
  const [config, setConfig] = useState<FamilyPublicConfig | null>(null);
  const [freeSpinsRemaining, setFreeSpinsRemaining] = useState(0);
  const [pendingAppsCount, setPendingAppsCount] = useState(0);

  // Unjoined Discovery / Creation
  const [publicFamilies, setPublicFamilies] = useState<FamilySummary[]>([]);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createSign, setCreateSign] = useState('');
  const [createIntro, setCreateIntro] = useState('');

  // Chest Modal
  const [showChestModal, setShowChestModal] = useState(false);
  const [chestModalTab, setChestModalTab] = useState<'weekly' | 'level'>('weekly');

  // Inline Quick Edit Modal
  const [editField, setEditField] = useState<null | 'name' | 'announcement' | 'logoUrl' | 'intro' | 'customTitle' | 'sign'>(null);
  const [editValue, setEditValue] = useState('');

  // Members filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberMetric, setMemberMetric] = useState<'gold' | 'activity'>('gold');
  const [memberPeriod, setMemberPeriod] = useState<'weekly' | 'total'>('weekly');

  // News
  const [newsScope, setNewsScope] = useState<'world' | 'family'>('family');
  const [newsItems, setNewsItems] = useState<FamilyNewsItem[]>([]);
  const [newsStats, setNewsStats] = useState<FamilyNewsStats | null>(null);

  // Manage
  const [applications, setApplications] = useState<FamilyApplicationRow[]>([]);
  const [manageSubTab, setManageSubTab] = useState<'basic' | 'application'>('basic');
  const [showMemberMgmtModal, setShowMemberMgmtModal] = useState(false);
  const [showStealPermModal, setShowStealPermModal] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<null | {
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  }>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Family DP gallery upload & cropper
  const dpInputRef = useRef<HTMLInputElement | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploadingDp, setUploadingDp] = useState(false);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3200);
  }, []);

  const loadMyFamily = useCallback(async () => {
    try {
      const resp = await apiFetch('/api/family/me');
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        family?: FamilySummary | null;
        membership?: FamilyMembership | null;
        members?: FamilyMemberRow[];
        tasks?: FamilyTaskState | null;
        claimedChests?: string[];
        config?: FamilyPublicConfig;
        freeSpinsRemaining?: number;
        pendingApplicationsCount?: number;
      };
      if (resp.ok && data.ok) {
        setMyFamily(data.family || null);
        setMyMembership(data.membership || null);
        setMembers(Array.isArray(data.members) ? data.members : []);
        setTasks(data.tasks || null);
        setClaimedChests(Array.isArray(data.claimedChests) ? data.claimedChests : []);
        if (data.config) setConfig(data.config);
        setFreeSpinsRemaining(Number(data.freeSpinsRemaining || 0));
        setPendingAppsCount(Number(data.pendingApplicationsCount || 0));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPublic = useCallback(async (q?: string) => {
    const resp = await apiFetch(`/api/family/list${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; families?: FamilySummary[] };
    if (resp.ok && data.ok) setPublicFamilies(data.families || []);
  }, []);

  const loadNews = useCallback(async (scope: 'world' | 'family') => {
    const resp = await apiFetch(`/api/family/news?scope=${scope}`);
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      items?: FamilyNewsItem[];
      stats?: FamilyNewsStats | null;
    };
    if (resp.ok && data.ok) {
      setNewsItems(data.items || []);
      setNewsStats(data.stats || null);
    }
  }, []);

  const loadApplications = useCallback(async () => {
    const resp = await apiFetch('/api/family/applications');
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      applications?: FamilyApplicationRow[];
    };
    if (resp.ok && data.ok) setApplications(data.applications || []);
  }, []);

  useEffect(() => {
    void loadMyFamily();
  }, [loadMyFamily]);

  useEffect(() => {
    if (!myFamily) void loadPublic(discoverSearch);
  }, [myFamily, discoverSearch, loadPublic]);

  useEffect(() => {
    if (tab === 'news' && myFamily) void loadNews(newsScope);
    if (tab === 'manage' && myFamily) void loadApplications();
  }, [tab, newsScope, myFamily, loadNews, loadApplications]);

  // Real-time family synchronization across Chat, Members, Profile, Manage & Sign
  useEffect(() => {
    const unsub = ogRealtime.subscribe((evt) => {
      if (evt.type === 'family:updated') {
        void loadMyFamily();
        if (tab === 'manage') void loadApplications();
        if (tab === 'news') void loadNews(newsScope);
      }
    });
    return () => unsub();
  }, [loadMyFamily, loadApplications, loadNews, tab, newsScope]);

  const canManage =
    myMembership?.role === 'leader' ||
    myMembership?.role === 'deputy_leader' ||
    myMembership?.role === 'elder';
  const isLeader = myMembership?.role === 'leader';
  const isDeputy = myMembership?.role === 'deputy_leader';
  const canOpenMemberMgmt = isLeader || isDeputy || myMembership?.role === 'elder';

  const rankedMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const filtered = q
      ? members.filter(
          (m) =>
            (m.displayName || '').toLowerCase().includes(q) ||
            (m.publicId || '').toLowerCase().includes(q)
        )
      : members;
    const score = (m: FamilyMemberRow) => {
      if (memberMetric === 'gold') {
        return memberPeriod === 'weekly' ? Number(m.weeklyGoldDonated || 0) : Number(m.lifetimeGoldDonated || 0);
      }
      return memberPeriod === 'weekly' ? Number(m.weeklyActivityDonated || 0) : Number(m.lifetimeActivityDonated || 0);
    };
    return [...filtered].sort((a, b) => score(b) - score(a));
  }, [members, memberSearch, memberMetric, memberPeriod]);

  const handleCreate = async () => {
    if (!createName.trim()) {
      flash('Enter a Family name.');
      return;
    }
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/create', {
        method: 'POST',
        body: JSON.stringify({
          name: createName.trim(),
          sign: createSign.trim() || 'OGFAM',
          intro: createIntro.trim() || undefined,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Could not create Family.');
        return;
      }
      setShowCreate(false);
      setCreateName('');
      setCreateSign('');
      setCreateIntro('');
      flash('Family founded successfully!');
      await loadMyFamily();
      onRefreshAccount?.();
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (familyId: string) => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/join', {
        method: 'POST',
        body: JSON.stringify({ familyId }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        joined?: boolean;
        applied?: boolean;
        familyName?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Unable to join.');
        return;
      }
      flash(data.applied ? `Application sent to ${data.familyName}!` : `Joined ${data.familyName}!`);
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyId = async () => {
    if (!myFamily) return;
    try {
      await navigator.clipboard.writeText(myFamily.familyCode);
      flash('Family ID copied!');
    } catch {
      flash(`Family ID: ${myFamily.familyCode}`);
    }
  };

  const handleLevelUp = async () => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/level-up', { method: 'POST' });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; newLevel?: number; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Activeness requirement not met yet.');
        return;
      }
      flash(`Family upgraded to Lv.${data.newLevel}!`);
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleClaimWeeklyChest = async (tier: string) => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/chests/claim', {
        method: 'POST',
        body: JSON.stringify({ chestTier: tier }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Chest is locked.');
        return;
      }
      flash('Weekly Chest opened!');
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleClaimLevelChest = async (level: number) => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/level-chest/claim', {
        method: 'POST',
        body: JSON.stringify({ level }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Level Chest not available.');
        return;
      }
      flash(`Lv.${level} Chest claimed!`);
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleClaimTask = async (taskId: string) => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/tasks/claim', {
        method: 'POST',
        body: JSON.stringify({ taskId }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; gachaCards?: number; expReward?: number; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Task not complete yet.');
        return;
      }
      flash(`+${data.gachaCards} Card(s), +${data.expReward} EXP claimed!`);
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleClaimDailyMilestone = async (exp: number) => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/tasks/milestone/claim', {
        method: 'POST',
        body: JSON.stringify({ milestoneExp: exp }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Reach the required EXP first.');
        return;
      }
      flash(`${exp} EXP Chest opened!`);
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSetting = async (patch: Record<string, unknown>, okMsg = 'Saved.') => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/manage', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        flash(data.error || 'Could not save setting.');
        return;
      }
      setEditField(null);
      flash(okMsg);
      await loadMyFamily();
    } finally {
      setBusy(false);
    }
  };

  const handleReviewApp = async (appId: number, action: 'accept' | 'reject') => {
    const resp = await apiFetch(`/api/family/applications/${appId}/review`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (resp.ok) {
      flash(action === 'accept' ? 'Member accepted!' : 'Application rejected.');
      await loadApplications();
      await loadMyFamily();
    }
  };

  const handleChangeRole = async (uid: string, role: string) => {
    const resp = await apiFetch(`/api/family/members/${encodeURIComponent(uid)}/role`, {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !d.ok) {
      flash(d.error || 'Permission denied.');
      return;
    }
    flash('Member role updated.');
    await loadMyFamily();
  };

  const handleKick = async (uid: string) => {
    const resp = await apiFetch(`/api/family/members/${encodeURIComponent(uid)}/kick`, {
      method: 'POST',
    });
    const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !d.ok) {
      flash(d.error || 'Cannot remove member.');
      return;
    }
    flash('Member removed.');
    await loadMyFamily();
  };

  const handleLeaveFamily = async () => {
    setBusy(true);
    try {
      const resp = await apiFetch('/api/family/leave', { method: 'POST' });
      const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        flash(d.error || 'Could not leave family.');
        setConfirmLeave(false);
        return;
      }
      setConfirmLeave(false);
      setSubView(null);
      setTab('profile');
      flash('You left the Family.');
      await loadMyFamily();
      await loadPublic();
    } finally {
      setBusy(false);
    }
  };

  const handleCropDpConfirm = async (croppedFile: File) => {
    setCropFile(null);
    setUploadingDp(true);
    try {
      const uploadedUrl = await uploadImageAsset(croppedFile, { authToken: authToken || undefined });
      await handleSaveSetting({ logoUrl: uploadedUrl }, 'Family DP updated!');
    } catch {
      flash('Could not upload Family DP.');
    } finally {
      setUploadingDp(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center bg-[#0D111D] p-10 text-center text-xs text-[#9CA3AF]">
        Loading Family System...
      </div>
    );
  }

  /* ==================== SUB-VIEWS (Gacha / Donation / Steal / Chat) ==================== */
  if (myFamily && myMembership && config && subView) {
    return (
      <div className="space-y-2.5">
        {notice && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-center text-xs font-semibold text-amber-200">
            {notice}
          </div>
        )}
        {subView === 'gacha' && (
          <FamilyGachaView
            onBack={() => setSubView(null)}
            onRefresh={loadMyFamily}
            onRefreshAccount={onRefreshAccount}
            flash={flash}
            coins={coins}
            membership={myMembership}
            config={config}
            freeSpinsRemaining={freeSpinsRemaining}
          />
        )}
        {subView === 'donation' && (
          <FamilyDonationView
            onBack={() => setSubView(null)}
            onRefresh={loadMyFamily}
            onRefreshAccount={onRefreshAccount}
            flash={flash}
            coins={coins}
            family={myFamily}
            config={config}
          />
        )}
        {subView === 'steal' && (
          <FamilyStealView
            onBack={() => setSubView(null)}
            onRefresh={loadMyFamily}
            onRefreshAccount={onRefreshAccount}
            flash={flash}
            family={myFamily}
            membership={myMembership}
            config={config}
          />
        )}
        {subView === 'chat' && (
          <FamilyChatScreen
            currentUserUid={currentUserUid}
            authToken={authToken}
            gifts={gifts}
            onBack={() => setSubView(null)}
            onOpenFamilyHome={() => {
              setSubView(null);
              setTab('profile');
            }}
            onOpenFamilySettings={() => {
              setSubView(null);
              setTab('manage');
            }}
            onInspectUser={onInspectUser}
            onRefreshAccount={onRefreshAccount}
          />
        )}
        {subView === 'sign' && (
          <FamilySignPage
            family={myFamily}
            config={config}
            isLeader={isLeader}
            onBack={() => setSubView(null)}
            onConfirmSign={async (newSign) => {
              const resp = await apiFetch('/api/family/manage', {
                method: 'PATCH',
                body: JSON.stringify({ sign: newSign }),
              });
              const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
              if (!resp.ok || !d.ok) {
                flash(d.error || 'Could not update Family Sign.');
                return false;
              }
              flash(`Family Sign updated to ${newSign}!`);
              onRefreshAccount?.();
              await loadMyFamily();
              return true;
            }}
          />
        )}
      </div>
    );
  }

  /* ==================== UNJOINED STATE (Create 80K / Join / Search) ==================== */
  if (!myFamily) {
    const createCost = config?.creationCost ?? 80_000;
    return (
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0D111D] p-3.5 text-white">
        {notice && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-center text-xs font-semibold text-amber-200">
            {notice}
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-[#171B29] p-4 text-center">
          <img
            src={DEFAULT_FAMILY_EMBLEM}
            alt="OG Family"
            className="mx-auto h-16 w-16 rounded-full border border-amber-400/30 object-cover"
          />
          <h2 className="mt-2.5 font-display text-base font-bold text-white">OG Family</h2>
          <p className="mt-1 text-xs text-slate-400">
            Create your own clan for {createCost.toLocaleString()} OG Coins or join an active Family (max {config?.maxMembers ?? 50} members).
          </p>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            <span>Create Family ({formatCompactNumber(createCost)} Coins)</span>
          </button>

          {showCreate && (
            <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-[#0D111D] p-3 text-left">
              <input
                type="text"
                placeholder="Family Name (2–32 chars)"
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#171B29] px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                maxLength={8}
                placeholder="Family Sign (e.g. OGFAM)"
                value={createSign}
                onChange={(e) => setCreateSign(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-white/10 bg-[#171B29] px-3 py-2 font-mono text-xs text-white"
              />
              <input
                type="text"
                maxLength={180}
                placeholder="Introduction (optional)"
                value={createIntro}
                onChange={(e) => setCreateIntro(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#171B29] px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={busy || coins < createCost}
                onClick={() => void handleCreate()}
                className="min-h-[42px] w-full rounded-xl bg-violet-600 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-45"
              >
                {busy ? 'Creating...' : coins < createCost ? `Need ${createCost.toLocaleString()} Coins` : 'Confirm & Create'}
              </button>
            </div>
          )}
        </div>

        {/* Public Family Search & Join */}
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={discoverSearch}
            onChange={(e) => setDiscoverSearch(e.target.value)}
            placeholder="Search Family name or ID..."
            className="min-w-0 flex-1 bg-transparent text-xs text-white focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          {publicFamilies.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#171B29] py-8 text-center text-xs text-slate-400">
              No families found yet. Be the first to create one!
            </div>
          ) : (
            publicFamilies.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#171B29] p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <img
                    src={f.logoUrl || DEFAULT_FAMILY_EMBLEM}
                    alt={f.name}
                    className="h-10 w-10 aspect-square shrink-0 rounded-full border border-white/15 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {f.name} <span className="text-violet-300">· Lv.{f.level}</span>
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-slate-400">
                      ID {f.familyCode} · {f.memberCount || 1}/{f.maxMembers || 50} · {formatCompactNumber(f.totalActivity)} Act
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleJoin(f.id)}
                  className="min-h-[36px] shrink-0 rounded-xl bg-violet-600 px-3.5 text-xs font-bold text-white hover:bg-violet-500"
                >
                  {f.approvalRequired || f.freeToJoin === false ? 'Apply' : 'Join'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  /* ==================== JOINED FAMILY (5 Compact Tabs) ==================== */
  const nextAct = myFamily.nextLevelActivity || 50_000;
  const actPct = Math.min(100, Math.round((Number(myFamily.totalActivity || 0) / Math.max(1, nextAct)) * 100));
  const activityToday = Number(tasks?.activityToday || 0);
  const dailyPct = Math.min(100, Math.round((activityToday / 100) * 100));

  return (
    <div
      className={
        fullScreen
          ? 'min-h-[100dvh] bg-[#0D111D] text-white'
          : 'space-y-3 rounded-2xl border border-[#292D40] bg-[#0D111D] p-3 text-white'
      }
    >
      {/* Full-Screen Top Bar matching reference images #2 & #3 */}
      {fullScreen && (
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#292D40] bg-[#0D111D] px-2.5 pt-[max(0.55rem,env(safe-area-inset-top))] pb-2">
          <button
            type="button"
            onClick={() => (onBack ? onBack() : undefined)}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white hover:bg-white/5"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-black tracking-wide text-white">
            <span className="text-[#8B5CF6]">OG</span> VELOCITY
          </span>
          <button
            type="button"
            onClick={() => setSubView('chat')}
            aria-label="Open Family Chat"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white hover:bg-white/5"
          >
            <MessageCircle className="h-5 w-5" />
          </button>
        </header>
      )}

      <div className={fullScreen ? 'mx-auto max-w-xl space-y-3 px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]' : 'space-y-3'}>
      {notice && (
        <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-2 text-center text-xs font-semibold text-violet-100">
          {notice}
        </div>
      )}

      {/* Hidden Gallery Input for Family DP Upload */}
      <input
        ref={dpInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0] || null;
          e.target.value = '';
          if (f) setCropFile(f);
        }}
      />

      {/* 5 Compact Navigation Tabs: Profile | Tasks | Members | News | Manage */}
      <div className="grid grid-cols-5 gap-1 border-b border-[#292D40] pb-1">
        {(
          [
            { id: 'profile', label: 'Profile' },
            { id: 'tasks', label: 'Tasks' },
            { id: 'members', label: 'Members' },
            { id: 'news', label: 'News' },
            { id: 'manage', label: 'Manage' },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative min-h-[34px] truncate px-1 text-[12px] font-bold transition ${
                active ? 'text-white' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {t.label}
              {active && (
                <span className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-[#8B5CF6]" />
              )}
            </button>
          );
        })}
      </div>

      {/* ===================== 1. FAMILY PROFILE ===================== */}
      {tab === 'profile' && (
        <div className="space-y-2.5">
          {/* Header Card */}
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#171B29] p-3">
            <div className="relative shrink-0">
              <img
                src={myFamily.logoUrl || DEFAULT_FAMILY_EMBLEM}
                alt={myFamily.name}
                className="h-16 w-16 aspect-square rounded-full border border-violet-400/40 object-cover"
              />
              {canManage && (
                <button
                  type="button"
                  disabled={uploadingDp}
                  onClick={() => dpInputRef.current?.click()}
                  aria-label="Upload Family DP"
                  className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-[#292D40] bg-[#0D111D] text-[#F5C451]"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate font-display text-base font-bold text-white">{myFamily.name}</h2>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditField('name');
                      setEditValue(myFamily.name);
                    }}
                    className="text-slate-400 hover:text-amber-300"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
                <span>ID : {myFamily.familyCode}</span>
                <button type="button" onClick={() => void handleCopyId()} className="text-slate-300 hover:text-amber-300">
                  <Copy className="h-3 w-3" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                <span className="truncate text-amber-300 font-semibold">
                  Leader: {myFamily.leaderName || 'Leader'}
                </span>
                <span className="text-violet-300 font-bold">Lv.{myFamily.level}</span>
                <span className="inline-flex items-center gap-1 font-mono text-slate-300">
                  <Users className="h-3 w-3" />
                  {myFamily.memberCount || members.length}/{myFamily.maxMembers || 50}
                </span>
              </div>
            </div>
          </div>

          {/* Family Activeness + Level Up */}
          <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#171B29] px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-200">Family Activeness</span>
                <span className="font-mono tabular-nums text-amber-300">
                  {Number(myFamily.totalActivity || 0).toLocaleString()} / {nextAct.toLocaleString()}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#0D111D]">
                <div className="h-full bg-violet-500 transition-all" style={{ width: `${actPct}%` }} />
              </div>
            </div>
            <button
              type="button"
              disabled={busy || !myFamily.canLevelUp}
              onClick={() => void handleLevelUp()}
              className="min-h-[34px] shrink-0 rounded-xl bg-violet-600 px-3 text-[11px] font-bold text-white hover:bg-violet-500 disabled:bg-white/10 disabled:text-slate-400"
            >
              Level Up
            </button>
          </div>

          {/* Weekly Activeness + 4 Horizontal Chests */}
          <div className="rounded-2xl border border-white/10 bg-[#171B29] p-3">
            <div className="flex items-center gap-3">
              <div className="shrink-0 text-center pr-2 border-r border-white/10">
                <div className="text-[10px] leading-tight text-slate-400">Weekly<br />Activeness</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-amber-300">
                  {formatCompactNumber(myFamily.weeklyActivity || 0)}
                </div>
              </div>
              <div className="grid flex-1 grid-cols-4 gap-1.5">
                {(config?.chests || []).slice(0, 4).map((ch) => {
                  const opened = claimedChests.includes(ch.tier);
                  const claimable = !opened && Number(myFamily.weeklyActivity || 0) >= ch.activityRequired;
                  const stateLabel = opened ? 'Opened' : claimable ? 'Claim' : 'Locked';
                  return (
                    <button
                      key={ch.tier}
                      type="button"
                      disabled={busy || !claimable}
                      onClick={() => void handleClaimWeeklyChest(ch.tier)}
                      className={`flex flex-col items-center rounded-xl border p-1.5 text-center transition ${
                        claimable
                          ? 'border-amber-400/55 bg-amber-500/10 hover:bg-amber-500/20'
                          : 'border-white/5 bg-[#0D111D]'
                      }`}
                    >
                      <img
                        src={CHEST_ART_BY_TIER[ch.tier] || OPEN_CHEST_SRC}
                        alt={ch.colorName}
                        className={`h-9 w-9 rounded-lg object-cover ${opened ? 'opacity-45 grayscale' : ''}`}
                      />
                      <span className="mt-1 font-mono text-[10px] font-bold text-white">{ch.label}</span>
                      <span
                        className={`text-[9px] font-semibold ${
                          opened ? 'text-slate-500' : claimable ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        {stateLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Barrier & Family Fund Row */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2.5">
              <Shield className="h-4 w-4 shrink-0 text-emerald-400" />
              <div className="min-w-0 text-xs">
                <span className="text-slate-400">Barrier: </span>
                <span className="font-mono font-bold tabular-nums text-white">{myFamily.barrierCount ?? 0}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubView('donation')}
              className="flex items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2.5 text-left hover:border-amber-400/35"
            >
              <div className="flex items-center gap-1.5 min-w-0 text-xs">
                <img src={OG_COIN_SRC} alt="" className="h-4 w-4 shrink-0 object-contain" />
                <span className="truncate font-mono font-bold tabular-nums text-amber-300">
                  {formatCompactNumber(myFamily.treasuryFunds || 0)}
                </span>
              </div>
              <Plus className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            </button>
          </div>

          {/* Open Chest Banner Row */}
          <button
            type="button"
            onClick={() => setShowChestModal(true)}
            className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#171B29] px-3.5 py-2.5 hover:border-violet-400/40"
          >
            <div className="flex items-center gap-3">
              <img src={OPEN_CHEST_SRC} alt="Open Chest" className="h-10 w-10 object-contain" />
              <div className="text-left">
                <div className="text-xs font-bold text-white">Open Chest</div>
                <div className="text-[10.5px] text-slate-400">Weekly Chest · Level Up Chest</div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          {/* Editable Announcement */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2">
            <div className="min-w-0 flex-1 text-[11px] text-slate-300 truncate">
              <span className="font-semibold text-amber-300">Notice: </span>
              {myFamily.announcement || 'Welcome to our Family!'}
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditField('announcement');
                  setEditValue(myFamily.announcement || '');
                }}
                className="text-slate-400 hover:text-amber-300"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* 4 Bottom Action Buttons: Gacha | Donation | Steal | Chat */}
          <div className="grid grid-cols-4 gap-2 pt-0.5">
            {(
              [
                { id: 'gacha', label: 'Gacha', icon: Ticket, tone: 'text-violet-300' },
                { id: 'donation', label: 'Donation', icon: Coins, tone: 'text-amber-300' },
                { id: 'steal', label: 'Steal', icon: Swords, tone: 'text-violet-300' },
                { id: 'chat', label: 'Chat', icon: MessageCircle, tone: 'text-amber-300' },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setSubView(btn.id)}
                  className="flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#171B29] text-white transition hover:border-violet-400/45 hover:bg-[#1e2336]"
                >
                  <Icon className={`h-5 w-5 ${btn.tone}`} />
                  <span className="text-[11px] font-bold">{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== 2. FAMILY TASKS ===================== */}
      {tab === 'tasks' && (
        <div className="space-y-3">
          {/* Top 2 Summary Cards */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171B29] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-violet-300" />
                <div>
                  <div className="text-[10px] text-slate-400">Gacha Card</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-white">
                    {myMembership?.gachaCards ?? 0}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubView('gacha')}
                className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-600 text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#171B29] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <img src={OG_COIN_SRC} alt="" className="h-5 w-5 object-contain" />
                <div>
                  <div className="text-[10px] text-slate-400">Family Fund</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-amber-300">
                    {formatCompactNumber(myFamily.treasuryFunds || 0)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubView('donation')}
                className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500 text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Activity Today + 3 Daily Activity Chests */}
          <div className="rounded-2xl border border-white/10 bg-[#171B29] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Activity Today: {activityToday}</span>
              <span className="text-[10.5px] text-slate-400">Reset 00:00 IST</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#0D111D]">
              <div className="h-full bg-amber-500 transition-all" style={{ width: `${dailyPct}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(config?.dailyMilestones || [
                { exp: 20, rewardExp: 5, gachaCards: 1 },
                { exp: 60, rewardExp: 10, gachaCards: 2 },
                { exp: 100, rewardExp: 20, gachaCards: 3 },
              ]).map((m) => {
                const opened = tasks?.claimedMilestones?.includes(m.exp) ?? false;
                const ready = !opened && activityToday >= m.exp;
                return (
                  <button
                    key={m.exp}
                    type="button"
                    disabled={busy || !ready}
                    onClick={() => void handleClaimDailyMilestone(m.exp)}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                      ready ? 'border-amber-400/50 bg-amber-500/10' : 'border-white/5 bg-[#0D111D]'
                    }`}
                  >
                    <img
                      src={opened ? (DAILY_CHEST_OPENED[m.exp] || OPEN_CHEST_SRC) : (DAILY_CHEST_LOCKED[m.exp] || OPEN_CHEST_SRC)}
                      alt={`${m.exp} EXP Chest`}
                      className="h-10 w-10 object-contain"
                    />
                    <span className="mt-1 font-mono text-[10.5px] font-bold text-amber-300">{m.exp} EXP</span>
                    <span className="text-[9.5px] text-slate-400">
                      {opened ? 'Opened' : ready ? 'Claim' : `+${m.rewardExp} EXP`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 Daily Tasks */}
          <div className="space-y-2">
            {(config?.tasks || []).map((t) => {
              const prog = Number(tasks?.taskCounts?.[t.id] || 0);
              const claimed = tasks?.claimedTasks?.includes(t.id) ?? false;
              const complete = prog >= t.target;
              const handleGo = () => {
                if (t.id === 'got_luck' || t.id === 'gacha_expert') setSubView('gacha');
                else if (t.id === 'send_gifts' || t.id === 'love_family') setSubView('chat');
                else if (t.id === 'family_hope') setSubView('donation');
              };

              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#171B29] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white">
                      {t.title}{' '}
                      <span className="font-mono text-[10.5px] font-normal text-slate-400">
                        ({Math.min(prog, t.target)}/{t.target})
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">{t.requirement}</div>
                    <div className="mt-1 flex items-center gap-3 text-[10px] font-semibold">
                      <span className="text-violet-300">×{t.gachaCards} Card</span>
                      <span className="text-amber-300">+{t.expReward} EXP</span>
                    </div>
                  </div>
                  {claimed ? (
                    <span className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-white/5 px-3 text-[11px] font-bold text-slate-400">
                      <Check className="h-3.5 w-3.5" />
                      Claimed
                    </span>
                  ) : complete ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleClaimTask(t.id)}
                      className="min-h-[34px] shrink-0 rounded-xl bg-amber-500 px-3.5 text-[11px] font-extrabold text-slate-950"
                    >
                      Claim
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGo}
                      className="min-h-[34px] shrink-0 rounded-xl bg-violet-600 px-4 text-[11px] font-bold text-white hover:bg-violet-500"
                    >
                      Go
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== 3. FAMILY MEMBERS ===================== */}
      {tab === 'members' && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#292D40] bg-[#171B29] px-3 py-2">
              <Search className="h-3.5 w-3.5 text-[#9CA3AF]" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search members..."
                className="min-w-0 flex-1 bg-transparent text-xs text-white focus:outline-none"
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-bold text-[#9CA3AF]">
              {members.length}/{myFamily.maxMembers || 50}
            </span>
            {canOpenMemberMgmt && (
              <button
                type="button"
                onClick={() => setShowMemberMgmtModal(true)}
                aria-label="Member Management"
                title="Member Management"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#292D40] bg-[#171B29] text-[#8B5CF6] hover:border-[#8B5CF6]"
              >
                <UserCog className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#171B29] p-1">
              <button
                type="button"
                onClick={() => setMemberMetric('gold')}
                className={`rounded-lg py-1.5 text-[10.5px] font-bold ${
                  memberMetric === 'gold' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                Gold Donation
              </button>
              <button
                type="button"
                onClick={() => setMemberMetric('activity')}
                className={`rounded-lg py-1.5 text-[10.5px] font-bold ${
                  memberMetric === 'activity' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                Activity
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#171B29] p-1">
              <button
                type="button"
                onClick={() => setMemberPeriod('weekly')}
                className={`rounded-lg py-1.5 text-[10.5px] font-bold ${
                  memberPeriod === 'weekly' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setMemberPeriod('total')}
                className={`rounded-lg py-1.5 text-[10.5px] font-bold ${
                  memberPeriod === 'total' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Total
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {rankedMembers.map((m, idx) => {
              const roleMeta = getRoleMeta(m.role);
              const weeklyVal =
                memberMetric === 'gold' ? Number(m.weeklyGoldDonated || 0) : Number(m.weeklyActivityDonated || 0);
              const totalVal =
                memberMetric === 'gold' ? Number(m.lifetimeGoldDonated || 0) : Number(m.lifetimeActivityDonated || 0);

              return (
                <button
                  key={m.userUid}
                  type="button"
                  onClick={() => onInspectUser?.(m.publicId || m.userUid)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-[#171B29] px-3 py-2 text-left hover:border-violet-400/35"
                >
                  <div className="flex w-6 shrink-0 items-center justify-center font-mono text-xs font-extrabold">
                    {idx === 0 ? (
                      <Crown className="h-4 w-4 text-amber-400" />
                    ) : idx === 1 ? (
                      <Crown className="h-4 w-4 text-slate-300" />
                    ) : idx === 2 ? (
                      <Crown className="h-4 w-4 text-orange-400" />
                    ) : (
                      <span className="text-slate-400">{idx + 1}</span>
                    )}
                  </div>
                  <div className="h-9 w-9 aspect-square shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#0D111D]">
                    {m.photoUrl ? (
                      <img src={m.photoUrl} alt="" className="h-full w-full object-cover object-center" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-bold">
                        {(m.displayName || 'P').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">{m.displayName || m.publicId || 'Player'}</div>
                    <span className={`inline-block rounded px-1.5 py-0.5 text-[9.5px] font-bold ${roleMeta.badgeClass}`}>
                      {roleMeta.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-right font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[9px] text-slate-500">W</div>
                      <div className="font-semibold text-slate-200">{formatCompactNumber(weeklyVal)}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-500">T</div>
                      <div className="font-bold text-amber-300">{formatCompactNumber(totalVal)}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== 4. FAMILY NEWS ===================== */}
      {tab === 'news' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#171B29] p-1">
            <button
              type="button"
              onClick={() => setNewsScope('world')}
              className={`rounded-lg py-2 text-xs font-bold ${
                newsScope === 'world' ? 'bg-violet-600 text-white' : 'text-slate-400'
              }`}
            >
              World News
            </button>
            <button
              type="button"
              onClick={() => setNewsScope('family')}
              className={`rounded-lg py-2 text-xs font-bold ${
                newsScope === 'family' ? 'bg-violet-600 text-white' : 'text-slate-400'
              }`}
            >
              Family News
            </button>
          </div>

          {newsStats && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-[#171B29] p-2.5 text-center">
                <div className="text-[10.5px] font-bold text-amber-300">Weekly</div>
                <div className="mt-1.5 grid grid-cols-2 gap-1 text-[10px]">
                  <div>
                    <div className="font-mono font-bold text-white">{formatCompactNumber(newsStats.weekly.activity)}</div>
                    <div className="text-slate-400">Activity</div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-amber-300">
                      {newsScope === 'family'
                        ? formatCompactNumber(newsStats.weekly.donation || 0)
                        : formatCompactNumber(newsStats.weekly.families || 0)}
                    </div>
                    <div className="text-slate-400">{newsScope === 'family' ? 'Donation' : 'Families'}</div>
                  </div>
                  {newsScope === 'family' && (
                    <>
                      <div>
                        <div className="font-mono font-bold text-emerald-300">{newsStats.weekly.joined ?? 0}</div>
                        <div className="text-slate-400">Joined</div>
                      </div>
                      <div>
                        <div className="font-mono font-bold text-rose-300">{newsStats.weekly.exited ?? 0}</div>
                        <div className="text-slate-400">Exited</div>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#171B29] p-2.5 text-center">
                <div className="text-[10.5px] font-bold text-violet-300">Total</div>
                <div className="mt-1.5 grid grid-cols-2 gap-1 text-[10px]">
                  <div>
                    <div className="font-mono font-bold text-white">{formatCompactNumber(newsStats.total.activity)}</div>
                    <div className="text-slate-400">Activity</div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-amber-300">
                      {newsScope === 'family'
                        ? formatCompactNumber(newsStats.total.donation || 0)
                        : formatCompactNumber(newsStats.total.members || 0)}
                    </div>
                    <div className="text-slate-400">{newsScope === 'family' ? 'Donation' : 'Members'}</div>
                  </div>
                  {newsScope === 'family' && (
                    <>
                      <div>
                        <div className="font-mono font-bold text-emerald-300">{newsStats.total.joined ?? 0}</div>
                        <div className="text-slate-400">Joined</div>
                      </div>
                      <div>
                        <div className="font-mono font-bold text-rose-300">{newsStats.total.exited ?? 0}</div>
                        <div className="text-slate-400">Exited</div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {newsItems.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#171B29] py-8 text-center text-xs text-slate-400">
                No {newsScope} news records yet.
              </div>
            ) : (
              newsItems.map((n) => (
                <div key={n.id} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#171B29] p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D111D] text-amber-300">
                    {n.eventType.includes('chest') ? (
                      <Gift className="h-4 w-4" />
                    ) : n.eventType.includes('level') || n.eventType.includes('ranking') ? (
                      <Trophy className="h-4 w-4" />
                    ) : n.eventType.includes('challenge') || n.eventType.includes('barrier') ? (
                      <Swords className="h-4 w-4 text-violet-300" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white">{n.title}</div>
                    <p className="mt-0.5 text-[11px] text-slate-300">{n.body}</p>
                    <div className="mt-1 font-mono text-[10px] text-slate-500">{formatNewsTime(n.createdAt)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================== 5. FAMILY MANAGE (Basic Info | Application) ===================== */}
      {tab === 'manage' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 border-b border-[#292D40]">
            <button
              type="button"
              onClick={() => setManageSubTab('basic')}
              className={`relative py-2.5 text-xs font-bold ${
                manageSubTab === 'basic' ? 'text-white' : 'text-[#9CA3AF]'
              }`}
            >
              Basic Info
              {manageSubTab === 'basic' && (
                <span className="absolute right-8 bottom-0 left-8 h-0.5 rounded-full bg-[#8B5CF6]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setManageSubTab('application');
                void loadApplications();
              }}
              className={`relative py-2.5 text-xs font-bold ${
                manageSubTab === 'application' ? 'text-white' : 'text-[#9CA3AF]'
              }`}
            >
              Application{pendingAppsCount > 0 ? ` (${pendingAppsCount})` : ''}
              {manageSubTab === 'application' && (
                <span className="absolute right-8 bottom-0 left-8 h-0.5 rounded-full bg-[#8B5CF6]" />
              )}
            </button>
          </div>

          {manageSubTab === 'basic' ? (
            <div className="space-y-2.5">
              <div className="divide-y divide-[#292D40] rounded-2xl border border-[#292D40] bg-[#171B29]">
                <button
                  type="button"
                  disabled={!canManage || uploadingDp}
                  onClick={() => dpInputRef.current?.click()}
                  className="flex w-full items-center justify-between px-3.5 py-3.5 text-left text-xs disabled:opacity-60"
                >
                  <span className="flex items-center gap-2 font-bold text-white">
                    <span className="h-3.5 w-0.5 rounded-full bg-[#8B5CF6]" />
                    Family Icon/Decor
                  </span>
                  <span className="flex items-center gap-2.5">
                    <img
                      src={myFamily.logoUrl || DEFAULT_FAMILY_EMBLEM}
                      alt=""
                      className="h-10 w-10 rounded-full border border-[#8B5CF6]/50 object-cover"
                    />
                    <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isLeader}
                  onClick={() => {
                    setEditField('name');
                    setEditValue(myFamily.name);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-3.5 text-left text-xs disabled:opacity-70"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="h-3.5 w-0.5 rounded-full bg-[#8B5CF6]" />
                      <span className="font-bold text-white">Title</span>
                      <span className="text-[10.5px] text-[#9CA3AF]">
                        (changing costs {Number(config?.titleChangeCostCoins ?? 1000).toLocaleString()} Gold)
                      </span>
                    </div>
                    <div className="mt-1 truncate pl-2.5 text-xs text-[#E5E7EB]">{myFamily.name}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                </button>

                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    setEditField('intro');
                    setEditValue(myFamily.intro || '');
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-3.5 text-left text-xs disabled:opacity-70"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <span className="h-3.5 w-0.5 rounded-full bg-[#8B5CF6]" />
                      Introduction
                    </div>
                    <div className="mt-1 line-clamp-4 whitespace-pre-line pl-2.5 text-[11.5px] leading-relaxed text-[#9CA3AF]">
                      {myFamily.intro || 'Tap to add family introduction and rules.'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('sign')}
                  className="flex w-full items-center justify-between px-3.5 py-3.5 text-left text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="h-3.5 w-0.5 rounded-full bg-[#8B5CF6]" />
                      <span className="font-bold text-white">Family Sign</span>
                      <span className="text-[10.5px] text-[#9CA3AF]">
                        (Changing costs {Number(config?.signChangeCostCoins ?? 2000).toLocaleString()} Gold)
                      </span>
                    </div>
                    <div className="pl-2.5">
                      <FamilySignBadge
                        text={myFamily.sign || 'OGFAM'}
                        tier={Number(myFamily.signTier || 0)}
                        size="sm"
                      />
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                </button>

                <div className="space-y-2.5 px-3.5 py-3.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <span className="h-3.5 w-0.5 rounded-full bg-[#8B5CF6]" />
                    Application Settings
                  </div>
                  <div className="flex items-center justify-between pl-2.5">
                    <span className="text-[#E5E7EB]">Accept applications</span>
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() =>
                        void handleSaveSetting(
                          { acceptApplications: myFamily.acceptApplications === false },
                          myFamily.acceptApplications === false
                            ? 'Applications enabled.'
                            : 'Applications disabled.'
                        )
                      }
                      aria-label="Toggle accept applications"
                      className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition ${
                        myFamily.acceptApplications !== false ? 'bg-[#8B5CF6]' : 'bg-white/15'
                      }`}
                    >
                      <div
                        className={`h-5 w-5 rounded-full bg-white transition-transform ${
                          myFamily.acceptApplications !== false ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between pl-2.5">
                    <span className="text-[#9CA3AF]">Join Mode</span>
                    <select
                      disabled={!canManage || busy}
                      value={myFamily.approvalRequired ? 'approval' : 'free'}
                      onChange={(e) =>
                        void handleSaveSetting({
                          freeToJoin: e.target.value === 'free',
                          approvalRequired: e.target.value === 'approval',
                        })
                      }
                      className="rounded-lg border border-[#292D40] bg-[#0D111D] px-2.5 py-1.5 text-[11px] text-white"
                    >
                      <option value="free">Free to Join</option>
                      <option value="approval">Approval Required</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between pl-2.5">
                    <span className="text-[#9CA3AF]">Required Charm</span>
                    <select
                      disabled={!canManage || busy}
                      value={String(myFamily.requiredCharm || 0)}
                      onChange={(e) => void handleSaveSetting({ requiredCharm: Number(e.target.value) })}
                      className="rounded-lg border border-[#292D40] bg-[#0D111D] px-2.5 py-1.5 text-[11px] text-white"
                    >
                      <option value="0">Any Level</option>
                      <option value="1000">1,000+</option>
                      <option value="10000">10,000+</option>
                      <option value="50000">50,000+</option>
                      <option value="100000">100,000+</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isLeader}
                  onClick={() => setShowStealPermModal(true)}
                  className="flex w-full items-center justify-between px-3.5 py-3.5 text-left text-xs disabled:opacity-70"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <span className="h-3.5 w-0.5 rounded-full bg-[#8B5CF6]" />
                      Access to steal
                    </div>
                    <div className="mt-1 pl-2.5 text-[11px] text-[#9CA3AF]">
                      {myFamily.allowStealAccess === false
                        ? 'All family members are prohibited from using stealing'
                        : `Allowed: ${(myFamily.stealAllowedRoles || ['leader', 'deputy_leader', 'elder', 'member'])
                            .map((r) => getRoleMeta(r).label)
                            .join(', ')}`}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                </button>
              </div>

              <div className="rounded-2xl border border-rose-500/20 bg-[#171B29] p-3.5 text-xs">
                {isLeader ? (
                  <p className="text-[11px] text-[#9CA3AF]">
                    Transfer leadership to another member before leaving this Family.
                  </p>
                ) : confirmLeave ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-rose-200">Leave {myFamily.name}?</span>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleLeaveFamily()}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmLeave(false)}
                        className="rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="w-full rounded-xl border border-rose-500/35 bg-rose-500/10 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
                  >
                    Leave Family
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {!canManage ? (
                <div className="rounded-2xl border border-[#292D40] bg-[#171B29] p-6 text-center text-xs text-[#9CA3AF]">
                  Only Leader, Deputy, and Admin can review applications.
                </div>
              ) : applications.length === 0 ? (
                <div className="rounded-2xl border border-[#292D40] bg-[#171B29] p-6 text-center text-xs text-[#9CA3AF]">
                  No pending joining requests.
                </div>
              ) : (
                applications.map((app) => (
                  <div
                    key={app.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#292D40] bg-[#171B29] p-3 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={app.photoUrl || DEFAULT_FAMILY_EMBLEM}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-full border border-[#292D40] object-cover"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-bold text-white">{app.displayName || 'Player'}</div>
                        <div className="font-mono text-[10px] text-[#9CA3AF]">ID: {app.publicId || app.applicantUid}</div>
                        <div className="text-[10px] text-[#9CA3AF]">{formatNewsTime(app.createdAt)}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleReviewApp(app.id, 'accept')}
                        className="rounded-lg bg-[#8B5CF6] px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewApp(app.id, 'reject')}
                        className="rounded-lg border border-[#292D40] bg-[#0D111D] px-2.5 py-1.5 text-[11px] font-bold text-[#9CA3AF]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Member Management Modal */}
      {showMemberMgmtModal && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs">
          <div className="flex max-h-[82dvh] w-full max-w-md flex-col rounded-2xl border border-[#292D40] bg-[#171B29] text-white">
            <div className="flex items-center justify-between border-b border-[#292D40] px-4 py-3">
              <div className="flex items-center gap-2">
                <UserCog className="h-4 w-4 text-[#8B5CF6]" />
                <span className="font-display text-sm font-bold">Member Management</span>
              </div>
              <button type="button" onClick={() => setShowMemberMgmtModal(false)} className="text-[#9CA3AF]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {members.map((m) => {
                const roleMeta = getRoleMeta(m.role);
                const isSelf = m.userUid === currentUserUid;
                const canKickTarget =
                  !isSelf &&
                  (isLeader ||
                    (isDeputy && (m.role === 'elder' || m.role === 'member')) ||
                    (myMembership?.role === 'elder' && m.role === 'member'));
                const canChangeRole = !isSelf && (isLeader || (isDeputy && (m.role === 'elder' || m.role === 'member')));

                return (
                  <div key={m.userUid} className="space-y-2 rounded-xl border border-[#292D40] bg-[#0D111D] p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectUser?.(m.userUid)}
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <img
                          src={m.photoUrl || DEFAULT_FAMILY_EMBLEM}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-white">{m.displayName || m.publicId}</div>
                          <span className={`inline-block rounded px-1.5 py-0.5 text-[9.5px] font-bold ${roleMeta.badgeClass}`}>
                            {roleMeta.label}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectUser?.(m.userUid)}
                        className="shrink-0 rounded-lg border border-[#292D40] px-2.5 py-1 text-[10.5px] font-semibold text-[#9CA3AF]"
                      >
                        Profile
                      </button>
                    </div>
                    {(canChangeRole || canKickTarget) && (
                      <div className="flex flex-wrap gap-1.5 border-t border-[#292D40] pt-2">
                        {isLeader && m.role !== 'deputy_leader' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Appoint Deputy',
                                message: `Appoint ${m.displayName || 'this member'} as Family Deputy?`,
                                confirmLabel: 'Appoint',
                                onConfirm: () => handleChangeRole(m.userUid, 'deputy_leader'),
                              })
                            }
                            className="rounded-lg bg-[#8B5CF6]/20 px-2.5 py-1 text-[10.5px] font-bold text-violet-200"
                          >
                            Appoint Deputy
                          </button>
                        )}
                        {isLeader && m.role === 'deputy_leader' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Remove Deputy',
                                message: `Demote ${m.displayName || 'this member'} back to Member?`,
                                confirmLabel: 'Confirm',
                                onConfirm: () => handleChangeRole(m.userUid, 'member'),
                              })
                            }
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-slate-200"
                          >
                            Remove Deputy
                          </button>
                        )}
                        {canChangeRole && m.role !== 'elder' && m.role !== 'leader' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Appoint Admin',
                                message: `Appoint ${m.displayName || 'this member'} as Family Admin?`,
                                confirmLabel: 'Appoint',
                                onConfirm: () => handleChangeRole(m.userUid, 'elder'),
                              })
                            }
                            className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-bold text-emerald-300"
                          >
                            Appoint Admin
                          </button>
                        )}
                        {canChangeRole && m.role === 'elder' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Remove Admin',
                                message: `Remove Admin role from ${m.displayName || 'this member'}?`,
                                confirmLabel: 'Confirm',
                                onConfirm: () => handleChangeRole(m.userUid, 'member'),
                              })
                            }
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-slate-200"
                          >
                            Remove Admin
                          </button>
                        )}
                        {isLeader && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Transfer Leadership',
                                message: `Transfer Family Leader role to ${m.displayName || 'this member'}? You will become Deputy.`,
                                confirmLabel: 'Transfer',
                                danger: true,
                                onConfirm: () => handleChangeRole(m.userUid, 'leader'),
                              })
                            }
                            className="rounded-lg bg-[#F5C451]/20 px-2.5 py-1 text-[10.5px] font-bold text-[#F5C451]"
                          >
                            Transfer Leader
                          </button>
                        )}
                        {canKickTarget && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Remove Member',
                                message: `Remove ${m.displayName || 'this member'} from the Family and revoke chat access?`,
                                confirmLabel: 'Remove',
                                danger: true,
                                onConfirm: () => handleKick(m.userUid),
                              })
                            }
                            className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-[10.5px] font-bold text-rose-300"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Steal Role Permissions Modal */}
      {showStealPermModal && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-3 rounded-2xl border border-[#292D40] bg-[#171B29] p-4 text-xs text-white">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold">Access to Steal</span>
              <button type="button" onClick={() => setShowStealPermModal(false)} className="text-[#9CA3AF]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#0D111D] p-3">
              <span className="font-semibold">Enable Steal Feature</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSetting({ allowStealAccess: myFamily.allowStealAccess === false })}
                className={`h-6 w-11 rounded-full p-0.5 transition ${
                  myFamily.allowStealAccess !== false ? 'bg-[#8B5CF6]' : 'bg-white/15'
                }`}
              >
                <div
                  className={`h-5 w-5 rounded-full bg-white transition-transform ${
                    myFamily.allowStealAccess !== false ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#9CA3AF]">Allowed Roles</div>
              {(
                [
                  { id: 'leader', label: 'Family Leader' },
                  { id: 'deputy_leader', label: 'Deputy' },
                  { id: 'elder', label: 'Admin' },
                  { id: 'member', label: 'Normal Member' },
                ] as const
              ).map((r) => {
                const current = myFamily.stealAllowedRoles || ['leader', 'deputy_leader', 'elder', 'member'];
                const checked = current.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={busy || r.id === 'leader'}
                    onClick={() => {
                      const next = checked ? current.filter((x) => x !== r.id) : [...current, r.id];
                      void handleSaveSetting({ stealAllowedRoles: next });
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-[#292D40] bg-[#0D111D] px-3 py-2.5 disabled:opacity-60"
                  >
                    <span className="font-semibold text-white">{r.label}</span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md ${
                        checked ? 'bg-[#8B5CF6] text-white' : 'border border-[#292D40]'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs space-y-3 rounded-2xl border border-[#292D40] bg-[#171B29] p-4 text-white">
            <h3 className="font-display text-sm font-bold">{pendingConfirm.title}</h3>
            <p className="text-xs leading-relaxed text-[#9CA3AF]">{pendingConfirm.message}</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const fn = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  await fn();
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold text-white ${
                  pendingConfirm.danger ? 'bg-rose-600' : 'bg-[#8B5CF6]'
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== CHEST MODAL (Weekly | Level Up) ===================== */}
      {showChestModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#171B29] p-4 text-white">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-sm font-bold">Open Chest</span>
              <button type="button" onClick={() => setShowChestModal(false)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[#0D111D] p-1">
              <button
                type="button"
                onClick={() => setChestModalTab('weekly')}
                className={`rounded-lg py-1.5 text-xs font-bold ${chestModalTab === 'weekly' ? 'bg-violet-600 text-white' : 'text-slate-400'}`}
              >
                Weekly Chest
              </button>
              <button
                type="button"
                onClick={() => setChestModalTab('level')}
                className={`rounded-lg py-1.5 text-xs font-bold ${chestModalTab === 'level' ? 'bg-violet-600 text-white' : 'text-slate-400'}`}
              >
                Level Up Chest
              </button>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {chestModalTab === 'weekly'
                ? (config?.chests || []).map((c) => {
                    const opened = claimedChests.includes(c.tier);
                    const ready = !opened && Number(myFamily.weeklyActivity || 0) >= c.activityRequired;
                    return (
                      <div key={c.tier} className="flex items-center justify-between rounded-xl bg-[#0D111D] p-2.5 text-xs">
                        <div className="flex items-center gap-2.5">
                          <img src={CHEST_ART_BY_TIER[c.tier] || OPEN_CHEST_SRC} alt="" className="h-9 w-9 rounded-lg object-cover" />
                          <div>
                            <div className="font-bold">{c.colorName} ({c.label})</div>
                            <div className="text-[10px] text-slate-400">
                              +{c.gachaCards} Cards · +{c.barriers} Barrier · +{c.stealAttempts} Steal
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!ready || busy}
                          onClick={() => void handleClaimWeeklyChest(c.tier)}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[10.5px] font-bold text-slate-950 disabled:bg-white/10 disabled:text-slate-400"
                        >
                          {opened ? 'Opened' : ready ? 'Open' : <Lock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    );
                  })
                : (config?.levelRequirements || []).slice(1).map((lv) => {
                    const claimed = myFamily.claimedLevelRewards?.includes(lv.level) ?? false;
                    const ready = !claimed && myFamily.level >= lv.level;
                    return (
                      <div key={lv.level} className="flex items-center justify-between rounded-xl bg-[#0D111D] p-2.5 text-xs">
                        <div>
                          <div className="font-bold text-white">Lv.{lv.level} Chest</div>
                          <div className="text-[10px] text-slate-400">
                            +{lv.rewardGachaCards} Cards · +{lv.rewardBarriers} Barriers
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!ready || busy}
                          onClick={() => void handleClaimLevelChest(lv.level)}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[10.5px] font-bold text-slate-950 disabled:bg-white/10 disabled:text-slate-400"
                        >
                          {claimed ? 'Opened' : ready ? 'Open' : `Lv.${lv.level}`}
                        </button>
                      </div>
                    );
                  })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== INLINE EDIT MODAL ===================== */}
      {editField && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-3 rounded-2xl border border-white/15 bg-[#171B29] p-4 text-white">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold capitalize">Edit {editField}</span>
              <button type="button" onClick={() => setEditField(null)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            {editField === 'intro' || editField === 'announcement' ? (
              <textarea
                rows={5}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                placeholder={`Enter family ${editField}...`}
                className="w-full resize-none rounded-xl border border-[#292D40] bg-[#0D111D] px-3 py-2.5 text-xs text-white focus:border-[#8B5CF6] focus:outline-none"
              />
            ) : (
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                placeholder={`Enter new ${editField}...`}
                className="w-full rounded-xl border border-[#292D40] bg-[#0D111D] px-3 py-2.5 text-xs text-white focus:border-[#8B5CF6] focus:outline-none"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditField(null)}
                className="rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSetting({ [editField]: editValue })}
                className="rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-extrabold text-white"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageCropperModal
        open={Boolean(cropFile)}
        file={cropFile}
        mode="avatar"
        title="Crop Family DP"
        onCancel={() => setCropFile(null)}
        onConfirm={(cropped) => void handleCropDpConfirm(cropped)}
      />
      </div>
    </div>
  );
};
