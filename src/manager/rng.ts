// Seeded random numbers for the manager mode (same generator as the match engine's
// mulberry32), with a state that can be saved and restored.

export type Rng = { next(): number; state(): number };

export function restoreRng(state: number): Rng {
  let a = state >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    state: () => a,
  };
}

export const makeRng = (seed: number): Rng => restoreRng(seed);

/** Integer in [lo, hi]. */
export const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng.next() * (hi - lo + 1));
/** Roughly normal (sum of three uniforms), mean 0, sd about 1. */
export const randNorm = (rng: Rng) => (rng.next() + rng.next() + rng.next() - 1.5) * 2;
export const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng.next() * xs.length)];
