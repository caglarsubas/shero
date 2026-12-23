import { expect, test } from "vitest";
import {
  permits,
  screen,
  type Forecast,
  controlled,
} from "../scripts/matching-research/claimant-control";
import {
  solve,
  type Menu,
} from "../scripts/matching-research/joint-allocation";
import { checkAccess } from "../scripts/matching-research/joint-audit";
import {
  loadModel,
  horizons,
} from "../scripts/matching-research/claimant-model";

const probability = { now: 0.1, next: 0.2, four: 0.4, end: 0.7 };
const top = { rank: 30, probability };
const next = (rank: number, p = probability): Forecast => ({
  rank,
  probability: p,
});
const opening = { week: 5, weekly: 24, available: 7, denials: [0, 0, 0, 0] };
const option = (id: number, rank: number, arrival = 0, oneWindow = false) => ({
  id,
  arrival,
  oneWindow,
  rank,
});
const menu = (pool: number, ...partners: Menu["partners"]): Menu => ({
  pool,
  claim: { id: 0, arrival: 0, oneWindow: false },
  kind: "renew",
  opened: 3,
  partners,
});
test("matching benefit requires the original band and the continuous merit tolerance", () => {
  expect(permits("claimant", screen(top, next(29.95)))).toBe(true);
  expect(permits("claimant", screen(top, next(29.949999)))).toBe(false);
  const cross = screen(next(20.01), next(19.99));
  expect(cross).toEqual({ band: false, close: true, protectedClaim: true });
  expect(permits("claimant", cross)).toBe(false);
  expect(permits("comparable", cross)).toBe(false);
  expect(permits("probability", cross)).toBe(true);
  expect(permits("claimant", screen(next(10), next(9.96)))).toBe(true);
});
test("a drop at any individual horizon vetoes an otherwise better eligible option", () => {
  for (const k of horizons) {
    const p = {
      now: 0.12,
      next: 0.24,
      four: 0.48,
      end: 0.74,
      [k]: probability[k] - 1e-9,
    };
    const c = screen(top, next(29.99, p));
    expect(permits("comparable", c)).toBe(true);
    expect(permits("probability", c)).toBe(false);
    expect(permits("claimant", c)).toBe(false);
    expect(permits("incumbents", c)).toBe(true);
  }
  expect(permits("claimant", screen(top, top))).toBe(true);
});
test("invalid scores and incomplete, decreasing or unbounded recovery probabilities fail closed", () => {
  for (const rank of [NaN, Infinity, 30.001, -1])
    expect(() => screen(top, next(rank))).toThrow();
  for (const end of [-1, 0.35, 1.1, NaN, Infinity]) {
    expect(() => screen(top, next(30, { ...probability, end }))).toThrow();
    expect(() => screen(next(30, { ...probability, end }), next(30))).toThrow();
  }
  expect(() =>
    controlled("claimant", loadModel()).planner(opening, [
      menu(0, option(1, 30), option(2, 29.99, 3)),
    ]),
  ).toThrow("MISSING_PREVIEW");
});
test("filter before dominance pruning so an admissible third partner can still restore access", () => {
  const m = menu(0, option(1, 30), option(2, 29.99, 5), option(3, 29.98, 5));
  const inputs = [
    top,
    next(29.99, { ...probability, four: 0.36 }),
    next(29.98),
  ];
  const guard = {
    retainClaims: true,
    allow: (_: Menu, index: number) =>
      permits("claimant", screen(inputs[0], inputs[index])),
  };
  expect(solve(opening, [m], "joint").funded[0].index).toBe(1);
  const plan = solve(opening, [m], "joint", guard);
  expect(plan.funded).toEqual([{ pool: 0, index: 2 }]);
  expect(
    solve(opening, [{ ...m, partners: m.partners.slice(0, 2) }], "joint", guard)
      .funded,
  ).toEqual(plan.before);
  expect(() => solve(opening, [m], "pooled", guard)).toThrow(
    "INVALID_JOINT_GUARD",
  );
});
test("an unprotected claimant cannot lose funding to an attractive alternative in a different pool", () => {
  const menus = [
    // Reserved time may flow to an unprotected case only once overdue.
    { ...menu(1, option(1, 30)), opened: 2 },
    menu(2, option(1, 30), option(2, 29.99, 4, true)),
  ];
  const unrestricted = solve(opening, menus, "joint");
  expect(unrestricted.before).toEqual([{ pool: 1, index: 0 }]);
  expect(unrestricted.funded).toEqual([{ pool: 2, index: 1 }]);
  const guarded = solve(opening, menus, "joint", {
    retainClaims: true,
    allow: () => true,
  });
  expect(guarded.funded).toEqual(unrestricted.before);
});
test("an incumbent protected partner keeps their place even with higher recovery and better group coverage", () => {
  const menus = [menu(0, option(1, 30, 0, true), option(2, 29.99, 4, true))];
  const plan = solve(opening, menus, "joint", {
    retainClaims: true,
    allow: () => true,
  });
  expect(plan.funded).toEqual([{ pool: 0, index: 0 }]);
  expect(() =>
    checkAccess(menus, plan.before, [{ pool: 0, index: 1 }], 5, false),
  ).toThrow();
});
