// Brief's rule written out literally (strings, regex, BigInt). Slow; for checking only.
// usage: node tools/oracle.mjs < input > expected
import { readFileSync } from 'node:fs';

const text = readFileSync(0, 'utf8');
const lines = text.split('\n');
if (lines[lines.length - 1] === '') lines.pop();
const out = [];
for (const line of lines) {
  const s = line.replaceAll(' ', '').toUpperCase();
  const a = s.charCodeAt(0), b = s.charCodeAt(1);
  if (!(a >= 65 && a <= 90 && b >= 65 && b <= 90)) { out.push('XX INVALID'); continue; }
  const cc = s.slice(0, 2);
  let ok = s.length >= 15 && s.length <= 34 && /^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s);
  if (ok) {
    const moved = s.slice(4) + s.slice(0, 4);
    const digits = moved.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
    ok = BigInt(digits) % 97n === 1n;
  }
  out.push(cc + (ok ? ' VALID' : ' INVALID'));
}
process.stdout.write(out.join('\n') + '\n');
