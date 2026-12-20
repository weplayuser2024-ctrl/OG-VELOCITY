import { LiveKitVoiceController, type VoiceDiagnosticEvent } from './livekitVoice';

export type WsEventHandler = (msg: Record<string, unknown>) => void;

export interface VoiceAudioAlertState {
  audioPlaybackBlocked: boolean;
  isLocalMicLive: boolean;
  lastMicError: string | null;
  lastPlaybackError: string | null;
}

export type VoiceAudioStateListener = (state: VoiceAudioAlertState) => void;

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};

function optimizeOpusSdp(sdp?: string): string | undefined {
  if (!sdp) return sdp;
  const lines = sdp.split('\r\n');
  let opusPt: string | null = null;
  for (const line of lines) {
    const m = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
    if (m) {
      opusPt = m[1];
      break;
    }
  }
  if (!opusPt) return sdp;
  const fmtpPrefix = `a=fmtp:${opusPt} `;
  let foundFmtp = false;
  const out = lines.map((line) => {
    if (!line.startsWith(fmtpPrefix)) return line;
    foundFmtp = true;
    const rawParams = line.slice(fmtpPrefix.length).trim();
    const kv = new Map<string, string>();
    for (const part of rawParams.split(';')) {
      const p = part.trim();
      if (!p) continue;
      const eq = p.indexOf('=');
      if (eq > 0) kv.set(p.slice(0, eq), p.slice(eq + 1));
    }
    kv.set('minptime', '10');
    kv.set('useinbandfec', '1');
    kv.set('usedtx', '0');
    kv.set('stereo', '0');
    kv.set('sprop-stereo', '0');
    kv.set('maxaveragebitrate', '48000');
    const serialized = Array.from(kv.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join(';');
    return `${fmtpPrefix}${serialized}`;
  });
  if (!foundFmtp) {
    const rtpmapIdx = out.findIndex((l) => l.startsWith(`a=rtpmap:${opusPt} `));
    if (rtpmapIdx >= 0) {
      out.splice(
        rtpmapIdx + 1,
        0,
        `${fmtpPrefix}minptime=10;useinbandfec=1;usedtx=0;stereo=0;sprop-stereo=0;maxaveragebitrate=48000`
      );
    }
  }
  return out.join('\r\n');
}

interface AnalyserEntry {
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
}

export class OgRealtimeClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private listeners = new Set<WsEventHandler>();
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private hasOpenedOnce = false;
  private shouldReconnect = false;
  private onlineBound = false;
  private pendingOutbound: Array<Record<string, unknown>> = [];

  // Room WebRTC voice audio state
  private peers = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private pendingRenegotiate = new Set<string>();
  private offerReconcileTimers = new Map<string, number>();
  private lastIceRestartAt = new Map<string, number>();
  private peerStreamRefs = new Map<string, MediaStream>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private remoteAnalysers = new Map<string, AnalyserEntry>();
  private localStream: MediaStream | null = null;
  private localMicPromise: Promise<MediaStream | null> | null = null;
  private localAnalyser: AnalyserEntry | null = null;
  private currentRoomId: string | null = null;
  private isCurrentlySeated = false;
  private lastSyncedTopologyKey = '';
  private syncInFlight: Promise<MediaStream | null> | null = null;
  private queuedSyncArgs: {
    roomId: string;
    participantUids: string[];
    opts: { seated: boolean; muted: boolean; iceServers?: RTCIceServer[] };
  } | null = null;
  private statsTimer: number | null = null;
  private micMuted = false;
  private micCaptureBlocked = false;
  private rtcConfig: RTCConfiguration = ICE_SERVERS;
  private turnConfigured = false;
  private webrtcAudioPlaybackBlocked = false;
  private lastMicError: string | null = null;
  private lastPlaybackError: string | null = null;
  private webrtcPacketLossPct = 0;
  private webrtcRttMs = 0;
  private webrtcJitterMs = 0;
  private voiceLogEvents: VoiceDiagnosticEvent[] = [];
  private audioStateListeners = new Set<VoiceAudioStateListener>();
  private lastEmittedAudioAlertKey = '';
  private livekit = new LiveKitVoiceController();
  private livekitCredentials: {
    roomId: string;
    url: string;
    token: string;
    canPublish: boolean;
    iceServers?: RTCIceServer[];
    turnAvailable?: boolean;
    refreshAfterMs?: number;
    expiresAt?: string;
    fetchedAtMs: number;
  } | null = null;
  private lastLiveKitSyncedState: {
    roomId: string;
    seated: boolean;
    muted: boolean;
    canPublish: boolean;
  } | null = null;

  // Game WebRTC voice state
  private gamePeers = new Map<string, RTCPeerConnection>();
  private gamePendingIce = new Map<string, RTCIceCandidateInit[]>();
  private gameRemoteAudioEls = new Map<string, HTMLAudioElement>();
  private gameLocalStream: MediaStream | null = null;
  private currentMatchId: string | null = null;

  private myUserUid: string | null = null;
  private speakerMuted = false;
  private speakerVolume = 1;
  private audioCtx: AudioContext | null = null;
  private gestureUnlockBound = false;
  private visibilityBound = false;
  private voiceTransportProvider: 'livekit' | 'agora' | 'webrtc' = 'webrtc';
  private livekitServerConfigured = false;
  private lastRoomParticipantUids: string[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindGlobalAudioUnlock();
      this.bindOnlineReconnect();
      this.bindVisibilityRecovery();
    }
  }

  private logVoiceEvent(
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
    this.voiceLogEvents = [...this.voiceLogEvents.slice(-39), entry];
    const tag = `[VoiceRTC:${category}]`;
    if (level === 'error') {
      console.error(tag, message);
    } else if (level === 'warn') {
      console.warn(tag, message);
    } else {
      console.info(tag, message);
    }
  }

  private emitAudioAlertState() {
    const state = this.getAudioAlertState();
    const key = `${state.audioPlaybackBlocked ? 1 : 0}|${state.isLocalMicLive ? 1 : 0}|${state.lastMicError || ''}|${state.lastPlaybackError || ''}`;
    if (key === this.lastEmittedAudioAlertKey) return;
    this.lastEmittedAudioAlertKey = key;
    for (const fn of this.audioStateListeners) {
      fn(state);
    }
  }

  public getAudioAlertState(): VoiceAudioAlertState {
    const livekitBlocked =
      this.voiceTransportProvider === 'livekit' && this.livekit.isAudioPlaybackBlocked();
    return {
      audioPlaybackBlocked: !this.speakerMuted && (livekitBlocked || this.webrtcAudioPlaybackBlocked),
      isLocalMicLive: this.isLocalMicLive(),
      lastMicError: this.lastMicError || this.livekit.getLastError(),
      lastPlaybackError: this.lastPlaybackError || this.livekit.getDiagnostics().lastPlaybackError,
    };
  }

  public onAudioAlertStateChange(listener: VoiceAudioStateListener): () => void {
    this.audioStateListeners.add(listener);
    listener(this.getAudioAlertState());
    return () => this.audioStateListeners.delete(listener);
  }

  private bindOnlineReconnect() {
    if (this.onlineBound || typeof window === 'undefined') return;
    this.onlineBound = true;
    window.addEventListener('online', () => {
      if (this.shouldReconnect && (!this.ws || this.ws.readyState === WebSocket.CLOSED)) {
        this.reconnectAttempt = 0;
        if (this.reconnectTimer) {
          window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.openSocket();
      }
      this.recoverActiveVoicePeers();
      void this.livekit.handleNetworkOrAppResume();
    });
  }

  private bindVisibilityRecovery() {
    if (this.visibilityBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.visibilityBound = true;
    const recover = () => {
      if (document.visibilityState === 'hidden') return;
      if (!this.currentRoomId && !this.currentMatchId) return;
      void this.unlockAudioPlayback();
      this.recoverActiveVoicePeers();
      void this.livekit.handleNetworkOrAppResume();
    };
    document.addEventListener('visibilitychange', recover);
    window.addEventListener('focus', recover);
    window.addEventListener('pageshow', recover);
  }

  public handleAppForegroundResume() {
    if (this.shouldReconnect && (!this.ws || this.ws.readyState === WebSocket.CLOSED)) {
      this.reconnectAttempt = 0;
      this.openSocket();
    }
    void this.unlockAudioPlayback();
    this.recoverActiveVoicePeers();
    void this.livekit.handleNetworkOrAppResume();
  }

  private tryRestartPeerIce(peerUid: string, pc: RTCPeerConnection, shouldRenegotiate = false) {
    const now = Date.now();
    const last = this.lastIceRestartAt.get(peerUid) ?? 0;
    if (now - last < 4000) return;
    this.lastIceRestartAt.set(peerUid, now);
    try {
      pc.restartIce?.();
      if (shouldRenegotiate) {
        if (pc.signalingState === 'stable') {
          void this.renegotiateRoomPeer(peerUid, pc);
        } else {
          this.pendingRenegotiate.add(peerUid);
        }
      }
    } catch {
      // ignore recovery error
    }
  }

  private recoverActiveVoicePeers() {
    if (this.livekitServerConfigured && this.voiceTransportProvider === 'livekit' && this.currentRoomId) {
      void this.livekit.unlockAudio();
      this.livekit.ensureSubscribedTracksAttached();
      if (!this.livekit.isActiveForRoom(this.currentRoomId)) {
        this.livekitCredentials = null;
        void this.syncRoomPeers(this.currentRoomId, this.lastRoomParticipantUids, {
          seated: this.isCurrentlySeated,
          muted: this.micMuted,
        });
      }
      return;
    }
    for (const [peerUid, pc] of this.peers.entries()) {
      const state = pc.connectionState;
      const iceState = pc.iceConnectionState;
      if (state === 'disconnected' || state === 'failed' || iceState === 'disconnected' || iceState === 'failed') {
        this.tryRestartPeerIce(peerUid, pc, true);
      }
    }
  }

  private bindGlobalAudioUnlock() {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = true;
    const handler = () => {
      if (!this.currentRoomId && !this.currentMatchId) return;
      const needsUnlock =
        this.webrtcAudioPlaybackBlocked ||
        this.livekit.isAudioPlaybackBlocked() ||
        this.audioCtx?.state === 'suspended' ||
        (!this.speakerMuted &&
          ([...this.remoteAudioEls.values(), ...this.gameRemoteAudioEls.values()].some(
            (el) => el.paused && Boolean(el.srcObject)
          )));
      if (!needsUnlock) return;
      void this.unlockAudioPlayback();
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('touchstart', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private buildAnalyser(stream: MediaStream): AnalyserEntry | null {
    try {
      const ctx = this.ensureAudioContext();
      if (!ctx || stream.getAudioTracks().length === 0) return null;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      return { source, analyser, data };
    } catch {
      return null;
    }
  }

  private disposeAnalyser(entry: AnalyserEntry | null | undefined) {
    if (!entry) return;
    try {
      entry.source.disconnect();
    } catch {
      // ignore
    }
    try {
      entry.analyser.disconnect();
    } catch {
      // ignore
    }
  }

  private computeLevel(entry: AnalyserEntry | null | undefined): number {
    if (!entry) return 0;
    try {
      entry.analyser.getByteFrequencyData(entry.data);
      let sum = 0;
      for (let i = 0; i < entry.data.length; i++) {
        sum += entry.data[i];
      }
      const avg = sum / Math.max(1, entry.data.length);
      return Math.min(1, avg / 75);
    } catch {
      return 0;
    }
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  public getLocalMicLevel(): number {
    if (this.voiceTransportProvider === 'livekit' && this.livekit.isConnected()) {
      return this.livekit.getLocalMicLevel();
    }
    if (this.micMuted || !this.localStream) return 0;
    const tracks = this.localStream.getAudioTracks();
    if (tracks.length === 0 || !tracks.some((t) => t.enabled && t.readyState === 'live')) {
      return 0;
    }
    return this.computeLevel(this.localAnalyser);
  }

  public getRemoteAudioLevels(): Record<string, number> {
    if (this.voiceTransportProvider === 'livekit' && this.livekit.isConnected()) {
      return this.speakerMuted ? {} : this.livekit.getRemoteAudioLevels();
    }
    const out: Record<string, number> = {};
    for (const [peerUid, entry] of this.remoteAnalysers.entries()) {
      out[peerUid] = this.speakerMuted ? 0 : this.computeLevel(entry);
    }
    return out;
  }

  public connect(token: string | null, myUserUid: string) {
    this.token = token;
    this.myUserUid = myUserUid;
    this.shouldReconnect = true;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  public updateAuthToken(token: string | null) {
    this.token = token;
  }

  public isSocketConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  public disconnect() {
    this.shouldReconnect = false;
    this.reconnectAttempt = 0;
    this.hasOpenedOnce = false;
    this.pendingOutbound = [];
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.leaveVoiceAudio();
    this.leaveGameVoice();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.audioCtx) {
      const ctx = this.audioCtx;
      this.audioCtx = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }

  private flushPendingOutbound() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.pendingOutbound.length === 0) return;
    const queued = this.pendingOutbound.splice(0, this.pendingOutbound.length);
    for (const payload of queued) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // ignore transient send error
      }
    }
  }

  private openSocket() {
    if (!this.myUserUid) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const configuredBase = String(import.meta.env.VITE_API_BASE_URL || '').trim();
    const tokenQuery = this.token ? `?token=${encodeURIComponent(this.token)}` : '';
    let wsUrl: string;
    if (configuredBase && /^https?:\/\//i.test(configuredBase)) {
      const parsed = new URL(configuredBase);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${wsProto}//${parsed.host}/ws${tokenQuery}`;
    } else {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${proto}//${window.location.host}/ws${tokenQuery}`;
    }
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      const wasReconnect = this.hasOpenedOnce || this.reconnectAttempt > 0;
      this.hasOpenedOnce = true;
      this.reconnectAttempt = 0;
      if (wasReconnect && this.currentRoomId) {
        const alreadyQueuedJoin = this.pendingOutbound.some(
          (item) => item.type === 'room:join' && item.roomId === this.currentRoomId
        );
        if (!alreadyQueuedJoin) {
          this.send({ type: 'room:join', roomId: this.currentRoomId, isMuted: this.micMuted });
        }
        this.recoverActiveVoicePeers();
      }
      this.flushPendingOutbound();
      if (wasReconnect) {
        for (const fn of this.listeners) {
          try {
            fn({ type: 'ws:reconnected' });
          } catch {
            // ignore listener error
          }
        }
      }
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        await this.handleInternalRtcMessage(msg);
        for (const fn of this.listeners) fn(msg);
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.shouldReconnect) {
        if (this.reconnectTimer) {
          window.clearTimeout(this.reconnectTimer);
        }
        const baseDelay = Math.min(12_000, Math.round(1000 * Math.pow(1.5, this.reconnectAttempt)));
        const jitter = Math.floor(Math.random() * 700);
        this.reconnectAttempt = Math.min(8, this.reconnectAttempt + 1);
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), baseDelay + jitter);
      }
    };
  }

  public subscribe(fn: WsEventHandler): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return;
    }
    const type = String(payload.type || '');
    const queueable =
      type === 'room:join' ||
      type === 'room:leave' ||
      type === 'room:seat-take' ||
      type === 'room:seat-leave' ||
      type === 'room:mute' ||
      type.startsWith('room:pk-');
    if (queueable && this.shouldReconnect) {
      if (type === 'room:join') {
        this.pendingOutbound = this.pendingOutbound.filter((p) => p.type !== 'room:join');
      } else if (type === 'room:seat-take' || type === 'room:seat-leave') {
        this.pendingOutbound = this.pendingOutbound.filter(
          (p) => p.type !== 'room:seat-take' && p.type !== 'room:seat-leave'
        );
      } else if (type === 'room:mute') {
        this.pendingOutbound = this.pendingOutbound.filter((p) => p.type !== 'room:mute');
      }
      if (this.pendingOutbound.length < 24) {
        this.pendingOutbound.push(payload);
      }
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
        this.openSocket();
      }
    }
  }

  public async fetchVoiceRoomToken(
    roomId: string,
    authToken?: string | null,
    opts?: { seated?: boolean }
  ) {
    const token = authToken ?? this.token;
    const base = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
    const resp = await fetch(`${base}/api/rooms/${encodeURIComponent(roomId)}/voice-token`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ seated: Boolean(opts?.seated) }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      ok?: boolean;
      provider?: 'livekit' | 'agora' | 'webrtc';
      livekitConfigured?: boolean;
      turnConfigured?: boolean;
      managedTurnAvailable?: boolean;
      turnAvailable?: boolean;
      url?: string;
      token?: string;
      roomName?: string;
      identity?: string;
      publicId?: string;
      canPublish?: boolean;
      refreshAfterMs?: number;
      expiresAt?: string;
      iceServers?: RTCIceServer[];
    };
    if (data?.provider) {
      this.voiceTransportProvider = data.provider;
    }
    if (typeof data?.livekitConfigured === 'boolean') {
      this.livekitServerConfigured = data.livekitConfigured;
    } else if (data?.provider === 'livekit') {
      this.livekitServerConfigured = true;
    } else if (data?.provider === 'webrtc' || data?.provider === 'agora') {
      this.livekitServerConfigured = false;
    }
    const effectiveTurnAvailable = Boolean(
      data?.turnAvailable || data?.turnConfigured || data?.managedTurnAvailable
    );
    if (typeof data?.turnConfigured === 'boolean' || effectiveTurnAvailable) {
      this.turnConfigured = effectiveTurnAvailable;
    }
    if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
      this.rtcConfig = {
        iceServers: data.iceServers,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      };
    }
    if (data?.provider === 'livekit' && data.url && data.token) {
      this.livekitCredentials = {
        roomId,
        url: data.url,
        token: data.token,
        canPublish: Boolean(data.canPublish),
        iceServers: data.iceServers,
        turnAvailable: effectiveTurnAvailable,
        refreshAfterMs: data.refreshAfterMs,
        expiresAt: data.expiresAt,
        fetchedAtMs: Date.now(),
      };
    } else if (this.livekitCredentials?.roomId === roomId) {
      this.livekitCredentials = null;
    }
    this.logVoiceEvent(
      'connection',
      'info',
      `Voice transport token resolved: provider=${data?.provider || 'webrtc'}, turnConfigured=${this.turnConfigured}, canPublish=${Boolean(data?.canPublish)}`
    );
    return data;
  }

  public getDiagnostics() {
    const lkDiag = this.livekit.getDiagnostics();
    return {
      connected: Boolean(this.ws && this.ws.readyState === WebSocket.OPEN),
      reconnectAttempt: this.reconnectAttempt,
      currentRoomId: this.currentRoomId,
      currentMatchId: this.currentMatchId,
      voiceTransportProvider: this.voiceTransportProvider,
      turnConfigured: this.turnConfigured,
      livekitState: lkDiag.connectionState,
      livekitError: lkDiag.lastError,
      livekit: lkDiag,
      webrtc: {
        peerCount: this.peers.size,
        subscribedTrackCount: this.remoteAudioEls.size,
        micLive: this.isLocalMicLive(),
        packetLossPct: this.webrtcPacketLossPct,
        rttMs: this.webrtcRttMs,
        jitterMs: this.webrtcJitterMs,
        audioPlaybackBlocked: this.webrtcAudioPlaybackBlocked,
        lastMicError: this.lastMicError,
        lastPlaybackError: this.lastPlaybackError,
        events: [...this.voiceLogEvents],
      },
    };
  }

  public async unlockAudioPlayback() {
    let blocked = false;
    try {
      await this.livekit.unlockAudio();
      const ctx = this.ensureAudioContext();
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const effectiveVol = this.speakerMuted ? 0 : this.speakerVolume;
      for (const el of [...this.remoteAudioEls.values(), ...this.gameRemoteAudioEls.values()]) {
        el.muted = this.speakerMuted;
        el.volume = effectiveVol;
        if (!this.speakerMuted && el.paused && el.srcObject) {
          try {
            await el.play();
          } catch (err) {
            blocked = true;
            this.lastPlaybackError =
              err instanceof Error ? err.message : 'Browser blocked remote audio playback.';
          }
        }
      }
    } catch {
      blocked = true;
    }
    if (!blocked) {
      this.webrtcAudioPlaybackBlocked = false;
      this.lastPlaybackError = null;
    } else if (!this.speakerMuted) {
      this.webrtcAudioPlaybackBlocked = true;
    }
    this.emitAudioAlertState();
  }

  public setSpeakerMuted(muted: boolean) {
    this.speakerMuted = muted;
    this.livekit.setSpeakerMuted(muted);
    const effectiveVol = muted ? 0 : this.speakerVolume;
    for (const el of [...this.remoteAudioEls.values(), ...this.gameRemoteAudioEls.values()]) {
      el.muted = muted;
      el.volume = effectiveVol;
      if (!muted && el.paused && el.srcObject) {
        void el.play().catch((err) => {
          this.webrtcAudioPlaybackBlocked = true;
          this.lastPlaybackError = err instanceof Error ? err.message : 'Audio playback blocked.';
          this.emitAudioAlertState();
        });
      }
    }
    if (!muted) {
      void this.unlockAudioPlayback();
    } else {
      this.emitAudioAlertState();
    }
  }

  public setSpeakerVolume(volume: number) {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
    this.speakerVolume = clamped;
    this.livekit.setSpeakerVolume(clamped);
    const effectiveVol = this.speakerMuted ? 0 : clamped;
    for (const el of [...this.remoteAudioEls.values(), ...this.gameRemoteAudioEls.values()]) {
      el.volume = effectiveVol;
      if (!this.speakerMuted && clamped > 0 && el.paused && el.srcObject) {
        void el.play().catch(() => {});
      }
    }
  }

  public getSpeakerVolume(): number {
    return this.speakerVolume;
  }

  public isSpeakerMuted(): boolean {
    return this.speakerMuted;
  }

  private async acquireMicStream(): Promise<MediaStream | null> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.micCaptureBlocked = true;
      this.lastMicError = 'Microphone capture requires a secure HTTPS browser context.';
      this.logVoiceEvent('mic', 'warn', this.lastMicError);
      this.emitAudioAlertState();
      return null;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
            sampleRate: { ideal: 48_000 },
          },
        });
      } catch (constraintErr) {
        const constraintName = constraintErr instanceof DOMException ? constraintErr.name : '';
        if (constraintName === 'OverconstrainedError' || constraintName === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }
      this.micCaptureBlocked = false;
      this.lastMicError = null;
      this.logVoiceEvent('mic', 'info', 'Microphone capture acquired (AEC/NS/AGC enabled).');
      this.emitAudioAlertState();
      return stream;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      const isExpectedHardwareOrPerm =
        name === 'NotAllowedError' ||
        name === 'PermissionDeniedError' ||
        name === 'NotFoundError' ||
        name === 'DevicesNotFoundError';
      if (isExpectedHardwareOrPerm) {
        this.micCaptureBlocked = true;
      }
      const friendly =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission denied in browser settings.'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'No microphone hardware was detected on this device.'
            : err instanceof Error
              ? err.message
              : 'Unable to access microphone.';
      this.lastMicError = friendly;
      this.logVoiceEvent(
        'mic',
        isExpectedHardwareOrPerm ? 'warn' : 'error',
        `getUserMedia failed (${name || 'error'}): ${friendly}`
      );
      this.emitAudioAlertState();
      return null;
    }
  }

  private async ensureLocalMicStream(): Promise<MediaStream | null> {
    if (this.localStream && this.localStream.getAudioTracks().some((t) => t.readyState === 'live')) {
      return this.localStream;
    }
    if (this.localMicPromise) return this.localMicPromise;
    this.localMicPromise = (async () => {
      const stream = await this.acquireMicStream();
      if (!stream) return null;
      this.localStream = stream;
      this.disposeAnalyser(this.localAnalyser);
      this.localAnalyser = this.buildAnalyser(stream);
      return stream;
    })();
    try {
      return await this.localMicPromise;
    } finally {
      this.localMicPromise = null;
    }
  }

  private startStatsMonitor() {
    if (this.statsTimer !== null || typeof window === 'undefined') return;
    this.statsTimer = window.setInterval(() => {
      if (this.peers.size === 0) {
        this.stopStatsMonitor();
        return;
      }
      for (const pc of this.peers.values()) {
        if (pc.connectionState !== 'connected') continue;
        void (async () => {
          try {
            const stats = await pc.getStats();
            let worstFractionLost = 0;
            let maxRttMs = 0;
            let maxJitterMs = 0;
            stats.forEach((report) => {
              if (report.type === 'remote-inbound-rtp') {
                if (typeof report.fractionLost === 'number') {
                  worstFractionLost = Math.max(worstFractionLost, report.fractionLost);
                }
                if (typeof report.roundTripTime === 'number') {
                  maxRttMs = Math.max(maxRttMs, Math.round(report.roundTripTime * 1000));
                }
              }
              if (report.type === 'inbound-rtp' && report.kind === 'audio') {
                if (typeof report.jitter === 'number') {
                  maxJitterMs = Math.max(maxJitterMs, Math.round(report.jitter * 1000));
                }
              }
              if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
                maxRttMs = Math.max(maxRttMs, Math.round(report.currentRoundTripTime * 1000));
              }
            });
            this.webrtcPacketLossPct = Math.round(worstFractionLost * 1000) / 10;
            this.webrtcRttMs = maxRttMs;
            this.webrtcJitterMs = maxJitterMs;
            if (this.webrtcPacketLossPct >= 5) {
              this.logVoiceEvent(
                'quality',
                'warn',
                `High WebRTC packet loss: ${this.webrtcPacketLossPct}% (RTT=${maxRttMs}ms, jitter=${maxJitterMs}ms)`
              );
            }
            const targetBitrate =
              worstFractionLost > 0.06 ? 24_000 : worstFractionLost > 0.02 ? 32_000 : 48_000;
            for (const sender of pc.getSenders()) {
              if (sender.track?.kind !== 'audio') continue;
              const params = sender.getParameters();
              if (!params.encodings || params.encodings.length === 0) {
                params.encodings = [{}];
              }
              if (params.encodings[0].maxBitrate !== targetBitrate) {
                params.encodings[0].maxBitrate = targetBitrate;
                await sender.setParameters(params).catch(() => {});
              }
            }
          } catch {
            // ignore transient stats read error
          }
        })();
      }
    }, 5000);
  }

  private stopStatsMonitor() {
    if (this.statsTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private livekitTokenPromise: Promise<unknown> | null = null;
  private livekitTokenRoomId: string | null = null;

  public isLocalMicLive(): boolean {
    if (this.voiceTransportProvider === 'livekit' && this.livekit.isConnected()) {
      return this.livekit.isLocalMicLive();
    }
    if (this.micMuted || !this.localStream) return false;
    return this.localStream.getAudioTracks().some((t) => t.enabled && t.readyState === 'live');
  }

  /**
   * Serialized, coalescing audio transport sync for EVERYONE in the room:
   * - Unseated listeners receive live audio from seated speakers (receive-only).
   * - Seated speakers both capture/publish local microphone audio AND receive remote audio.
   * - Taking, leaving, or switching seats NEVER tears down an active LiveKit or WebRTC room connection.
   */
  public async syncRoomPeers(
    roomId: string,
    participantUids: string[],
    opts: { seated: boolean; muted: boolean; iceServers?: RTCIceServer[] }
  ): Promise<MediaStream | null> {
    if (this.syncInFlight) {
      this.queuedSyncArgs = { roomId, participantUids: [...participantUids], opts: { ...opts } };
      return this.syncInFlight;
    }

    const executeLoop = async (
      initialRoomId: string,
      initialParticipants: string[],
      initialOpts: { seated: boolean; muted: boolean; iceServers?: RTCIceServer[] }
    ): Promise<MediaStream | null> => {
      let result = await this.performSyncRoomPeers(initialRoomId, initialParticipants, initialOpts);
      while (this.queuedSyncArgs) {
        const next = this.queuedSyncArgs;
        this.queuedSyncArgs = null;
        result = await this.performSyncRoomPeers(next.roomId, next.participantUids, next.opts);
      }
      return result;
    };

    this.syncInFlight = executeLoop(roomId, participantUids, opts).finally(() => {
      this.syncInFlight = null;
    });
    return this.syncInFlight;
  }

  private async performSyncRoomPeers(
    roomId: string,
    participantUids: string[],
    opts: { seated: boolean; muted: boolean; iceServers?: RTCIceServer[] }
  ): Promise<MediaStream | null> {
    this.isCurrentlySeated = opts.seated;
    this.micMuted = opts.muted;
    this.lastRoomParticipantUids = [...participantUids];

    if (Array.isArray(opts.iceServers) && opts.iceServers.length > 0) {
      this.rtcConfig = {
        iceServers: opts.iceServers,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      };
    }

    // Deduplicated LiveKit token fetch per room (respects short-lived 15m TTL refresh window)
    const maxTokenAgeMs = Math.max(60_000, Number(this.livekitCredentials?.refreshAfterMs || 12 * 60_000));
    const tokenStale = Boolean(
      this.livekitCredentials && Date.now() - this.livekitCredentials.fetchedAtMs > maxTokenAgeMs
    );
    const needsToken =
      !this.livekitCredentials ||
      this.livekitCredentials.roomId !== roomId ||
      tokenStale ||
      (opts.seated && !this.livekitCredentials.canPublish && this.voiceTransportProvider === 'livekit');

    if (needsToken) {
      if (this.livekitTokenPromise && this.livekitTokenRoomId === roomId) {
        await this.livekitTokenPromise.catch(() => null);
      } else {
        this.livekitTokenRoomId = roomId;
        this.livekitTokenPromise = this.fetchVoiceRoomToken(roomId, this.token, {
          seated: opts.seated,
        }).catch(() => null);
        try {
          await this.livekitTokenPromise;
        } finally {
          this.livekitTokenPromise = null;
        }
      }
    }

    if (
      this.voiceTransportProvider === 'livekit' &&
      this.livekitCredentials &&
      this.livekitCredentials.roomId === roomId
    ) {
      this.currentRoomId = roomId;
      // Ensure zero duplicate WebRTC mesh peers when LiveKit SFU handles audio
      if (this.peers.size > 0) {
        this.stopStatsMonitor();
        for (const [peerUid, pc] of Array.from(this.peers.entries())) {
          this.cleanupRoomPeer(peerUid, pc);
        }
      }

      const wantLiveMic = opts.seated && !opts.muted;
      if (
        this.livekit.isActiveForRoom(roomId) &&
        this.livekit.isConnected() &&
        this.lastLiveKitSyncedState?.roomId === roomId &&
        this.lastLiveKitSyncedState.seated === opts.seated &&
        this.lastLiveKitSyncedState.muted === opts.muted &&
        this.lastLiveKitSyncedState.canPublish === this.livekitCredentials.canPublish &&
        (!wantLiveMic || this.livekit.isLocalMicLive() || this.livekit.isMicCaptureBlocked())
      ) {
        this.livekit.ensureSubscribedTracksAttached();
        return null;
      }

      const connectWithCurrentCreds = () => {
        const creds = this.livekitCredentials;
        if (!creds) return Promise.resolve(false);
        return this.livekit.connect({
          roomId,
          url: creds.url,
          token: creds.token,
          canPublish: creds.canPublish,
          seated: opts.seated,
          muted: opts.muted,
          speakerMuted: this.speakerMuted,
          speakerVolume: this.speakerVolume,
          iceServers: creds.iceServers,
          turnAvailable: creds.turnAvailable,
          refreshAfterMs: creds.refreshAfterMs,
          expiresAt: creds.expiresAt,
          onAudioPlaybackBlocked: () => {
            this.emitAudioAlertState();
          },
          onDiagnosticsChange: () => {
            this.emitAudioAlertState();
          },
          onRequestFreshToken: async (targetRoomId) => {
            const refreshed = await this.fetchVoiceRoomToken(targetRoomId, this.token, {
              seated: this.isCurrentlySeated,
            }).catch(() => null);
            if (refreshed?.provider === 'livekit' && refreshed.url && refreshed.token) {
              return {
                url: refreshed.url,
                token: refreshed.token,
                canPublish: Boolean(refreshed.canPublish),
                refreshAfterMs: refreshed.refreshAfterMs,
                expiresAt: refreshed.expiresAt,
              };
            }
            return null;
          },
        });
      };

      let connected = await connectWithCurrentCreds();
      if (!connected && this.livekitServerConfigured) {
        this.livekitCredentials = null;
        this.lastLiveKitSyncedState = null;
        const refreshed = await this.fetchVoiceRoomToken(roomId, this.token, {
          seated: opts.seated,
        }).catch(() => null);
        if (refreshed?.provider === 'livekit' && this.livekitCredentials) {
          connected = await connectWithCurrentCreds();
        }
      }
      if (connected) {
        const syncedCanPublish = Boolean(this.livekitCredentials?.canPublish);
        this.lastLiveKitSyncedState = {
          roomId,
          seated: opts.seated,
          muted: opts.muted,
          canPublish: syncedCanPublish,
        };
        this.emitAudioAlertState();
        return null;
      }
      this.livekitCredentials = null;
      this.lastLiveKitSyncedState = null;
      if (this.livekitServerConfigured) {
        // LiveKit is configured as primary SFU: never switch to 15-peer P2P WebRTC mesh on transient disconnect.
        this.logVoiceEvent(
          'connection',
          'warn',
          'LiveKit connection temporarily unavailable; retaining SFU mode awaiting network recovery.'
        );
        this.emitAudioAlertState();
        return null;
      }
    }

    if (this.livekitServerConfigured && this.voiceTransportProvider === 'livekit') {
      // LiveKit primary mode: do not spin up P2P WebRTC mesh peers while token is refreshing
      return null;
    }

    const activePeerSet = new Set(
      participantUids.filter((id) => Boolean(id) && id !== this.myUserUid)
    );
    const sortedPeers = Array.from(activePeerSet).sort();
    // Do NOT include opts.muted in topologyKey: mute toggles must never trigger WebRTC renegotiation
    const topologyKey = `${roomId}|${opts.seated ? 1 : 0}|${sortedPeers.join(',')}`;

    const needsMicCapture = opts.seated && !opts.muted && !this.micCaptureBlocked;
    const hasLiveLocalMic = Boolean(
      this.localStream && this.localStream.getAudioTracks().some((t) => t.readyState === 'live')
    );
    const allPeersPresent =
      this.peers.size === activePeerSet.size && sortedPeers.every((uid) => this.peers.has(uid));

    if (
      this.currentRoomId === roomId &&
      topologyKey === this.lastSyncedTopologyKey &&
      allPeersPresent &&
      (!needsMicCapture || hasLiveLocalMic)
    ) {
      if (this.localStream) {
        const shouldEnable = opts.seated && !opts.muted;
        for (const track of this.localStream.getAudioTracks()) {
          if (track.enabled !== shouldEnable) track.enabled = shouldEnable;
        }
      }
      return opts.seated ? this.localStream : null;
    }

    this.currentRoomId = roomId;
    this.lastSyncedTopologyKey = topologyKey;

    if (!this.speakerMuted) {
      const ctx = this.audioCtx;
      if (!ctx || ctx.state === 'suspended') {
        void this.unlockAudioPlayback();
      }
    }

    let stream: MediaStream | null = null;
    if (opts.seated) {
      if (needsMicCapture) {
        stream = await this.ensureLocalMicStream();
      } else if (this.localStream && this.localStream.getAudioTracks().some((t) => t.readyState === 'live')) {
        stream = this.localStream;
      }
      if (stream) {
        const shouldEnable = !opts.muted;
        for (const track of stream.getAudioTracks()) {
          if (track.enabled !== shouldEnable) track.enabled = shouldEnable;
        }
      }
    } else if (this.localStream) {
      // Unseated listeners mute outgoing audio immediately while keeping remote audio playback active
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = false;
      }
    }

    // Tear down peers who left the room
    for (const [peerUid, pc] of this.peers.entries()) {
      if (!activePeerSet.has(peerUid)) {
        this.cleanupRoomPeer(peerUid, pc);
      }
    }

    // Attach tracks / establish connections with active room peers
    for (const peerUid of activePeerSet) {
      const existingPc = this.peers.get(peerUid);
      if (!existingPc) {
        // Deterministic initiator avoids glare between two joining peers,
        // with a 2.2s symmetric reconciliation fallback if the lower-UID peer missed/joined late.
        if (!this.myUserUid || this.myUserUid < peerUid) {
          await this.createRoomPeerAndOffer(peerUid);
        } else if (!this.offerReconcileTimers.has(peerUid) && typeof window !== 'undefined') {
          const targetPeer = peerUid;
          const timerId = window.setTimeout(() => {
            this.offerReconcileTimers.delete(targetPeer);
            if (
              this.currentRoomId === roomId &&
              !this.peers.has(targetPeer) &&
              this.voiceTransportProvider !== 'livekit'
            ) {
              this.logVoiceEvent(
                'connection',
                'info',
                `Offer reconciliation triggered for peer ${targetPeer}.`
              );
              void this.createRoomPeerAndOffer(targetPeer);
            }
          }, 2200);
          this.offerReconcileTimers.set(targetPeer, timerId);
        }
      } else if (stream) {
        const audioTrack = stream.getAudioTracks()[0];
        if (!audioTrack) continue;
        let needsRenegotiate = false;
        const audioTransceivers = existingPc
          .getTransceivers()
          .filter(
            (t) =>
              t.mid !== null ||
              t.sender?.track?.kind === 'audio' ||
              t.receiver?.track?.kind === 'audio'
          );
        const reusable = audioTransceivers[0];
        if (reusable) {
          if (reusable.sender.track !== audioTrack) {
            await reusable.sender.replaceTrack(audioTrack).catch(() => {});
          }
          if (reusable.direction !== 'sendrecv') {
            reusable.direction = 'sendrecv';
            needsRenegotiate = true;
          }
        } else {
          const senderWithTrack = existingPc.getSenders().find((s) => s.track?.kind === 'audio');
          if (senderWithTrack) {
            if (senderWithTrack.track !== audioTrack) {
              await senderWithTrack.replaceTrack(audioTrack).catch(() => {});
            }
          } else {
            existingPc.addTrack(audioTrack, stream);
            needsRenegotiate = true;
          }
        }
        if (needsRenegotiate) {
          if (existingPc.signalingState === 'stable') {
            await this.renegotiateRoomPeer(peerUid, existingPc);
          } else {
            this.pendingRenegotiate.add(peerUid);
          }
        }
      } else {
        // Unseated listener: mute outgoing audio cleanly without breaking incoming audio m-line
        for (const t of existingPc.getTransceivers()) {
          if (t.sender?.track?.kind === 'audio' && t.sender.track.enabled) {
            t.sender.track.enabled = false;
          }
        }
      }
    }

    if (this.peers.size > 0) {
      this.startStatsMonitor();
    } else {
      this.stopStatsMonitor();
    }

    return stream;
  }

  /**
   * Unpublishes/mutes the local microphone when stepping down from a seat
   * WITHOUT tearing down remote audio playback so audience listeners continue hearing speakers.
   */
  public stopLocalMicOnly() {
    this.isCurrentlySeated = false;
    this.micMuted = true;
    this.lastSyncedTopologyKey = '';
    if (this.lastLiveKitSyncedState) {
      this.lastLiveKitSyncedState = {
        ...this.lastLiveKitSyncedState,
        seated: false,
        muted: true,
      };
    }
    if (this.voiceTransportProvider === 'livekit') {
      void this.livekit.updateSeatPublishState(false, true);
    }
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = false;
      }
    }
  }

  public async enableMicAndBroadcast(roomId: string, participantUids: string[]): Promise<MediaStream | null> {
    this.micCaptureBlocked = false;
    this.livekit.clearMicCaptureBlock();
    return this.syncRoomPeers(roomId, participantUids, { seated: true, muted: false });
  }

  public syncLocalMicMuteState(muted: boolean) {
    this.micMuted = muted;
    if (!muted) {
      this.micCaptureBlocked = false;
      this.livekit.clearMicCaptureBlock();
    }
    if (this.lastLiveKitSyncedState) {
      this.lastLiveKitSyncedState = {
        ...this.lastLiveKitSyncedState,
        seated: this.isCurrentlySeated,
        muted,
      };
    }
    if (this.voiceTransportProvider === 'livekit') {
      void this.livekit.setMicMuted(muted, this.isCurrentlySeated);
    }
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = this.isCurrentlySeated && !muted;
      }
    }
  }

  public setMicMuted(muted: boolean) {
    this.syncLocalMicMuteState(muted);
    this.send({ type: 'room:mute', isMuted: muted });
  }

  private cleanupRoomPeer(peerUid: string, pc?: RTCPeerConnection) {
    const reconcileTimer = this.offerReconcileTimers.get(peerUid);
    if (reconcileTimer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(reconcileTimer);
      this.offerReconcileTimers.delete(peerUid);
    }
    const conn = pc ?? this.peers.get(peerUid);
    if (conn) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.peers.delete(peerUid);
    this.pendingIce.delete(peerUid);
    this.pendingRenegotiate.delete(peerUid);
    this.lastIceRestartAt.delete(peerUid);
    this.peerStreamRefs.delete(peerUid);
    const audio = this.remoteAudioEls.get(peerUid);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      this.remoteAudioEls.delete(peerUid);
    }
    this.disposeAnalyser(this.remoteAnalysers.get(peerUid));
    this.remoteAnalysers.delete(peerUid);
  }

  public leaveVoiceAudio() {
    void this.livekit.disconnect();
    this.livekitCredentials = null;
    this.lastLiveKitSyncedState = null;
    this.livekitServerConfigured = false;
    this.lastRoomParticipantUids = [];
    this.stopStatsMonitor();
    if (typeof window !== 'undefined') {
      for (const t of this.offerReconcileTimers.values()) {
        window.clearTimeout(t);
      }
    }
    this.offerReconcileTimers.clear();
    for (const [peerUid, pc] of Array.from(this.peers.entries())) {
      this.cleanupRoomPeer(peerUid, pc);
    }
    this.peers.clear();
    this.pendingIce.clear();
    this.pendingRenegotiate.clear();
    this.lastIceRestartAt.clear();
    this.peerStreamRefs.clear();
    this.remoteAnalysers.clear();
    this.disposeAnalyser(this.localAnalyser);
    this.localAnalyser = null;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.currentRoomId = null;
    this.isCurrentlySeated = false;
    this.lastSyncedTopologyKey = '';
    this.queuedSyncArgs = null;
    this.micMuted = false;
    this.micCaptureBlocked = false;
    this.webrtcAudioPlaybackBlocked = false;
    this.lastMicError = null;
    this.lastPlaybackError = null;
    this.webrtcPacketLossPct = 0;
    this.webrtcRttMs = 0;
    this.webrtcJitterMs = 0;
    this.emitAudioAlertState();
  }

  private getOrCreateRoomPeer(peerUid: string, forAnswer = false): RTCPeerConnection {
    if (forAnswer) {
      const reconcileTimer = this.offerReconcileTimers.get(peerUid);
      if (reconcileTimer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(reconcileTimer);
        this.offerReconcileTimers.delete(peerUid);
      }
    }
    const existing = this.peers.get(peerUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(this.rtcConfig);
    this.peers.set(peerUid, pc);

    // Only pre-create audio transceiver when we are the offerer; answerers bind onto the offered transceiver
    if (!forAnswer) {
      if (this.isCurrentlySeated && this.localStream) {
        const track = this.localStream.getAudioTracks()[0];
        if (track) {
          pc.addTrack(track, this.localStream);
        } else {
          try {
            pc.addTransceiver('audio', { direction: 'recvonly' });
          } catch {
            // Fallback to offerToReceiveAudio
          }
        }
      } else {
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {
          // Fallback to offerToReceiveAudio
        }
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.currentRoomId) {
        this.send({
          type: 'rtc:ice-candidate',
          targetUid: peerUid,
          candidate: e.candidate,
        });
      }
    };

    pc.onsignalingstatechange = () => {
      if (pc.signalingState === 'stable' && this.pendingRenegotiate.has(peerUid)) {
        this.pendingRenegotiate.delete(peerUid);
        void this.renegotiateRoomPeer(peerUid, pc);
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        this.tryRestartPeerIce(peerUid, pc, false);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected') {
        this.tryRestartPeerIce(peerUid, pc, false);
      } else if (pc.connectionState === 'failed') {
        try {
          this.tryRestartPeerIce(peerUid, pc, true);
        } catch {
          this.cleanupRoomPeer(peerUid, pc);
        }
      } else if (pc.connectionState === 'closed') {
        this.cleanupRoomPeer(peerUid, pc);
      }
    };

    pc.ontrack = (e) => {
      if (e.track.kind !== 'audio') return;
      try {
        const rx = e.receiver as RTCRtpReceiver & { playoutDelayHint?: number };
        if (rx && 'playoutDelayHint' in rx) {
          rx.playoutDelayHint = 0.06;
        }
      } catch {
        // ignore unsupported browser hint
      }
      const stream = e.streams[0] || new MediaStream([e.track]);
      this.logVoiceEvent('subscription', 'info', `Subscribed WebRTC remote audio for peer ${peerUid}`);

      let audio = this.remoteAudioEls.get(peerUid);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.style.display = 'none';
        document.body.appendChild(audio);
        this.remoteAudioEls.set(peerUid, audio);
      }
      audio.muted = this.speakerMuted;
      audio.volume = this.speakerMuted ? 0 : this.speakerVolume;
      if (audio.srcObject !== stream) {
        audio.srcObject = stream;
      }
      if (!this.speakerMuted && audio.paused) {
        void audio.play().catch((err) => {
          const msg = err instanceof Error ? err.message : 'Browser blocked remote audio playback.';
          this.webrtcAudioPlaybackBlocked = true;
          this.lastPlaybackError = msg;
          this.logVoiceEvent('playback', 'warn', `WebRTC audio.play() blocked for ${peerUid}: ${msg}`);
          this.emitAudioAlertState();
        });
      }

      e.track.onunmute = () => {
        if (!this.speakerMuted && audio && audio.paused) {
          void audio.play().catch((err) => {
            const msg = err instanceof Error ? err.message : 'Audio playback blocked.';
            this.webrtcAudioPlaybackBlocked = true;
            this.lastPlaybackError = msg;
            this.emitAudioAlertState();
          });
        }
      };

      if (this.peerStreamRefs.get(peerUid) !== stream) {
        this.peerStreamRefs.set(peerUid, stream);
        this.disposeAnalyser(this.remoteAnalysers.get(peerUid));
        const analyser = this.buildAnalyser(stream);
        if (analyser) {
          this.remoteAnalysers.set(peerUid, analyser);
        }
      }
    };

    return pc;
  }

  private async renegotiateRoomPeer(peerUid: string, pc: RTCPeerConnection) {
    if (pc.signalingState !== 'stable') {
      this.pendingRenegotiate.add(peerUid);
      return;
    }
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      const tunedSdp = optimizeOpusSdp(offer.sdp);
      await pc.setLocalDescription({ type: offer.type, sdp: tunedSdp });
      this.send({ type: 'rtc:offer', targetUid: peerUid, sdp: pc.localDescription });
    } catch {
      // Ignore transient renegotiation failure
    }
  }

  private async createRoomPeerAndOffer(peerUid: string) {
    const pc = this.getOrCreateRoomPeer(peerUid);
    await this.renegotiateRoomPeer(peerUid, pc);
  }

  private async flushIceQueue(queueMap: Map<string, RTCIceCandidateInit[]>, peerUid: string, pc: RTCPeerConnection) {
    const queued = queueMap.get(peerUid);
    if (!queued || queued.length === 0) return;
    queueMap.delete(peerUid);
    for (const c of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
  }

  // ------------------------------------------------------------------
  // IN-GAME WEBRTC LIVE VOICE CHAT
  // ------------------------------------------------------------------
  public async joinGameVoice(matchId: string): Promise<boolean> {
    this.currentMatchId = matchId;
    await this.unlockAudioPlayback();
    if (!this.gameLocalStream) {
      this.gameLocalStream = await this.acquireMicStream();
      if (!this.gameLocalStream) return false;
    }
    for (const track of this.gameLocalStream.getAudioTracks()) {
      track.enabled = true;
    }
    this.send({ type: 'game:voice-join', matchId, muted: false });
    return true;
  }

  public setGameMicMuted(matchId: string, muted: boolean) {
    if (this.gameLocalStream) {
      for (const track of this.gameLocalStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
    this.send({ type: 'game:voice-mute', matchId, muted });
  }

  public leaveGameVoice(matchId?: string) {
    const targetMatch = matchId || this.currentMatchId;
    if (targetMatch) {
      this.send({ type: 'game:voice-leave', matchId: targetMatch });
    }
    for (const pc of this.gamePeers.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    this.gamePeers.clear();
    this.gamePendingIce.clear();
    for (const el of this.gameRemoteAudioEls.values()) {
      el.srcObject = null;
      el.remove();
    }
    this.gameRemoteAudioEls.clear();
    if (this.gameLocalStream) {
      this.gameLocalStream.getTracks().forEach((t) => t.stop());
      this.gameLocalStream = null;
    }
    this.currentMatchId = null;
  }

  private getOrCreateGamePeer(matchId: string, peerUid: string): RTCPeerConnection {
    const existing = this.gamePeers.get(peerUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(this.rtcConfig);
    this.gamePeers.set(peerUid, pc);

    if (this.gameLocalStream) {
      for (const track of this.gameLocalStream.getTracks()) {
        pc.addTrack(track, this.gameLocalStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.send({
          type: 'game:rtc-ice-candidate',
          matchId,
          targetUid: peerUid,
          candidate: e.candidate,
        });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      let audio = this.gameRemoteAudioEls.get(peerUid);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.style.display = 'none';
        document.body.appendChild(audio);
        this.gameRemoteAudioEls.set(peerUid, audio);
      }
      audio.muted = this.speakerMuted;
      audio.volume = this.speakerMuted ? 0 : this.speakerVolume;
      if (audio.srcObject !== stream) {
        audio.srcObject = stream;
      }
      if (!this.speakerMuted && audio.paused) {
        void audio.play().catch(() => {});
      }
    };

    return pc;
  }

  private async handleInternalRtcMessage(msg: Record<string, unknown>) {
    const type = String(msg.type || '');

    if (type === 'welcome' && (msg.publicId || msg.userUid)) {
      this.myUserUid = String(msg.publicId || msg.userUid);
      return;
    }

    if (type === 'game:voice-peers') {
      const matchId = String(msg.matchId || '');
      if (!matchId || matchId !== this.currentMatchId || !this.gameLocalStream) return;
      const peers = Array.isArray(msg.peers) ? (msg.peers as Array<{ publicId?: string }>) : [];
      const activeIds = new Set(peers.map((p) => String(p.publicId || '')).filter(Boolean));

      for (const [peerUid, pc] of this.gamePeers.entries()) {
        if (!activeIds.has(peerUid)) {
          pc.close();
          this.gamePeers.delete(peerUid);
          const audio = this.gameRemoteAudioEls.get(peerUid);
          if (audio) {
            audio.srcObject = null;
            audio.remove();
            this.gameRemoteAudioEls.delete(peerUid);
          }
        }
      }

      for (const peerUid of activeIds) {
        if (peerUid !== this.myUserUid && !this.gamePeers.has(peerUid)) {
          if (!this.myUserUid || this.myUserUid < peerUid) {
            const pc = this.getOrCreateGamePeer(matchId, peerUid);
            const offer = await pc.createOffer({ offerToReceiveAudio: true });
            await pc.setLocalDescription(offer);
            this.send({ type: 'game:rtc-offer', matchId, targetUid: peerUid, sdp: pc.localDescription });
          }
        }
      }
      return;
    }

    const fromUid = String(msg.fromUid || '');
    if (!fromUid) return;

    if (type === 'rtc:offer' && msg.sdp) {
      const pc = this.getOrCreateRoomPeer(fromUid, true);
      const polite = !this.myUserUid || this.myUserUid < fromUid;
      if (pc.signalingState !== 'stable') {
        if (!polite) return;
        await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }
      const rawOffer = msg.sdp as RTCSessionDescriptionInit;
      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: rawOffer.type, sdp: optimizeOpusSdp(rawOffer.sdp) })
      );
      await this.flushIceQueue(this.pendingIce, fromUid, pc);

      // Attach local audio track cleanly onto the negotiated audio transceiver (prevents duplicate m-lines)
      const localAudioTrack =
        this.isCurrentlySeated && this.localStream
          ? this.localStream.getAudioTracks().find((t) => t.readyState === 'live')
          : undefined;
      const audioTransceiver = pc
        .getTransceivers()
        .find((t) => t.receiver?.track?.kind === 'audio' || t.sender?.track?.kind === 'audio');
      if (audioTransceiver) {
        if (localAudioTrack) {
          if (audioTransceiver.sender.track !== localAudioTrack) {
            await audioTransceiver.sender.replaceTrack(localAudioTrack).catch(() => {});
          }
          audioTransceiver.direction = 'sendrecv';
        } else {
          audioTransceiver.direction = 'recvonly';
        }
      } else if (localAudioTrack && this.localStream) {
        pc.addTrack(localAudioTrack, this.localStream);
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription({ type: answer.type, sdp: optimizeOpusSdp(answer.sdp) });
      this.send({ type: 'rtc:answer', targetUid: fromUid, sdp: pc.localDescription });
    } else if (type === 'rtc:answer' && msg.sdp) {
      const pc = this.peers.get(fromUid);
      if (pc && pc.signalingState !== 'stable') {
        const rawAnswer = msg.sdp as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(
          new RTCSessionDescription({ type: rawAnswer.type, sdp: optimizeOpusSdp(rawAnswer.sdp) })
        );
        await this.flushIceQueue(this.pendingIce, fromUid, pc);
      }
    } else if (type === 'rtc:ice-candidate' && msg.candidate) {
      const pc = this.peers.get(fromUid);
      const cand = msg.candidate as RTCIceCandidateInit;
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      } else {
        const list = this.pendingIce.get(fromUid) || [];
        list.push(cand);
        this.pendingIce.set(fromUid, list);
      }
    } else if (type === 'game:rtc-offer' && msg.sdp) {
      const matchId = String(msg.matchId || '');
      if (!matchId) return;
      const pc = this.getOrCreateGamePeer(matchId, fromUid);
      const polite = !this.myUserUid || this.myUserUid < fromUid;
      if (pc.signalingState !== 'stable') {
        if (!polite) return;
        await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }
      const rawOffer = msg.sdp as RTCSessionDescriptionInit;
      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: rawOffer.type, sdp: optimizeOpusSdp(rawOffer.sdp) })
      );
      await this.flushIceQueue(this.gamePendingIce, fromUid, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription({ type: answer.type, sdp: optimizeOpusSdp(answer.sdp) });
      this.send({ type: 'game:rtc-answer', matchId, targetUid: fromUid, sdp: pc.localDescription });
    } else if (type === 'game:rtc-answer' && msg.sdp) {
      const pc = this.gamePeers.get(fromUid);
      if (pc && pc.signalingState !== 'stable') {
        const rawAnswer = msg.sdp as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(
          new RTCSessionDescription({ type: rawAnswer.type, sdp: optimizeOpusSdp(rawAnswer.sdp) })
        );
        await this.flushIceQueue(this.gamePendingIce, fromUid, pc);
      }
    } else if (type === 'game:rtc-ice-candidate' && msg.candidate) {
      const pc = this.gamePeers.get(fromUid);
      const cand = msg.candidate as RTCIceCandidateInit;
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      } else {
        const list = this.gamePendingIce.get(fromUid) || [];
        list.push(cand);
        this.gamePendingIce.set(fromUid, list);
      }
    }
  }
}

export const ogRealtime = new OgRealtimeClient();
