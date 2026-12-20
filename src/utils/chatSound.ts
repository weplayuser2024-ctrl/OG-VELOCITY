// Soft, premium incoming chat notification chime using Web Audio API.
// Deduplicated by message ID, never plays for outgoing messages or muted threads,
// and gracefully respects browser autoplay / silent policies.

const playedMessageIds = new Set<string>();
const MAX_TRACKED_IDS = 500;
let sharedAudioCtx: AudioContext | null = null;
let lastPlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isGlobalChatSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem('og_velocity_chat_sound');
    return val !== 'off';
  } catch {
    return true;
  }
}

export function setGlobalChatSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('og_velocity_chat_sound', enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
}

export function primeChatAudio(): void {
  getAudioContext();
}

export interface ChatSoundOptions {
  isOutgoing?: boolean;
  isMuted?: boolean;
}

export function playIncomingChatSound(
  messageId: string | number | undefined | null,
  opts: ChatSoundOptions = {},
): void {
  if (opts.isOutgoing || opts.isMuted) return;
  if (!isGlobalChatSoundEnabled()) return;

  const key = messageId != null ? String(messageId) : '';
  if (key) {
    if (playedMessageIds.has(key)) return;
    playedMessageIds.add(key);
    if (playedMessageIds.size > MAX_TRACKED_IDS) {
      const oldest = playedMessageIds.values().next().value;
      if (oldest) playedMessageIds.delete(oldest);
    }
  }

  // Soft throttle so rapid burst messages don't stack loudly
  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < 350) return;
  lastPlayedAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  try {
    const t = ctx.currentTime;

    // Gentle two-note crystal bell chime (G5 -> C6)
    const playTone = (freq: number, start: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(783.99, t, 0.14, 0.055);
    playTone(1046.5, t + 0.075, 0.18, 0.045);
  } catch {
    // Silently ignore if audio output is restricted on device
  }
}
