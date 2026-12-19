// A null time is a missing result. Count it as a miss and sort it last.
export function distribution(times: (number | null)[], limitMs: number) {
  const successes = times
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  const rank = (n: number) => successes[Math.ceil(n * 0.9) - 1] ?? null;
  return {
    n: times.length,
    missing: times.length - successes.length,
    on_time: successes.filter((n) => n <= limitMs).length,
    p90_ms: rank(times.length),
    successful_p90_ms: rank(successes.length),
  };
}
