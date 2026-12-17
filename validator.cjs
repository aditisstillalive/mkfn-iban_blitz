// iban_blitz: bulk IBAN mod-97 validator for make.fun (Node.js 22, `node main.ts`).
// One Buffer in, one pass over the bytes, one Buffer out. No strings, no BigInt,
// no division in the hot loop: the remainder advances through a 98x256 table.
// Plain CommonJS on purpose: main.ts only requires this file, because Node's
// type stripper costs CPU in proportion to the size of the .ts it is given.

// JIT tiering for a run that is one long hot loop on one CPU: compile the
// on-stack replacement synchronously instead of interpreting while a background
// thread compiles (both bill the same CPU). process.binding('v8') reaches the
// same setFlagsFromString for ~0.2 ms; loading the node:v8 module costs ~2.6 ms.
process.noDeprecation = true;
try {
  process.binding('v8').setFlagsFromString('--no-concurrent-osr');
} catch {
  process.getBuiltinModule('node:v8').setFlagsFromString('--no-concurrent-osr');
}

const fs = process.getBuiltinModule('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// ---- transition table: STEP[(r << 8) | byte] ----
//   0..96  next remainder (digit: r*10+d, letter of either case: r*100+10..35)
//   97     dead: any byte outside [0-9A-Za-z ] in the body; absorbing
//   space  keeps the state; LF ends the line as EOL | state (> 255)
const DEAD = 97;
const EOL = 256;
const STEP = new Uint16Array(98 << 8).fill(DEAD);
for (let r = 0; r < 98; r++) {
  const row = r << 8;
  STEP[row | 32] = r;
  STEP[row | 10] = EOL | r;
  if (r === DEAD) break;
  for (let d = 0; d < 10; d++) STEP[row | (48 + d)] = (r * 10 + d) % 97;
  for (let k = 0; k < 26; k++) {
    const v = (r * 100 + 10 + k) % 97;
    STEP[row | (65 + k)] = v; // A-Z
    STEP[row | (97 + k)] = v; // a-z
  }
}
// 1 for every byte that counts towards the length (all but the space)
const COUNTS = new Uint8Array(256).fill(1);
COUNTS[32] = 0;

// One line per turn of the outer loop. The head (first four non-space bytes) is
// read by hand; then one table loop runs to the LF: from state 0 it is the body
// checksum, from DEAD it is the skip to the end of a line that already failed.
// Small graph on purpose: TurboFan compiles it once, inside the timed run.
function validate(buf, len, out) {
  let i = 0;
  let o = 0;
  while (i < len) {
    let r = DEAD;
    let n = 0;
    let head = 0;
    let c1 = 88; // 'X'
    let c2 = 88;
    let c = buf[i++];
    while (c === 32) c = buf[i++];
    // Clearing bit 5 maps a-z onto A-Z and leaves '[' .. '`', '{' .. 0x7f and
    // every byte >= 0x80 outside A-Z, so one range test checks a leading letter.
    if ((c & 0xdf) - 65 >>> 0 < 26) {
      const u1 = c & 0xdf;
      c = buf[i++];
      while (c === 32) c = buf[i++];
      if ((c & 0xdf) - 65 >>> 0 < 26) {
        c1 = u1;
        c2 = c & 0xdf;
        c = buf[i++];
        while (c === 32) c = buf[i++];
        const d3 = c - 48;
        if (d3 >>> 0 < 10) {
          c = buf[i++];
          while (c === 32) c = buf[i++];
          const d4 = c - 48;
          if (d4 >>> 0 < 10) {
            // the moved head always expands to six decimal digits
            head = (c1 - 55) * 10000 + (c2 - 55) * 100 + d3 * 10 + d4;
            r = 0;
            n = 4;
            c = buf[i++];
          }
        }
      }
    }
    for (;;) {
      const s = STEP[(r << 8) | c];
      if (s > 255) break;
      r = s;
      n += COUNTS[c];
      c = buf[i++];
    }
    out[o] = c1;
    out[o + 1] = c2;
    out[o + 2] = 32;
    if (r !== DEAD && n >= 15 && n <= 34 && (r * 1000000 + head) % 97 === 1) {
      out[o + 3] = 86; out[o + 4] = 65; out[o + 5] = 76; out[o + 6] = 73; out[o + 7] = 68; // VALID
      out[o + 8] = 10;
      o += 9;
    } else {
      out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65; out[o + 7] = 76; // INVALID
      out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
      o += 11;
    }
  }
  return o;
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
