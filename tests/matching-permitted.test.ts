import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  assess,
  type collect,
  design,
} from "../scripts/matching-research/benchmark-permitted";
import { design as previous } from "../scripts/matching-research/benchmark-last";
import { play } from "../scripts/matching-research/last-model";
import {
  evaluate,
  hand,
  hands,
  policies,
  replay,
} from "../scripts/matching-research/permitted-model";
import type { Member } from "../scripts/matching-research/preferences";
import { key } from "../scripts/matching-research/returning-model";
import {
  histories,
  inputs,
  masks,
  settings,
} from "../scripts/matching-research/returning-replay";
test("three veto patterns each leave a three-gain alternative and the later roster intact", () => {
  for (const { size, extraPrior, returning, results } of hands()) {
    const [wait, top, veto, next] = results;
    expect(results.map((x) => x.strict)).toEqual([0, 4, 0, 3]);
    expect(next.selected).toEqual(
      size === 4 ? ["AC", "BD"] : ["AC", "BD", "EF"],
    );
    expect(veto.selected).toEqual(wait.selected);
    expect(veto.veto).toBe(
      size === 4 ? "added" : extraPrior ? "removed" : "both",
    );
    expect(next.skipped).toBe(true);
    expect(next.next).toEqual(wait.next);
    expect(top.next).toEqual(size === 4 ? ["AE"] : returning ? ["EF"] : ["EG"]);
    expect(next.next).toEqual(
      size === 4 ? (returning ? ["AD"] : ["AE"]) : ["EG"],
    );
  }
});
test("a changed future or a permutation cannot create support, while a missing reason or answer can remove it", () => {
  const source = hand(4, true);
  const choose = (v: Member[], t: typeof source) =>
    replay(v, t.calendar, t.cap, "returning", "permitted")[1];
  const good = choose(source.people, source);
  const reversed = hand(4, false);
  reversed.calendar[1].reverse();
  expect(choose(reversed.people, reversed).selected.map(key).sort()).toEqual(
    good.selected.map(key).sort(),
  );
  const missing = hand(4, true);
  missing.calendar[0].pop();
  expect(choose(missing.people, missing).replacements).toBe(0);
  const blocked = hand(4, true);
  const e = blocked.calendar[1][3];
  blocked.calendar[1][3] = { ...e, right: { ...e.right, reason: false } };
  const outcome = choose(blocked.people, blocked);
  expect(outcome.graph.map(key)).not.toContain(key(e));
  expect(outcome.replacements).toBe(0);
  const masked: Member[] = structuredClone(source.people);
  delete masked[6].facts.marriage;
  delete masked[6].facts.children;
  expect(choose(masked, source).replacements).toBe(0);
});
test("retain a repeatable wait pair and fail closed when another wait pair may return or history is corrupt", () => {
  const { calendar, people, cap } = hand(6, true);
  const [before, current] = replay(
    people,
    calendar,
    cap,
    "returning",
    "permitted",
  );
  expect(current.finalPairs).toBe(2);
  const make = (week: number, graph = before.graph) =>
    evaluate(
      people,
      calendar[1],
      new Set(before.selected.map(key)),
      1,
      cap,
      "returning",
      [{ week, graph, selected: before.selected }],
      "permitted",
    );
  expect(make(-1).replacements).toBe(0);
  expect(make(0, [...before.graph, before.graph[0]]).replacements).toBe(0);
  const changed = make(
    0,
    before.graph.filter((e) => key(e) !== "8/9"),
  );
  expect(changed.finalPairs).toBe(1);
  expect(changed.replacements).toBe(0);
});
test("poisoned values remain unread behind blocks and revoked grants", () => {
  const t = hand(4, true),
    m = t.people;
  const x = m[6].facts.marriage;
  x.revoked = true;
  Object.defineProperty(x, "value", {
    get() {
      throw Error("not available");
    },
  });
  for (const r of t.calendar)
    for (const e of r) if (e.a === 5 || e.b === 5) e.left.block = true;
  Object.defineProperty(m[5], "facts", {
    get() {
      throw Error("blocked");
    },
  });
  expect(
    replay(m, t.calendar, 2, "returning", "permitted")[1].replacements,
  ).toBe(0);
  expect(x.revoked).toBe(true);
});
test("original controls agree exactly on fresh pools", () => {
  expect(design.first).toBeGreaterThanOrEqual(previous.first + previous.pools);
  const t = inputs(design.first + 1);
  for (const v of t.variants)
    for (const k of ["wait", "protected", "both"] as const) {
      const baseline = play(v.members, t.returning, 5, "returning", k);
      const r = assess(t, v, "returning", 5, k);
      expect(r.path.rounds.map((w) => w.selected)).toEqual(
        baseline.map((w) => w.selected),
      );
    }
}, 120000);
test("each published comparison accounts for vetoes, individual gains, elapsed dates, exposure and workload", () => {
  for (const s of Object.keys(settings))
    for (const h of histories) {
      const p: ReturnType<typeof collect> = JSON.parse(
        readFileSync(
          new URL(
            `../resources/docs/matching-research/permitted-${s}-${h}.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      );
      expect(p.design).toEqual(design);
      expect(p.panel.map((v) => v.mask)).toEqual(masks);
      for (const v of p.panel) {
        expect(v.arms.map((r) => r.k)).toEqual(policies);
        const [wait, , prior, current] = v.arms;
        assert(wait && prior && current);
        for (const r of v.arms) {
          const t = r.stats;
          expect(t.minutes + 15 * t.unfilled).toBe(p.budget);
          expect(t.rejected).toBe(
            t.tooFewFinal + t.noSupportedChange + t.skipped,
          );
          expect(t.permitted).toBe(t.supported - t.rejected + t.skipped);
          for (const [g, b] of Object.entries(r.benefit)) {
            expect(b.people).toBe(r.vsWait.access[g].people);
            expect(b.people).toBe(r.vsFull.access[g].people);
            expect(b.people).toBe(current.benefit[g].people);
            expect(b.actual).toBeGreaterThanOrEqual(b.strict);
          }
          expect(r.vsWait.switched.pools).toBe(r.switchingPools);
          expect(r.vsWait.switched.firstUpper95 === null).toBe(
            !r.switchingPools,
          );
        }
        expect(current.stats.minutes).toBe(wait.stats.minutes);
        expect(current.vsWait.access.all.directionalLoss).toBe(0);
        expect(v.added - v.lost).toBe(
          current.benefit.all.strict - prior.benefit.all.strict,
        );
        for (const q of [current.vsWait, current.vsFull, current.vsVeto]) {
          expect(q.graphPools + q.all.timing + q.all.first).toBe(0);
          expect(q.access.all.firstRecovery).toBeNull();
        }
      }
    }
});
