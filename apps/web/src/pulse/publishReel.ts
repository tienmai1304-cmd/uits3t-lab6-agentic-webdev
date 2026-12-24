import { uploadWithProgress } from '../features/media/uploadWithProgress';
import { createReel, requestReelUpload } from './api';
import { TelemetrySchema, type Reel, type ReelDraft, type Telemetry } from './schemas';

export const MAX_REEL_BYTES = 50 * 1024 * 1024;

/**
 * First check, before any network request. The type reported by the browser comes
 * from the file name, so the MP4 signature ("ftyp" at byte 4) is read as well.
 */
export async function checkReelFile(file: File): Promise<string | null> {
  if (file.size === 0) return 'Choose an MP4 video.';
  if (file.size > MAX_REEL_BYTES) return 'This video is larger than 50 MB. Trim it or lower the bitrate.';
  const header = new Uint8Array(await file.slice(4, 8).arrayBuffer());
  const isMp4 = String.fromCharCode(...header) === 'ftyp';
  return file.type === 'video/mp4' && isMp4 ? null : 'This file is not an MP4 video.';
}

export async function readTelemetryFile(file: File): Promise<Telemetry> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new Error('The telemetry file is not valid JSON.');
  }
  const parsed = TelemetrySchema.safeParse(json);
  if (!parsed.success) throw new Error(`Telemetry: ${parsed.error.issues[0]?.message ?? 'unexpected format'}.`);
  return parsed.data;
}

export interface PublishOptions {
  signal: AbortSignal;
  onProgress: (percent: number) => void;
}

/** Sign → send straight to storage → save the key. The video never passes through the API. */
export async function publishReel(token: string, file: File, draft: ReelDraft, { signal, onProgress }: PublishOptions): Promise<Reel> {
  const signed = await requestReelUpload(token, file.size, signal);
  await uploadWithProgress(signed.uploadUrl, file, signed.headers, onProgress, signal, signed.fields);
  return createReel(token, { ...draft, key: signed.key }, signal);
}
