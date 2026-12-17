// Seeded generator of every line kind the rules list for the hidden tests.
// usage: node tools/gen.mjs <lines> <seed> [mix] > file.in
//   mix: mixed | checks | short | layouts | lengths | letters | long | valid | odd | errors
const N = +(process.argv[2] || 100000);
let seed = +(process.argv[3] || 1) >>> 0;
const mix = process.argv[4] || 'mixed';

function rnd() { // mulberry32
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (n) => (rnd() * n) | 0;
const pick = (a) => a[ri(a.length)];
const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIG = '0123456789';
const COUNTRIES = ['GB', 'DE', 'FR', 'NL', 'ES', 'IT', 'BE', 'CH', 'AT', 'PL', 'NO', 'SE', 'DK', 'FI', 'IE', 'PT', 'LU', 'MT', 'SA', 'AZ', 'VA', 'RS', 'IL', 'XX'];
const PUNCT = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
const FOREIGN = ['É', 'é', 'Ä', 'ö', 'Ñ', 'ñ', 'Ω', 'λ', 'Ж', 'я', 'Ç', 'ü'];

function mod97(s) { // s: compact upper IBAN-shaped string
  const moved = s.slice(4) + s.slice(0, 4);
  let r = 0;
  for (const ch of moved) {
    const c = ch.charCodeAt(0);
    if (c >= 65 && c <= 90) r = (r * 100 + c - 55) % 97;
    else r = (r * 10 + c - 48) % 97;
  }
  return r;
}
// Build a string of total length `len` whose checksum is 1, with given check digits if possible.
function makeValid(len, opts = {}) {
  const cc = opts.cc || (rnd() < 0.85 ? pick(COUNTRIES) : UP[ri(26)] + UP[ri(26)]);
  const letterRate = opts.letters ?? (rnd() < 0.3 ? 0.3 : 0);
  let body = '';
  for (let k = 0; k < len - 4; k++) body += rnd() < letterRate ? UP[ri(26)] : DIG[ri(10)];
  if (opts.check !== undefined) {
    // force given check digits by adjusting the last body digit(s) until checksum 1
    const cd = String(opts.check).padStart(2, '0');
    for (let t = 0; t < 2000; t++) {
      const s = cc + cd + body;
      if (mod97(s) === 1) return s;
      body = body.slice(0, -2) + DIG[ri(10)] + DIG[ri(10)];
    }
    return null;
  }
  const s0 = cc + '00' + body;
  const cd = 98 - mod97(s0); // standard computation gives 2..98
  return cc + String(cd).padStart(2, '0') + body;
}
function layout(s) {
  const k = ri(6);
  let t = s;
  if (k === 1) t = s.replace(/(.{4})/g, '$1 ').trim();
  else if (k === 2) t = [...s].map((ch) => ch + (rnd() < 0.2 ? ' '.repeat(1 + ri(2)) : '')).join('');
  else if (k === 3) t = ' '.repeat(ri(3)) + s.replace(/(.{4})/g, '$1  ') + ' '.repeat(ri(3));
  if (rnd() < 0.3) t = t.toLowerCase();
  else if (rnd() < 0.3) t = [...t].map((ch) => (rnd() < 0.5 ? ch.toLowerCase() : ch)).join('');
  return t;
}
function oneError(s) {
  const a = [...s];
  const k = ri(3);
  const p = 2 + ri(a.length - 2);
  if (k === 0) a[p] = /\d/.test(a[p]) ? DIG[(+a[p] + 1 + ri(9)) % 10] : UP[ri(26)];
  else if (k === 1 && p + 1 < a.length) [a[p], a[p + 1]] = [a[p + 1], a[p]];
  else { a[2] = DIG[ri(10)]; a[3] = DIG[ri(10)]; }
  return a.join('');
}
function junk() {
  const k = ri(12);
  if (k === 0) return '';
  if (k === 1) return ' '.repeat(1 + ri(5));
  if (k === 2) return DIG[ri(10)] + makeValid(20);
  if (k === 3) return UP[ri(26)] + DIG[ri(10)] + makeValid(18).slice(2);
  if (k === 4) return UP[ri(26)];
  if (k === 5) return pick(FOREIGN) + makeValid(20);
  if (k === 6) return UP[ri(26)] + pick(FOREIGN) + makeValid(20).slice(1);
  if (k === 7) return PUNCT[ri(PUNCT.length)] + makeValid(20);
  if (k === 8) return UP[ri(26)] + PUNCT[ri(PUNCT.length)] + makeValid(20).slice(1);
  if (k === 9) { let d = ''; for (let j = ri(30); j >= 0; j--) d += DIG[ri(10)]; return d; }
  if (k === 10) return UP[ri(26)] + UP[ri(26)];
  return 'g{' + makeValid(20).slice(2).toLowerCase();
}
function lineOf(kind) {
  switch (kind) {
    case 'valid': return layout(makeValid(15 + ri(20)));
    case 'letters': return layout(makeValid(15 + ri(20), { letters: 0.6 }));
    case 'error': return layout(oneError(makeValid(15 + ri(20))));
    case 'check': {
      const s = makeValid(15 + ri(20), { check: pick([0, 1, 2, 97, 98, 99]) });
      return layout(s && rnd() < 0.5 ? s : oneError(s || makeValid(20)));
    }
    case 'len': return layout(makeValid(pick([13, 14, 15, 16, 33, 34, 35, 36])));
    case 'long': return layout(makeValid(35 + ri(36)));
    case 'checkletter': { const s = makeValid(20); return layout(s.slice(0, 2) + UP[ri(26)] + s.slice(3)); }
    case 'punct': { const s = makeValid(20); const p = 4 + ri(16); return layout(s.slice(0, p) + PUNCT[ri(PUNCT.length)] + s.slice(p + 1)); }
    case 'foreign': { const s = makeValid(20); const p = 2 + ri(18); return s.slice(0, p) + pick(FOREIGN) + s.slice(p + 1); }
    default: return junk();
  }
}
const MIX = {
  mixed: { valid: 4, letters: 1, error: 2, check: 1, len: 1, long: 1, checkletter: 0.5, punct: 0.5, foreign: 0.5, junk: 2 },
  checks: { check: 8, valid: 1, error: 1, junk: 1 },
  short: { junk: 8, valid: 8, error: 2, check: 1, len: 1 },
  layouts: { valid: 12, letters: 2, error: 3, junk: 2, len: 1 },
  lengths: { len: 8, valid: 3, error: 1, junk: 1 },
  letters: { letters: 8, valid: 1, error: 2, junk: 1 },
  long: { long: 8, valid: 2, error: 1, junk: 1 },
  valid: { valid: 12, letters: 3, error: 2, junk: 2, check: 1 },
  odd: { foreign: 4, punct: 4, checkletter: 3, valid: 6, error: 2, junk: 2 },
  errors: { error: 10, valid: 5, junk: 2, check: 1, len: 1 },
}[mix];
const kinds = Object.keys(MIX);
const total = kinds.reduce((a, k) => a + MIX[k], 0);
const out = [];
for (let i = 0; i < N; i++) {
  let x = rnd() * total, kind = kinds[0];
  for (const k of kinds) { x -= MIX[k]; if (x < 0) { kind = k; break; } }
  out.push(lineOf(kind));
}
process.stdout.write(out.join('\n') + '\n');
