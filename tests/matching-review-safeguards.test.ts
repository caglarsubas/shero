import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import {
  reviewSafeguards,
  type Protection,
} from "../scripts/matching-research/review-safeguards";
import { OpportunityHistory } from "../scripts/matching-research/underserved";

const pair = (a: number, b: number) => ({ a, b });
const ab = pair(0, 1),
  ac = pair(0, 2),
  bd = pair(1, 3),
  cd = pair(2, 3);
const ce = pair(2, 4),
  df = pair(3, 5),
  ef = pair(4, 5),
  eg = pair(4, 6),
  fg = pair(5, 6);
const all = [
  "feasible",
  "anchored",
  "jointOnly",
  "protected",
  "resilient",
  "isolated",
] as const;
const noExits = Array<number>(40).fill(-1);
const queue = Array.from({ length: 10 }, (_, i) => i);
const reference = (s: Snapshot) => s.reference;

function view(
  edges: Pair[],
  week = 0,
  ids = queue,
  deferred: number[] = [],
): Snapshot {
  return {
    week,
    ids,
    edges,
    deferred,
    waits: ids.map((_, i) => 100 - i),
    capacity: 1,
    reference: waitReference(ids.length, edges, 1).batch,
  };
}

function expand(s: Snapshot): Snapshot {
  const capacity = s.capacity + 1;
  return structuredClone({
    ...s,
    capacity,
    reference: waitReference(s.ids.length, s.edges, capacity).batch,
  });
}

// Offer all approved pairs, including the base pair after a veto. Each
// decision can have at most one veto reason and only releases can add claims.
function review(mode: Protection, s: Snapshot, select = reference) {
  const guard = reviewSafeguards(mode, select);
  const larger = expand(s);
  const allowed = guard.authorize(s, larger);
  const pairs = guard.choose(allowed ? larger : s);
  for (const { a, b } of pairs)
    guard.observe(
      s.week,
      Math.min(s.ids[a], s.ids[b]),
      Math.max(s.ids[a], s.ids[b]),
      "met",
    );
  const report = guard.summary(noExits);
  const vetoes = [
    "changedBatch",
    "capacity",
    "earlierClaims",
    "stranded",
    "joint",
    "repeatExposure",
    "fragile",
    "anyLoss",
  ] as const;
  expect(vetoes.reduce((sum, key) => sum + report[key], 0)).toBe(
    Number(!allowed),
  );
  if (!allowed)
    expect(report).toMatchObject({
      exposed: 0,
      claims: 0,
      failedExtra: 0,
      strandedOnRelease: 0,
      jointLossOnRelease: 0,
    });
  return report;
}

test("only feasibility permits rewriting the ordinary batch or shrinking the remaining maximum", () => {
  const swap = view([ab, ac, bd, cd]);
  const changed = (s: Snapshot) => (s.capacity === 1 ? [ab] : [ac, bd]);
  // CD makes both CE and DF unavailable. The true reference takes CE.
  const loss = view([ab, cd, ce, df]);
  expect(expand(loss).reference).toEqual([ab, ce]);
  const shrink = (s: Snapshot) => (s.capacity === 1 ? [ab] : [ab, cd]);
  for (const mode of all) {
    const first = review(mode, swap, changed);
    const second = review(mode, loss, shrink);
    if (mode === "feasible") {
      expect(first).toMatchObject({ releasedChangedBatch: 1, claims: 0 });
      expect(second).toMatchObject({
        exposed: 2,
        strandedOnRelease: 2,
        jointLossOnRelease: 2,
      });
    } else {
      expect(first.changedBatch).toBe(1);
      expect(second.capacity).toBe(1);
    }
  }
});

test("earlier deferrals and displaced members of the ordinary reference take precedence", () => {
  const pending = view([ab, cd, ef], 0, queue, [4]);
  const displaced = view([ab, ac, bd, cd]);
  const choose = (s: Snapshot) => (s.capacity === 1 ? [ac] : [ac, bd]);
  for (const mode of all) {
    const veto = Number(mode !== "feasible" && mode !== "anchored");
    expect(review(mode, pending).earlierClaims).toBe(veto);
    expect(review(mode, displaced, choose).earlierClaims).toBe(veto);
  }
});

test("one stranded person and two people competing for G trigger different vetoes", () => {
  const alone = view([ab, cd, ce]);
  const shared = view([ab, cd, ce, df, eg, fg]);
  expect(expand(shared).reference).toEqual([ab, cd]);
  for (const mode of all) {
    const lost = review(mode, alone);
    const joint = review(mode, shared);
    if (mode === "feasible" || mode === "anchored") {
      expect(lost).toMatchObject({
        exposed: 1,
        strandedOnRelease: 1,
        jointLossOnRelease: 1,
        claims: 1,
      });
      expect(joint).toMatchObject({
        exposed: 2,
        strandedOnRelease: 0,
        jointLossOnRelease: 1,
        claims: 2,
      });
    } else {
      expect(lost.stranded).toBe(1);
      expect(joint.joint).toBe(1);
    }
  }
});

test("the two-exit check requires simultaneous backups, while isolation vetoes any affected neighbor", () => {
  // E and F can each meet G, H or I, but two exits leave one shared option.
  const scarce = view([
    ab,
    cd,
    ce,
    df,
    eg,
    fg,
    pair(4, 7),
    pair(5, 7),
    pair(4, 8),
    pair(5, 8),
  ]);
  const spare = view([...scarce.edges, pair(4, 9), pair(5, 9)]);
  for (const mode of all) {
    const weak = review(mode, scarce);
    const strong = review(mode, spare);
    if (mode === "isolated") {
      expect(weak.anyLoss).toBe(1);
      expect(strong.anyLoss).toBe(1);
    } else {
      if (mode === "resilient") expect(weak.fragile).toBe(1);
      else expect(weak.exposed).toBe(2);
      expect(strong.exposed).toBe(2);
    }
    expect(review(mode, view([ab, cd]))).toMatchObject({
      anyLoss: 0,
      exposed: 0,
      claims: 0,
    });
  }
});

test.each(["declined", "cancelled", "noShow", "met"] as const)(
  "only the resolved extra pair creates retry claims after %s",
  (outcome) => {
    const guard = reviewSafeguards("isolated", reference);
    const s = view([ab, cd], 0, [21, 35, 30, 2]);
    const larger = expand(s);
    expect(guard.authorize(s, larger)).toBe(true);
    expect(() => guard.summary(noExits)).toThrow("UNRESOLVED_REVIEW");
    expect(() => guard.authorize(s, larger)).toThrow("INVALID_PREVIEW");
    expect(guard.choose(larger)).toEqual([ab, cd]);
    // Neither the ordinary offer nor the extra pair's local indices resolve it.
    guard.observe(0, 21, 35, "cancelled");
    guard.observe(0, 2, 3, "declined");
    expect(() => guard.observe(1, 2, 30, "met")).toThrow("INVALID_WEEK");
    expect(() => guard.summary(noExits)).toThrow("UNRESOLVED_REVIEW");
    const next = view([ab, cd], 1);
    expect(() => guard.choose(next)).toThrow("INVALID_WEEK");
    expect(() => guard.authorize(next, expand(next))).toThrow(
      "INVALID_PREVIEW",
    );
    guard.observe(0, 2, 30, outcome);
    guard.observe(0, 2, 30, "noShow");
    const failed = Number(outcome !== "met");
    expect(guard.summary(noExits)).toMatchObject({
      failedExtra: failed,
      claims: 2 * failed,
      exited: 0,
      unresolved: 2 * failed,
    });
    const withdrawn = [...noExits];
    withdrawn[30] = 1;
    expect(guard.summary(withdrawn)).toMatchObject({
      exited: failed,
      unresolved: failed,
    });
  },
);

test("a rewritten batch has no identifiable extra pair for failure callbacks", () => {
  const s = view([ab, ac, bd, cd]);
  const guard = reviewSafeguards("feasible", (v) =>
    v.capacity === 1 ? [ab] : [ac, bd],
  );
  expect(guard.authorize(s, expand(s))).toBe(true);
  for (const { a, b } of guard.choose(expand(s)))
    guard.observe(0, a, b, "declined");
  expect(guard.summary(noExits)).toMatchObject({
    releasedChangedBatch: 1,
    claims: 0,
    failedExtra: 0,
  });
});

// A minimal stand-in for the selector shows which priority reaches it. In
// these one-slot fixtures the first deferral always has a unique partner.
function prioritize(s: Snapshot): Pair[] {
  const first = s.deferred[0];
  const edge = s.edges.find(({ a, b }) => a === first || b === first);
  return edge ? [edge] : s.reference;
}

test("control modes count failed offers but only recovery modes promote their endpoints", () => {
  for (const mode of all) {
    const guard = reviewSafeguards(mode, prioritize);
    const s = view([ab, cd]);
    expect(guard.authorize(s, expand(s))).toBe(true);
    guard.choose(expand(s));
    guard.observe(0, 2, 3, "declined");
    const next = view([ab, cd], 1, [5, 6, 2, 7]);
    const recover =
      mode === "protected" || mode === "resilient" || mode === "isolated";
    expect(guard.choose(next)).toEqual(recover ? [cd] : [ab]);
    expect(next.deferred).toEqual([]);
    expect(guard.summary(noExits)).toMatchObject({
      failedExtra: 1,
      claims: 2,
      reoffered: Number(recover),
      returnedByPriority: Number(recover),
      unresolved: recover ? 1 : 2,
    });
  }
});

test("a repeated loss follows the pending person across changes of wait order", () => {
  for (const mode of ["jointOnly", "protected", "resilient"] as const) {
    const guard = reviewSafeguards(mode, reference);
    const first = view([ab, cd, ce, ef, eg, pair(4, 7)]);
    expect(guard.authorize(first, expand(first))).toBe(true);
    guard.choose(expand(first));
    guard.observe(0, 2, 3, "met");
    // The same member (stable ID 4) moves from local E to F.
    const second = view(
      [ab, cd, pair(2, 5), ef, fg, pair(5, 7)],
      1,
      [15, 16, 17, 18, 19, 4, 20, 21],
    );
    const allowed = guard.authorize(second, expand(second));
    expect(allowed).toBe(mode === "jointOnly");
    guard.choose(allowed ? expand(second) : second);
    guard.observe(1, 17, 18, allowed ? "met" : "declined");
    expect(guard.summary(noExits)).toMatchObject({
      repeatExposure: Number(!allowed),
      exposed: allowed ? 2 : 1,
      failedExtra: 0,
      claims: 1,
    });
    guard.choose(view([ab], 2, [4, 22]));
    expect(guard.summary(noExits)).toMatchObject({
      reoffered: 1,
      returnedByPriority: 0,
      weeksToReturn: 2,
      unresolved: 0,
    });
  }
});

test("readiness gaps retain claims behind original deferrals without writing preview history", () => {
  const history = new OpportunityHistory();
  const calls: number[][] = [];
  const guard = reviewSafeguards("resilient", (s) => {
    history.prior(s);
    calls.push([...s.deferred]);
    return prioritize(s);
  });
  const first = view(
    [ab, cd, ce, ef, eg, pair(4, 7)],
    0,
    [21, 35, 30, 2, 11, 10, 4, 20],
  );
  const larger = expand(first);
  const initial = history.prior(first);
  expect(guard.authorize(first, larger)).toBe(true);
  expect(history.prior(first)).toEqual(initial);
  history.record(larger, guard.choose(larger));
  guard.observe(0, 2, 30, "cancelled");
  expect(guard.summary(noExits)).toMatchObject({
    exposed: 1,
    failedExtra: 1,
    claims: 3,
  });
  const gap = view([], 1, [7, 9]);
  calls.length = 0;
  history.record(gap, guard.choose(gap));
  expect(calls.flat()).toEqual([]);
  const back = view([ab, cd, ef], 2, [8, 30, 7, 11, 2, 9], [1, 2]);
  const prior = history.prior(back);
  expect(prior[3]).toEqual({ misses: 1, outside: 1, noOption: 0 });
  expect([prior[1], prior[4]]).toEqual([initial[0], initial[0]]);
  calls.length = 0;
  const chosen = guard.choose(back);
  // ID 30 is already deferred at local index 1. Only 11 and 2 are appended.
  expect(calls).toEqual([
    [1, 2, 3, 4],
    [1, 2],
  ]);
  expect(back.deferred).toEqual([1, 2]);
  expect(chosen).toEqual([ab]);
  history.record(back, chosen);
  expect(guard.summary(noExits)).toMatchObject({
    reoffered: 1,
    returnedByPriority: 0,
    weeksToReturn: 2,
  });
  const last = view([ab, cd], 3, [7, 22, 2, 11]);
  calls.length = 0;
  const final = guard.choose(last);
  expect(calls).toEqual([[3, 2], []]);
  expect(final).toEqual([cd]);
  history.record(last, final);
  expect(guard.summary(noExits)).toMatchObject({
    claims: 3,
    reoffered: 3,
    returnedByPriority: 2,
    weeksToReturn: 8,
    unresolved: 0,
  });
});

test("invalid and incomplete previews do not consume the week", () => {
  expect(() => reviewSafeguards("bad" as Protection, reference)).toThrow(
    "INVALID_PROTECTION",
  );
  const guard = reviewSafeguards("protected", reference);
  const base = view([ab, cd]);
  const full = expand(base);
  expect(() => guard.authorize(base, { ...full, week: 1 })).toThrow(
    "INVALID_PREVIEW",
  );
  expect(() =>
    guard.authorize(base, { ...full, ids: [...full.ids].reverse() }),
  ).toThrow("INVALID_PREVIEW");
  expect(() => guard.authorize(base, { ...full, edges: [ab, cd, ef] })).toThrow(
    "INVALID_PREVIEW",
  );
  expect(() => guard.authorize(base, { ...full, deferred: [2] })).toThrow(
    "INVALID_PREVIEW",
  );
  expect(() => guard.authorize(base, base)).toThrow("INVALID_PREVIEW");
  const short = view([ab]);
  expect(() => guard.authorize(short, expand(short))).toThrow(
    "INCOMPLETE_PREVIEW",
  );
  expect(guard.choose(base)).toEqual([ab]);
  expect(() => guard.choose(base)).toThrow("INVALID_WEEK");
  expect(guard.summary(noExits)).toMatchObject({ claims: 0, exposed: 0 });
});

test("even the feasibility control rejects repeated endpoints and ineligible preview edges", () => {
  const base = view([ab, ac, cd]);
  for (const [ordinary, larger] of [
    [[ab], [ab, ab]],
    [[ab], [ab, ac]],
    [[ab], [ab, ef]],
    [[ef], [ab, cd]],
  ]) {
    const guard = reviewSafeguards("feasible", (s) =>
      s.capacity === 1 ? ordinary : larger,
    );
    expect(() => guard.authorize(base, expand(base))).toThrow(
      "INVALID_SELECTION",
    );
    expect(guard.summary(noExits)).toMatchObject({
      releasedChangedBatch: 0,
      claims: 0,
    });
  }
});

test("the approved snapshot and actual offer set must both match, even with unchanged local pair numbers", () => {
  let override: Pair[] | undefined;
  const guard = reviewSafeguards("protected", (s) => override ?? s.reference);
  const base = view([ab, cd, ef], 0, [9, 8, 7, 6, 5, 4]);
  const larger = expand(base);
  const approved = structuredClone(larger);
  expect(guard.authorize(base, larger)).toBe(true);
  larger.ids.reverse();
  expect(() => guard.choose(larger)).toThrow("PREVIEW_MISMATCH");
  expect(() => guard.choose({ ...approved, deferred: [4] })).toThrow(
    "PREVIEW_MISMATCH",
  );
  expect(() => guard.choose({ ...approved, edges: [ab, cd] })).toThrow(
    "PREVIEW_MISMATCH",
  );
  override = [ab, ef];
  expect(() => guard.choose(approved)).toThrow("PREVIEW_MISMATCH");
  override = [ab, ab];
  expect(() => guard.choose(approved)).toThrow("PREVIEW_MISMATCH");
  override = [cd, ab];
  expect(guard.choose(approved)).toEqual([cd, ab]);
  guard.observe(0, 6, 7, "met");
  expect(guard.summary(noExits)).toMatchObject({
    claims: 0,
    failedExtra: 0,
    unresolved: 0,
  });
});

test("an allocation scratch buffer cannot rewrite an approved pairing", () => {
  const base = view([ab, cd, ef]);
  const expanded = expand(base);
  const buffer: Pair[] = [];
  const guard = reviewSafeguards("protected", (s) => {
    buffer.splice(0, buffer.length, ...s.reference);
    return buffer;
  });
  expect(guard.authorize(base, expanded)).toBe(true);
  buffer.splice(0, buffer.length, ab, ef);
  expect(guard.choose(expanded)).toEqual([ab, cd]);
  guard.observe(0, 2, 3, "met");
  expect(guard.summary(noExits).claims).toBe(0);
});
