import { gunzipSync } from 'node:zlib';
import { ApiError } from './http.js';

// Raw saves remain supported for existing accounts. Large saves are compressed
// before transit and stored compressed, avoiding function response/body limits.
const MAX_TRANSFER_BYTES = 3 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;

export function decodeSavePayload(body) {
  let snapshot;
  let stored;
  if (typeof body?.snapshotGzip === 'string') {
    const encoded = body.snapshotGzip;
    if (encoded.length === 0 || encoded.length > MAX_TRANSFER_BYTES ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      throw new ApiError(413, 'Compressed backup exceeds the upload limit or is invalid.');
    }
    try {
      const bytes = gunzipSync(Buffer.from(encoded, 'base64'), {
        maxOutputLength: MAX_EXPANDED_BYTES
      });
      snapshot = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new ApiError(422, 'The compressed backup could not be read or is too large.');
    }
    stored = { snapshot: null, snapshotGzip: encoded };
  } else {
    snapshot = body?.snapshot;
    if (typeof snapshot !== 'string' ||
        Buffer.byteLength(snapshot, 'utf8') > MAX_TRANSFER_BYTES)
      throw new ApiError(413, 'This save is too large to upload without compression.');
    stored = { snapshot, snapshotGzip: null };
  }
  return {snapshot,stored};
}

export function validateSnapshot(snapshot) {
  let state;
  try { state = JSON.parse(snapshot); }
  catch { throw new ApiError(400, 'Invalid save JSON.'); }
  if (!state || typeof state !== 'object' || Array.isArray(state) ||
      !Number.isSafeInteger(state.d) || state.d < 0 ||
      !Number.isSafeInteger(state.ph) || state.ph < 0 || state.ph > 3 ||
      typeof state.cash !== 'number' || !Number.isFinite(state.cash) ||
      !(state.g === null || (typeof state.g === 'object' && state.g !== null)) ||
      !Array.isArray(state.items) || !Array.isArray(state.bans))
    throw new ApiError(422, 'The game save does not have a valid structure.');
  return state;
}

export function checkedSavePayload(body) {
  const {snapshot,stored}=decodeSavePayload(body);
  validateSnapshot(snapshot);
  return stored;
}

export function cloudSaveResponse(save, supportsCompression) {
  if (!save) return { revision: 0, snapshot: null };
  const meta = { revision: save.revision,
    updatedAt: save.updatedAt?.toISOString() };
  if (save.snapshotGzip) {
    // Older clients must not mistake a compressed company for an empty save.
    if (!supportsCompression)
      throw new ApiError(409, 'A newer game version is required to open this save. Refresh the page.');
    return { ...meta, snapshotGzip: save.snapshotGzip };
  }
  return { ...meta, snapshot: save.snapshot ?? null };
}

export { MAX_TRANSFER_BYTES, MAX_EXPANDED_BYTES };
