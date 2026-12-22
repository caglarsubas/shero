const intakeWeeks = 8;

function checkOpenings(k: number) {
  if (!Number.isInteger(k) || k < 0 || k > intakeWeeks)
    throw new Error("INVALID_OPENINGS");
}

// An independent coin at each eligible opening, stopping at the first win.
// Index zero is the first eligible opportunity, regardless of calendar week.
export function lotteryWeights(openings: number, probability: number) {
  checkOpenings(openings);
  if (!Number.isFinite(probability) || probability < 0 || probability > 1)
    throw new Error("INVALID_PROBABILITY");
  const miss = 1 - probability;
  return {
    none: miss ** openings,
    release: Array.from(
      { length: openings },
      (_, j) => probability * miss ** j,
    ),
  };
}

// Match the expected number of pools using one review on the tuning sample.
// Grouping equal counts makes the result independent of pool order.
export function matchProbability(counts: number[], used: number) {
  if (!Array.isArray(counts)) throw new Error("INVALID_OPENINGS");
  const frequencies = Array<number>(intakeWeeks + 1).fill(0);
  for (const k of counts) {
    checkOpenings(k);
    frequencies[k]++;
  }
  const available = counts.length - frequencies[0];
  if (!Number.isSafeInteger(used) || used < 0 || used > available)
    throw new Error("INVALID_USE");
  // With no available openings every probability achieves zero use.
  if (used === 0) return 0;
  if (used === available) return 1;

  let low = 0,
    high = 1;
  for (;;) {
    const p = low + (high - low) / 2;
    if (p === low || p === high) return p;
    let expected = 0;
    for (let k = 1; k <= intakeWeeks; k++) {
      // Compute 1 - (1-p)^k accurately even for very small p.
      expected -= frequencies[k] * Math.expm1(k * Math.log1p(-p));
    }
    if (expected === used) return p;
    if (expected < used) low = p;
    else high = p;
  }
}
