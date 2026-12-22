import type { Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import { prioritizedMaximum, survivesWithdrawals } from "./opportunity";
import { shiftExposure } from "./shift-protection";

const endpoints = (pairs: Pair[]) =>
  new Set(pairs.flatMap(({ a, b }) => [a, b]));

// Additional veto after ordinary service, capacity and shift protections.
// A witness certifies options on today's graph only. It reserves no offers.
export function recoveryWitness(
  s: Snapshot,
  ordinary: Pair[],
  extra: Pair,
  priority: number[],
  strict: boolean,
) {
  if (typeof strict !== "boolean") throw new Error("INVALID_RECOVERY_MODE");
  const { affected } = shiftExposure(s, ordinary, extra);
  const n = s.ids.length;
  if (
    new Set(s.ids).size !== n ||
    Array.from(s.ids).some((id) => !Number.isSafeInteger(id) || id < 0) ||
    s.capacity >= 5 ||
    Array.from(s.reference).some(
      (p) => !p || !s.edges.some((e) => e.a === p.a && e.b === p.b),
    ) ||
    endpoints(s.reference).size !== 2 * s.capacity
  )
    throw new Error("INVALID_SNAPSHOT");
  // Validate before removing recipients. Even a served claim must be unique.
  if (
    !Array.isArray(priority) ||
    new Set(priority).size !== priority.length ||
    Array.from(priority).some((i) => !Number.isInteger(i) || i < 0 || i >= n)
  )
    throw new Error("INVALID_PRIORITY");
  const taken = endpoints(ordinary);
  const used = (i: number) => i === extra.a || i === extra.b;
  const before = s.edges.filter(({ a, b }) => !taken.has(a) && !taken.has(b));
  const after = before.filter(({ a, b }) => !used(a) && !used(b));
  const unpaid = priority.filter((i) => !taken.has(i) && !used(i));

  // Compare the same people, including when several claims compete for
  // one partner. Existing claims precede newly affected neighbors.
  const order = [...new Set([...unpaid, ...affected])];
  const possible = endpoints(prioritizedMaximum(n, before, order));
  const required = order.filter(
    (i) => possible.has(i) || (strict && affected.includes(i)),
  );
  const veto = (reason: "edge" | "joint" | "withdrawals") => ({
    allow: false as const,
    reason,
    required,
    witness: [] as Pair[],
  });
  // Unpaid claims keep every option, even when the priority maximum
  // could not cover that claimant or a substitute partner is available.
  if (unpaid.some((i) => affected.includes(i))) return veto("edge");
  const witness = prioritizedMaximum(n, after, required);
  const kept = endpoints(witness);
  if (required.some((i) => !kept.has(i))) return veto("joint");
  if (strict && affected.length && !survivesWithdrawals(n, after, required, 2))
    return veto("withdrawals");
  return { allow: true as const, reason: "pass" as const, required, witness };
}
