// Gift values, message packing and sealing. Pure functions: no platform, no DOM.

const MAX_MESSAGE = 250;
const SHAPES = ['square', 'rectangle', 'tall'];
const COLOURS = ['red', 'green', 'cream', 'gold', 'blue'];
const PATTERNS = ['solid', 'stripes', 'stars'];
const RIBBONS = ['classic', 'cross', 'bow'];

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += B64[n & 63];
  }
  return s;
}
function fromB64(str) {
  const out = new Uint8Array(Math.floor(str.length * 3 / 4));
  let bits = 0, acc = 0, o = 0;
  for (let i = 0; i < str.length; i++) {
    const v = B64.indexOf(str[i]);
    if (v < 0) throw new Error('bad base64');
    acc = ((acc << 6) | v) & 0xffffff; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
  }
  return out;
}
function toHex(bytes) { let s = ''; for (const b of bytes) s += (b < 16 ? '0' : '') + b.toString(16); return s; }
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const utf8 = s => new TextEncoder().encode(s);

// A gift's four choices travel as four digits, e.g. "0121".
function packStyle(s) {
  return '' + SHAPES.indexOf(s.shape) + COLOURS.indexOf(s.colour) + PATTERNS.indexOf(s.pattern) + RIBBONS.indexOf(s.ribbon);
}
function unpackStyle(str) {
  if (typeof str !== 'string' || !/^\d{4}$/.test(str)) return null;
  const s = { shape: SHAPES[+str[0]], colour: COLOURS[+str[1]], pattern: PATTERNS[+str[2]], ribbon: RIBBONS[+str[3]] };
  return s.shape && s.colour && s.pattern && s.ribbon ? s : null;
}

function cleanMessage(text) {
  return String(text == null ? '' : text)
    .replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u2028-\u202e\u2066-\u2069]/g, '')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_MESSAGE);
}
function cleanName(name) {
  return String(name == null ? '' : name).replace(/[\s\u0000-\u001f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/^@+/, '').slice(0, 40);
}
const nameKey = name => cleanName(name).toLowerCase();

// World mutations are capped at 1024 bytes, so text is stored in whichever of UTF-8 or
// UTF-16 is shorter. 250 characters then never exceed 500 bytes in any script.
function packText(from, message) {
  const name = utf8(from || '').slice(0, 120);
  const a = utf8(message);
  const wide = a.length > message.length * 2;
  let body = a;
  if (wide) {
    body = new Uint8Array(message.length * 2);
    for (let i = 0; i < message.length; i++) { const c = message.charCodeAt(i); body[i * 2] = c >> 8; body[i * 2 + 1] = c & 255; }
  }
  return concat(new Uint8Array([wide ? 1 : 0, name.length]), name, body);
}
function unpackText(bytes) {
  const nameEnd = 2 + bytes[1];
  const body = bytes.slice(nameEnd);
  let message = '';
  if (bytes[0] === 1) for (let i = 0; i + 1 < body.length; i += 2) message += String.fromCharCode((body[i] << 8) | body[i + 1]);
  else message = new TextDecoder().decode(body);
  return { from: cleanName(new TextDecoder().decode(bytes.slice(2, nameEnd))) || null, message: cleanMessage(message) };
}

// Sealed box: only the holder of the recipient's private key can read it, and nothing in
// it identifies the sender or the recipient.
function sealFor(publicKey, bytes) {
  const eph = nacl.box.keyPair();
  const nonce = nacl.hash(concat(eph.publicKey, publicKey)).slice(0, 24);
  return concat(eph.publicKey, nacl.box(bytes, nonce, publicKey, eph.secretKey));
}
function openSealed(keys, sealed) {
  if (sealed.length < 49) return null;
  const epk = sealed.slice(0, 32);
  const nonce = nacl.hash(concat(epk, keys.publicKey)).slice(0, 24);
  return nacl.box.open(sealed.slice(32), nonce, epk, keys.secretKey);
}
