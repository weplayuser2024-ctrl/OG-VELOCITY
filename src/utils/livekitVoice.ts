import {
  ConnectionQuality,
  ConnectionState,
  createLocalAudioTrack,
  Room,
  RoomEvent,
  Track,
  type LocalAudioTrack,
  type Participant,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import {
  reportVoiceQualityTelemetry,
  startAndroidVoiceService,
  stopAndroidVoiceService,
} from './androidVoiceBridge';

export interface LiveKitConnectOptions {
  roomId: string;
  url: string;
  token: string;
  canPublish: boolean;
  seated: boolean;
  muted: boolean;
  speakerMuted: boolean;
  speakerVolume: number;
  iceServers?: RTCIceServer[];
  turnAvailable?: boolean;
  refreshAfterMs?: number;
  expiresAt?: string;
  forceReconnect?: boolean;
  onAudioPlaybackBlocked?: (blocked: boolean) => void;
  onDiagnosticsChange?: () => void;
  onRequestFreshToken?: (roomId: string) => Promise<{
    url: string;
    token: string;
    canPublish: boolean;
    refreshAfterMs?: number;
    expiresAt?: string;
  } | null>;
}

export interface VoiceDiagnosticEvent {
  at: string;
  category: 'connection' | 'mic' | 'subscription' | 'playback' | 'quality';
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface LiveKitDiagnosticsSnapshot {
  connectionState: string;
  reconnectCount: number;
  isMicPublishing: boolean;
  canPublish: boolean;
  subscribedTrackCount: number;
  outboundPacketsSent: number;
  outboundBytesSent: number;
  inboundPacketsReceived: number;
  candidateType: string | null;
  iceState: string | null;
  packetLossPct: number;
  rttMs: number;
  jitterMs: number;
  networkProfile: 'standard-mobile' | 'low-bandwidth';
  relayFallbackActive: boolean;
  tokenExpiresAt: string | null;
  audioPlaybackBlocked: boolean;
  lastError: string | null;
  lastPlaybackError: string | null;
  events: VoiceDiagnosticEvent[];
}

const AUDIO_CAPTURE_DEFAULTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: { ideal: 48_000 },
} as const;

// Speech-first Opus presets tuned for Indian mobile 4G/5G/3G networks (Jio/Airtel/Vi):
// 28 kbps mono + RED + adaptive DTX cuts cellular/SFU bandwidth ~42% vs 48 kbps while improving packet-loss resilience.
const VOICE_AUDIO_PRESET_MOBILE = {
  maxBitrate: 28_000,
  priority: 'high' as RTCPriorityType,
};
const VOICE_AUDIO_PRESET_LOW_BW = {
  maxBitrate: 20_000,
  priority: 'high' as RTCPriorityType,
};

export class LiveKitVoiceController {
  private room: Room | null = null;
  private activeRoomId: string | null = null;
  private activeUrl: string | null = null;
  private activeCanPublish = false;
  private connectingPromise: Promise<boolean> | null = null;
  private isRunningInitialConnect = false;
  private refreshTokenPromise: Promise<boolean> | null = null;
  private lastTokenRefreshAttemptAt = 0;
  private publishOpChain: Promise<void> = Promise.resolve();
  // Keyed by trackSid, plus reverse lookup by participant identity so reconnecting peers never duplicate audio
  private remoteAudioEls = new Map<
    string,
    { el: HTMLAudioElement; identity: string; track: RemoteTrack }
  >();
  private identityToPublicId = new Map<string, string>();
  private speakerLevels = new Map<string, number>();
  private localMicLevel = 0;
  private speakerMuted = false;
  private speakerVolume = 1;
  private seated = false;
  private muted = false;
  private lastError: string | null = null;
  private lastPlaybackError: string | null = null;
  private isMicPublishing = false;
  private audioPlaybackBlocked = false;
  private reconnectCount = 0;
  private outboundPacketsSent = 0;
  private outboundBytesSent = 0;
  private inboundPacketsReceived = 0;
  private candidateType: string | null = null;
  private iceState: string | null = null;
  private packetLossPct = 0;
  private rttMs = 0;
  private jitterMs = 0;
  private statsTimer: number | null = null;
  private prevPacketsLost = 0;
  private prevPacketsReceived = 0;
  private prevPacketsSent = 0;
  private consecutiveSilentPublishIntervals = 0;
  private permissionWaiters: Array<(allowed: boolean) => void> = [];
  private diagnosticEvents: VoiceDiagnosticEvent[] = [];
  private onAudioPlaybackBlocked?: (blocked: boolean) => void;
  private onDiagnosticsChange?: () => void;
  private onRequestFreshToken?: LiveKitConnectOptions['onRequestFreshToken'];
  private lastIceServers?: RTCIceServer[];
  private lastTurnAvailable = false;
  private boundEndedTrack: MediaStreamTrack | null = null;
  private networkProfile: 'standard-mobile' | 'low-bandwidth' = 'standard-mobile';
  private relayFallbackActive = false;
  private tokenExpiresAt: string | null = null;
  private tokenRefreshTimer: number | null = null;
  private consecutiveGoodIntervals = 0;
  private statsTicksCount = 0;
  private micCaptureBlocked = false;
  private micBlockReason: 'not-found' | 'not-allowed' | 'unavailable' | null = null;
  private deviceChangeHandler: (() => void) | null = null;

  private logEvent(
    category: VoiceDiagnosticEvent['category'],
    level: VoiceDiagnosticEvent['level'],
    message: string
  ) {
    const entry: VoiceDiagnosticEvent = {
      at: new Date().toISOString(),
      category,
      level,
      message,
    };
    this.diagnosticEvents = [...this.diagnosticEvents.slice(-39), entry];
    const tag = `[LiveKit:${category}]`;
    if (level === 'error') {
      console.error(tag, message);
    } else if (level === 'warn') {
      console.warn(tag, message);
    } else {
      console.info(tag, message);
    }
    this.onDiagnosticsChange?.();
  }

  private indexParticipantMetadata(participant: Participant) {
    if (!participant.metadata) return;
    try {
      const parsed = JSON.parse(participant.metadata) as { publicId?: unknown; uid?: unknown };
      const pubId = typeof parsed.publicId === 'string' ? parsed.publicId.trim() : '';
      if (pubId) {
        this.identityToPublicId.set(participant.identity, pubId);
      }
    } catch {
      // ignore non-JSON metadata
    }
  }

  private setPlaybackBlocked(blocked: boolean, reason?: string) {
    const changed = this.audioPlaybackBlocked !== blocked;
    this.audioPlaybackBlocked = blocked;
    if (blocked && reason) {
      this.lastPlaybackError = reason;
    } else if (!blocked) {
      this.lastPlaybackError = null;
    }
    if (changed) {
      this.onAudioPlaybackBlocked?.(blocked);
      this.onDiagnosticsChange?.();
    }
  }

  public isActiveForRoom(roomId: string): boolean {
    return Boolean(
      this.room &&
        this.activeRoomId === roomId &&
        this.room.state !== ConnectionState.Disconnected
    );
  }

  public isConnected(): boolean {
    return Boolean(this.room && this.room.state === ConnectionState.Connected);
  }

  public isLocalMicLive(): boolean {
    if (!this.room || this.room.state !== ConnectionState.Connected || !this.seated || this.muted) {
      return false;
    }
    const pub = this.getLocalMicPublication();
    if (pub?.track && !pub.isMuted && !pub.track.isMuted) {
      return true;
    }
    return this.isMicPublishing && this.room.localParticipant.isMicrophoneEnabled;
  }

  public getCanPublish(): boolean {
    return this.activeCanPublish;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public isMicCaptureBlocked(): boolean {
    return this.micCaptureBlocked;
  }

  public clearMicCaptureBlock(): void {
    this.micCaptureBlocked = false;
    this.micBlockReason = null;
  }

  private classifyMicCaptureError(err: unknown): {
    reason: 'not-found' | 'not-allowed' | 'unavailable' | 'overconstrained' | 'other';
    block: boolean;
    friendly: string;
  } {
    const name =
      err && typeof err === 'object' && 'name' in err && typeof (err as { name?: unknown }).name === 'string'
        ? (err as { name: string }).name
        : '';
    const msg = err instanceof Error ? err.message : String(err || '');

    if (
      name === 'NotFoundError' ||
      name === 'DevicesNotFoundError' ||
      /requested device not found|no microphone|no audio input|device not found/i.test(msg)
    ) {
      return {
        reason: 'not-found',
        block: true,
        friendly: 'No microphone detected on this device. You can continue listening or tap mic after connecting one.',
      };
    }
    if (
      name === 'NotAllowedError' ||
      name === 'PermissionDeniedError' ||
      /permission denied|not allowed|denied permission/i.test(msg)
    ) {
      return {
        reason: 'not-allowed',
        block: true,
        friendly: 'Microphone permission denied. Allow mic access in browser settings and tap the mic button to retry.',
      };
    }
    if (
      name === 'NotReadableError' ||
      name === 'TrackStartError' ||
      name === 'AbortError' ||
      /could not start audio source|hardware error|device in use/i.test(msg)
    ) {
      return {
        reason: 'unavailable',
        block: true,
        friendly: 'Microphone is busy or unavailable in another app. Tap the mic button to retry.',
      };
    }
    if (
      name === 'OverconstrainedError' ||
      name === 'ConstraintNotSatisfiedError' ||
      /overconstrained|constraint/i.test(msg)
    ) {
      return {
        reason: 'overconstrained',
        block: false,
        friendly: 'Audio capture constraints were not supported by this microphone.',
      };
    }
    return {
      reason: 'other',
      block: false,
      friendly: msg || 'Unable to access microphone.',
    };
  }

  private bindDeviceChangeListener() {
    if (
      this.deviceChangeHandler ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.addEventListener !== 'function'
    ) {
      return;
    }
    this.deviceChangeHandler = () => {
      if (this.micCaptureBlocked && this.micBlockReason === 'not-found') {
        this.clearMicCaptureBlock();
        if (this.seated && !this.muted && this.isConnected()) {
          this.logEvent('mic', 'info', 'Audio device change detected; retrying microphone capture.');
          void this.updateSeatPublishState(true, false);
        }
      }
    };
    try {
      navigator.mediaDevices.addEventListener('devicechange', this.deviceChangeHandler);
    } catch {
      this.deviceChangeHandler = null;
    }
  }

  private unbindDeviceChangeListener() {
    if (
      this.deviceChangeHandler &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.removeEventListener === 'function'
    ) {
      try {
        navigator.mediaDevices.removeEventListener('devicechange', this.deviceChangeHandler);
      } catch {
        // ignore cleanup error
      }
    }
    this.deviceChangeHandler = null;
  }

  private async captureMicrophoneTrack(): Promise<LocalAudioTrack> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new DOMException(
        'Microphone capture requires a secure HTTPS browser context.',
        'NotAllowedError'
      );
    }

    if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        // Only short-circuit when enumerateDevices returned concrete media entries with zero audioinput devices
        if (devices.length > 0 && !devices.some((d) => d.kind === 'audioinput')) {
          throw new DOMException('Requested device not found', 'NotFoundError');
        }
      } catch (enumErr) {
        if (enumErr instanceof DOMException && enumErr.name === 'NotFoundError') {
          throw enumErr;
        }
        // Ignore enumerateDevices restrictions and fall through to getUserMedia
      }
    }

    try {
      return await createLocalAudioTrack({ ...AUDIO_CAPTURE_DEFAULTS });
    } catch (err) {
      const classified = this.classifyMicCaptureError(err);
      if (classified.reason === 'overconstrained') {
        this.logEvent(
          'mic',
          'warn',
          'Default audio capture constraints rejected by device; retrying with basic audio constraints.'
        );
        return await createLocalAudioTrack({});
      }
      throw err;
    }
  }

  public getConnectionState(): string {
    return this.room ? String(this.room.state) : 'disconnected';
  }

  public isAudioPlaybackBlocked(): boolean {
    return this.audioPlaybackBlocked;
  }

  public getDiagnostics(): LiveKitDiagnosticsSnapshot {
    return {
      connectionState: this.getConnectionState(),
      reconnectCount: this.reconnectCount,
      isMicPublishing: this.isLocalMicLive(),
      canPublish: this.activeCanPublish,
      subscribedTrackCount: this.remoteAudioEls.size,
      outboundPacketsSent: this.outboundPacketsSent,
      outboundBytesSent: this.outboundBytesSent,
      inboundPacketsReceived: this.inboundPacketsReceived,
      candidateType: this.candidateType,
      iceState: this.iceState,
      packetLossPct: this.packetLossPct,
      rttMs: this.rttMs,
      jitterMs: this.jitterMs,
      networkProfile: this.networkProfile,
      relayFallbackActive: this.relayFallbackActive,
      tokenExpiresAt: this.tokenExpiresAt,
      audioPlaybackBlocked: this.audioPlaybackBlocked,
      lastError: this.lastError,
      lastPlaybackError: this.lastPlaybackError,
      events: [...this.diagnosticEvents],
    };
  }

  private getLocalMicPublication() {
    if (!this.room) return undefined;
    return this.room.localParticipant.getTrackPublication(Track.Source.Microphone);
  }

  public async connect(opts: LiveKitConnectOptions): Promise<boolean> {
    this.speakerMuted = opts.speakerMuted;
    this.speakerVolume = Math.max(0, Math.min(1, opts.speakerVolume));
    this.seated = opts.seated;
    this.muted = opts.muted;
    if (opts.iceServers) this.lastIceServers = opts.iceServers;
    if (typeof opts.turnAvailable === 'boolean') this.lastTurnAvailable = opts.turnAvailable;
    if (opts.onAudioPlaybackBlocked) this.onAudioPlaybackBlocked = opts.onAudioPlaybackBlocked;
    if (opts.onDiagnosticsChange) this.onDiagnosticsChange = opts.onDiagnosticsChange;
    if (opts.onRequestFreshToken) this.onRequestFreshToken = opts.onRequestFreshToken;

    // If an initial room connection is currently in flight, wait for it so updateSeatPublishState runs on a Connected room.
    if (this.connectingPromise) {
      await this.connectingPromise.catch(() => false);
    }

    // Reuse existing room seamlessly across seat take, seat switch, and mute toggles!
    // Never disconnect during seat switches; live permission updates arrive via ParticipantPermissionsChanged.
    if (
      !opts.forceReconnect &&
      this.room &&
      this.activeRoomId === opts.roomId &&
      this.activeUrl === opts.url &&
      (this.room.state === ConnectionState.Connected ||
        this.room.state === ConnectionState.Connecting ||
        this.room.state === ConnectionState.Reconnecting)
    ) {
      if (opts.canPublish && !this.activeCanPublish) {
        this.activeCanPublish = Boolean(this.room.localParticipant?.permissions?.canPublish);
      }
      if (this.room.state === ConnectionState.Connected) {
        this.ensureSubscribedTracksAttached();
        const upgradedCreds =
          opts.canPublish && opts.token && opts.url
            ? {
                url: opts.url,
                token: opts.token,
                canPublish: true,
                refreshAfterMs: opts.refreshAfterMs,
                expiresAt: opts.expiresAt,
              }
            : undefined;
        await this.updateSeatPublishState(this.seated, this.muted, upgradedCreds);
      }
      return true;
    }

    const runConnect = async (): Promise<boolean> => {
      const targetSeated = this.seated;
      const targetMuted = this.muted;
      await this.disconnect();
      this.seated = targetSeated;
      this.muted = targetMuted;
      this.lastError = null;
      this.reconnectCount = 0;

      // Audio-only voice room configuration optimized for Indian mobile 4G/5G networks:
      // disable video simulcast flags, enable RED + DTX for low-bandwidth cellular resilience.
      const room = new Room({
        adaptiveStream: false,
        dynacast: false,
        stopLocalTrackOnUnpublish: true,
        audioCaptureDefaults: { ...AUDIO_CAPTURE_DEFAULTS },
        publishDefaults: {
          audioPreset: VOICE_AUDIO_PRESET_MOBILE,
          dtx: true,
          red: true,
          forceStereo: false,
          stopMicTrackOnMute: false,
        },
        reconnectPolicy: {
          nextRetryDelayInMs: (ctx) => {
            if (ctx.retryCount >= 14) return null;
            return Math.min(8_000, 350 * Math.pow(1.42, ctx.retryCount));
          },
        },
      });

      this.isRunningInitialConnect = true;
      this.bindRoomEvents(room);

      const hasCustomTurnOverride = Boolean(
        opts.iceServers?.some((srv) => {
          const urls = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
          return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
        })
      );

      const attemptConnect = async (forceRelay: boolean) => {
        const rtcConfig: RTCConfiguration | undefined =
          hasCustomTurnOverride && opts.iceServers
            ? {
                iceServers: opts.iceServers,
                iceTransportPolicy: forceRelay ? 'relay' : 'all',
              }
            : forceRelay
              ? { iceTransportPolicy: 'relay' }
              : undefined;
        await room.connect(opts.url, opts.token, {
          autoSubscribe: true,
          ...(rtcConfig ? { rtcConfig } : {}),
        });
      };

      try {
        this.networkProfile = 'standard-mobile';
        this.relayFallbackActive = false;
        this.tokenExpiresAt = opts.expiresAt || null;
        this.logEvent('connection', 'info', `Connecting to LiveKit room "${opts.roomId}"...`);
        try {
          await attemptConnect(false);
        } catch (primaryErr) {
          const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          const isNetworkOrIceErr = /ice|turn|timeout|could not establish|signal|pc connection|dtls/i.test(
            primaryMsg
          );
          const canUseRelayFallback =
            hasCustomTurnOverride ||
            Boolean(opts.turnAvailable ?? this.lastTurnAvailable) ||
            /livekit\.cloud/i.test(opts.url);
          if (isNetworkOrIceErr && canUseRelayFallback) {
            this.relayFallbackActive = true;
            this.logEvent(
              'connection',
              'warn',
              `Direct ICE connection failed (${primaryMsg}); retrying via TURN/TLS relay fallback...`
            );
            await attemptConnect(true);
          } else {
            throw primaryErr;
          }
        }
        this.room = room;
        this.activeRoomId = opts.roomId;
        this.activeUrl = opts.url;
        this.activeCanPublish =
          Boolean(room.localParticipant?.permissions?.canPublish) || opts.canPublish;
        this.indexParticipantMetadata(room.localParticipant);

        // Attach any remote audio tracks already published in the room
        for (const participant of room.remoteParticipants.values()) {
          this.indexParticipantMetadata(participant);
          for (const pub of participant.audioTrackPublications.values()) {
            if (pub.track && pub.track.kind === Track.Kind.Audio) {
              this.attachRemoteAudioTrack(pub.track as RemoteTrack, pub, participant);
            }
          }
        }

        this.startStatsMonitor();
        this.bindDeviceChangeListener();
        this.scheduleProactiveTokenRefresh(opts.roomId, opts.refreshAfterMs);
        startAndroidVoiceService('OG VELOCITY Voice Room');
        this.logEvent(
          'connection',
          'info',
          `Connected to LiveKit room "${opts.roomId}" (identity=${room.localParticipant.identity}, remoteParticipants=${room.remoteParticipants.size}, canPublish=${this.activeCanPublish}, relayFallback=${this.relayFallbackActive}).`
        );

        await this.unlockAudio();
        await this.updateSeatPublishState(this.seated, this.muted);
        return true;
      } catch (err) {
        this.lastError =
          err instanceof Error ? err.message : 'Unable to connect to LiveKit voice server.';
        this.logEvent('connection', 'error', `Connection failed: ${this.lastError}`);
        try {
          room.removeAllListeners();
          await room.disconnect(true);
        } catch {
          // ignore cleanup failure
        }
        this.room = null;
        this.activeRoomId = null;
        this.activeUrl = null;
        this.activeCanPublish = false;
        this.isMicPublishing = false;
        return false;
      } finally {
        this.isRunningInitialConnect = false;
      }
    };

    this.connectingPromise = runConnect();
    try {
      return await this.connectingPromise;
    } finally {
      this.connectingPromise = null;
    }
  }

  private bindRoomEvents(room: Room) {
    room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
      this.logEvent('connection', 'info', `ConnectionStateChanged -> ${state}`);
      if (state === ConnectionState.Connected && this.room === room && !this.isRunningInitialConnect) {
        this.ensureSubscribedTracksAttached();
        void this.updateSeatPublishState(this.seated, this.muted);
      }
    });

    room.on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
      this.indexParticipantMetadata(participant);
    });

    room.on(RoomEvent.ParticipantMetadataChanged, (_prev: string | undefined, participant: Participant) => {
      this.indexParticipantMetadata(participant);
    });

    room.on(
      RoomEvent.ParticipantPermissionsChanged,
      (_prevPermissions, participant: Participant) => {
        if (participant.identity !== room.localParticipant.identity) return;
        const nextCanPublish = Boolean(participant.permissions?.canPublish);
        this.activeCanPublish = nextCanPublish;
        if (nextCanPublish) {
          this.lastError = null;
        }
        this.logEvent('mic', 'info', `ParticipantPermissionsChanged -> canPublish=${nextCanPublish}`);
        const waiters = this.permissionWaiters.splice(0, this.permissionWaiters.length);
        for (const resolve of waiters) {
          resolve(nextCanPublish);
        }
        if (this.seated && !this.muted && nextCanPublish) {
          void this.updateSeatPublishState(true, false);
        } else if ((!this.seated || !nextCanPublish) && this.isMicPublishing) {
          void this.updateSeatPublishState(this.seated, this.muted);
        }
      }
    );

    room.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, pub: RemoteTrackPublication, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio) {
          this.indexParticipantMetadata(participant);
          this.attachRemoteAudioTrack(track, pub, participant);
        }
      }
    );

    room.on(
      RoomEvent.TrackSubscriptionFailed,
      (trackSid: string, participant: RemoteParticipant, reason) => {
        this.logEvent(
          'subscription',
          'error',
          `Failed to subscribe remote track ${trackSid} from ${participant.identity}: ${String(reason || 'unknown')}`
        );
      }
    );

    room.on(
      RoomEvent.TrackUnsubscribed,
      (track: RemoteTrack, pub: RemoteTrackPublication, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio) {
          this.detachRemoteAudioTrack(pub.trackSid || track.sid || '');
          this.logEvent('subscription', 'info', `Unsubscribed audio track from ${participant.identity}`);
        }
      }
    );

    room.on(RoomEvent.LocalTrackPublished, (pub) => {
      if (pub.source === Track.Source.Microphone) {
        this.isMicPublishing = !pub.isMuted;
        this.logEvent(
          'mic',
          'info',
          `Local microphone track published (trackSid=${pub.trackSid}, muted=${pub.isMuted}, enabled=${Boolean(pub.track?.mediaStreamTrack?.enabled)}).`
        );
        this.onDiagnosticsChange?.();
      }
    });

    room.on(RoomEvent.LocalTrackUnpublished, (pub) => {
      if (pub.source === Track.Source.Microphone) {
        this.isMicPublishing = false;
        this.localMicLevel = 0;
        this.logEvent('mic', 'info', 'Local microphone track unpublished.');
        this.onDiagnosticsChange?.();
      }
    });

    room.on(RoomEvent.TrackMuted, (pub, participant) => {
      if (participant.identity === room.localParticipant.identity && pub.source === Track.Source.Microphone) {
        this.isMicPublishing = false;
        this.localMicLevel = 0;
        this.logEvent('mic', 'info', `Local microphone track muted (trackSid=${pub.trackSid}).`);
        this.onDiagnosticsChange?.();
      }
    });

    room.on(RoomEvent.TrackUnmuted, (pub, participant) => {
      if (participant.identity === room.localParticipant.identity && pub.source === Track.Source.Microphone) {
        this.isMicPublishing = true;
        this.logEvent('mic', 'info', `Local microphone track unmuted (trackSid=${pub.trackSid}).`);
        this.onDiagnosticsChange?.();
      }
    });

    room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
      this.speakerLevels.delete(participant.identity);
      this.identityToPublicId.delete(participant.identity);
      this.detachRemoteAudioByIdentity(participant.identity);
    });

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
      const next = new Map<string, number>();
      let localLvl = 0;
      const localIdentity = room.localParticipant?.identity;
      for (const sp of speakers) {
        this.indexParticipantMetadata(sp);
        const lvl = Math.max(0.18, Math.min(1, Number(sp.audioLevel || 0.35)));
        if (localIdentity && sp.identity === localIdentity) {
          localLvl = this.seated && !this.muted ? lvl : 0;
        } else {
          next.set(sp.identity, lvl);
        }
      }
      this.speakerLevels = next;
      this.localMicLevel = localLvl;
    });

    room.on(RoomEvent.ConnectionQualityChanged, (quality: ConnectionQuality, participant: Participant) => {
      if (participant.identity === room.localParticipant.identity && quality === ConnectionQuality.Poor) {
        this.logEvent('quality', 'warn', 'Local LiveKit network quality reported as POOR.');
      }
    });

    room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      if (!room.canPlaybackAudio && !this.speakerMuted) {
        this.setPlaybackBlocked(true, 'Browser requires user tap to enable room audio.');
        this.logEvent('playback', 'warn', 'AudioPlaybackStatusChanged -> blocked; attempting unlock.');
        void this.unlockAudio();
      } else if (room.canPlaybackAudio) {
        this.setPlaybackBlocked(false);
      }
    });

    room.on(RoomEvent.MediaDevicesError, (err: Error) => {
      const info = this.classifyMicCaptureError(err);
      this.lastError = info.friendly;
      if (info.block) {
        this.micCaptureBlocked = true;
        this.micBlockReason = info.reason === 'not-found' || info.reason === 'not-allowed' || info.reason === 'unavailable'
          ? info.reason
          : 'unavailable';
      }
      this.logEvent('mic', info.block ? 'warn' : 'error', `MediaDevicesError: ${info.friendly}`);
    });

    room.on(RoomEvent.Reconnecting, () => {
      this.reconnectCount += 1;
      this.localMicLevel = 0;
      this.logEvent('connection', 'warn', `LiveKit reconnecting (attempt #${this.reconnectCount})...`);
    });

    room.on(RoomEvent.Reconnected, () => {
      this.lastError = null;
      this.logEvent('connection', 'info', 'LiveKit reconnected; verifying remote & local tracks.');
      this.ensureSubscribedTracksAttached();
      void this.unlockAudio();
      void this.updateSeatPublishState(this.seated, this.muted);
    });

    room.on(RoomEvent.Disconnected, (reason) => {
      if (this.room === room) {
        this.stopStatsMonitor();
        this.cleanupAllRemoteAudio();
        this.speakerLevels.clear();
        this.localMicLevel = 0;
        this.isMicPublishing = false;
        this.consecutiveSilentPublishIntervals = 0;
      }
      this.logEvent('connection', 'warn', `Disconnected from LiveKit (reason=${String(reason || 'unknown')}).`);
    });
  }

  private startStatsMonitor() {
    if (this.statsTimer !== null || typeof window === 'undefined') return;
    this.prevPacketsLost = 0;
    this.prevPacketsReceived = 0;
    this.prevPacketsSent = 0;
    this.consecutiveSilentPublishIntervals = 0;
    this.statsTimer = window.setInterval(() => {
      const room = this.room;
      if (!room || room.state !== ConnectionState.Connected) {
        return;
      }
      void (async () => {
        try {
          const engine = room.engine as unknown as {
            pcManager?: {
              subscriber?: { getStats?: () => Promise<RTCStatsReport> };
              publisher?: { getStats?: () => Promise<RTCStatsReport> };
            };
          };
          const subStats = await engine?.pcManager?.subscriber?.getStats?.();
          const pubStats = await engine?.pcManager?.publisher?.getStats?.();

          let totalLost = 0;
          let totalRecv = 0;
          let totalSentPackets = 0;
          let totalSentBytes = 0;
          let maxJitterMs = 0;
          let rttMs = 0;
          let activeCandidateType: string | null = null;
          let activeIceState: string | null = null;
          const localCandidates = new Map<string, string>();

          subStats?.forEach((report) => {
            if (report.type === 'local-candidate' && report.id && report.candidateType) {
              localCandidates.set(String(report.id), String(report.candidateType));
            }
            if (report.type === 'inbound-rtp' && report.kind === 'audio') {
              totalLost += Number(report.packetsLost || 0);
              totalRecv += Number(report.packetsReceived || 0);
              if (typeof report.jitter === 'number') {
                maxJitterMs = Math.max(maxJitterMs, Math.round(report.jitter * 1000));
              }
            }
            if (report.type === 'candidate-pair' && (report.state === 'succeeded' || report.nominated)) {
              activeIceState = String(report.state || 'succeeded');
              if (typeof report.currentRoundTripTime === 'number') {
                rttMs = Math.max(rttMs, Math.round(report.currentRoundTripTime * 1000));
              }
              if (report.localCandidateId && localCandidates.has(String(report.localCandidateId))) {
                activeCandidateType = localCandidates.get(String(report.localCandidateId)) || null;
              }
            }
          });

          pubStats?.forEach((report) => {
            if (report.type === 'local-candidate' && report.id && report.candidateType) {
              localCandidates.set(String(report.id), String(report.candidateType));
            }
            if (report.type === 'outbound-rtp' && report.kind === 'audio') {
              totalSentPackets += Number(report.packetsSent || 0);
              totalSentBytes += Number(report.bytesSent || 0);
            }
            if (report.type === 'remote-inbound-rtp' && report.kind === 'audio' && typeof report.roundTripTime === 'number') {
              rttMs = Math.max(rttMs, Math.round(report.roundTripTime * 1000));
            }
            if (report.type === 'candidate-pair' && (report.state === 'succeeded' || report.nominated)) {
              activeIceState = String(report.state || 'succeeded');
              if (report.localCandidateId && localCandidates.has(String(report.localCandidateId))) {
                activeCandidateType = localCandidates.get(String(report.localCandidateId)) || activeCandidateType;
              }
            }
          });

          const deltaLost = Math.max(0, totalLost - this.prevPacketsLost);
          const deltaRecv = Math.max(0, totalRecv - this.prevPacketsReceived);
          const deltaSent = Math.max(0, totalSentPackets - this.prevPacketsSent);
          const firstOutboundFlow = this.prevPacketsSent === 0 && totalSentPackets > 0;
          this.prevPacketsLost = totalLost;
          this.prevPacketsReceived = totalRecv;
          this.prevPacketsSent = totalSentPackets;

          this.outboundPacketsSent = totalSentPackets;
          this.outboundBytesSent = totalSentBytes;
          this.inboundPacketsReceived = totalRecv;
          if (activeCandidateType) this.candidateType = activeCandidateType;
          if (activeIceState) this.iceState = activeIceState;

          const denom = deltaLost + deltaRecv;
          this.packetLossPct = denom > 0 ? Math.round((deltaLost / denom) * 1000) / 10 : 0;
          this.jitterMs = maxJitterMs;
          this.rttMs = rttMs;

          if (deltaSent > 0) {
            this.consecutiveSilentPublishIntervals = 0;
          }

          if (firstOutboundFlow) {
            this.logEvent(
              'mic',
              'info',
              `Outbound audio transmission active: packetsSent=${totalSentPackets}, bytesSent=${totalSentBytes}, candidateType=${this.candidateType || 'direct'}.`
            );
          } else if (this.seated && !this.muted && this.isMicPublishing && deltaSent === 0) {
            const pub = this.getLocalMicPublication();
            const track = pub?.track as LocalAudioTrack | undefined;
            const mediaTrack = track?.mediaStreamTrack;
            if (!track || !mediaTrack || mediaTrack.readyState !== 'live') {
              this.consecutiveSilentPublishIntervals = 0;
              this.logEvent('mic', 'warn', 'Published microphone track stopped unexpectedly; re-publishing audio track.');
              void this.updateSeatPublishState(this.seated, this.muted);
            } else if (mediaTrack.muted && mediaTrack.enabled) {
              // OS/hardware unexpectedly muted a live mic track (e.g. phone call interruption).
              // Normal Opus DTX silence keeps mediaTrack.muted === false and MUST NOT tear down the mic.
              this.consecutiveSilentPublishIntervals += 1;
              if (this.consecutiveSilentPublishIntervals >= 2) {
                this.consecutiveSilentPublishIntervals = 0;
                this.logEvent('mic', 'warn', 'Hardware microphone track remained OS-muted for 10s; re-acquiring microphone capture.');
                void this.reacquireStalledMicrophone();
              }
            } else {
              // Healthy DTX silence while unmuted — keep track intact without resetting capture.
              this.consecutiveSilentPublishIntervals = 0;
            }
          } else {
            this.consecutiveSilentPublishIntervals = 0;
          }

          const poorNetwork = this.packetLossPct >= 4 || this.rttMs >= 220 || this.jitterMs >= 45;
          if (poorNetwork) {
            this.consecutiveGoodIntervals = 0;
            if (this.networkProfile !== 'low-bandwidth') {
              this.networkProfile = 'low-bandwidth';
              this.applyAdaptiveNetworkProfile('low-bandwidth');
              this.logEvent(
                'quality',
                'warn',
                `Constrained mobile network detected (loss=${this.packetLossPct}%, rtt=${this.rttMs}ms, jitter=${this.jitterMs}ms); stepped down to 20 kbps resilient Opus profile.`
              );
            }
          } else if (this.packetLossPct < 1.5 && this.rttMs < 150 && this.jitterMs < 25) {
            this.consecutiveGoodIntervals += 1;
            if (this.networkProfile === 'low-bandwidth' && this.consecutiveGoodIntervals >= 3) {
              this.networkProfile = 'standard-mobile';
              this.applyAdaptiveNetworkProfile('standard-mobile');
              this.logEvent('quality', 'info', 'Mobile network recovered; restored 28 kbps standard Opus speech profile.');
            }
          }

          // Report real voice quality telemetry to server every 30s (6 x 5s intervals)
          this.statsTicksCount += 1;
          if (this.activeRoomId && this.statsTicksCount % 6 === 0) {
            const quality: 'excellent' | 'good' | 'poor' = poorNetwork
              ? 'poor'
              : this.packetLossPct < 1.5 && this.rttMs < 120
                ? 'excellent'
                : 'good';
            reportVoiceQualityTelemetry({
              roomId: this.activeRoomId,
              rttMs: this.rttMs,
              jitterMs: this.jitterMs,
              packetLossPct: this.packetLossPct,
              usingTurnRelay: this.relayFallbackActive || this.candidateType === 'relay',
              quality,
            });
          }
        } catch {
          // ignore transient stats unavailability
        }
      })();
    }, 5000);
  }

  private applyAdaptiveNetworkProfile(profile: 'standard-mobile' | 'low-bandwidth') {
    const targetBitrate =
      profile === 'low-bandwidth'
        ? VOICE_AUDIO_PRESET_LOW_BW.maxBitrate
        : VOICE_AUDIO_PRESET_MOBILE.maxBitrate;
    const playoutHint = profile === 'low-bandwidth' ? 0.1 : 0.06;

    // Dynamically adjust local microphone sender bitrate without dropping audio
    try {
      const pub = this.getLocalMicPublication();
      const sender = (pub?.track as unknown as { sender?: RTCRtpSender })?.sender;
      if (sender && typeof sender.getParameters === 'function') {
        const params = sender.getParameters();
        if (Array.isArray(params.encodings) && params.encodings.length > 0) {
          params.encodings[0].maxBitrate = targetBitrate;
          void sender.setParameters(params).catch(() => {});
        }
      }
    } catch {
      // ignore unsupported sender tuning
    }

    // Dynamically tune remote audio jitter playout buffer for Indian cellular handoffs
    for (const entry of this.remoteAudioEls.values()) {
      try {
        const rx = (entry.track as unknown as { receiver?: RTCRtpReceiver & { playoutDelayHint?: number } })
          .receiver;
        if (rx && 'playoutDelayHint' in rx) {
          rx.playoutDelayHint = playoutHint;
        }
      } catch {
        // ignore unsupported browser hint
      }
    }
    this.onDiagnosticsChange?.();
  }

  private scheduleProactiveTokenRefresh(roomId: string, refreshAfterMs?: number) {
    this.clearTokenRefreshTimer();
    if (typeof window === 'undefined' || !this.onRequestFreshToken) return;
    const delayMs = Math.max(60_000, Math.min(45 * 60_000, Number(refreshAfterMs || 12 * 60_000)));
    this.tokenRefreshTimer = window.setTimeout(() => {
      this.tokenRefreshTimer = null;
      if (this.activeRoomId !== roomId || !this.onRequestFreshToken) return;
      void this.onRequestFreshToken(roomId)
        .then((refreshed) => {
          if (refreshed?.expiresAt) {
            this.tokenExpiresAt = refreshed.expiresAt;
          }
          if (refreshed && this.activeRoomId === roomId) {
            this.logEvent('connection', 'info', 'Proactively refreshed short-lived LiveKit voice token.');
            this.scheduleProactiveTokenRefresh(roomId, refreshed.refreshAfterMs ?? refreshAfterMs);
          }
        })
        .catch(() => {
          // Retry softly in 60s if network was transiently offline
          if (this.activeRoomId === roomId) {
            this.scheduleProactiveTokenRefresh(roomId, 60_000);
          }
        });
    }, delayMs);
  }

  private clearTokenRefreshTimer() {
    if (this.tokenRefreshTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.tokenRefreshTimer);
      this.tokenRefreshTimer = null;
    }
  }

  public async handleNetworkOrAppResume(): Promise<void> {
    if (!this.activeRoomId) return;
    const roomId = this.activeRoomId;
    if (!this.room || this.room.state === ConnectionState.Disconnected) {
      if (this.onRequestFreshToken) {
        this.logEvent('connection', 'info', 'Network/app resumed while disconnected; requesting fresh LiveKit token...');
        const refreshed = await this.onRequestFreshToken(roomId).catch(() => null);
        if (refreshed?.url && refreshed?.token && this.activeRoomId === roomId) {
          await this.reconnectWithRefreshedToken(roomId, refreshed);
        }
      }
      return;
    }
    if (this.room.state === ConnectionState.Connected) {
      this.ensureSubscribedTracksAttached();
      await this.unlockAudio();
      if (this.seated && !this.muted && !this.isLocalMicLive()) {
        await this.updateSeatPublishState(true, false);
      }
    }
  }

  private stopStatsMonitor() {
    if (this.statsTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private attachRemoteAudioTrack(
    track: RemoteTrack,
    pub: RemoteTrackPublication,
    participant: RemoteParticipant
  ) {
    if (typeof document === 'undefined') return;
    // Never play our own voice back through a remote element
    if (this.room?.localParticipant?.identity && participant.identity === this.room.localParticipant.identity) {
      return;
    }
    const key = pub.trackSid || track.sid || `${participant.identity}-audio`;
    const existing = this.remoteAudioEls.get(key);
    if (existing && existing.el.isConnected && existing.track === track) {
      existing.el.muted = this.speakerMuted;
      existing.el.volume = this.speakerMuted ? 0 : this.speakerVolume;
      if (!this.speakerMuted && existing.el.paused) {
        void existing.el.play().catch((err) => {
          const msg = err instanceof Error ? err.message : 'Remote audio playback blocked.';
          this.setPlaybackBlocked(true, msg);
        });
      }
      return;
    }

    // Remove any other stale audio element for this participant identity first -> eliminates duplicate/echoed voice
    this.detachRemoteAudioByIdentity(participant.identity);
    this.detachRemoteAudioTrack(key);

    try {
      const rx = (track as unknown as { receiver?: RTCRtpReceiver & { playoutDelayHint?: number } }).receiver;
      if (rx && 'playoutDelayHint' in rx) {
        rx.playoutDelayHint = 0.05;
      }
    } catch {
      // ignore unsupported browser hint
    }

    const el = track.attach() as HTMLAudioElement;
    el.autoplay = true;
    el.setAttribute('playsinline', 'true');
    el.muted = this.speakerMuted;
    el.volume = this.speakerMuted ? 0 : this.speakerVolume;
    el.style.display = 'none';
    el.dataset.livekitPeer = participant.identity;
    document.body.appendChild(el);
    this.remoteAudioEls.set(key, { el, identity: participant.identity, track });
    this.logEvent('subscription', 'info', `Subscribed & attached remote audio for ${participant.identity}`);

    if (!this.speakerMuted) {
      void el.play().catch((err) => {
        const msg = err instanceof Error ? err.message : 'Remote audio playback blocked.';
        this.setPlaybackBlocked(true, msg);
        this.logEvent('playback', 'warn', `Remote audio play() failed for ${participant.identity}: ${msg}`);
      });
    }
  }

  private detachRemoteAudioByIdentity(identity: string) {
    if (!identity) return;
    for (const [key, entry] of Array.from(this.remoteAudioEls.entries())) {
      if (entry.identity === identity) {
        this.detachRemoteAudioTrack(key);
      }
    }
  }

  private detachRemoteAudioTrack(key: string) {
    if (!key) return;
    const entry = this.remoteAudioEls.get(key);
    if (entry) {
      try {
        entry.track.detach(entry.el);
      } catch {
        // ignore track detach failure
      }
      try {
        entry.el.pause();
        entry.el.srcObject = null;
        entry.el.remove();
      } catch {
        // ignore DOM cleanup failure
      }
      this.remoteAudioEls.delete(key);
    }
  }

  private cleanupAllRemoteAudio() {
    for (const key of Array.from(this.remoteAudioEls.keys())) {
      this.detachRemoteAudioTrack(key);
    }
  }

  private waitForPublishPermission(timeoutMs = 900): Promise<boolean> {
    if (this.activeCanPublish || this.room?.localParticipant?.permissions?.canPublish) {
      this.activeCanPublish = true;
      return Promise.resolve(true);
    }
    return new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => {
        this.permissionWaiters = this.permissionWaiters.filter((fn) => fn !== done);
        resolve(Boolean(this.activeCanPublish || this.room?.localParticipant?.permissions?.canPublish));
      }, timeoutMs);
      const done = (allowed: boolean) => {
        window.clearTimeout(timer);
        resolve(allowed);
      };
      this.permissionWaiters.push(done);
    });
  }

  private reconnectWithRefreshedToken(
    roomId: string,
    refreshed: {
      url: string;
      token: string;
      canPublish: boolean;
      refreshAfterMs?: number;
      expiresAt?: string;
    }
  ): Promise<boolean> {
    if (this.refreshTokenPromise) {
      return this.refreshTokenPromise;
    }
    this.refreshTokenPromise = (async () => {
      if (this.activeRoomId !== roomId) return false;
      this.logEvent('mic', 'info', 'Reconnecting LiveKit session with upgraded publish grant.');
      const preserveSeated = this.seated;
      const preserveMuted = this.muted;
      return this.connect({
        roomId,
        url: refreshed.url,
        token: refreshed.token,
        canPublish: refreshed.canPublish,
        seated: preserveSeated,
        muted: preserveMuted,
        speakerMuted: this.speakerMuted,
        speakerVolume: this.speakerVolume,
        iceServers: this.lastIceServers,
        turnAvailable: this.lastTurnAvailable,
        refreshAfterMs: refreshed.refreshAfterMs,
        expiresAt: refreshed.expiresAt,
        forceReconnect: true,
        onAudioPlaybackBlocked: this.onAudioPlaybackBlocked,
        onDiagnosticsChange: this.onDiagnosticsChange,
        onRequestFreshToken: this.onRequestFreshToken,
      });
    })().finally(() => {
      this.refreshTokenPromise = null;
    });
    return this.refreshTokenPromise;
  }

  private reacquireStalledMicrophone(): Promise<void> {
    this.publishOpChain = this.publishOpChain
      .catch(() => {})
      .then(async () => {
        const room = this.room;
        if (!room || room.state !== ConnectionState.Connected) return;
        const pub = this.getLocalMicPublication();
        if (pub?.track) {
          try {
            await room.localParticipant.unpublishTrack(pub.track, true);
          } catch {
            // ignore unpublish errors on already-ended track
          }
        }
        this.isMicPublishing = false;
        this.localMicLevel = 0;
      });
    return this.publishOpChain.then(() => {
      if (this.seated && !this.muted && this.isConnected()) {
        return this.updateSeatPublishState(true, false);
      }
      return undefined;
    });
  }

  /**
   * Serialized mic state sync:
   * - When seated: captures hardware mic FIRST via createLocalAudioTrack() and publishes once via publishTrack(),
   *   avoiding LiveKit's speculative track reservation errors when no mic is available.
   *   Subsequent mute toggles use instant track.mute()/track.unmute() without renegotiation.
   * - When unseated: cleanly unpublishes and releases the hardware microphone.
   */
  public updateSeatPublishState(
    seated: boolean,
    muted: boolean,
    upgradedCredentials?: {
      url: string;
      token: string;
      canPublish: boolean;
      refreshAfterMs?: number;
      expiresAt?: string;
    },
    options?: {
      forceRetryMic?: boolean;
    }
  ): Promise<void> {
    this.seated = seated;
    this.muted = muted;
    if (options?.forceRetryMic) {
      this.clearMicCaptureBlock();
    }

    let deferredTokenReconnect: {
      roomId: string;
      refreshed: {
        url: string;
        token: string;
        canPublish: boolean;
        refreshAfterMs?: number;
        expiresAt?: string;
      };
    } | null = null;

    this.publishOpChain = this.publishOpChain
      .catch(() => {})
      .then(async () => {
        const room = this.room;
        if (!room || room.state !== ConnectionState.Connected) return;
        const wantSeated = this.seated;
        const wantMuted = this.muted;

        try {
          if (!wantSeated) {
            // Unseated -> unpublish local microphone cleanly while keeping room subscription live
            const existingPub = this.getLocalMicPublication();
            if (existingPub?.track) {
              await room.localParticipant.unpublishTrack(existingPub.track, true);
            }
            this.isMicPublishing = false;
            this.localMicLevel = 0;
            this.consecutiveSilentPublishIntervals = 0;
            this.onDiagnosticsChange?.();
            return;
          }

          // Seated user: verify SFU publish permission (may arrive asynchronously via RoomServiceClient)
          const liveSfuPerm = Boolean(room.localParticipant.permissions?.canPublish);
          if (liveSfuPerm) this.activeCanPublish = true;
          let canPublish =
            liveSfuPerm || (room.localParticipant.permissions == null && this.activeCanPublish);
          if (!canPublish) {
            canPublish = await this.waitForPublishPermission(upgradedCredentials?.canPublish ? 700 : 1200);
          }
          if (!canPublish && this.activeRoomId) {
            if (upgradedCredentials?.canPublish && upgradedCredentials.token && upgradedCredentials.url) {
              deferredTokenReconnect = {
                roomId: this.activeRoomId,
                refreshed: upgradedCredentials,
              };
              return;
            }
            if (this.onRequestFreshToken) {
              const now = Date.now();
              if (now - this.lastTokenRefreshAttemptAt >= 3000) {
                this.lastTokenRefreshAttemptAt = now;
                const refreshed = await this.onRequestFreshToken(this.activeRoomId).catch(() => null);
                if (refreshed?.canPublish && refreshed.token && refreshed.url) {
                  deferredTokenReconnect = { roomId: this.activeRoomId, refreshed };
                  return;
                }
              }
            }
          }
          if (!canPublish) {
            this.isMicPublishing = false;
            this.localMicLevel = 0;
            if (!wantMuted) {
              this.lastError = 'Microphone publish permission is restricted for this seat or account.';
              this.logEvent('mic', 'warn', this.lastError);
            }
            this.onDiagnosticsChange?.();
            return;
          }

          const existingPub = this.getLocalMicPublication();
          const existingTrack = existingPub?.track as LocalAudioTrack | undefined;

          if (existingTrack && existingTrack.mediaStreamTrack?.readyState === 'live') {
            // Instant zero-glitch hardware track mute/unmute without re-negotiation!
            if (wantMuted) {
              if (!existingTrack.isMuted) {
                await existingTrack.mute();
              }
              existingTrack.mediaStreamTrack.enabled = false;
              this.consecutiveSilentPublishIntervals = 0;
            } else {
              existingTrack.mediaStreamTrack.enabled = true;
              if (existingTrack.isMuted) {
                await existingTrack.unmute();
              }
            }
            this.isMicPublishing = !wantMuted;
            if (wantMuted) this.localMicLevel = 0;
            this.logEvent(
              'mic',
              'info',
              `Microphone mute state updated on existing track (trackSid=${existingPub?.trackSid || 'mic'}, muted=${wantMuted}, enabled=${existingTrack.mediaStreamTrack.enabled}).`
            );
            this.onDiagnosticsChange?.();
            return;
          }

          // Clean up any stale ended publication before publishing a fresh mic track
          if (existingPub?.track) {
            try {
              await room.localParticipant.unpublishTrack(existingPub.track, true);
            } catch {
              // ignore stale track unpublish failure
            }
          }

          // No live published mic track yet
          if (wantMuted) {
            // Seated & muted: don't trigger mic permission prompt until user unmutes
            this.isMicPublishing = false;
            this.localMicLevel = 0;
            this.onDiagnosticsChange?.();
            return;
          }

          // Prevent repeated getUserMedia / SFU publish storms when no mic is attached or permission was denied
          if (this.micCaptureBlocked) {
            this.isMicPublishing = false;
            this.localMicLevel = 0;
            this.onDiagnosticsChange?.();
            return;
          }

          this.logEvent('mic', 'info', 'Requesting microphone capture & publishing local audio track to LiveKit SFU...');
          // Step 1: Acquire hardware microphone BEFORE creating any SFU track publication.
          // This avoids LiveKit's speculative track reservation cancellation ("missing track resolver" / "Cancelled publication").
          const capturedTrack = await this.captureMicrophoneTrack();

          // Re-verify room & seat state after async getUserMedia/permission prompt completes
          if (
            this.room !== room ||
            room.state !== ConnectionState.Connected ||
            !this.seated ||
            this.muted
          ) {
            try {
              capturedTrack.stop();
            } catch {
              // ignore stop error
            }
            this.isMicPublishing = false;
            this.localMicLevel = 0;
            this.onDiagnosticsChange?.();
            return;
          }

          // Step 2: Publish the already-captured live LocalAudioTrack with mobile-optimized Opus voice preset
          const activePreset =
            this.networkProfile === 'low-bandwidth'
              ? VOICE_AUDIO_PRESET_LOW_BW
              : VOICE_AUDIO_PRESET_MOBILE;
          try {
            await room.localParticipant.publishTrack(capturedTrack, {
              source: Track.Source.Microphone,
              audioPreset: activePreset,
              dtx: true,
              red: true,
              forceStereo: false,
              stopMicTrackOnMute: false,
            });
          } catch (publishErr) {
            try {
              capturedTrack.stop();
            } catch {
              // ignore stop error
            }
            throw publishErr;
          }

          const pubAfter = this.getLocalMicPublication();
          const trackAfter = (pubAfter?.track as LocalAudioTrack | undefined) || capturedTrack;
          if (trackAfter?.mediaStreamTrack) {
            trackAfter.mediaStreamTrack.enabled = true;
            if (this.boundEndedTrack !== trackAfter.mediaStreamTrack) {
              const watchedTrack = trackAfter.mediaStreamTrack;
              this.boundEndedTrack = watchedTrack;
              watchedTrack.addEventListener(
                'ended',
                () => {
                  if (this.boundEndedTrack === watchedTrack) {
                    this.boundEndedTrack = null;
                  }
                  if (this.seated && !this.muted && this.room === room) {
                    this.logEvent('mic', 'warn', 'Hardware microphone track ended; attempting recovery.');
                    void this.updateSeatPublishState(this.seated, this.muted);
                  }
                },
                { once: true }
              );
            }
          }
          if (trackAfter?.isMuted) {
            await trackAfter.unmute();
          }
          this.clearMicCaptureBlock();
          this.isMicPublishing = Boolean(
            pubAfter?.track && trackAfter?.mediaStreamTrack?.readyState === 'live'
          );
          this.consecutiveSilentPublishIntervals = 0;
          this.lastError = null;
          this.logEvent(
            'mic',
            'info',
            `Microphone capture & publish succeeded (trackSid=${pubAfter?.trackSid || 'published'}, readyState=${trackAfter?.mediaStreamTrack?.readyState || 'live'}, isMicPublishing=${this.isMicPublishing}).`
          );
          this.onDiagnosticsChange?.();
        } catch (err) {
          this.isMicPublishing = false;
          this.localMicLevel = 0;
          // Ignore benign cancellations if room disconnected or user left seat while publishing
          if (this.room !== room || room.state !== ConnectionState.Connected || !this.seated) {
            this.onDiagnosticsChange?.();
            return;
          }
          const info = this.classifyMicCaptureError(err);
          if (info.block) {
            this.micCaptureBlocked = true;
            this.micBlockReason =
              info.reason === 'not-found' || info.reason === 'not-allowed' || info.reason === 'unavailable'
                ? info.reason
                : 'unavailable';
          }
          this.lastError = info.friendly;
          const isCancelledPublish = /cancelled publication/i.test(info.friendly);
          this.logEvent(
            'mic',
            info.block || isCancelledPublish ? 'warn' : 'error',
            `Microphone publish/toggle unavailable: ${this.lastError}`
          );
          this.onDiagnosticsChange?.();
        }
      })
      .then(() => {
        // Trigger outside publishOpChain so connect()->updateSeatPublishState never self-deadlocks!
        if (deferredTokenReconnect) {
          const req = deferredTokenReconnect;
          deferredTokenReconnect = null;
          void this.reconnectWithRefreshedToken(req.roomId, req.refreshed);
        }
      });

    return this.publishOpChain;
  }

  public async setMicMuted(muted: boolean, seatedOverride?: boolean): Promise<void> {
    const effectiveSeated = typeof seatedOverride === 'boolean' ? seatedOverride : this.seated;
    await this.updateSeatPublishState(effectiveSeated, muted, undefined, {
      forceRetryMic: !muted,
    });
  }

  public setSpeakerMuted(muted: boolean): void {
    this.speakerMuted = muted;
    const effectiveVol = muted ? 0 : this.speakerVolume;
    for (const { el } of this.remoteAudioEls.values()) {
      el.muted = muted;
      el.volume = effectiveVol;
      if (!muted && el.paused) {
        void el.play().catch((err) => {
          const msg = err instanceof Error ? err.message : 'Playback blocked';
          this.setPlaybackBlocked(true, msg);
        });
      }
    }
    if (!muted) {
      void this.unlockAudio();
    }
  }

  public setSpeakerVolume(volume: number): void {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
    this.speakerVolume = clamped;
    const effectiveVol = this.speakerMuted ? 0 : clamped;
    for (const { el } of this.remoteAudioEls.values()) {
      el.volume = effectiveVol;
      if (!this.speakerMuted && clamped > 0 && el.paused) {
        void el.play().catch((err) => {
          const msg = err instanceof Error ? err.message : 'Playback blocked';
          this.setPlaybackBlocked(true, msg);
        });
      }
    }
  }

  public ensureSubscribedTracksAttached(): void {
    const room = this.room;
    if (!room || room.state !== ConnectionState.Connected) return;
    for (const participant of room.remoteParticipants.values()) {
      this.indexParticipantMetadata(participant);
      for (const pub of participant.audioTrackPublications.values()) {
        if (pub.track && pub.track.kind === Track.Kind.Audio) {
          const key = pub.trackSid || pub.track.sid || `${participant.identity}-audio`;
          if (!this.remoteAudioEls.has(key)) {
            this.attachRemoteAudioTrack(pub.track as RemoteTrack, pub, participant);
          }
        }
      }
    }
  }

  public async unlockAudio(): Promise<void> {
    if (!this.room) return;
    let hadFailure = false;
    try {
      await this.room.startAudio();
    } catch (err) {
      hadFailure = true;
      const msg = err instanceof Error ? err.message : 'Autoplay blocked awaiting tap.';
      this.setPlaybackBlocked(true, msg);
    }
    const effectiveVol = this.speakerMuted ? 0 : this.speakerVolume;
    for (const { el } of this.remoteAudioEls.values()) {
      el.muted = this.speakerMuted;
      el.volume = effectiveVol;
      if (!this.speakerMuted && el.paused) {
        try {
          await el.play();
        } catch (err) {
          hadFailure = true;
          const msg = err instanceof Error ? err.message : 'Autoplay blocked awaiting tap.';
          this.setPlaybackBlocked(true, msg);
        }
      }
    }
    if (!hadFailure && this.room.canPlaybackAudio) {
      this.setPlaybackBlocked(false);
    }
  }

  public getLocalMicLevel(): number {
    if (!this.room || !this.seated || this.muted) return 0;
    const lpLevel = Number(this.room.localParticipant?.audioLevel ?? 0);
    return Math.max(this.localMicLevel, lpLevel);
  }

  public getRemoteAudioLevels(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [identity, lvl] of this.speakerLevels.entries()) {
      out[identity] = lvl;
      const pubId = this.identityToPublicId.get(identity);
      if (pubId) out[pubId] = Math.max(out[pubId] ?? 0, lvl);
    }
    if (this.room) {
      for (const p of this.room.remoteParticipants.values()) {
        this.indexParticipantMetadata(p);
        const lvl = Number(p.audioLevel ?? 0);
        if (lvl > (out[p.identity] ?? 0)) {
          out[p.identity] = lvl;
        }
        const pubId = this.identityToPublicId.get(p.identity);
        if (pubId && lvl > (out[pubId] ?? 0)) {
          out[pubId] = lvl;
        }
      }
    }
    return out;
  }

  public async disconnect(): Promise<void> {
    this.stopStatsMonitor();
    this.unbindDeviceChangeListener();
    this.clearTokenRefreshTimer();
    this.clearMicCaptureBlock();
    this.statsTicksCount = 0;
    stopAndroidVoiceService();
    const waiters = this.permissionWaiters.splice(0, this.permissionWaiters.length);
    for (const resolve of waiters) {
      resolve(false);
    }
    const current = this.room;
    this.room = null;
    this.boundEndedTrack = null;
    this.activeRoomId = null;
    this.activeUrl = null;
    this.activeCanPublish = false;
    this.seated = false;
    this.muted = false;
    this.isMicPublishing = false;
    this.localMicLevel = 0;
    this.packetLossPct = 0;
    this.rttMs = 0;
    this.jitterMs = 0;
    this.networkProfile = 'standard-mobile';
    this.relayFallbackActive = false;
    this.tokenExpiresAt = null;
    this.consecutiveGoodIntervals = 0;
    this.setPlaybackBlocked(false);
    this.identityToPublicId.clear();
    this.speakerLevels.clear();
    this.cleanupAllRemoteAudio();
    if (current) {
      try {
        current.removeAllListeners();
        await current.disconnect(true);
      } catch {
        // ignore disconnect errors
      }
    }
  }
}
