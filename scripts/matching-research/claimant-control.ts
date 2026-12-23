import assert from "node:assert/strict";
import {
  chances,
  horizons,
  validateChances,
  type Chances,
  type Model,
} from "./claimant-model";
import { previews } from "./claimant-sample";
import { solve, type Menu, type Plan } from "./joint-allocation";
import type { DeskOpening } from "./shared-desk";

export const safeguards = [
  "incumbents",
  "comparable",
  "probability",
  "claimant",
] as const;
export type Rule = (typeof safeguards)[number] | "joint";
export const tolerance = 0.05;
export type Forecast = { rank: number; probability: Chances };
export function screen(top: Forecast, candidate: Forecast) {
  if (
    !Number.isFinite(top.rank) ||
    !Number.isFinite(candidate.rank) ||
    candidate.rank < 0 ||
    candidate.rank > top.rank
  )
    throw new Error("INVALID_BENEFIT_ORDER");
  validateChances(top.probability);
  validateChances(candidate.probability);
  // The proposal model carries the earlier priority band as a 20-point bonus. The
  // within-band tolerance is a merit difference, not a probability.
  const higherBand = (f: Forecast) => f.rank >= 20;
  const band = higherBand(top) === higherBand(candidate);
  const close = top.rank - candidate.rank <= tolerance + 1e-12;
  const protectedClaim = horizons.every(
    (k) => candidate.probability[k] >= top.probability[k],
  );
  return { band, close, protectedClaim };
}
export function permits(rule: Rule, check: ReturnType<typeof screen>) {
  const benefit = check.band && check.close;
  switch (rule) {
    case "joint":
    case "incumbents":
      return true;
    case "comparable":
      return benefit;
    case "probability":
      return check.protectedClaim;
    case "claimant":
      return benefit && check.protectedClaim;
    default:
      throw new Error("INVALID_SUBSTITUTION_POLICY");
  }
}
export type Switch = {
  week: number;
  pool: number;
  id: number;
  opened: number;
  old: number;
  next: number;
  initial: Forecast;
  chosen: Forecast;
};
export function empty() {
  return {
    unrestricted: 0,
    lowerBand: 0,
    wideGap: 0,
    probabilityDrop: 0,
    onlyProbability: 0,
    passBoth: 0,
    claimDisplaced: 0,
    retainedClaims: 0,
    selectedDownBand: 0,
    selectedWide: 0,
    selectedDrop: 0,
    originalNow: 0,
    alternativeNow: 0,
    originalNext: 0,
    alternativeNext: 0,
    originalFour: 0,
    alternativeFour: 0,
    originalEnd: 0,
    alternativeEnd: 0,
  };
}
export type PartnerGuard = {
  allow: (
    m: Menu,
    index: number,
    week: number,
    read: ReturnType<typeof previews>["read"],
    before: Plan["before"],
  ) => boolean;
  // Optional veto of the optimizer's actual choice, after its tie breaks.
  review?: (
    change: Switch,
    m: Menu,
    index: number,
    read: ReturnType<typeof previews>["read"],
  ) => boolean;
  selected?: (change: Switch, index: number) => void;
};
export function controlled(
  rule: Rule,
  model: Model,
  restore?: Switch,
  guard?: PartnerGuard,
) {
  const { observe, read } = previews(),
    counts = empty(),
    changes: Switch[] = [];
  let restored = false;
  function planner(w: DeskOpening, menus: Menu[]): Plan {
    const { week } = w;
    const cache = new Map<number, Forecast>();
    function proposal(m: Menu, index: number) {
      const key = m.pool * 40 + index;
      let f = cache.get(key);
      if (!f) {
        f = {
          rank: m.partners[index].rank,
          probability: chances(model, read(week, m, index)),
        };
        cache.set(key, f);
      }
      return f;
    }
    const check = (m: Menu, i: number) =>
      screen(proposal(m, 0), proposal(m, i));
    // Compare against the original optimizer on this exact incoming state.
    const baseline = solve(w, menus, "joint");
    for (const { pool, index } of baseline.funded) {
      if (!index) continue;
      const m = menus.find((m) => m.pool === pool);
      assert(m);
      const c = check(m, index);
      counts.unrestricted++;
      counts.lowerBand += +!c.band;
      counts.wideGap += +(c.band && !c.close);
      counts.probabilityDrop += +!c.protectedClaim;
      counts.onlyProbability += +(c.band && c.close && !c.protectedClaim);
      counts.passBoth += +permits("claimant", c);
    }
    const plan =
      rule === "joint"
        ? baseline
        : solve(w, menus, "joint", {
            retainClaims: true,
            allow: (m, i) =>
              permits(rule, check(m, i)) &&
              (!guard || guard.allow(m, i, week, read, baseline.before)),
          });
    for (const { pool } of plan.before) {
      const retained = plan.funded.some((t) => t.pool === pool);
      if (rule !== "joint") assert(retained);
      counts.retainedClaims += +retained;
      counts.claimDisplaced += +!retained;
    }
    for (const p of plan.funded) {
      const { pool, index } = p;
      if (!index) continue;
      const m = menus.find((m) => m.pool === pool);
      assert(m);
      const initial = proposal(m, 0),
        chosen = proposal(m, index);
      const change = {
        week,
        pool,
        id: m.claim.id,
        opened: m.opened,
        old: m.partners[0].id,
        next: m.partners[index].id,
        initial,
        chosen,
      };
      if (guard?.review && !guard.review(change, m, index, read)) {
        p.index = 0;
        continue;
      }
      // Evaluation-only replay changes a single selected partner back to
      // the permitted first choice, preserving all current funding and order.
      if (restore && restore.week === week && restore.pool === pool) {
        assert.deepEqual(change, restore);
        p.index = 0;
        restored = true;
        continue;
      }
      changes.push(change);
      guard?.selected?.(change, index);
      const c = screen(initial, chosen);
      assert(permits(rule, c));
      counts.selectedDownBand += +!c.band;
      counts.selectedWide += +(c.band && !c.close);
      counts.selectedDrop += +!c.protectedClaim;
      const a = initial.probability,
        b = chosen.probability;
      counts.originalNow += a.now;
      counts.alternativeNow += b.now;
      counts.originalNext += a.next;
      counts.alternativeNext += b.next;
      counts.originalFour += a.four;
      counts.alternativeFour += b.four;
      counts.originalEnd += a.end;
      counts.alternativeEnd += b.end;
    }
    return plan;
  }
  return {
    observe,
    planner,
    counts,
    changes,
    checkReplay() {
      assert(!restore || restored);
    },
  };
}
