// Top-10 word frequency, variant B: a hash table of our own over the raw
// bytes. No string is allocated per occurrence: each slot remembers where
// its word sits in the input buffer, its length, its hash and its count,
// and a hash hit is always confirmed by comparing the bytes themselves,
// so two different words can never merge. The best ten are then picked
// from the distinct slots only.
// Sorting rule: count descending, then word ascending (byte order).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });

for (const name of readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const buf = readFileSync(inDir + '/' + name);
  const n = buf.length;

  // Table sized from the input: distinct words are far fewer than bytes,
  // and a load under a half keeps probes at one or two slots.
  let cap = 1024;
  while (cap < 262144 && cap * 5 < n) cap *= 2;
  const mask = cap - 1;
  const starts = new Uint32Array(cap);
  const lens = new Uint32Array(cap);
  const hashes = new Uint32Array(cap);
  const counts = new Uint32Array(cap);
  const distinct = [];

  let start = -1;
  let hash = 0;
  for (let i = 0; i <= n; i++) {
    const c = i < n ? buf[i] : 32;
    if (c >= 97 && c <= 122) {
      if (start < 0) {
        start = i;
        hash = 5381;
      }
      hash = (Math.imul(hash, 33) ^ c) | 0;
    } else if (start >= 0) {
      const len = i - start;
      // Avalanche the running hash so short words spread over the table.
      let h = Math.imul(hash ^ (hash >>> 15), 2246822519);
      h ^= h >>> 13;
      const slotHash = h >>> 0;
      let slot = slotHash & mask;
      for (;;) {
        const slotLen = lens[slot];
        if (slotLen === 0) {
          starts[slot] = start;
          lens[slot] = len;
          hashes[slot] = slotHash;
          counts[slot] = 1;
          distinct.push(slot);
          break;
        }
        if (slotLen === len && hashes[slot] === slotHash) {
          const other = starts[slot];
          let same = true;
          for (let k = len - 1; k >= 0; k--) {
            if (buf[other + k] !== buf[start + k]) {
              same = false;
              break;
            }
          }
          if (same) {
            counts[slot]++;
            break;
          }
        }
        slot = (slot + 1) & mask;
      }
      start = -1;
    }
  }

  // Byte-order comparison of two words held in the buffer; a word that
  // begins another comes first, which the length tail handles.
  const compareWords = (s1, l1, s2, l2) => {
    const shared = l1 < l2 ? l1 : l2;
    for (let k = 0; k < shared; k++) {
      const d = buf[s1 + k] - buf[s2 + k];
      if (d !== 0) return d;
    }
    return l1 - l2;
  };

  const topSlots = [];
  for (let d = 0; d < distinct.length; d++) {
    const slot = distinct[d];
    const count = counts[slot];
    const size = topSlots.length;
    if (size === 10) {
      const worst = topSlots[9];
      const worstCount = counts[worst];
      if (count < worstCount) continue;
      if (
        count === worstCount &&
        compareWords(starts[slot], lens[slot], starts[worst], lens[worst]) > 0
      ) {
        continue;
      }
    }
    let pos = Math.min(size, 9);
    while (pos > 0) {
      const prev = topSlots[pos - 1];
      const prevCount = counts[prev];
      if (prevCount > count) break;
      if (
        prevCount === count &&
        compareWords(starts[prev], lens[prev], starts[slot], lens[slot]) < 0
      ) {
        break;
      }
      pos--;
    }
    topSlots.splice(pos, 0, slot);
    if (topSlots.length > 10) topSlots.length = 10;
  }

  let out = '';
  for (let i = 0; i < topSlots.length; i++) {
    const slot = topSlots[i];
    out +=
      buf.toString('latin1', starts[slot], starts[slot] + lens[slot]) +
      ' ' +
      counts[slot] +
      '\n';
  }
  writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
}
