class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public muted = false;
  private lastGiftKey = '';
  private lastGiftPlayedAt = 0;

  private getContext(): AudioContext | null {
    if (!this.enabled || this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(
    freq: number,
    duration = 0.14,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playMove(): void {
    this.playTone(320, 0.08, 'triangle', 0.07);
    this.playTone(480, 0.07, 'sine', 0.04, 0.03);
  }

  /**
   * Synchronized, deduplicated gift animation sound effect.
   * Respects mute/enabled state, avoids duplicate triggers for the same event beat,
   * and maps each gift type/rarity + combo count to a crisp musical effect.
   */
  public playGiftEffect(
    gift: {
      id?: string;
      rarity?: 'Standard' | 'Signature' | 'Mythic' | string;
      particleStyle?: string;
      category?: string;
    },
    comboCount = 1,
    dedupeKey?: string
  ): void {
    if (!this.enabled || this.muted) return;

    const nowMs = Date.now();
    const key = dedupeKey || `${gift.id || 'gift'}:${comboCount}`;
    if (key === this.lastGiftKey && nowMs - this.lastGiftPlayedAt < 180) {
      return;
    }
    this.lastGiftKey = key;
    this.lastGiftPlayedAt = nowMs;

    // Gentle combo pitch escalation capped at +10 semitones
    const semitoneBoost = Math.min(10, Math.max(0, comboCount - 1));
    const pitchFactor = Math.pow(2, semitoneBoost / 12);
    const style = (gift.particleStyle || '').toLowerCase();
    const isRing = gift.category === 'ring' || String(gift.id || '').includes('ring');

    // Rapid combo beats (>1) use crisp pop + sparkle harmonic so consecutive taps never clash
    if (comboCount > 1) {
      this.playTone(523.25 * pitchFactor, 0.11, 'sine', 0.08, 0);
      this.playTone(783.99 * pitchFactor, 0.14, 'triangle', 0.065, 0.035);
      if (comboCount % 5 === 0) {
        this.playTone(1046.5 * Math.min(1.5, pitchFactor), 0.24, 'triangle', 0.075, 0.07);
      }
      return;
    }

    if (isRing || style === 'crown') {
      // Crystalline royal chime arpeggio
      const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
      notes.forEach((n, idx) => this.playTone(n, 0.28, 'sine', 0.072, idx * 0.055));
      return;
    }

    if (style === 'vehicle' || style === 'meteor' || style === 'phoenix' || gift.rarity === 'Mythic') {
      // Grand energetic ascending fanfare
      const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
      notes.forEach((n, idx) => this.playTone(n, 0.3, 'triangle', 0.075, idx * 0.055));
      return;
    }

    if (style === 'heart' || style === 'rose') {
      // Warm sparkling pop-harp chime
      this.playTone(523.25, 0.15, 'sine', 0.08, 0);
      this.playTone(659.25, 0.18, 'sine', 0.07, 0.05);
      this.playTone(1046.5, 0.22, 'triangle', 0.055, 0.1);
      return;
    }

    if (style === 'lantern' || style === 'lotus' || gift.rarity === 'Signature') {
      const notes = [493.88, 659.25, 783.99, 987.77];
      notes.forEach((n, idx) => this.playTone(n, 0.24, 'sine', 0.07, idx * 0.055));
      return;
    }

    // Crisp default gift chime
    this.playTone(523.25, 0.15, 'sine', 0.075, 0);
    this.playTone(783.99, 0.2, 'triangle', 0.065, 0.055);
  }

  public playGiftFanfare(rarity: 'Standard' | 'Signature' | 'Mythic'): void {
    this.playGiftEffect({ rarity }, 1);
  }

  public playBeat(accent = false): void {
    this.playTone(accent ? 660 : 440, 0.09, 'sine', accent ? 0.08 : 0.04);
  }

  public playClick(): void {
    this.playTone(520, 0.055, 'triangle', 0.055);
  }

  public playGift(): void {
    this.playGiftEffect({ rarity: 'Standard', particleStyle: 'heart' }, 1);
  }

  /**
   * Treasure chest opening sparkle arpeggio.
   */
  public playChestOpen(): void {
    if (!this.enabled || this.muted) return;
    const notes = [440, 554.37, 659.25, 880, 1174.66];
    notes.forEach((freq, i) => this.playTone(freq, 0.26, 'sine', 0.072, i * 0.055));
  }

  public playVictory(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => this.playTone(freq, 0.42, 'triangle', 0.07, i * 0.08));
  }
}

export const soundFx = new SoundEngine();
