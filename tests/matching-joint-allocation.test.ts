import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  methods,
  openingPlan,
  solve,
  type Picked,
  type Menu,
  type Method,
} from "../scripts/matching-research/joint-allocation";
import { checkAccess } from "../scripts/matching-research/joint-audit";
import { opportunities } from "../scripts/matching-research/joint-panels";
import { draws, sum } from "../scripts/matching-research/simulate";

const window = (available: number) => ({
  week: 5,
  weekly: 24,
  available,
  denials: [0, 0, 0, 0],
});
const option = (id: number, arrival = 0, oneWindow = false) => ({
  id,
  arrival,
  oneWindow,
  rank: 50 - id,
});
const menu = (
  pool: number,
  limited: boolean,
  ...partners: Menu["partners"]
): Menu => ({
  pool,
  claim: { id: 0, arrival: 0, oneWindow: limited },
  opened: 1,
  kind: "renew",
  partners,
});
test("a shared review restores a later reservation without changing the claimant or increasing minutes", () => {
  const inputs = [
    menu(0, true, option(1), option(2, 4)),
    menu(1, false, option(1, 4)),
  ];
  const w = window(7);
  expect(opportunities(inputs, 5, 7, 14, true)).toMatchObject({
    conflict: true,
    both: false,
  });
  expect(opportunities(inputs, 5, 7, 14)).toMatchObject({
    conflict: false,
    both: true,
  });
  const prior = [{ pool: 0, index: 0 }];
  expect(solve(w, inputs, "fixedPartners").funded).toEqual(prior);
  for (const method of ["joint", "repair"] as const) {
    const result = solve(w, inputs, method);
    expect(result.before).toEqual(prior);
    expect(result.funded).toEqual([{ pool: 0, index: 1 }]);
    expect(openingPlan(result, 5).log).toMatchObject({
      owner: 0,
      guaranteed: 0,
      held: 7,
    });
  }
  expect(solve(window(6), inputs, "joint").funded).toEqual([]);
});
test("a second partner is never a second funding slot, even with unlimited weekly slack", () => {
  const inputs = [menu(1, false, option(1, 4), option(2, 0, true))];
  expect(opportunities(inputs, 5, 24, 14)).toEqual({
    later: true,
    limited: true,
    both: false,
    conflict: true,
  });
  expect(solve(window(24), inputs, "joint").funded).toEqual([
    { pool: 1, index: 0 },
  ]);
});
test("protect a person who would lose access even if the aggregate improves", () => {
  const inputs = [menu(0, false, option(1, 0, true), option(2, 4, true))];
  const p = solve(window(9), inputs, "pooled");
  expect(p.funded).toEqual([{ pool: 0, index: 1 }]);
  expect(() => checkAccess(inputs, p.before, p.funded, 5, false)).toThrow();
  expect(solve(window(9), inputs, "joint").funded).toEqual(p.before);
  expect(solve(window(9), inputs, "repair").funded).toEqual(p.before);
});
test("a funded review can shift to a different pool and use an alternative partner together", () => {
  const inputs = [
    menu(0, true, option(1)),
    menu(1, false, option(1)),
    menu(2, false, option(1), option(2, 4)),
  ];
  const choice = solve(window(14), inputs, "joint");
  expect(choice.before.map((p) => p.pool)).toEqual([0, 1]);
  expect(choice.funded).toEqual([
    { pool: 0, index: 0 },
    { pool: 2, index: 1 },
  ]);
  expect(solve(window(14), inputs.slice().reverse(), "joint").funded).toEqual(
    choice.funded,
  );
  const tight = solve(window(13), inputs, "joint");
  expect(tight.funded).toEqual(tight.before);
});
test("preferred partner survives unchanged access and identical signatures retain the higher score", () => {
  const inputs = [
    menu(0, true, option(1), option(2, 5), option(3, 4), option(4, 5)),
  ];
  expect(solve(window(9), inputs, "joint").funded[0].index).toBe(1);
  const urgent = [menu(0, true, option(1), option(2, 5), option(3, 2))];
  expect(solve(window(9), urgent, "joint").funded[0].index).toBe(2);
  const same = [menu(0, true, option(1), option(2))];
  expect(solve(window(9), same, "joint").funded[0].index).toBe(0);
});
test("invalid rankings, future entrants, duplicate partners and unaffordable setups cannot enter the plan", () => {
  const v = menu(0, false, option(1));
  for (const wrong of [
    [v, v],
    [menu(0, true, option(1), option(1))],
    [menu(0, false, option(2), option(1))],
    [menu(0, false, option(1, 6))],
    [menu(0, true, option(0))],
    [menu(1, false)],
    [menu(2, false, { ...option(1), rank: -1 })],
    [{ ...v, opened: 5 }],
  ]) {
    expect(() => solve(window(9), wrong, "joint")).toThrow(
      "INVALID_JOINT_MENU",
    );
  }
  expect(() => solve(window(25), [v], "joint")).toThrow();
  expect(
    solve(window(8), [{ ...v, kind: "coordinate" }], "joint").funded,
  ).toHaveLength(0);
});

// Independent search over every partner and the no-review option, without
// collapsing equivalent access attributes. Compare the full objective.
function brute(
  menus: Menu[],
  before: Picked[],
  budget: number,
  method: Method,
  chosen: Picked[],
) {
  const byPool = (p: Picked) => menus[p.pool];
  function features(picks: Picked[]) {
    const people = picks.flatMap((p) => {
      const m = byPool(p);
      return [m.claim, m.partners[p.index]].map((member) => ({
        ...member,
        key: `${p.pool}/${member.id}`,
      }));
    });
    const limited = people.filter((p) => p.oneWindow).length;
    const recent = people.filter((p) => p.arrival >= 2).length;
    const reached = people
      .filter((p) => p.oneWindow || p.arrival >= 2)
      .map((p) => p.key);
    return {
      limited,
      recent,
      reached,
      gain: [
        +(limited > 0) + +(recent > 0),
        reached.length,
        people.filter((p) => p.arrival === 2).length,
        people.filter((p) => p.oneWindow && p.arrival >= 2).length,
      ],
    };
  }
  const reference = features(before);
  const order = menus
    .slice()
    .sort(
      (a, b) =>
        Number(b.claim.oneWindow) - Number(a.claim.oneWindow) ||
        ((a.pool + 3) % 4) - ((b.pool + 3) % 4),
    );
  const score = (v: Picked[]) => {
    const r = features(v);
    if (
      v.length < before.length ||
      r.limited < reference.limited ||
      r.recent < reference.recent
    )
      return;
    if (
      method !== "pooled" &&
      reference.reached.some((key) => !r.reached.includes(key))
    )
      return;
    const gain = method === "repair" ? r.gain.slice(0, 1) : r.gain;
    const included = (pool: number) => v.some((p) => p.pool === pool);
    const swapped = v.filter((p) => p.index > 0);
    return [
      ...gain,
      -before.filter((b) => !included(b.pool)).length,
      -swapped.length,
      -sum(
        swapped.map(
          (p) => byPool(p).partners[0].rank - byPool(p).partners[p.index].rank,
        ),
      ),
      ...order.map((m) => Number(included(m.pool))),
    ];
  };
  const higher = (a: number[], b: number[]) => {
    const i = a.findIndex((n, j) => n !== b[j]);
    return i !== -1 && a[i] > b[i];
  };
  const prior = score(before);
  assert(prior);
  const frozen: number[] = prior;
  let best: number[] = prior;
  function visit(i: number, v: Picked[], spend: number, setup: number) {
    if (spend > budget || setup > 14) return;
    if (i === menus.length) {
      const q = score(v),
        len = method === "repair" ? 1 : 4;
      if (q && higher(q.slice(0, len), frozen.slice(0, len)) && higher(q, best))
        best = q;
      return;
    }
    visit(i + 1, v, spend, setup);
    const minutes = menus[i].kind === "renew" ? 3 : 5;
    menus[i].partners.forEach((_, index) => {
      if (index === 0 || method !== "fixedPartners")
        visit(
          i + 1,
          [...v, { pool: i, index }],
          spend + minutes + 4,
          setup + minutes,
        );
    });
  }
  visit(0, [], 0, 0);
  assert.deepEqual(score(chosen), best);
}
test("joint choice matches exhaustive partner and reviewer enumeration under all four objectives", () => {
  const rng = draws("joint-exhaustive", 23);
  for (let trial = 0; trial < 250; trial++) {
    const menus = Array.from({ length: 4 }, (_, j) => {
      const m = menu(
        j,
        !!rng(2),
        ...Array.from({ length: 1 + rng(3) }, (_, i) =>
          option(i + 1, rng(6), !!rng(2)),
        ),
      );
      if (rng(2)) m.kind = "coordinate";
      return m;
    });
    const w = window(rng(25));
    for (const method of methods) {
      const p = solve(w, menus, method);
      brute(menus, p.before, w.available, method, p.funded);
    }
  }
}, 30000);
