import { getDownloadURL, ref, uploadBytesResumable } from '@firebase/storage';
import { getAppletFirebaseUid, isFirebaseStorageAvailable, storage } from '../firebase';
import { compressImageFile } from './imageCompress';

export interface UploadMediaOptions {
  authToken?: string | null;
  maxDim?: number;
  quality?: number;
  maxCompressedBytes?: number;
  maxRawBytes?: number;
  onProgress?: (percent: number, stage: 'reading' | 'optimizing' | 'uploading' | 'done') => void;
}

const DEFAULT_MAX_RAW_IMAGE_BYTES = 20 * 1024 * 1024; // Accept >= 3 MB (up to 20 MB source photo)
const DEFAULT_MAX_VIDEO_BYTES = 10 * 1024 * 1024; // 10 MB max video clip

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = /^data:([^;]+);base64$/i.exec(parts[0] || '');
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function tryUploadToFirebaseStorage(
  blob: Blob,
  mimeType: string,
  onProgress?: (percent: number) => void
): Promise<string | null> {
  if (!isFirebaseStorageAvailable() || !storage) return null;
  const fbUid = getAppletFirebaseUid();
  if (!fbUid) return null;

  try {
    const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
    const ext = cleanMime.includes('png')
      ? 'png'
      : cleanMime.includes('webp')
        ? 'webp'
        : cleanMime.includes('gif')
          ? 'gif'
          : cleanMime.includes('mpeg') || cleanMime.includes('mp3')
            ? 'mp3'
            : cleanMime.includes('m4a') || cleanMime === 'audio/mp4'
              ? 'm4a'
              : cleanMime.includes('wav')
                ? 'wav'
                : cleanMime.includes('ogg')
                  ? 'ogg'
                  : cleanMime.includes('aac')
                    ? 'aac'
                    : cleanMime.includes('webm')
                      ? 'webm'
                      : cleanMime.includes('mp4')
                        ? 'mp4'
                        : 'jpg';
    const assetId = `og_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const storageRef = ref(storage, `uploads/${fbUid}/${assetId}`);
    const task = uploadBytesResumable(storageRef, blob, { contentType: cleanMime });
    const downloadUrl = await new Promise<string>((resolve, reject) => {
      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            const pct = Math.min(98, Math.round(70 + (snap.bytesTransferred / snap.totalBytes) * 28));
            onProgress?.(pct);
          }
        },
        (err) => reject(err),
        async () => {
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (e) {
            reject(e);
          }
        }
      );
    });
    return downloadUrl;
  } catch {
    return null;
  }
}

export async function uploadImageAsset(
  file: File,
  options: UploadMediaOptions = {}
): Promise<string> {
  if (!file) throw new Error('No image selected.');
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid PNG, JPEG, WEBP, or GIF image.');
  }
  const maxRaw = options.maxRawBytes ?? DEFAULT_MAX_RAW_IMAGE_BYTES;
  if (file.size > maxRaw) {
    const maxMb = Math.round(maxRaw / (1024 * 1024));
    throw new Error(`Image is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is ${maxMb} MB.`);
  }

  const compressedDataUrl = await compressImageFile(file, {
    maxDim: options.maxDim ?? 1280,
    quality: options.quality ?? 0.84,
    maxBytes: options.maxCompressedBytes ?? 720_000,
    onProgress: (pct, stage) => options.onProgress?.(pct, stage),
  });

  options.onProgress?.(78, 'uploading');

  const blob = dataUrlToBlob(compressedDataUrl);
  const firebaseUrl = await tryUploadToFirebaseStorage(
    blob,
    blob.type || 'image/jpeg',
    (pct) => options.onProgress?.(pct, 'uploading')
  );
  if (firebaseUrl) {
    options.onProgress?.(100, 'done');
    return firebaseUrl;
  }

  options.onProgress?.(85, 'uploading');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }

  let resp: Response;
  try {
    resp = await fetch('/api/media/upload', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ dataUrl: compressedDataUrl }),
    });
  } catch {
    throw new Error('Network error while uploading image. Tap retry to upload again.');
  }

  if (resp.status === 401 && !options.authToken) {
    // Fallback only if no active session cookie/token exists
    options.onProgress?.(100, 'done');
    return compressedDataUrl;
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    url?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.url) {
    throw new Error(data.error || `Upload failed (HTTP ${resp.status}). Tap retry.`);
  }

  options.onProgress?.(100, 'done');
  return data.url;
}

export async function uploadVideoAsset(
  file: File,
  options: {
    authToken?: string | null;
    maxBytes?: number;
    onProgress?: (percent: number, stage: 'reading' | 'uploading' | 'done') => void;
  } = {}
): Promise<string> {
  if (!file) throw new Error('No video selected.');
  if (!/^video\/(mp4|webm|quicktime)$/i.test(file.type)) {
    throw new Error('Please upload an MP4 or WEBM video clip.');
  }
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_VIDEO_BYTES;
  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`Video exceeds ${maxMb} MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB selected).`);
  }

  options.onProgress?.(20, 'reading');
  const firebaseUrl = await tryUploadToFirebaseStorage(
    file,
    file.type === 'video/quicktime' ? 'video/mp4' : file.type,
    (pct) => options.onProgress?.(pct, 'uploading')
  );
  if (firebaseUrl) {
    options.onProgress?.(100, 'done');
    return firebaseUrl;
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read video file.'));
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:video/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid video encoding.'));
      }
    };
    reader.readAsDataURL(file);
  });

  options.onProgress?.(70, 'uploading');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }

  let resp: Response;
  try {
    resp = await fetch('/api/media/upload', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ dataUrl }),
    });
  } catch {
    throw new Error('Network error while uploading video. Please retry.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    url?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.url) {
    throw new Error(data.error || `Video upload failed (HTTP ${resp.status}).`);
  }

  options.onProgress?.(100, 'done');
  return data.url;
}

export async function uploadAudioAsset(
  blob: Blob,
  options: {
    authToken?: string | null;
    maxBytes?: number;
  } = {}
): Promise<string> {
  if (!blob || blob.size === 0) throw new Error('Empty audio recording.');
  const maxBytes = options.maxBytes ?? 4 * 1024 * 1024;
  if (blob.size > maxBytes) {
    throw new Error('Voice note is too long (max 4 MB).');
  }

  const rawBlobMime = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
  const normalizedStorageMime =
    rawBlobMime === 'audio/x-wav'
      ? 'audio/wav'
      : rawBlobMime === 'audio/m4a'
        ? 'audio/mp4'
        : rawBlobMime === 'audio/aacp'
          ? 'audio/aac'
          : /^audio\/(mpeg|mp3|mp4|aac|wav|ogg|webm|x-m4a)$/.test(rawBlobMime)
            ? rawBlobMime
            : 'audio/webm';

  const firebaseUrl = await tryUploadToFirebaseStorage(blob, normalizedStorageMime);
  if (firebaseUrl) {
    return firebaseUrl;
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read voice recording.'));
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:audio/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Unsupported voice recording format.'));
      }
    };
    reader.readAsDataURL(blob);
  });

  // Normalize `;codecs=...` parameter from MediaRecorder mimeType so server regex matches cleanly
  const normalizedDataUrl = rawDataUrl.replace(/^(data:audio\/[a-z0-9.+-]+)(?:;[^;,]+)+(;base64,)/i, '$1$2');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }

  const resp = await fetch('/api/media/upload', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({ dataUrl: normalizedDataUrl }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    url?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.url) {
    throw new Error(data.error || `Voice upload failed (HTTP ${resp.status}).`);
  }
  return data.url;
}

const DEFAULT_MAX_MUSIC_BYTES = 15 * 1024 * 1024; // 15 MB

function inferAudioMimeFromFilename(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return null;
}

export async function uploadAudioFile(
  file: File,
  options: {
    authToken?: string | null;
    maxBytes?: number;
    onProgress?: (percent: number, stage: 'reading' | 'uploading' | 'done') => void;
  } = {}
): Promise<string> {
  if (!file) throw new Error('No audio file selected.');
  const inferredMime =
    file.type && /^audio\/(mpeg|mp3|mp4|x-m4a|m4a|wav|x-wav|ogg|aac|aacp|webm)$/i.test(file.type)
      ? file.type
      : inferAudioMimeFromFilename(file.name);
  if (!inferredMime) {
    throw new Error('Unsupported audio format. Please select MP3, M4A, WAV, OGG, AAC, or WEBM.');
  }
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_MUSIC_BYTES;
  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    throw new Error(`Audio file exceeds ${maxMb} MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`);
  }

  const cleanMimeRaw = inferredMime.split(';')[0].trim().toLowerCase();
  const cleanMime =
    cleanMimeRaw === 'audio/x-wav'
      ? 'audio/wav'
      : cleanMimeRaw === 'audio/m4a'
        ? 'audio/mp4'
        : cleanMimeRaw === 'audio/aacp'
          ? 'audio/aac'
          : cleanMimeRaw;

  options.onProgress?.(20, 'reading');
  const firebaseUrl = await tryUploadToFirebaseStorage(
    file,
    cleanMime,
    (pct) => options.onProgress?.(pct, 'uploading')
  );
  if (firebaseUrl) {
    options.onProgress?.(100, 'done');
    return firebaseUrl;
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid audio encoding.'));
      }
    };
    reader.readAsDataURL(file);
  });

  // Ensure proper audio/* MIME prefix even when browser leaves file.type blank
  const commaIdx = rawDataUrl.indexOf(',');
  const base64Body = commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : '';
  const normalizedDataUrl = `data:${cleanMime};base64,${base64Body}`;

  options.onProgress?.(70, 'uploading');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }

  let resp: Response;
  try {
    resp = await fetch('/api/media/upload', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ dataUrl: normalizedDataUrl }),
    });
  } catch {
    throw new Error('Network error while uploading track. Please retry.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    url?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.url) {
    throw new Error(data.error || `Audio upload failed (HTTP ${resp.status}).`);
  }

  options.onProgress?.(100, 'done');
  return data.url;
}

