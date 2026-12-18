// Cloud snapshots use a compact transfer format for long-running studios.
// New accounts can still read older uncompressed snapshots without migration.
// The game snapshot itself is unchanged; this encodes only the transport layer.
const MAX_TRANSFER_BYTES = 3 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;
const COMPRESSION_THRESHOLD = 128 * 1024;

function bytesToBase64(bytes) {
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 32768)
    blocks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  return btoa(blocks.join(''));
}

export async function prepareCloudSnapshot(snapshot, threshold=COMPRESSION_THRESHOLD) {
  if (typeof snapshot !== 'string')
    throw new Error('The save is not valid text.');
  const blob = new Blob([snapshot]);
  const plainSize = blob.size;
  if (plainSize > MAX_EXPANDED_BYTES)
    throw new Error('This backup is too large to import into your account (24 MB maximum).');
  if (plainSize < threshold) return { snapshot };
  if (typeof CompressionStream !== 'function') {
    if (plainSize <= MAX_TRANSFER_BYTES) return { snapshot };
    throw new Error('This large backup needs an updated browser to be uploaded. Export a copy and try again in a current browser.');
  }
  const compressed = new Uint8Array(await new Response(
    blob.stream().pipeThrough(new CompressionStream('gzip'))
  ).arrayBuffer());
  const encoded = bytesToBase64(compressed);
  if (encoded.length > MAX_TRANSFER_BYTES) {
    if (plainSize <= MAX_TRANSFER_BYTES) return { snapshot };
    throw new Error('This backup is too large to upload, even after compression. Keep the exported copy.');
  }
  return { snapshotGzip: encoded };
}

export async function unpackCloudSnapshot(encoded, limit=MAX_EXPANDED_BYTES) {
  if (typeof encoded !== 'string' || encoded.length > MAX_TRANSFER_BYTES)
    throw new Error('Account save data is too large or invalid.');
  if (typeof DecompressionStream !== 'function')
    throw new Error('This save needs an updated browser to open. Your account data has not been changed.');
  let binary;
  try { binary = atob(encoded); }
  catch { throw new Error('Account save data is invalid.'); }
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  const reader = new Blob([data]).stream()
    .pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let result = '', count = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > limit)
        throw new Error('Account save data exceeds the supported size.');
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
}

export { MAX_TRANSFER_BYTES, MAX_EXPANDED_BYTES, COMPRESSION_THRESHOLD };
