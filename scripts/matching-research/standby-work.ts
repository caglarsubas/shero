import assert from "node:assert/strict";
import { success, deployment } from "./benchmark-proposal";
import { permutation, teamsPerBlock } from "./continuous-workload";
import { primary, references, type Row, type Result } from "./standby-panels";
import { sum } from "./simulate";

type Counts = Result["counts"];
type Goals = Pick<
  Counts,
  | "repeated"
  | "laterMet"
  | "laterOffered"
  | "pairs"
  | "recovered"
  | "limitedOffered"
  | "limitedMet"
  | "limitedRepeated"
  | "bothOffered"
  | "bothMet"
  | "bothRepeated"
>;
export function passes(a: Goals, b: Goals) {
  return (
    success(a, b) &&
    a.limitedOffered >= b.limitedOffered &&
    a.limitedMet >= b.limitedMet &&
    a.limitedRepeated <= b.limitedRepeated &&
    a.bothOffered >= b.bothOffered &&
    a.bothMet >= b.bothMet &&
    a.bothRepeated <= b.bothRepeated
  );
}
export const criteria = {
  passes,
  extra: {
    limitedOffers: "limitedOffered",
    limitedMeetings: "limitedMet",
    bothOffers: "bothOffered",
    bothMeetings: "bothMet",
  },
} as const;

// Meet in the middle over three to thirteen signed cost differences.
// Enumerate at most 2^16 subsets per half. Maximizing the high bits of
// the mask resolves ties in the pre-drawn order, independently of results.
export function commonFour(costs: number[][], order: number[]) {
  return commonCosts(costs, order, 4);
}
export function commonCosts(
  costs: number[][],
  order: number[],
  size: 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14,
) {
  const n = costs.length;
  if (
    ![4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].includes(size) ||
    !n ||
    n > 32 ||
    order.length !== n ||
    new Set(order).size !== n ||
    order.some((i) => !Number.isInteger(i) || i < 0 || i >= n) ||
    costs.some(
      (x) =>
        x.length !== size ||
        x.some((v) => !Number.isSafeInteger(v) || v < 0 || v > 116),
    )
  )
    throw new Error(
      size === 4
        ? "INVALID_FOUR_WAY_COSTS"
        : size === 5
          ? "INVALID_FIVE_WAY_COSTS"
          : size === 6
            ? "INVALID_SIX_WAY_COSTS"
            : size === 7
              ? "INVALID_SEVEN_WAY_COSTS"
              : size === 8
                ? "INVALID_EIGHT_WAY_COSTS"
                : size === 9
                  ? "INVALID_NINE_WAY_COSTS"
                  : size === 10
                    ? "INVALID_TEN_WAY_COSTS"
                    : size === 11
                      ? "INVALID_ELEVEN_WAY_COSTS"
                      : size === 12
                        ? "INVALID_TWELVE_WAY_COSTS"
                        : size === 13
                          ? "INVALID_THIRTEEN_WAY_COSTS"
                          : "INVALID_FOURTEEN_WAY_COSTS",
    );
  const width = 2 * n * 116 + 1;
  // Each digit lies in [-n*116,n*116]. Even four such signed
  // differences fit exactly in a safe integer at the maximum block size.
  assert(Number.isSafeInteger(width ** Math.min(size - 1, 4)));
  // Each safe integer holds at most four signed differences.
  // Fourteen policies require a fourth component for the 13th difference.
  const pack = (key: number, extra: number, last: number, tail: number) =>
    size === 14
      ? `${key}/${extra}/${last}/${tail}`
      : size >= 10
        ? `${key}/${extra}/${last}`
        : size >= 6
          ? `${key}/${extra}`
          : key;
  const items = order.flatMap((i, pos) => {
    const row = costs[i];
    if (!row.every((v) => v > 0)) return [];
    const key = row
      .slice(0, Math.min(size - 1, 4))
      .reduce((a, v) => a * width + (v - row[size - 1]), 0);
    return [
      {
        key,
        extra: row
          .slice(4, Math.min(size - 1, 8))
          .reduce((a, v) => a * width + (v - row[size - 1]), 0),
        last: row
          .slice(8, Math.min(12, size - 1))
          .reduce((a, v) => a * width + (v - row[size - 1]), 0),
        tail: size === 14 ? row[12] - row[13] : 0,
        bit: 2 ** (n - 1 - pos),
      },
    ];
  });
  const mid = Math.floor(items.length / 2);
  type Plan = { count: number; mask: number };
  const best = new Map<number | string, Plan>();
  function visit(
    from: number,
    until: number,
    accept: (
      key: number,
      extra: number,
      last: number,
      tail: number,
      count: number,
      mask: number,
    ) => void,
  ) {
    function walk(
      pos: number,
      key: number,
      extra: number,
      last: number,
      tail: number,
      count: number,
      mask: number,
    ) {
      if (pos === until) {
        accept(key, extra, last, tail, count, mask);
        return;
      }
      const item = items[pos];
      walk(pos + 1, key, extra, last, tail, count, mask);
      walk(
        pos + 1,
        key + item.key,
        extra + item.extra,
        last + item.last,
        tail + item.tail,
        count + 1,
        mask + item.bit,
      );
    }
    walk(from, 0, 0, 0, 0, 0, 0);
  }
  function improves(p: Plan, count: number, mask: number) {
    return count > p.count || (count === p.count && mask > p.mask);
  }
  visit(0, mid, (value, extra, last, tail, count, mask) => {
    const key = pack(value, extra, last, tail);
    const p = best.get(key);
    if (!p || improves(p, count, mask)) best.set(key, { count, mask });
  });
  let winner = { count: 0, mask: 0 };
  visit(mid, items.length, (key, extra, last, tail, count, mask) => {
    const other = best.get(pack(-key, -extra, -last, -tail));
    if (other && improves(winner, count + other.count, mask + other.mask))
      winner = { count: count + other.count, mask: mask + other.mask };
  });
  const selected = costs.map(() => false);
  order.forEach((i, pos) => {
    selected[i] = !!(winner.mask & (1 << (n - 1 - pos)));
  });
  assert.equal(selected.filter(Boolean).length, winner.count);
  const minutes = Array.from({ length: size }, (_, k) =>
    sum(costs.map((c, i) => (selected[i] ? c[k] : 0))),
  );
  assert(minutes.every((m) => m === minutes[0]));
  return selected;
}
export function identical(rows: Row[]) {
  return identicalTeams<Counts>(rows, primary, references);
}
export function identicalTeams<C extends Counts>(
  rows: {
    first: number;
    paced: { arm: string; counts: C; changes: Result["changes"] }[];
  }[],
  primary: string,
  references: readonly string[],
) {
  const policyNames = [...references, primary];
  const size = policyNames.length;
  assert(
    (size === 4 ||
      size === 5 ||
      size === 6 ||
      size === 7 ||
      size === 8 ||
      size === 9 ||
      size === 10 ||
      size === 11 ||
      size === 12 ||
      size === 13) &&
      new Set(policyNames).size === size,
  );
  assert(rows.length > 0 && rows.length % teamsPerBlock === 0);
  const eligible = rows.map((t) =>
    policyNames.map((k) => {
      const r = t.paced.find((r) => r.arm === k);
      assert(r);
      return r;
    }),
  );
  const blocks = Array.from({ length: rows.length / teamsPerBlock }, (_, i) => {
    const start = i * teamsPerBlock,
      first = rows[start].first;
    const costs = eligible
      .slice(start, start + teamsPerBlock)
      .map((t) => t.map((r) => r.counts.minutes));
    const selected = commonCosts(costs, permutation(first, 0), size);
    return {
      first,
      selected,
      minutes: sum(costs.map((c, j) => (selected[j] ? c[0] : 0))),
    };
  });
  const selected = blocks.flatMap((b) => b.selected);
  const treated = selected.filter(Boolean).length,
    minutes = sum(blocks.map((b) => b.minutes));
  if (!treated) return { feasible: false as const, treated, minutes };
  const summary = deployment<C>(
    eligible.map((t, i) =>
      t.map((r) => (selected[i] ? r : { ...rows[i].paced[0], arm: r.arm })),
    ),
    primary,
    references,
    criteria,
  );
  for (const r of summary.results) {
    assert.equal(r.teamsWithWork, treated);
    assert.equal(r.counts.minutes, minutes);
  }
  return {
    feasible: true as const,
    treated,
    minutes,
    ...summary,
    blocks: blocks.map(({ first, minutes, selected }) => ({
      first,
      minutes,
      treated: selected.filter(Boolean).length,
    })),
  };
}
