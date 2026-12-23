import assert from "node:assert/strict";
import { followUp as horizon } from "./continuous-trial";
import {
  minutes,
  permutation,
  teamsPerBlock,
  type Accounting,
} from "./continuous-workload";
import { commonTeams } from "./counterfactual-work";
import { round } from "./immediate-scores";
import { affected, record, followUp } from "./screened-impact";
import { sum } from "./simulate";
import { commonCosts, passes } from "./standby-work";
import { names, type Row, type Policy } from "./slot-panels";
import { measures, type Counts } from "./slot-references";
import { modes } from "./slot-model";
export const primary = "individual";
export const result = (r: Row, k: Policy | "firstDispatch") =>
  r.runs[names.indexOf(k)];
export function mask(costs: number[][], order: number[]) {
  const size = costs[0]?.length;
  if (
    !costs.length ||
    costs.some(
      (a) =>
        a.length !== size || a.some((v) => !Number.isSafeInteger(v) || v < 0),
    )
  )
    throw Error("INVALID_SLOT_COSTS");
  if (size === 2)
    return commonTeams(
      costs.map(([a, b]) => a - b),
      order,
    );
  if (size === 13 || size === 8) return commonCosts(costs, order, size);
  throw Error("INVALID_SLOT_WIDTH");
}
// A single mask is shared by every arm. Neither outcomes nor the ID of a
// particular claimant enters the solver. Costs reflect realized replies.
export function fixed(
  rows: Row[],
  arms: readonly Policy[],
  basis: Accounting = "outreach",
  order = 0,
) {
  if (
    !rows.length ||
    rows.length % teamsPerBlock ||
    new Set(arms).size !== arms.length ||
    !arms.every((k) => names.includes(k))
  )
    throw Error("INVALID_SLOT_BLOCK");
  if (basis !== "outreach" && arms.length !== 2)
    throw Error("INVALID_SLOT_BASIS");
  return Array.from({ length: rows.length / teamsPerBlock }, (_, j) => {
    const batch = rows.slice(j * teamsPerBlock, (j + 1) * teamsPerBlock);
    const costs = batch.map((r) =>
      arms.map((k) => minutes(result(r, k).counts, basis)),
    );
    const on = mask(costs, permutation(batch[0].id, order));
    const spent = arms.map((_, k) =>
      sum(costs.map((c, i) => (on[i] ? c[k] : 0))),
    );
    assert(spent.every((n) => n === spent[0]));
    return on;
  }).flat();
}
function total(rows: Counts[]) {
  return Object.fromEntries(
    measures.map((k) => [k, sum(rows.map((t) => t[k]))]),
  ) as Counts;
}
function detail(rows: Row[], k: Policy, on: boolean[]) {
  const covered = rows.filter((_, i) => on[i]);
  const funded = total(covered.map((r) => result(r, k).counts));
  const counts = total(
    rows.map((r, i) => result(r, on[i] ? k : "firstDispatch").counts),
  );
  const pos = (modes as readonly Policy[]).indexOf(k);
  const changes = pos < 0 ? [] : covered.flatMap((t) => t.decisions[pos] ?? []);
  if (pos >= 0) assert.equal(funded.swaps, changes.length);
  const items = [
    "delay",
    "harm",
    "gain",
    "immediate",
    "first",
    "future",
    "nonNominee",
  ] as const;
  return {
    arm: k,
    counts,
    funded,
    effects:
      pos < 0
        ? null
        : Object.fromEntries(
            items.map((t) => [t, sum(changes.map((x) => x[t]))]),
          ),
  };
}
export function timing(
  rows: Row[],
  on: boolean[],
  active: number,
  before: Policy,
  after: Policy,
) {
  return timeline(
    rows,
    on,
    active,
    (r) => result(r, before).first,
    (r) => result(r, after).first,
  );
}
export function timeline<T extends Pick<Row, "people">>(
  rows: T[],
  on: boolean[],
  active: number,
  startDates: (r: T) => number[],
  endDates: (r: T) => number[],
) {
  assert.equal(rows.length, on.length);
  const access = affected(),
    follow = followUp();
  let newOffers = 0,
    advanced = 0,
    censored = 0,
    lossTeams = 0;
  for (const [i, row] of rows.entries()) {
    if (!on[i]) continue;
    const old = startDates(row),
      next = endDates(row);
    assert.equal(row.people.length, old.length);
    assert.equal(old.length, next.length);
    const start = access.all.missed + access.all.delayed;
    for (const [j, [arrival, single]] of row.people.entries()) {
      const a = old[j],
        b = next[j],
        end = arrival + 4;
      if (end > active + horizon) {
        censored++;
        continue;
      }
      record(
        access,
        arrival,
        !!single,
        a,
        b,
        0,
        true,
        active,
        active + horizon,
        follow,
      );
      if (b >= 0 && b < end) {
        if (a < 0 || a >= end) newOffers++;
        else if (b < a) advanced++;
      }
    }
    lossTeams += +(access.all.missed + access.all.delayed > start);
  }
  assert.equal(newOffers + advanced, access.all.gains);
  assert.equal(
    follow.resolved + follow.unresolved + follow.incomplete,
    access.all.missed + access.all.delayed,
  );
  const { all, later, single, both, tail } = access;
  return {
    all,
    later,
    single,
    both,
    tail,
    newOffers,
    advanced,
    censored,
    lossTeams,
    follow,
  };
}
export function compare(
  rows: Row[],
  active: number,
  arms: readonly Policy[],
  on: boolean[],
  basis: Accounting | "prospective" = "outreach",
) {
  assert.equal(rows.length, on.length);
  const funded = on.filter(Boolean).length;
  const results = arms.map((k) => detail(rows, k, on));
  const spent = results.map((t) =>
    minutes(t.counts, basis === "combined" ? "combined" : "outreach"),
  );
  if (basis !== "prospective") assert(spent.every((t) => t === spent[0]));
  const next = results.find((t) => t.arm === primary);
  assert(next);
  const comparisons = results
    .filter((t) => t !== next)
    .map((t) => {
      const differences = Array.from(
        { length: rows.length / teamsPerBlock },
        (_, j) => {
          let delta = 0;
          for (let i = j * teamsPerBlock; i < (j + 1) * teamsPerBlock; i++) {
            if (on[i])
              delta +=
                result(rows[i], primary).counts.repeated -
                result(rows[i], t.arm).counts.repeated;
          }
          return delta;
        },
      );
      const delta = sum(differences),
        n = differences.length;
      assert.equal(delta, next.counts.repeated - t.counts.repeated);
      const variance =
        n > 1
          ? (n / (n - 1)) * sum(differences.map((x) => (x - delta / n) ** 2))
          : null;
      return {
        reference: t.arm,
        delta,
        variance: variance === null ? null : round(variance),
        changedBlocks: differences.filter((v) => v).length,
        pass: funded > 0 && passes(next.counts, t.counts),
        access: timing(rows, on, active, t.arm, primary),
      };
    });
  const trace = Object.fromEntries(
    Object.keys(rows[0].trace).map((k) => [
      k,
      sum(rows.map((r, i) => (on[i] ? r.trace[k as keyof Row["trace"]] : 0))),
    ]),
  );
  return {
    basis,
    feasible: funded > 0,
    teams: funded,
    minutes: basis === "prospective" ? null : spent[0],
    fundedIds: rows.flatMap((r, i) => (on[i] ? [r.id] : [])),
    trace,
    results,
    comparisons,
  };
}
