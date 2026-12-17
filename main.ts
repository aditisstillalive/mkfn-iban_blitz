// iban_blitz: bulk IBAN mod-97 validator for make.fun (Node.js 22, `node main.ts`).
// One Buffer in, one pass over the bytes, one Buffer out. No strings, no BigInt,
// no division in the hot loop: the remainder advances through a 98x256 table.

const fs = process.getBuiltinModule('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// ---- transition table: STEP[(r << 8) | byte] = next remainder, 97 = dead ----
const DEAD = 97;
const STEP = new Uint8Array(98 << 8).fill(DEAD);
for (let r = 0; r < 97; r++) {
  const row = r << 8;
  for (let d = 0; d < 10; d++) STEP[row | (48 + d)] = (r * 10 + d) % 97;
  for (let k = 0; k < 26; k++) {
    const v = (r * 100 + 10 + k) % 97;
    STEP[row | (65 + k)] = v; // A-Z
    STEP[row | (97 + k)] = v; // a-z
  }
}

function validate(buf, len, out) {
  let i = 0;
  let o = 0;
  while (i < len) {
    let c = buf[i++];
    while (c === 32) c = buf[i++];
    // first character: ASCII letter, upper-cased. Clearing bit 5 maps a-z onto
    // A-Z and leaves '[' .. '`', '{' .. 0x7f and every byte >= 0x80 outside it.
    const c1 = c & 0xdf;
    if (c1 - 65 >>> 0 > 25) {
      while (c !== 10) c = buf[i++];
      o = xx(out, o);
      continue;
    }
    c = buf[i++];
    while (c === 32) c = buf[i++];
    const c2 = c & 0xdf;
    if (c2 - 65 >>> 0 > 25) {
      while (c !== 10) c = buf[i++];
      o = xx(out, o);
      continue;
    }
    out[o] = c1;
    out[o + 1] = c2;
    // check digits
    c = buf[i++];
    while (c === 32) c = buf[i++];
    const d3 = c - 48;
    let ok = d3 >= 0 && d3 <= 9;
    let d4 = 0;
    if (ok) {
      c = buf[i++];
      while (c === 32) c = buf[i++];
      d4 = c - 48;
      ok = d4 >= 0 && d4 <= 9;
    }
    if (!ok) {
      while (c !== 10) c = buf[i++];
      o = invalid(out, o + 2);
      continue;
    }
    // body: everything after the first four, spaces skipped
    let r = 0;
    let n = 4;
    for (;;) {
      c = buf[i++];
      if (c === 10) break;
      if (c === 32) continue;
      r = STEP[(r << 8) | c];
      n++;
    }
    if (r !== DEAD && n >= 15 && n <= 34 &&
        (r * 1000000 + (c1 - 55) * 10000 + (c2 - 55) * 100 + d3 * 10 + d4) % 97 === 1) {
      o = valid(out, o + 2);
    } else {
      o = invalid(out, o + 2);
    }
  }
  return o;
}

function xx(out, o) {
  out[o] = 88; out[o + 1] = 88;
  return invalid(out, o + 2);
}
// " INVALID\n"
function invalid(out, o) {
  out[o] = 32; out[o + 1] = 73; out[o + 2] = 78; out[o + 3] = 86; out[o + 4] = 65;
  out[o + 5] = 76; out[o + 6] = 73; out[o + 7] = 68; out[o + 8] = 10;
  return o + 9;
}
// " VALID\n"
function valid(out, o) {
  out[o] = 32; out[o + 1] = 86; out[o + 2] = 65; out[o + 3] = 76; out[o + 4] = 73;
  out[o + 5] = 68; out[o + 6] = 10;
  return o + 7;
}

const names = fs.readdirSync(inDir);
for (let k = 0; k < names.length; k++) {
  const name = names[k];
  if (!name.endsWith('.in')) continue;
  let buf = fs.readFileSync(inDir + '/' + name);
  let len = buf.length;
  if (len > 0 && buf[len - 1] !== 10) {
    const b = Buffer.allocUnsafe(len + 1);
    buf.copy(b);
    b[len++] = 10;
    buf = b;
  }
  const out = Buffer.allocUnsafe(len * 11 + 16);
  const o = validate(buf, len, out);
  fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out.subarray(0, o));
}
