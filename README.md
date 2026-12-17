# iban_blitz

[![bounty](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/aditisstillalive/mkfn-iban_blitz/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/aditisstillalive/mkfn-iban_blitz/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Entry for the make.fun bounty
[Fastest Bulk IBAN Checksum Validator in Node](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9).

For every input line: strip spaces, upper-case, answer `CC VALID` / `CC INVALID`
(or `XX INVALID` when the first two characters are not both A-Z), checking length
15..34, the shape `^[A-Z]{2}\d{2}[A-Z0-9]+$` and the ISO 13616 mod-97 checksum.

## How it is fast

At ~100k lines a test, Node's own start-up and JIT dominate the bill, so most of the
wins are about what V8 does before and around the loop, not inside it:

- **Two-line `main.ts`.** Node 22 runs `main.ts` through its WebAssembly type stripper,
  whose CPU grows with the size of the file it is given (measured: +6 ms at 5.6 KB,
  +65 ms at 23 KB). `main.ts` only `require`s `validator.cjs`, plain CommonJS that
  skips the stripper (CJS beat an ESM `import` by ~4 ms: the ESM loader costs more).
- **Synchronous OSR.** The run is one hot loop on one CPU, so `validator.cjs` sets
  `--no-concurrent-osr`: TurboFan compiles the loop at once instead of the interpreter
  grinding on while a background thread compiles on the same core (~4.5 ms). It goes
  through `process.binding('v8')` (~0.2 ms) rather than loading `node:v8` (~2.6 ms),
  falling back to the module if the binding is ever gone.
- **Small graph.** `validate` has one table loop for both the body checksum and the
  skip to the end of a failed line, and one output site: TurboFan's compile went from
  ~10 ms to ~6 ms.
- **One Buffer in, one Buffer out.** `readFileSync` the case, write every answer into a
  preallocated byte buffer, one `writeFileSync`. No strings, no `split`, no BigInt.
- **Head last, without buffering.** The first four characters (two letters, two check
  digits) always expand to exactly six decimal digits, so the moved-to-the-end head is
  folded in once per line as `(r * 10^6 + head) % 97`.
- **No division in the hot loop.** The body remainder steps through a precomputed
  `98 x 256` transition table (`STEP[r << 8 | byte]`): digits, both letter cases, the
  space (state kept), the LF (`EOL | state`, ends the loop) and an absorbing "dead"
  state for any other byte (punctuation, non-ASCII), one load per byte. An arithmetic
  `r * mul + val` loop with lazy reduction measured 1.6-2x slower.
- **Case folding by bit 5.** `byte & 0xdf` maps a-z onto A-Z and leaves `[`..`` ` ``,
  `{`..`DEL` and every UTF-8 byte outside A-Z, so the leading-letter test is one range check.

## Checking it

```sh
tools/verify.sh <kit-dir>   # kit examples vs reference + 10 generated mixes vs the oracle
```

`tools/oracle.mjs` is the brief written out literally (string functions, regex, BigInt);
`tools/gen.mjs` is a seeded generator of every line kind the rules list for the hidden
tests (check digits 00/01/02/97/98/99, lengths 13-16 and 33-36, long lines, letters
outside A-Z, punctuation, spacing layouts, lower/mixed case, single errors, junk).

## License

MIT
