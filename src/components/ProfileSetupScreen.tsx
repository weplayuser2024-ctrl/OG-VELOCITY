import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  LogOut,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { syncOwnFirestorePresenceAndProfile } from '../utils/firestoreSync';
import { soundFx } from '../utils/soundFx';

export interface ProfileSetupCompleteUser {
  uid: string;
  publicId?: string;
  name: string;
  handle: string;
  photoUrl?: string | null;
  gender?: 'Male' | 'Female' | 'Other';
  age?: number;
  profileCompleted?: boolean;
  [key: string]: unknown;
}

interface ProfileSetupScreenProps {
  authToken: string | null;
  email: string | null;
  publicId: string;
  handle: string;
  initialName: string;
  initialPhotoUrl?: string | null;
  initialGender?: 'Male' | 'Female' | 'Other';
  initialAge?: number;
  onComplete: (updatedUser: ProfileSetupCompleteUser) => void;
  onSwitchAccount: () => void;
}

interface PresetAvatarOption {
  id: string;
  label: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  accent2: string;
  glyph: string;
}

const PRESET_AVATARS: PresetAvatarOption[] = [
  {
    id: 'royal-crown',
    label: 'Royal Crown',
    bgFrom: '#3B0764',
    bgTo: '#0F172A',
    accent: '#F59E0B',
    accent2: '#FDE68A',
    glyph: 'crown',
  },
  {
    id: 'cyber-pulse',
    label: 'Cyber Pulse',
    bgFrom: '#083344',
    bgTo: '#1E1B4B',
    accent: '#22D3EE',
    accent2: '#A855F7',
    glyph: 'bolt',
  },
  {
    id: 'velvet-star',
    label: 'Velvet Star',
    bgFrom: '#4C0519',
    bgTo: '#1E132B',
    accent: '#FB7185',
    accent2: '#F472B6',
    glyph: 'star',
  },
  {
    id: 'emerald-ace',
    label: 'Emerald Ace',
    bgFrom: '#022C22',
    bgTo: '#0F172A',
    accent: '#34D399',
    accent2: '#38BDF8',
    glyph: 'diamond',
  },
  {
    id: 'solar-phoenix',
    label: 'Solar Flame',
    bgFrom: '#431407',
    bgTo: '#1E1B4B',
    accent: '#FB923C',
    accent2: '#FACC15',
    glyph: 'flame',
  },
  {
    id: 'lunar-knight',
    label: 'Lunar Crest',
    bgFrom: '#1E1B4B',
    bgTo: '#090D1F',
    accent: '#818CF8',
    accent2: '#38BDF8',
    glyph: 'moon',
  },
];

function renderPresetAvatarToDataUrl(preset: PresetAvatarOption): string {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = ctx.createRadialGradient(96, 80, 18, 128, 128, 160);
  bg.addColorStop(0, preset.bgFrom);
  bg.addColorStop(1, preset.bgTo);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle geometric halo rings
  ctx.strokeStyle = `${preset.accent}55`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `${preset.accent2}33`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(128, 128, 82, 0, Math.PI * 2);
  ctx.stroke();

  // Center emblem
  const grad = ctx.createLinearGradient(70, 64, 186, 196);
  grad.addColorStop(0, preset.accent2);
  grad.addColorStop(1, preset.accent);
  ctx.fillStyle = grad;
  ctx.shadowColor = preset.accent;
  ctx.shadowBlur = 18;

  ctx.beginPath();
  if (preset.glyph === 'crown') {
    ctx.moveTo(64, 168);
    ctx.lineTo(54, 100);
    ctx.lineTo(96, 128);
    ctx.lineTo(128, 74);
    ctx.lineTo(160, 128);
    ctx.lineTo(202, 100);
    ctx.lineTo(192, 168);
    ctx.closePath();
  } else if (preset.glyph === 'bolt') {
    ctx.moveTo(142, 56);
    ctx.lineTo(78, 138);
    ctx.lineTo(124, 138);
    ctx.lineTo(112, 200);
    ctx.lineTo(178, 114);
    ctx.lineTo(132, 114);
    ctx.closePath();
  } else if (preset.glyph === 'star') {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 64 : 28;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else if (preset.glyph === 'diamond') {
    ctx.moveTo(128, 60);
    ctx.lineTo(188, 114);
    ctx.lineTo(128, 196);
    ctx.lineTo(68, 114);
    ctx.closePath();
  } else if (preset.glyph === 'flame') {
    ctx.moveTo(128, 56);
    ctx.bezierCurveTo(174, 100, 184, 152, 128, 196);
    ctx.bezierCurveTo(72, 152, 82, 100, 128, 56);
    ctx.closePath();
  } else {
    ctx.arc(134, 128, 58, 0.35 * Math.PI, 1.65 * Math.PI, false);
    ctx.arc(154, 128, 46, 1.55 * Math.PI, 0.45 * Math.PI, true);
    ctx.closePath();
  }
  ctx.fill();
  ctx.shadowBlur = 0;

  return canvas.toDataURL('image/webp', 0.9);
}

async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file. Please select a PNG, JPG, or WebP image.'));
      img.onload = () => {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable on this device.'));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        const webp = canvas.toDataURL('image/webp', 0.86);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const ProfileSetupScreen: React.FC<ProfileSetupScreenProps> = ({
  authToken,
  email,
  publicId,
  handle,
  initialName,
  initialPhotoUrl,
  initialGender = 'Male',
  initialAge,
  onComplete,
  onSwitchAccount,
}) => {
  const [name, setName] = useState(initialName.trim().slice(0, 40));
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>(initialGender);
  const [ageInput, setAgeInput] = useState<string>(
    initialAge && initialAge >= 13 && initialAge <= 120 ? String(initialAge) : ''
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(initialPhotoUrl || null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uploadDataUrlToMedia = async (dataUrl: string): Promise<string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const resp = await fetch('/api/media/upload', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ dataUrl }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok || !data.url) {
      throw new Error(data.error || 'Could not upload profile photo.');
    }
    return data.url;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setErrorMsg(null);
    setUploadingPhoto(true);
    try {
      const compressedDataUrl = await compressAvatarFile(file);
      const uploadedUrl = await uploadDataUrlToMedia(compressedDataUrl);
      setPhotoUrl(uploadedUrl);
      setSelectedPresetId(null);
      soundFx.playMove();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSelectPreset = async (preset: PresetAvatarOption) => {
    setErrorMsg(null);
    setSelectedPresetId(preset.id);
    setUploadingPhoto(true);
    try {
      const dataUrl = renderPresetAvatarToDataUrl(preset);
      if (!dataUrl) throw new Error('Unable to generate avatar.');
      const uploadedUrl = await uploadDataUrlToMedia(dataUrl);
      setPhotoUrl(uploadedUrl);
      soundFx.playMove();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not apply selected avatar.');
      setSelectedPresetId(null);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('Please enter a Name or Nickname (at least 2 characters).');
      return;
    }
    if (trimmedName.length > 40) {
      setErrorMsg('Name or Nickname must be 40 characters or fewer.');
      return;
    }
    const parsedAge = Number.parseInt(ageInput, 10);
    if (!Number.isFinite(parsedAge) || parsedAge < 13) {
      setErrorMsg('You must be at least 13 years old to create an OG VELOCITY profile.');
      return;
    }
    if (parsedAge > 120) {
      setErrorMsg('Please enter a valid age between 13 and 120.');
      return;
    }

    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const resp = await fetch('/api/profile/complete-setup', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: trimmedName,
          gender,
          age: parsedAge,
          photoUrl: photoUrl ?? null,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: ProfileSetupCompleteUser;
      };
      if (!resp.ok || !data.ok || !data.user) {
        throw new Error(data.error || 'Could not save your profile setup. Please try again.');
      }

      // Sync completed profile directly to Firebase Firestore under the user's unique UID
      void syncOwnFirestorePresenceAndProfile({
        publicId: data.user.publicId || publicId,
        name: data.user.name || trimmedName,
        handle: data.user.handle || handle,
        photoUrl: data.user.photoUrl ?? photoUrl ?? null,
        gender,
        age: parsedAge,
        profileCompleted: true,
        vipLevel: Number((data.user as { vipLevel?: number }).vipLevel ?? 0),
        charmLevel: Number((data.user as { charmLevel?: number }).charmLevel ?? 0),
        online: true,
        email,
      });

      soundFx.playVictory();
      onComplete(data.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-x-clip bg-gradient-to-b from-[#1E132B] via-[#130F1B] to-[#0B0912] px-3 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-slate-100 sm:px-4">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-purple-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-lg rounded-3xl border border-purple-400/30 bg-[#161024]/92 p-4 shadow-2xl shadow-purple-500/20 backdrop-blur-xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-cyan-300 uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Welcome to OG VELOCITY</span>
            </div>
            <h1 className="font-display mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Complete Your Profile
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              Set up your display photo, nickname, gender, and age before entering the lobby.
            </p>
          </div>
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={submitting}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Sign out and choose another Google account"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Switch</span>
          </button>
        </div>

        {/* Authenticated Email Indicator */}
        {email && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-3.5 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-cyan-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="truncate font-semibold">{email}</span>
            </div>
            <span className="shrink-0 font-mono text-[10px] font-bold text-slate-300">
              ID {publicId}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Profile Picture (DP) Upload or Selection */}
          <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="relative shrink-0">
                <div className="aspect-square h-24 w-24 overflow-hidden rounded-full border-2 border-cyan-400/70 bg-gradient-to-br from-purple-700/60 via-indigo-900/80 to-slate-900 shadow-lg shadow-cyan-500/20">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Profile DP preview"
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoUrl(null)}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">
                      <UserIcon className="h-10 w-10" />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto || submitting}
                  aria-label="Upload custom profile picture"
                  className="absolute -right-1 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full border border-cyan-300/60 bg-gradient-to-br from-cyan-500 to-purple-600 text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="text-xs font-extrabold text-white">Profile Picture (DP)</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                  Upload any custom photo from your device or pick an OG VELOCITY crest below — you don&apos;t have to keep your Google photo.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingPhoto || submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/20 px-3 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/30 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload Custom DP'}</span>
                  </button>
                  {initialPhotoUrl && photoUrl !== initialPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl(initialPhotoUrl);
                        setSelectedPresetId(null);
                      }}
                      disabled={uploadingPhoto || submitting}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
                    >
                      Use Google Photo
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Preset Avatar Picker */}
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-2 text-[11px] font-bold text-slate-300">
                Or choose an OG VELOCITY Avatar
              </div>
              <div className="grid grid-cols-6 gap-2">
                {PRESET_AVATARS.map((preset) => {
                  const active = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void handleSelectPreset(preset)}
                      disabled={uploadingPhoto || submitting}
                      title={preset.label}
                      className={`group relative flex aspect-square items-center justify-center rounded-full border-2 transition ${
                        active
                          ? 'scale-105 border-cyan-300 ring-2 ring-cyan-400/40'
                          : 'border-white/15 hover:border-purple-300/60'
                      }`}
                      style={{
                        background: `radial-gradient(circle at 35% 30%, ${preset.bgFrom}, ${preset.bgTo})`,
                      }}
                    >
                      <span
                        className="h-4 w-4 rounded-full shadow-md"
                        style={{
                          background: `linear-gradient(135deg, ${preset.accent2}, ${preset.accent})`,
                        }}
                      />
                      {active && (
                        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-400 text-slate-950">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Name / Nickname */}
          <div>
            <label
              htmlFor="ogv-setup-name"
              className="mb-1.5 block text-xs font-extrabold tracking-wide text-slate-200"
            >
              Name / Nickname <span className="text-rose-400">*</span>
            </label>
            <input
              id="ogv-setup-name"
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your display name"
              className="w-full rounded-xl border border-purple-400/30 bg-black/40 px-4 py-3 text-sm font-semibold text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>Visible in Voice Rooms, Games &amp; Rankings</span>
              <span className="font-mono">{name.trim().length}/40</span>
            </div>
          </div>

          {/* Gender + Age Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <span className="mb-1.5 block text-xs font-extrabold tracking-wide text-slate-200">
                Gender <span className="text-rose-400">*</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['Male', 'Female', 'Other'] as const).map((option) => {
                  const isSelected = gender === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setGender(option)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                        isSelected
                          ? 'border-cyan-400 bg-gradient-to-br from-cyan-500/25 to-purple-500/30 text-white shadow-md shadow-cyan-500/15'
                          : 'border-white/15 bg-black/35 text-slate-300 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="ogv-setup-age"
                className="mb-1.5 block text-xs font-extrabold tracking-wide text-slate-200"
              >
                Age (13+) <span className="text-rose-400">*</span>
              </label>
              <input
                id="ogv-setup-age"
                type="number"
                inputMode="numeric"
                required
                min={13}
                max={120}
                value={ageInput}
                onChange={(e) => setAgeInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                placeholder="e.g. 21"
                className="min-h-[44px] w-full rounded-xl border border-purple-400/30 bg-black/40 px-4 py-2.5 text-sm font-bold text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploadingPhoto}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 via-purple-500 to-fuchsia-500 px-5 py-3 text-sm font-black tracking-wide text-white shadow-xl shadow-purple-500/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{submitting ? 'Saving Your Profile...' : 'Continue to OG VELOCITY'}</span>
          </button>
        </form>

        <div className="mt-5 flex items-center justify-center gap-2 border-t border-white/10 pt-3.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          <span>Saved securely under your unique UID · You can edit anytime in Profile</span>
        </div>
      </div>
    </div>
  );
};
