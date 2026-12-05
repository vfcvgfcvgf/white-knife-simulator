// Seeded random numbers. Every fight runs from a seed, so the same seed plus
// the same inputs always plays out the same way. That's what will make
// replays and shareable runs possible later.

export function createRng(seed = (Math.random() * 0xffffffff) >>> 0) {
  let state = seed >>> 0;

  // mulberry32: tiny, fast, good enough for bullet patterns.
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed,
    // GML random(n): float in [0, n)
    random: (n = 1) => next() * n,
    // GML random_range(a, b)
    range: (a, b) => a + next() * (b - a),
    // GML irandom(n): integer in [0, n] (inclusive, like GameMaker)
    irandom: (n) => Math.floor(next() * (n + 1)),
    // GML irandom_range(a, b), inclusive
    irange: (a, b) => { const lo = Math.min(a, b); const hi = Math.max(a, b); return lo + Math.floor(next() * (hi - lo + 1)); },
    // GML choose(...)
    choose: (...items) => items[Math.floor(next() * items.length)],
    // GML randomize(): a new random seed
    randomize: () => { state = (Math.random() * 0xffffffff) >>> 0; },
  };
}
