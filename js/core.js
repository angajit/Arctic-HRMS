/* ===== Arctic HRMS — Core Utilities, Icons, Crypto & Constants ===== */
'use strict';

const IC = {
  dash: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
  emp: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M17 4.5a3 3 0 010 6M21.5 20c0-2.5-1.5-4.5-4-5.3"/>',
  org: '<rect x="9" y="2" width="6" height="4" rx="1"/><rect x="2" y="16" width="6" height="4" rx="1"/><rect x="9" y="16" width="6" height="4" rx="1"/><rect x="16" y="16" width="6" height="4" rx="1"/><path d="M12 6v5M5 16v-3a2 2 0 012-2h10a2 2 0 012 2v3M12 11v5"/>',
  att: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M8 14h2M12 14h2M16 14h0M8 18h2M12 18h2"/>',
  shift: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  lv: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>',
  appr: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>',
  pay: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M16 12h4M2 9h20"/>',
  exp: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  desk: '<path d="M4 5h16v11H9l-5 4z"/>',
  rep: '<path d="M4 20v-7M10 20V10M16 20V5M21 20h-19"/>',
  usr: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  co: '<path d="M4 21V5l8-2v18M12 9h8v12M8 8h1M8 12h1M8 16h1"/>',
  log: '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  cloud: '<path d="M18 10h-1.26A8 8 0 109 20h9a5 5 0 000-10z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  warn: '<path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>',
  doc: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M17.9 17.9A10.5 10.5 0 0112 18c-6.5 0-10-6-10-6a18.5 18.5 0 015.1-5.9M9.9 4.2A10.7 10.7 0 0112 4c6.5 0 10 6 10 6a18.5 18.5 0 01-2.2 3.2M1 1l22 22"/>',
  chevR: '<path d="M9 6l6 6-6 6"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  chevL: '<path d="M15 6l-6 6 6 6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M19 4l2 2"/>',
  out: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  dl: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  up: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  moon: '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
  swap: '<path d="M7 16V4M7 4L3 8M7 4l4 4M17 8v12M17 20l4-4M17 20l-4-4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="14" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="16.2" cy="12.5" r="1.2" fill="currentColor" stroke="none"/><path d="M12 21a3 3 0 003-3 1.5 1.5 0 011.5-1.5H19"/>',
  loan: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h.01M18 12h.01"/>',
  bank: '<path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 20h20M12 3l10 5H2l10-5z"/>',
  scale: '<path d="M12 3v18M5 7h14M5 7l-2.5 6a3 3 0 005 0L5 7zm14 0l-2.5 6a3 3 0 005 0L19 7zM8 21h8"/>',
  award: '<circle cx="12" cy="8" r="5.5"/><path d="M8.5 13l-1.5 8 5-2.8 5 2.8-1.5-8"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.2l2.3 2.3 4.7-4.8"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="var(--card)"/><circle cx="15" cy="12" r="2" fill="var(--card)"/><circle cx="8" cy="18" r="2" fill="var(--card)"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/>',
  laptop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20M8 16l-1 4M16 16l1 4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  userMinus: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 11h5.5"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 12h18"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',
  printer: '<path d="M6 9V3h12v6M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/>',
  alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5M12 16h.01"/>',
  userPlus: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M19 8v6M16 11h6"/>',
  checkSquare: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12l3 3 5-6"/>',
  bookOpen: '<path d="M2 5a2 2 0 012-2h6a2 2 0 012 2v15a2 2 0 00-2-2H4a2 2 0 01-2-2V5zM22 5a2 2 0 00-2-2h-6a2 2 0 00-2 2v15a2 2 0 012-2h6a2 2 0 002-2V5z"/>',
  mapPin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3 6.3-2.1z"/>',
  messageSquare: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2v10z"/>',
  trendingUp: '<path d="M22 7l-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 014-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 01-4 4H3"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7M12 8H7.5a2.5 2.5 0 010-5C11 3 12 8 12 8zM12 8h4.5a2.5 2.5 0 000-5C13 3 12 8 12 8z"/>',
  calculator: '<rect x="4" y="2" width="16" height="20" rx="2"/><rect x="8" y="6" width="8" height="4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  megaphone: '<path d="M3 11v2a2 2 0 002 2h2l5 4V5L7 9H5a2 2 0 00-2 2z"/><path d="M16 8a5 5 0 010 8M19 5a9 9 0 010 14"/>',
  bell: '<path d="M18 8a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  newspaper: '<path d="M4 5h14v14H6a2 2 0 01-2-2V5z"/><path d="M18 8h2v9a2 2 0 01-2 2M8 9h6M8 13h6M8 16h3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 20"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 000-7.8z"/>',
  pin: '<path d="M12 17v5M9 4h6l1 6 3 3H5l3-3 1-6z"/>',
  thumbUp: '<path d="M7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3m0 11V11m0 11h9.28a2 2 0 001.98-1.69l1.38-9A2 2 0 0017.66 9H14V5a3 3 0 00-3-3l-4 9"/>'
};

const ic = (k, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24">${IC[k] || ''}</svg>`;
const logoSvg = (s = 30) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48" fill="none" style="flex-shrink:0" aria-label="Arctic HRMS"><rect width="48" height="48" rx="10" fill="#102147"/><rect x="4" y="4" width="40" height="40" rx="7" stroke="#60A5FA" stroke-opacity=".4" stroke-width="1.2"/><path d="M24 10L11.5 37h5.3l2.6-6h9.2l2.6 6h5.3L24 10zm0 9.4l2.9 6.8h-5.8L24 19.4z" fill="#FFFFFF"/><rect x="19" y="39.5" width="10" height="2" rx="1" fill="#60A5FA"/></svg>`;

/* Safe localStorage helpers */
function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

/* Pure-JS synchronous SHA-256 (works on file://, http://, https://) */
function sha256(ascii) {
  function rightRotate(v, amt) { return (v >>> amt) | (v << (32 - amt)); }
  const mathPow = Math.pow, maxWord = mathPow(2, 32), lProp = 'length';
  let result = '';
  const words = [], asciiBitLength = ascii[lProp] * 8;
  const hash = sha256.h = sha256.h || [];
  const k = sha256.k = sha256.k || [];
  let primeCounter = k[lProp];
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, .5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  const str = ascii + '\x80';
  let s = str;
  while (s[lProp] % 64 - 56) s += '\x00';
  for (let i = 0; i < s[lProp]; i++) {
    const j = s.charCodeAt(i);
    if (j >> 8) return simpleFallbackHash(ascii);
    words[i >> 2] |= j << ((3 - i) % 4) * 8;
  }
  words[words[lProp]] = ((asciiBitLength / maxWord) | 0);
  words[words[lProp]] = (asciiBitLength);
  let H = hash.slice(0);
  for (let j = 0; j < words[lProp];) {
    const w = words.slice(j, j += 16);
    const oldHash = H.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = H[0], e = H[4];
      const t1 = H[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & H[5]) ^ ((~e) & H[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (
          w[i - 16]
          + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
          + w[i - 7]
          + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0);
      const t2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
      H = [(t1 + t2) | 0].concat(H);
      H[4] = (H[4] + t1) | 0;
      H.pop();
    }
    for (let i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (H[i] >> (j * 8)) & 255;
      result += ((b < 16) ? '0' : '') + b.toString(16);
    }
  }
  return result;
}
function simpleFallbackHash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
const PW_SALT = 'arctic-hrms-v2::';
const hashPw = raw => 'h$' + sha256(PW_SALT + String(raw || ''));
const verifyPw = (raw, storedHash) => Boolean(storedHash && hashPw(raw) === storedHash);

/* Local-timezone safe date helpers (prevents UTC shift bugs in IST) */
function pad2(n) { return String(n).padStart(2, '0'); }
function formatLocalDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function parseLocalDate(iso) {
  if (!iso) return new Date();
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}
function todayLocal() { return formatLocalDate(new Date()); }
function monthLocal() { return todayLocal().slice(0, 7); }
function nowStamp() {
  return new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
}
function nowTimeHM() {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function daysIn(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
function shiftM(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}
function dateLabel(iso) {
  if (!iso) return '—';
  return parseLocalDate(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function timeToMin(hm) {
  if (!hm || !hm.includes(':')) return 0;
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}
function minToHrsTxt(min) {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}h ${pad2(m % 60)}m`;
}
function eachDate(fromIso, toIso, fn) {
  const d = parseLocalDate(fromIso);
  const end = parseLocalDate(toIso);
  let guard = 0;
  while (d <= end && guard < 400) {
    fn(formatLocalDate(d), d.getDay());
    d.setDate(d.getDate() + 1);
    guard++;
  }
}

/* Formatting & misc helpers */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = n => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
const fmt = n => (+n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const initials = n => String(n || 'U').trim().split(/\s+/).map(w => w[0] || '').slice(0, 2).join('').toUpperCase() || 'U';
const AV_PALETTE = ['#1D4ED8', '#0F766E', '#047857', '#B45309', '#6D28D9', '#BE123C', '#0E7490', '#4338CA', '#9A3412', '#334155'];
function avColor(n) {
  const s = String(n || 'U');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AV_PALETTE[h % AV_PALETTE.length];
}
const av = (n, bg, photo = '') => photo
  ? `<span class="av av-img"><img src="${photo}" alt="${esc(n)}"></span>`
  : `<span class="av" style="background:${bg || avColor(n)}">${esc(initials(n))}</span>`;
function badgesEnabled(co = curCo()) {
  if (!co) return true;
  return co.settings?.badgesEnabled !== false;
}
function verifiedTier(v) {
  if (v === 'gold') return 'gold';
  if (v === 'blue' || v === true) return 'blue';
  if (v === 'none') return 'none';
  return '';
}
function defaultVerifiedTier(co, rec) {
  if (!rec) return 'blue';
  const role = String(rec.role || '');
  const des = String(rec.des || '');
  const seniorRoles = ['Upper Authority', 'General Manager', 'Company Admin', 'HR Admin', 'Finance / Payroll Admin', 'Manager'];
  if (seniorRoles.includes(role)) return 'gold';
  if (rec.id && (co?.depts || []).some(d => !d.archived && d.gmId === rec.id)) return 'gold';
  if (/\b(managing director|m\.?d\.?|director|ceo|coo|cfo|cto|founder|chairman|vice president|v\.?p\.?|general manager|g\.?m\.?|dgm|agm|head|chief|principal|senior|sr\.?|lead|superintendent|matron|manager)\b/i.test(des)) {
    return 'gold';
  }
  return 'blue';
}
function effectiveVerifiedTier(co, rec) {
  if (!badgesEnabled(co)) return '';
  if (!rec) return '';
  const ov = verifiedTier(rec.verified);
  if (ov === 'none') return '';
  if (ov === 'gold' || ov === 'blue') return ov;
  return defaultVerifiedTier(co, rec);
}
const verifiedBadge = (val, cls = '') => {
  const tier = verifiedTier(val);
  if (!tier || tier === 'none') return '';
  const sz = cls.includes('inline-ic') ? 14 : 16;
  const fill = tier === 'gold' ? '#E5A100' : '#1877F2';
  const rim = tier === 'gold' ? ' stroke="#B87A00" stroke-width="0.65"' : '';
  const title = tier === 'gold' ? 'Verified (Gold — MD / Senior)' : 'Verified (Blue — Employee)';
  /* Facebook-style scalloped verification seal */
  return `<svg class="ver-badge ${tier}${cls ? ' ' + cls : ''}" width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-label="${title}" role="img"><title>${title}</title><path fill="${fill}"${rim} d="M12 1.8l2.15 1.48 2.58-.48 1.24 2.3 2.54.68.1 2.62 1.98 1.72-.98 2.43 1.05 2.4-1.93 1.78-.03 2.62-2.52.75-1.18 2.33-2.59-.41L12 22.2l-2.15-1.48-2.58.48-1.24-2.3-2.54-.68-.1-2.62-1.98-1.72.98-2.43-1.05-2.4 1.93-1.78.03-2.62 2.52-.75 1.18-2.33 2.59.41L12 1.8z"/><path fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M8.3 12.2l2.5 2.5 5-5.1"/></svg>`;
};
function canManageProfilePhoto(co = curCo()) {
  if (!co) return false;
  if (typeof isManagingDirectorActor === 'function' && isManagingDirectorActor()) return false;
  if (isSA()) return true;
  const rk = typeof currentRoleKey === 'function' ? currentRoleKey() : '';
  return rk === 'coAdmin' || rk === 'hr';
}
function canVerifyProfile(co = curCo()) {
  if (!co) return false;
  if (typeof isManagingDirectorActor === 'function' && isManagingDirectorActor()) return false;
  if (isSA()) return true;
  return (typeof currentRoleKey === 'function' ? currentRoleKey() : '') === 'coAdmin';
}
function currentActorPhoto() {
  const u = typeof curUser === 'function' ? curUser() : null;
  if (u?.photo) return u.photo;
  const e = typeof curEmp === 'function' ? curEmp() : null;
  if (e?.photo) return e.photo;
  return '';
}
function currentActorVerified() {
  const co = typeof curCo === 'function' ? curCo() : null;
  const u = typeof curUser === 'function' ? curUser() : null;
  if (u) return effectiveVerifiedTier(co, u);
  const e = typeof curEmp === 'function' ? curEmp() : null;
  return effectiveVerifiedTier(co, e);
}
function compressProfileSquare(file, size = 320, cb) {
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const sx = Math.max(0, (img.width - side) / 2);
      const sy = Math.max(0, (img.height - side) / 2);
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      cv.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
      cb(cv.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => toast('Could not read image file', 'err');
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}
function uploadProfilePhoto(coId, kind, targetId, inp, reopen = '') {
  const co = getCo(coId);
  if (!co || !canManageProfilePhoto(co)) { toast('Only Admin or HR can change profile photos', 'err'); return; }
  const f = inp?.files?.[0];
  if (!f) return;
  const rec = kind === 'user' ? (co.users || []).find(x => x.id === targetId) : getEmp(co, targetId);
  if (!rec) return;
  compressProfileSquare(f, 320, dataUrl => {
    rec.photo = dataUrl;
    addCoAudit(co, 'Profile Photo Updated', `${rec.code || rec.username || ''} ${rec.name}`);
    saveDB();
    toast('Profile photo updated', 'ok');
    if (reopen === 'profile' && kind === 'emp') { closeM(); openEmpProfileModal(coId, targetId); }
    else if (reopen === 'user' && kind === 'user') { closeM(); openCoUserModal(coId, targetId); }
    else if (reopen === 'idcard' && kind === 'emp') { closeM(); openIdCardModal(coId, targetId); }
    else render();
  });
}
function removeProfilePhoto(coId, kind, targetId, reopen = '') {
  const co = getCo(coId);
  if (!co || !canManageProfilePhoto(co)) { toast('Only Admin or HR can remove profile photos', 'err'); return; }
  const rec = kind === 'user' ? (co.users || []).find(x => x.id === targetId) : getEmp(co, targetId);
  if (!rec) return;
  rec.photo = '';
  addCoAudit(co, 'Profile Photo Removed', `${rec.code || rec.username || ''} ${rec.name}`);
  saveDB();
  toast('Profile photo removed', 'ok');
  if (reopen === 'profile' && kind === 'emp') { closeM(); openEmpProfileModal(coId, targetId); }
  else if (reopen === 'user' && kind === 'user') { closeM(); openCoUserModal(coId, targetId); }
  else if (reopen === 'idcard' && kind === 'emp') { closeM(); openIdCardModal(coId, targetId); }
  else render();
}
let _vbSearchQ = '';
function setProfileVerified(coId, kind, targetId, tier = '', reopen = '') {
  const co = getCo(coId);
  if (!co || !canVerifyProfile(co)) { toast('Only Admin can manage verification badges', 'err'); return; }
  const rec = kind === 'user' ? (co.users || []).find(x => x.id === targetId) : getEmp(co, targetId);
  if (!rec) return;
  const raw = String(tier || '').toLowerCase();
  if (raw === 'auto' || raw === '') {
    delete rec.verified;
  } else if (raw === 'none') {
    rec.verified = 'none';
  } else if (raw === 'gold' || raw === 'blue') {
    rec.verified = raw;
  } else {
    delete rec.verified;
  }
  const eff = effectiveVerifiedTier(co, rec);
  const lbl = raw === 'auto' || raw === ''
    ? `Auto (${eff === 'gold' ? 'Gold' : 'Blue'})`
    : raw === 'none' ? 'Hidden (No Badge)'
    : raw === 'gold' ? 'Gold Tick' : 'Blue Tick';
  addCoAudit(co, 'Verification Badge Updated', `${rec.code || rec.username || ''} ${rec.name} -> ${lbl}`);
  saveDB();
  toast(`${rec.name}: ${lbl}`, 'ok');
  if (reopen === 'profile' && kind === 'emp') { closeM(); openEmpProfileModal(coId, targetId); }
  else if (reopen === 'user' && kind === 'user') { closeM(); openCoUserModal(coId, targetId); }
  else render();
}
function toggleBadgesEnabled(coId, on) {
  const co = getCo(coId);
  if (!co || !canVerifyProfile(co)) { toast('Only Admin can change verification badge settings', 'err'); return; }
  co.settings = co.settings || {};
  co.settings.badgesEnabled = !!on;
  addCoAudit(co, on ? 'Verification Badges Enabled' : 'Verification Badges Disabled', `By ${currentActorName()}`);
  saveDB();
  toast(on ? 'Verification badges turned ON across portal' : 'Verification badges turned OFF across portal', 'ok');
  render();
}
function resetAllVerifiedBadges(coId) {
  const co = getCo(coId);
  if (!co || !canVerifyProfile(co)) { toast('Only Admin can reset verification badges', 'err'); return; }
  (co.users || []).forEach(u => { delete u.verified; });
  (co.emps || []).forEach(e => { delete e.verified; });
  addCoAudit(co, 'Verification Badges Reset', 'All accounts reset to Auto (Gold: MD/Senior, Blue: Employees)');
  saveDB();
  toast('All badges reset to Auto (Gold for MD & Senior, Blue for Employees)', 'ok');
  render();
}
function toggleProfileVerified(coId, kind, targetId, reopen = '') {
  const co = getCo(coId);
  const rec = kind === 'user' ? (co?.users || []).find(x => x.id === targetId) : getEmp(co, targetId);
  if (!rec) return;
  const cur = effectiveVerifiedTier(co, rec);
  setProfileVerified(coId, kind, targetId, cur ? 'none' : defaultVerifiedTier(co, rec), reopen);
}
function badgeSelectHtml(co, kind, rec, reopen = '', compact = false) {
  const ov = verifiedTier(rec.verified);
  const def = defaultVerifiedTier(co, rec);
  const defLbl = def === 'gold' ? 'Gold' : 'Blue';
  return `<select class="vb-sel" aria-label="Verification Badge" onchange="setProfileVerified('${co.id}','${kind}','${rec.id}',this.value${reopen ? `,'${reopen}'` : ''})">
    <option value="auto" ${!ov ? 'selected' : ''}>Auto (${defLbl})</option>
    <option value="gold" ${ov === 'gold' ? 'selected' : ''}>${compact ? 'Gold' : 'Gold Tick'}</option>
    <option value="blue" ${ov === 'blue' ? 'selected' : ''}>${compact ? 'Blue' : 'Blue Tick'}</option>
    <option value="none" ${ov === 'none' ? 'selected' : ''}>${compact ? 'Off' : 'No Badge'}</option>
  </select>`;
}
function verifiedBadgeAdminSettingsHtml(co) {
  if (!co || !canVerifyProfile(co)) return '';
  const enabled = badgesEnabled(co);
  const allRows = [
    ...(co.users || []).map(u => ({ kind: 'user', rec: u, code: u.username, name: u.name, sub: u.role, photo: u.photo || '', eff: effectiveVerifiedTier(co, u), def: defaultVerifiedTier(co, u), ov: verifiedTier(u.verified) })),
    ...(co.emps || []).filter(e => e.status !== 'Exited').map(e => ({ kind: 'emp', rec: e, code: e.code, name: e.name, sub: `${e.des || e.role} · ${empDeptName(co, e)}`, photo: e.photo || '', eff: effectiveVerifiedTier(co, e), def: defaultVerifiedTier(co, e), ov: verifiedTier(e.verified) }))
  ];
  const goldCnt = allRows.filter(r => r.eff === 'gold').length;
  const blueCnt = allRows.filter(r => r.eff === 'blue').length;
  const q = _vbSearchQ.trim().toLowerCase();
  const shown = q ? allRows.filter(r => `${r.name} ${r.code} ${r.sub}`.toLowerCase().includes(q)) : allRows;
  return `<div class="card sec">
    <div class="card-hd">
      <div>
        <h3 style="margin:0">Verification Badges <span class="tag" style="margin-left:6px">Admin Only</span></h3>
        <div class="mu xs-t mt4">Facebook-style verification badges appear automatically next to names: <b>Gold</b> for Managing Director &amp; Senior Employees, <b>Blue</b> for Employees. Override any account below.</div>
      </div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <span class="vb-pill gold">${verifiedBadge('gold', 'inline-ic')} ${goldCnt} Gold</span>
        <span class="vb-pill blue">${verifiedBadge('blue', 'inline-ic')} ${blueCnt} Blue</span>
      </div>
    </div>
    <label class="perm-item mb12"><input type="checkbox" ${enabled ? 'checked' : ''} onchange="toggleBadgesEnabled('${co.id}',this.checked)"><span><b>Show verification badges</b> across News Feed, Directory, Profiles &amp; Header</span></label>
    <div class="row mb12" style="gap:8px;flex-wrap:wrap;justify-content:space-between">
      <input id="vb_q" style="min-width:220px;max-width:340px" placeholder="Search employee, ID, or role..." value="${esc(_vbSearchQ)}" oninput="_vbSearchQ=this.value;renderKeepFocus('vb_q')">
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
        <span class="vb-legend xs-t mu">${verifiedBadge('gold', 'inline-ic')} <b>Gold</b>: MD / Senior &nbsp;&middot;&nbsp; ${verifiedBadge('blue', 'inline-ic')} <b>Blue</b>: Employees</span>
        <button type="button" class="b g sm" onclick="resetAllVerifiedBadges('${co.id}')">Reset All to Auto</button>
      </div>
    </div>
    ${shown.length ? `<div class="tw" style="max-height:360px;overflow-y:auto"><table class="compact">
      <thead><tr><th>Account</th><th>Role / Department</th><th>Active Badge</th><th class="n">Admin Override</th></tr></thead>
      <tbody>${shown.map(r => `<tr>
        <td><span class="nm">${av(r.name, null, r.photo)}<span><span class="name-ver"><b>${esc(r.name)}</b>${verifiedBadge(r.eff)}</span><br><span class="mu xs-t mono">${esc(r.code)}</span></span></span></td>
        <td class="xs-t">${esc(r.sub)}</td>
        <td>${r.eff === 'gold' ? `<span class="vb-pill gold">${verifiedBadge('gold', 'inline-ic')} Gold${r.ov ? '' : ' (Auto)'}</span>` : r.eff === 'blue' ? `<span class="vb-pill blue">${verifiedBadge('blue', 'inline-ic')} Blue${r.ov ? '' : ' (Auto)'}</span>` : '<span class="mu xs-t">None</span>'}</td>
        <td class="n">${badgeSelectHtml(co, r.kind, r.rec)}</td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<div class="mu sm-t">No matching accounts found.</div>'}
  </div>`;
}
const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function numWords(n) {
  n = Math.round(Math.max(0, +n || 0));
  if (n === 0) return 'Zero Rupees Only';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
  const three = x => (x > 99 ? a[Math.floor(x / 100)] + ' Hundred ' : '') + two(x % 100);
  let out = '';
  const cr = Math.floor(n / 10000000), l = Math.floor((n % 10000000) / 100000), th = Math.floor((n % 100000) / 1000), r = n % 1000;
  if (cr) out += three(cr) + ' Crore ';
  if (l) out += two(l) + ' Lakh ';
  if (th) out += two(th) + ' Thousand ';
  if (r) out += three(r);
  return out.trim() + ' Rupees Only';
}

function csvDownload(filename, headers, rows) {
  const escCell = v => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = [headers.map(escCell).join(','), ...rows.map(r => r.map(escCell).join(','))].join('\n');
  try {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Downloaded ${filename}`, 'ok');
  } catch (e) {
    modal(`<div class="mhd"><h3>Export CSV — ${esc(filename)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div><textarea readonly style="width:100%;height:260px" class="mono" onfocus="this.select()">${esc(csv)}</textarea><div class="mft"><button class="b g" onclick="closeM()">Close</button></div>`);
  }
}

/* UI Feedback & Modal Helpers */
function toast(msg, type = '') {
  const host = document.getElementById('toast');
  if (!host) return;
  const el = document.createElement('div');
  if (type) el.className = type;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3100);
}

function modal(html, size = '', onClose = null) {
  const m = document.createElement('div');
  m.className = 'mask';
  m.innerHTML = `<div class="modal ${size}">${html}</div>`;
  m.addEventListener('click', ev => {
    if (ev.target === m) {
      if (onClose) onClose();
      m.remove();
    }
  });
  document.body.appendChild(m);
  return m;
}
function closeM() {
  const masks = document.querySelectorAll('.mask');
  if (masks.length) masks[masks.length - 1].remove();
}
function closeAll() { document.querySelectorAll('.mask').forEach(m => m.remove()); }

function confirmDlg(title, message, onOk, okLabel = 'Confirm', okCls = 'bad') {
  const m = modal(`<div class="mhd"><h3>${esc(title)}</h3><button class="mclose" onclick="closeM()">${ic('close')}</button></div><p style="margin:0;color:var(--tx-2)">${message}</p><div class="mft"><button class="b g" id="cf_no">Cancel</button><button class="b ${okCls}" id="cf_ok">${esc(okLabel)}</button></div>`);
  m.querySelector('#cf_no').onclick = () => m.remove();
  m.querySelector('#cf_ok').onclick = () => { m.remove(); onOk(); };
}

function reviewSubmitModal(title, summaryRows, noteHtml, submitLabel, onSubmit) {
  const rows = summaryRows.map(([k, v]) => `<tr><td class="mu" style="width:36%">${esc(k)}</td><td class="wrap"><b>${v}</b></td></tr>`).join('');
  const m = modal(`<div class="mhd"><div><h3>${esc(title)}</h3><div class="mu sm-t">Please review all details carefully before submitting</div></div><button class="mclose" onclick="closeM()">${ic('close')}</button></div>${noteHtml ? `<div class="mb12">${noteHtml}</div>` : ''}<div class="card flush mb12"><div class="tw"><table class="compact">${rows}</table></div></div><div class="mft"><button class="b g" id="rv_back">Back / Edit</button><button class="b pri" id="rv_ok">${ic('send')} ${esc(submitLabel || 'Confirm & Submit')}</button></div>`);
  m.querySelector('#rv_back').onclick = () => m.remove();
  m.querySelector('#rv_ok').onclick = () => { if (onSubmit() !== false) m.remove(); };
}

/* Fixed-size PNG normalizer (for uniform company logo & authorized signature PNGs) */
const LOGO_FIXED_W = 320, LOGO_FIXED_H = 120;
const SIG_FIXED_W = 260, SIG_FIXED_H = 80;

function resizeImageToFixedPng(file, targetW, targetH, cb) {
  if (!file) return;
  const maxBytes = 5 * 1024 * 1024;
  if (file.size > maxBytes) { toast('Image too large (max 5 MB)', 'err'); return; }
  const reader = new FileReader();
  reader.onerror = () => toast('Could not read image file', 'err');
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => toast('Unsupported image format. Please upload a valid PNG/JPG/WebP/SVG.', 'err');
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, targetW, targetH);
        const pad = Math.round(Math.min(targetW, targetH) * 0.06);
        const availW = targetW - pad * 2;
        const availH = targetH - pad * 2;
        const scale = Math.min(availW / img.width, availH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, dx, dy, drawW, drawH);
        cb(canvas.toDataURL('image/png'), { width: targetW, height: targetH });
      } catch (e) {
        toast('Failed to process PNG image', 'err');
      }
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

const WM_MAX_W = 640, WM_MAX_H = 360;
function prepareWatermarkPng(file, maxW, maxH, cb) {
  if (!file || !file.type.startsWith('image/')) { toast('Please select a PNG, JPG, WebP, or SVG image', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => toast('Could not read image file', 'err');
    img.onload = () => {
      try {
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        const id = ctx.getImageData(0, 0, w, h);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
          if (a === 0) continue;
          const lum = (r + g + b) / 3;
          const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
          if (lum > 240 && maxDiff < 18) {
            d[i + 3] = 0;
          } else if (lum > 218 && maxDiff < 18) {
            d[i + 3] = Math.round(a * ((240 - lum) / 22));
          }
        }
        ctx.putImageData(id, 0, 0);
        cb(canvas.toDataURL('image/png'), { width: w, height: h });
      } catch (e) {
        toast('Failed to process watermark image', 'err');
      }
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

function resizePhotoForIdCard(file, outW = 240, outH = 300, cb) {
  if (!file || !file.type.startsWith('image/')) { toast('Please select an image file (JPG, PNG, WebP)', 'err'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => toast('Could not read photo file', 'err');
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, outW, outH);
        const srcRatio = img.width / img.height;
        const dstRatio = outW / outH;
        let sx = 0, sy = 0, sw = img.width, sh = img.height;
        if (srcRatio > dstRatio) {
          sw = img.height * dstRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstRatio;
          sy = Math.max(0, (img.height - sh) * 0.25);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        cb(canvas.toDataURL('image/jpeg', 0.86));
      } catch (e) {
        toast('Failed to process photo', 'err');
      }
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

function empBarcodeSvg(code, height = 28) {
  const s = String(code || 'ID').toUpperCase();
  const bars = [];
  let x = 2;
  const addBar = (w, draw) => {
    if (draw) bars.push(`<rect x="${x}" y="0" width="${w}" height="${height}" fill="#0F172A"/>`);
    x += w;
  };
  // Start guard
  addBar(2, true); addBar(1, false); addBar(1, true); addBar(2, false);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    for (let b = 0; b < 5; b++) {
      const bit = (c >> b) & 1;
      addBar(bit ? 2 : 1, true);
      addBar((i + b) % 2 === 0 ? 1 : 2, false);
    }
  }
  // End guard
  addBar(1, true); addBar(1, false); addBar(2, true);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 2} ${height}" class="id-barcode" preserveAspectRatio="none" aria-label="Barcode ${esc(s)}">${bars.join('')}</svg>`;
}

/* Minimal Enterprise Loading Bar & Buffer Helpers */
let _topLoadTimer = null;
function flashTopLoader(ms = 260) {
  const bar = document.getElementById('top-loader');
  if (!bar) return;
  clearTimeout(_topLoadTimer);
  bar.className = '';
  void bar.offsetWidth;
  bar.className = 'active';
  _topLoadTimer = setTimeout(() => { bar.className = 'done'; setTimeout(() => { bar.className = ''; }, 220); }, ms);
}

let _bufActive = 0;
function showBuffer(msg = 'Please wait...') {
  _bufActive++;
  const el = document.getElementById('app-buffer');
  const txt = document.getElementById('app-buffer-txt');
  if (txt) txt.textContent = msg;
  if (el) el.classList.add('show');
}
function hideBuffer(force = false) {
  _bufActive = force ? 0 : Math.max(0, _bufActive - 1);
  if (_bufActive > 0 && !force) return;
  const el = document.getElementById('app-buffer');
  if (el) el.classList.remove('show');
}
function withBuffer(msg, fn, delayMs = 260) {
  showBuffer(msg);
  setTimeout(() => {
    try { fn(); }
    finally { hideBuffer(); }
  }, delayMs);
}

/* Ultra-short Employee ID formatter (default: {PREFIX}{SEQ} -> e.g. AC1, AC2, AC10) */
const EMP_ID_PRESETS = [
  ['{PREFIX}{SEQ}', 'Shortest (e.g. AC1, AC2, AC10)'],
  ['{PREFIX}{SEQ2}', '2-Digit (e.g. AC01, AC02)'],
  ['{PREFIX}{SEQ3}', '3-Digit (e.g. AC001, AC002)'],
  ['E{SEQ}', 'Simple E-Number (e.g. E1, E2)'],
  ['{SEQ}', 'Numbers Only (e.g. 1, 2, 3)'],
  ['{SEQ3}', '3-Digit Numbers (e.g. 001, 002)']
];
function formatEmpId(pattern, prefix, seq) {
  const p = String(prefix || 'E').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'E';
  const n = Math.max(1, Number(seq) || 1);
  const yyyy = String(new Date().getFullYear());
  const yy = yyyy.slice(-2);
  return String(pattern || '{PREFIX}{SEQ}')
    .replace('{PREFIX}', p)
    .replace('{YYYY}', yyyy)
    .replace('{YY}', yy)
    .replace('{SEQ4}', String(n).padStart(4, '0'))
    .replace('{SEQ3}', String(n).padStart(3, '0'))
    .replace('{SEQ2}', String(n).padStart(2, '0'))
    .replace('{SEQ}', String(n));
}

/* Platform constants */
const DEFAULT_TEMP_PW = 'Welcome@123';
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ALL_MODULES = [
  { key: 'dash', label: 'Dashboard', short: 'Dash', icon: 'dash', grp: 'Overview' },
  { key: 'feed', label: 'News Feed', short: 'Feed', icon: 'newspaper', grp: 'Overview' },
  { key: 'onboard', label: 'Pre-Joining & Onboarding', short: 'Onbrd', icon: 'userPlus', grp: 'Workforce' },
  { key: 'emp', label: 'Employee Directory', short: 'Staff', icon: 'emp', grp: 'Workforce' },
  { key: 'org', label: 'Organization Chart', short: 'Org', icon: 'org', grp: 'Workforce' },
  { key: 'docs', label: 'Documents & Letters', short: 'Docs', icon: 'folder', grp: 'Workforce' },
  { key: 'att', label: 'Attendance', short: 'Att', icon: 'att', grp: 'Time & Leave' },
  { key: 'shifts', label: 'Shift Management', short: 'Shift', icon: 'shift', grp: 'Time & Leave' },
  { key: 'lv', label: 'Leave Management', short: 'Leave', icon: 'lv', grp: 'Time & Leave' },
  { key: 'tasks', label: 'Tasks & Timesheets', short: 'Tasks', icon: 'checkSquare', grp: 'Time & Leave' },
  { key: 'appr', label: 'Approvals', short: 'Appr', icon: 'appr', grp: 'Workflow' },
  { key: 'perf', label: 'Performance & Goals', short: 'Perf', icon: 'target', grp: 'Growth' },
  { key: 'lms', label: 'Learning (LMS)', short: 'LMS', icon: 'bookOpen', grp: 'Growth' },
  { key: 'pay', label: 'Payroll & Compliance', short: 'Pay', icon: 'pay', grp: 'Compensation' },
  { key: 'exp', label: 'Reimbursements', short: 'Claim', icon: 'exp', grp: 'Compensation' },
  { key: 'loans', label: 'Staff Loans', short: 'Loans', icon: 'loan', grp: 'Compensation' },
  { key: 'assets', label: 'Asset Register', short: 'Asset', icon: 'laptop', grp: 'Operations' },
  { key: 'exit', label: 'Separation & FnF', short: 'Exit', icon: 'userMinus', grp: 'Operations' },
  { key: 'desk', label: 'Helpdesk & Notices', short: 'Desk', icon: 'desk', grp: 'Operations' },
  { key: 'rep', label: 'Reports & Exports', short: 'Rep', icon: 'rep', grp: 'Governance' },
  { key: 'usr', label: 'Access Control', short: 'Roles', icon: 'usr', grp: 'Administration' },
  { key: 'co', label: 'Company Settings', short: 'OrgCfg', icon: 'co', grp: 'Administration' },
  { key: 'log', label: 'Audit Trail', short: 'Audit', icon: 'log', grp: 'Administration' }
];

const DEFAULT_MODULES_ON = {
  dash: true, feed: true, onboard: true, emp: true, org: true, docs: true, att: true, shifts: true, lv: true, tasks: true,
  appr: true, perf: true, lms: true, pay: true, exp: true, loans: true, assets: true, exit: true,
  desk: true, rep: true, usr: true, co: true, log: true
};

const GRANULAR_PERMS = [
  ['manageOnboard', 'Manage pre-joining candidates & offers'],
  ['viewEmp', 'View employee directory'],
  ['editEmp', 'Add, edit & import employees'],
  ['viewOrg', 'View organization hierarchy'],
  ['editOrg', 'Manage branches, grades, depts & GMs'],
  ['manageDocs', 'Manage policies, verify docs & issue letters'],
  ['viewAtt', 'View attendance records'],
  ['editAtt', 'Manual & bulk attendance entry'],
  ['manageShifts', 'Configure shift codes & rosters'],
  ['manageHolidays', 'Manage holiday calendar'],
  ['approveLv', 'Approve or reject leave & comp-off'],
  ['adjustLv', 'Adjust leave balances & run accruals'],
  ['manageLvPolicy', 'Configure leave policies'],
  ['approveReg', 'Approve attendance corrections'],
  ['manageTasks', 'Assign tasks & approve timesheets'],
  ['managePerf', 'Manage review cycles & appraisals'],
  ['manageLms', 'Create LMS courses, quizzes & track progress'],
  ['approveExp', 'Approve reimbursement claims'],
  ['recommendLoan', 'Recommend staff loans (GM)'],
  ['manageLoans', 'Sanction & disburse staff loans (Accounts)'],
  ['viewSal', 'View compensation & payslips'],
  ['editPayroll', 'Edit monthly payroll & tax declarations'],
  ['approvePayroll', 'Approve & lock payroll runs'],
  ['disbursePayroll', 'Mark payroll disbursed & export NEFT'],
  ['manageAssets', 'Manage assets, requests & maintenance'],
  ['manageExits', 'Process offboarding & F&F settlements'],
  ['resolveTix', 'Resolve helpdesk tickets & suggestions'],
  ['postAnn', 'Publish company notices'],
  ['viewReports', 'Export reports & compliance CSVs'],
  ['manageUsers', 'Manage users & role permissions'],
  ['editCompany', 'Edit company profile & policies'],
  ['viewAudit', 'View audit trail']
];

const ROLES = [
  'Employee',
  'Manager',
  'General Manager',
  'Upper Authority',
  'HR Admin',
  'Finance / Payroll Admin',
  'Company Admin'
];

const APPROVER_ROLE_LABELS = {
  mgr: 'Reporting Manager',
  gm: 'Department GM',
  upper: 'Upper Authority (Above GM)',
  hr: 'HR Admin',
  fin: 'Finance / Payroll Admin',
  coAdmin: 'Company Admin',
  sa: 'Super Admin'
};

const ATT_STATUS = [
  ['P', 'Present', '#059669'],
  ['A', 'Absent / LOP', '#DC2626'],
  ['H', 'Half Day', '#D97706'],
  ['WFH', 'Work From Home', '#0891B2'],
  ['OD', 'On Duty / Field', '#0F766E'],
  ['L', 'Paid Leave', '#2563EB'],
  ['WO', 'Weekly Off', '#94A3B8'],
  ['HOL', 'Holiday', '#7C3AED']
];
const ATT_MAP = Object.fromEntries(ATT_STATUS.map(([k, l, c]) => [k, { code: k, label: l, color: c }]));

const THEMES = [
  { id: 'light', name: 'Arctic Blue', desc: 'Classic navy sidebar & crisp blue', bg: '#F3F6FB', card: '#FFFFFF', nav: '#102147', accent: '#2563EB' },
  { id: 'dark', name: 'Midnight Dark', desc: 'Low-glare dark workspace', bg: '#0A1120', card: '#131E34', nav: '#0D1936', accent: '#2563EB' },
  { id: 'slate', name: 'Executive Slate', desc: 'Neutral charcoal & steel blue', bg: '#F4F5F7', card: '#FFFFFF', nav: '#1F2937', accent: '#334155' },
  { id: 'forest', name: 'Emerald Corporate', desc: 'Deep pine sidebar & emerald green', bg: '#F2F7F5', card: '#FFFFFF', nav: '#0E2F26', accent: '#047857' },
  { id: 'burgundy', name: 'Classic Crimson', desc: 'Formal maroon & wine accent', bg: '#F8F4F5', card: '#FFFFFF', nav: '#3B1219', accent: '#9F1239' },
  { id: 'sand', name: 'Warm Paper', desc: 'Warm stone canvas & bronze', bg: '#F6F3EE', card: '#FFFFFF', nav: '#2E251F', accent: '#92400E' }
];
