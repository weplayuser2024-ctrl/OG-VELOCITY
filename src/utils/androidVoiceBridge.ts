interface NativeVoiceServiceBridge {
  start?: (roomTitle: string) => void;
  stop?: () => void;
  isNativeAndroid?: () => boolean;
}

declare global {
  interface Window {
    ZayroVoiceService?: NativeVoiceServiceBridge;
  }
}

export function isNativeAndroidVoiceBridgeAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.ZayroVoiceService?.start === 'function';
}

export function startAndroidVoiceService(roomTitle = 'ZAYRO Live Voice Room'): void {
  try {
    if (typeof window !== 'undefined' && typeof window.ZayroVoiceService?.start === 'function') {
      window.ZayroVoiceService.start(roomTitle.slice(0, 80));
    }
  } catch {
    // ignore WebView bridge failure on non-Android environments
  }
}

export function stopAndroidVoiceService(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.ZayroVoiceService?.stop === 'function') {
      window.ZayroVoiceService.stop();
    }
  } catch {
    // ignore WebView bridge failure
  }
}

export async function registerPushDeviceToken(
  token: string,
  platform: 'android' | 'web' | 'ios' = 'android',
  deviceLabel?: string,
  authToken?: string | null
): Promise<boolean> {
  if (!token || token.trim().length < 20) return false;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const resp = await fetch('/api/push/register', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        token: token.trim(),
        platform,
        deviceLabel:
          deviceLabel || (typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 100) : 'device'),
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export function reportVoiceQualityTelemetry(
  payload: {
    roomId: string;
    rttMs: number;
    jitterMs: number;
    packetLossPct: number;
    usingTurnRelay: boolean;
    quality: 'excellent' | 'good' | 'poor' | 'unknown';
  },
  authToken?: string | null
): void {
  if (typeof fetch === 'undefined') return;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  void fetch('/api/voice/quality-telemetry', {
    method: 'POST',
    credentials: 'include',
    keepalive: true,
    headers,
    body: JSON.stringify(payload),
  }).catch(() => {});
}
