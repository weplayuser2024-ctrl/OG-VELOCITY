import crypto from 'crypto';
import { ensureTableWithAdminFallback, pool } from '../src/db/index.ts';

export interface FcmMetrics {
  configured: boolean;
  projectId: string | null;
  sentCount: number;
  failedCount: number;
  prunedTokenCount: number;
  lastError: string | null;
}

interface FcmConfig {
  configured: boolean;
  projectId: string;
  clientEmail: string;
  privateKey: string;
  missing: string[];
}

function isPlaceholder(v?: string | null): boolean {
  const s = (v || '').trim();
  return !s || /^(MY_|YOUR_|EXAMPLE_|<|change-me|placeholder)/i.test(s);
}

export function getFcmConfig(): FcmConfig {
  const projectId = (process.env.FCM_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FCM_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FCM_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

  const missing: string[] = [];
  if (isPlaceholder(projectId)) missing.push('FCM_PROJECT_ID');
  if (isPlaceholder(clientEmail)) missing.push('FCM_CLIENT_EMAIL');
  if (isPlaceholder(privateKey) || !privateKey.includes('BEGIN PRIVATE KEY')) {
    missing.push('FCM_PRIVATE_KEY');
  }

  return {
    configured: missing.length === 0,
    projectId,
    clientEmail,
    privateKey,
    missing,
  };
}

class FcmPushService {
  private tableEnsured = false;
  private cachedAccessToken: { token: string; expiresAtMs: number } | null = null;
  private sentCount = 0;
  private failedCount = 0;
  private prunedTokenCount = 0;
  private lastError: string | null = null;

  public async ensureTable(): Promise<void> {
    if (this.tableEnsured) return;
    try {
      await ensureTableWithAdminFallback(
        'push_device_tokens',
        `
        CREATE TABLE IF NOT EXISTS public.push_device_tokens (
          id serial PRIMARY KEY,
          user_uid text NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
          token text NOT NULL UNIQUE,
          platform text NOT NULL DEFAULT 'android',
          device_info text,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS push_device_tokens_user_idx
          ON public.push_device_tokens (user_uid, updated_at DESC);
      `
      );
      this.tableEnsured = true;
    } catch {
      // Non-fatal if DB role has read/write only and migration script creates the table
    }
  }

  public async registerDeviceToken(params: {
    userUid: string;
    token: string;
    platform: 'android' | 'web' | 'ios';
    deviceInfo?: string;
  }): Promise<void> {
    const cleanToken = params.token.trim();
    if (cleanToken.length < 20 || cleanToken.length > 512) {
      throw new Error('Invalid push notification token format.');
    }
    await this.ensureTable();
    await pool.query(
      `
      INSERT INTO public.push_device_tokens (user_uid, token, platform, device_info, updated_at)
      VALUES ($1, $2, $3, $4, now())
      ON CONFLICT (token) DO UPDATE
        SET user_uid = EXCLUDED.user_uid,
            platform = EXCLUDED.platform,
            device_info = EXCLUDED.device_info,
            updated_at = now()
      `,
      [params.userUid, cleanToken, params.platform, (params.deviceInfo || '').slice(0, 200) || null]
    );
  }

  public async unregisterDeviceToken(userUid: string, token: string): Promise<void> {
    const cleanToken = token.trim();
    if (!cleanToken) return;
    await this.ensureTable();
    await pool.query(
      `DELETE FROM public.push_device_tokens WHERE user_uid = $1 AND token = $2`,
      [userUid, cleanToken]
    );
  }

  private async getOAuthAccessToken(cfg: FcmConfig): Promise<string> {
    const now = Date.now();
    if (this.cachedAccessToken && this.cachedAccessToken.expiresAtMs - 60_000 > now) {
      return this.cachedAccessToken.token;
    }

    const iat = Math.floor(now / 1000);
    const exp = iat + 3600;
    const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claimB64 = Buffer.from(
      JSON.stringify({
        iss: cfg.clientEmail,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat,
        exp,
      })
    ).toString('base64url');

    const unsigned = `${headerB64}.${claimB64}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    signer.end();
    const signature = signer.sign(cfg.privateKey, 'base64url');
    const assertion = `${unsigned}.${signature}`;

    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new Error(`FCM OAuth token exchange failed (HTTP ${resp.status}): ${body.slice(0, 140)}`);
    }
    const data = (await resp.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error('FCM OAuth response missing access_token');
    }
    this.cachedAccessToken = {
      token: data.access_token,
      expiresAtMs: now + Math.max(300, Number(data.expires_in || 3600)) * 1000,
    };
    return data.access_token;
  }

  public async sendToUser(params: {
    userUid: string;
    title: string;
    body: string;
    data?: Record<string, string>;
    channelId?: string;
  }): Promise<{ sent: number; skippedReason?: string }> {
    const cfg = getFcmConfig();
    if (!cfg.configured) {
      return { sent: 0, skippedReason: 'FCM_NOT_CONFIGURED' };
    }

    await this.ensureTable();
    let rows: Array<{ token: string; platform: string }> = [];
    try {
      const res = await pool.query<{ token: string; platform: string }>(
        `SELECT token, platform FROM public.push_device_tokens WHERE user_uid = $1 ORDER BY updated_at DESC LIMIT 6`,
        [params.userUid]
      );
      rows = res.rows;
    } catch {
      return { sent: 0, skippedReason: 'DB_TOKEN_LOOKUP_UNAVAILABLE' };
    }

    if (rows.length === 0) {
      return { sent: 0, skippedReason: 'NO_REGISTERED_TOKENS' };
    }

    let accessToken: string;
    try {
      accessToken = await this.getOAuthAccessToken(cfg);
    } catch (err) {
      this.failedCount += 1;
      this.lastError = err instanceof Error ? err.message : 'FCM OAuth error';
      return { sent: 0, skippedReason: 'FCM_OAUTH_ERROR' };
    }

    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/messages:send`;
    let sent = 0;

    await Promise.all(
      rows.map(async (row) => {
        try {
          const payload = {
            message: {
              token: row.token,
              notification: {
                title: params.title.slice(0, 120),
                body: params.body.slice(0, 240),
              },
              data: params.data || {},
              android: {
                priority: 'HIGH',
                notification: {
                  channel_id: params.channelId || 'zayro_social',
                  sound: 'default',
                },
              },
            },
          };

          const resp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          });
          if (resp.ok) {
            sent += 1;
            this.sentCount += 1;
            this.lastError = null;
          } else {
            const text = await resp.text().catch(() => '');
            this.failedCount += 1;
            this.lastError = `HTTP ${resp.status}: ${text.slice(0, 120)}`;
            if (resp.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/i.test(text)) {
              this.prunedTokenCount += 1;
              await pool
                .query(`DELETE FROM public.push_device_tokens WHERE token = $1`, [row.token])
                .catch(() => {});
            }
          }
        } catch (err) {
          this.failedCount += 1;
          this.lastError = err instanceof Error ? err.message : 'FCM network error';
        }
      })
    );

    return { sent };
  }

  public getMetrics(): FcmMetrics {
    const cfg = getFcmConfig();
    return {
      configured: cfg.configured,
      projectId: cfg.configured ? cfg.projectId : null,
      sentCount: this.sentCount,
      failedCount: this.failedCount,
      prunedTokenCount: this.prunedTokenCount,
      lastError: this.lastError,
    };
  }
}

export const fcmPush = new FcmPushService();
