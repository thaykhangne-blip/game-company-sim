// Small synchronous save codec. Existing JSON saves remain readable.
// Compresses large, repetitive JSON for browser storage without trimming
// player data or requiring asynchronous browser APIs.
const PREFIX = '~GCS-LZW15~';
const MIN_COMPRESS = 120000;
const MAX_CODE = 32767;
const BASE = 128;

function compressJson(text) {
  if (typeof text !== 'string' || text.length < MIN_COMPRESS) return text;
  let source;
  try { source = encodeURIComponent(text); } catch { return text; }
  const codes = [];
  const dict = new Map();
  for (let i = 0; i < BASE; i++) dict.set(String.fromCharCode(i), i);
  let next = BASE, previous = '';
  for (let i = 0; i < source.length; i++) {
    const char = source[i], pair = previous + char;
    if (dict.has(pair)) { previous = pair; continue; }
    if (previous) codes.push(dict.get(previous));
    if (next <= MAX_CODE) dict.set(pair, next++);
    previous = char;
  }
  if (previous) codes.push(dict.get(previous));
  const parts = [PREFIX];
  for (let i = 0; i < codes.length; i += 8192) {
    parts.push(String.fromCharCode(...codes.slice(i, i + 8192)));
  }
  const packed = parts.join('');
  return packed.length < text.length * .90 ? packed : text;
}
function decodeJson(text) {
  if (typeof text !== 'string' || !text.startsWith(PREFIX)) return text;
  const codes = text.slice(PREFIX.length);
  if (!codes.length) throw new Error('Compressed save is empty.');
  const dict = Array.from({length:BASE}, (_,i)=>String.fromCharCode(i));
  let next = BASE, previous = dict[codes.charCodeAt(0)];
  if (previous === undefined) throw new Error('Compressed save header is invalid.');
  const output = [previous];
  for (let i = 1; i < codes.length; i++) {
    const code = codes.charCodeAt(i);
    let current = dict[code];
    if (current === undefined) {
      if (code !== next) throw new Error('Compressed save data is invalid.');
      current = previous + previous[0];
    }
    output.push(current);
    if (next <= MAX_CODE) dict[next++] = previous + current[0];
    previous = current;
  }
  return decodeURIComponent(output.join(''));
}
export { PREFIX, compressJson, decodeJson };
