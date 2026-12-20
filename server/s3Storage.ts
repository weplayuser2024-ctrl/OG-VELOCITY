import crypto from 'crypto';

export interface S3StorageConfig {
  configured: boolean;
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string | null;
  forcePathStyle: boolean;
  missing: string[];
}

export interface S3StorageMetrics {
  configured: boolean;
  mode: 's3' | 'postgres-fallback';
  bucket: string | null;
  region: string | null;
  publicCdnEnabled: boolean;
  uploadedCount: number;
  downloadedCount: number;
  failedCount: number;
  lastError: string | null;
}

function isPlaceholder(val?: string | null): boolean {
  const s = (val || '').trim();
  if (!s) return true;
  return /^(MY_|YOUR_|EXAMPLE_|<|change-me|placeholder)/i.test(s);
}

export function getS3StorageConfig(): S3StorageConfig {
  const endpoint = (process.env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  const bucket = (process.env.S3_BUCKET || '').trim();
  const region = (process.env.S3_REGION || 'ap-south-1').trim();
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  const rawPublic = (process.env.S3_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  const publicBaseUrl = rawPublic && !isPlaceholder(rawPublic) ? rawPublic : null;
  const forcePathStyle =
    String(process.env.S3_FORCE_PATH_STYLE || 'true').toLowerCase() !== 'false';

  const missing: string[] = [];
  if (isPlaceholder(endpoint)) missing.push('S3_ENDPOINT');
  if (isPlaceholder(bucket)) missing.push('S3_BUCKET');
  if (isPlaceholder(accessKeyId)) missing.push('S3_ACCESS_KEY_ID');
  if (isPlaceholder(secretAccessKey)) missing.push('S3_SECRET_ACCESS_KEY');

  return {
    configured: missing.length === 0,
    endpoint,
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
    forcePathStyle,
    missing,
  };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map((seg) =>
      encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    )
    .join('/');
}

function buildS3Target(cfg: S3StorageConfig, key: string): { url: URL; canonicalUri: string } {
  const base = new URL(cfg.endpoint);
  const cleanKey = key.replace(/^\/+/, '');
  const encodedKey = encodeS3Path(cleanKey);

  if (cfg.forcePathStyle) {
    const basePath = base.pathname.replace(/\/+$/, '');
    const canonicalUri = `${basePath}/${encodeURIComponent(cfg.bucket)}/${encodedKey}`;
    const url = new URL(`${base.origin}${canonicalUri}`);
    return { url, canonicalUri };
  }

  const host = `${cfg.bucket}.${base.host}`;
  const canonicalUri = `/${encodedKey}`;
  const url = new URL(`${base.protocol}//${host}${canonicalUri}`);
  return { url, canonicalUri };
}

function signAwsV4Headers(params: {
  cfg: S3StorageConfig;
  method: 'PUT' | 'GET' | 'HEAD' | 'DELETE';
  url: URL;
  canonicalUri: string;
  payloadHash: string;
  contentType?: string;
  cacheControl?: string;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const headers: Record<string, string> = {
    host: params.url.host,
    'x-amz-content-sha256': params.payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headers['content-type'] = params.contentType;
  }
  if (params.cacheControl) {
    headers['cache-control'] = params.cacheControl;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k].trim()}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    params.method,
    params.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    params.payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.cfg.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.cfg.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  headers['authorization'] =
    `AWS4-HMAC-SHA256 Credential=${params.cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return headers;
}

export function extFromMimeType(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m === 'image/png') return 'png';
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpg';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/gif') return 'gif';
  if (m === 'video/mp4') return 'mp4';
  if (m === 'video/webm') return 'webm';
  if (m === 'audio/mpeg' || m === 'audio/mp3') return 'mp3';
  if (m === 'audio/mp4' || m === 'audio/m4a' || m === 'audio/x-m4a') return 'm4a';
  if (m === 'audio/ogg') return 'ogg';
  if (m === 'audio/wav' || m === 'audio/x-wav') return 'wav';
  if (m === 'audio/aac' || m === 'audio/aacp') return 'aac';
  if (m === 'audio/webm') return 'weba';
  return 'bin';
}

export function folderFromMimeType(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m.startsWith('audio/')) return 'music';
  if (m.startsWith('video/')) return 'videos';
  if (m === 'image/gif') return 'animations';
  return 'images';
}

class S3ObjectStorageService {
  private uploadedCount = 0;
  private downloadedCount = 0;
  private failedCount = 0;
  private lastError: string | null = null;

  public isConfigured(): boolean {
    return getS3StorageConfig().configured;
  }

  public async putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ key: string; publicUrl: string | null }> {
    const cfg = getS3StorageConfig();
    if (!cfg.configured) {
      throw new Error(`S3 storage not configured (missing: ${cfg.missing.join(', ')})`);
    }
    const { url, canonicalUri } = buildS3Target(cfg, params.key);
    const payloadHash = sha256Hex(params.body);
    const cacheControl = params.cacheControl || 'public, max-age=31536000, immutable';
    const headers = signAwsV4Headers({
      cfg,
      method: 'PUT',
      url,
      canonicalUri,
      payloadHash,
      contentType: params.contentType,
      cacheControl,
    });

    try {
      const resp = await fetch(url.toString(), {
        method: 'PUT',
        headers,
        body: new Uint8Array(params.body),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        throw new Error(`S3 PUT failed (HTTP ${resp.status}): ${text.slice(0, 180)}`);
      }
      this.uploadedCount += 1;
      this.lastError = null;
      const cleanKey = params.key.replace(/^\/+/, '');
      const publicUrl = cfg.publicBaseUrl ? `${cfg.publicBaseUrl}/${cleanKey}` : null;
      return { key: cleanKey, publicUrl };
    } catch (err) {
      this.failedCount += 1;
      this.lastError = err instanceof Error ? err.message : 'S3 upload failed';
      throw err;
    }
  }

  public async getObject(key: string): Promise<{ buffer: Buffer; contentType: string } | null> {
    const cfg = getS3StorageConfig();
    if (!cfg.configured) return null;
    const { url, canonicalUri } = buildS3Target(cfg, key);
    const payloadHash = sha256Hex('');
    const headers = signAwsV4Headers({
      cfg,
      method: 'GET',
      url,
      canonicalUri,
      payloadHash,
    });

    try {
      const resp = await fetch(url.toString(), {
        method: 'GET',
        headers,
      });
      if (resp.status === 404) return null;
      if (!resp.ok) {
        throw new Error(`S3 GET failed (HTTP ${resp.status})`);
      }
      const arr = await resp.arrayBuffer();
      this.downloadedCount += 1;
      return {
        buffer: Buffer.from(arr),
        contentType: resp.headers.get('content-type') || 'application/octet-stream',
      };
    } catch (err) {
      this.failedCount += 1;
      this.lastError = err instanceof Error ? err.message : 'S3 download failed';
      return null;
    }
  }

  public getMetrics(): S3StorageMetrics {
    const cfg = getS3StorageConfig();
    return {
      configured: cfg.configured,
      mode: cfg.configured ? 's3' : 'postgres-fallback',
      bucket: cfg.configured ? cfg.bucket : null,
      region: cfg.configured ? cfg.region : null,
      publicCdnEnabled: Boolean(cfg.configured && cfg.publicBaseUrl),
      uploadedCount: this.uploadedCount,
      downloadedCount: this.downloadedCount,
      failedCount: this.failedCount,
      lastError: this.lastError,
    };
  }
}

export const s3Storage = new S3ObjectStorageService();
