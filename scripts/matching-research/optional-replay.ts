import assert from "node:assert/strict";
import { minutesPerPair } from "./continuous-workload";
import type { Pair } from "./allocator";
import {
  active,
  arrival,
  day,
  ids,
  tape,
  type Tape,
} from "./optional-fixtures";
import {
  candidates,
  choose,
  compare,
  policies,
  rating,
  rules,
  type Candidate,
  type Policy,
} from "./optional-model";
import { asOf, satisfaction } from "./preference-fixtures";
import { n, sum } from "./simulate";

export const groups = [
  "all",
  "later",
  "single",
  "laterSingle",
  "sole",
  "zero",
  "masked",
] as const;
export type Group = (typeof groups)[number];
type Schedule = Pair[][];
const bits = (schedule: Schedule) => {
  const weeks = Array<number>(n).fill(0);
  for (const [w, batch] of schedule.entries()) {
    assert.equal(new Set(ids(batch)).size, 2 * batch.length);
    for (const i of ids(batch)) weeks[i] |= 1 << w;
  }
  return weeks;
};
const count = (k: number) => k.toString(2).split("1").length - 1;
const first = (k: number) => (k ? 31 - Math.clz32(k & -k) : null);
const during = (1 << active) - 1;
const total = (xs: number[], fn: (v: number, i: number) => number) =>
  sum(xs.map(fn));

export function outcomes(t: Tape, schedule: Schedule) {
  const offers = bits(schedule);
  const pairs = schedule.slice(0, active).flat();
  return {
    offers,
    minutes: minutesPerPair * sum(schedule.map((b) => b.length)),
    reviews: pairs.length,
    weaker: sum(
      pairs.map(({ a, b }) => satisfaction(t.people[a], t.people[b])),
    ),
    distinct: offers.filter((k) => k & during).length,
    waits: total(offers, (k, i) => +!(k & (3 << arrival(i)))),
    missSole: total(
      offers,
      (k, i) => +(!((1 << arrival(i)) & k) && t.degree[arrival(i)][i] === 1),
    ),
    unserved: total(offers, (k, i) => +!(k & (15 << arrival(i)))),
  };
}
export function paired(
  t: Tape,
  offers: number[],
  base: number[],
  affected: number[],
) {
  const scores = Object.fromEntries(groups.map((g) => [g, blank()])) as Record<
    Group,
    ReturnType<typeof blank>
  >;
  function blank() {
    return {
      people: 0,
      gained: 0,
      lost: 0,
      distinctGain: 0,
      distinctLoss: 0,
      waitGain: 0,
      waitLoss: 0,
      soleGain: 0,
      soleLoss: 0,
      firstLoss: 0,
      repeated: 0,
      recovered: 0,
      day28: 0,
      byFourth: 0,
      unresolved: 0,
    };
  }
  for (const [i, x] of offers.entries()) {
    const y = base[i],
      a = arrival(i);
    const loss = y & ~x & during,
      gain = x & ~y & during;
    const opening = first(loss);
    const recovery = opening === null ? 0 : x >> (opening + 1);
    const single = t.single[i],
      sole = t.degree[a][i] === 1;
    const cohort: Group[] = ["all"];
    if (a) cohort.push("later");
    if (single) cohort.push("single");
    if (a && single) cohort.push("laterSingle");
    if (sole) cohort.push("sole");
    if (!t.degree[a][i]) cohort.push("zero");
    if (affected.includes(i)) cohort.push("masked");
    for (const g of cohort) {
      const v = scores[g];
      v.people++;
      v.gained += count(gain);
      v.lost += count(loss);
      v.distinctGain += +((x & during) > 0 && !(y & during));
      v.distinctLoss += +((y & during) > 0 && !(x & during));
      const deadline = 3 << a;
      v.waitGain += +((x & deadline) > 0 && !(y & deadline));
      v.waitLoss += +((y & deadline) > 0 && !(x & deadline));
      v.soleGain += +(sole && !!(gain & (1 << a)));
      v.soleLoss += +(sole && !!(loss & (1 << a)));
      if (opening === null) continue;
      v.firstLoss++;
      v.repeated += +(count(loss) > 1);
      v.byFourth += +!!(recovery & 7);
      v.recovered += +!!(recovery & 15);
      const when = first(x & ~((1 << (opening + 1)) - 1));
      v.day28 += +(when !== null && 7 * (when - opening) <= 28);
      v.unresolved += +!(recovery & 15);
    }
  }
  return scores;
}
function rank(k: Policy, pool: Candidate[][], full: Candidate[][]) {
  const m = {
    edges: 0,
    ab: 0,
    ba: 0,
    abstainLeft: 0,
    abstainRight: 0,
    abstained: 0,
    comparisons: 0,
    strict: 0,
    reversals: 0,
    overlapPreferences: 0,
    neutralized: 0,
  };
  if (k === "wait") return m;
  for (let w = 0; w < active; w++) {
    const now = pool[w],
      ref = full[w];
    const rated = now.map((e) => rating(e, rules[k])),
      original = ref.map((e) => rating(e, rules[k]).value);
    for (const [i, e] of now.entries()) {
      const r = rated[i];
      assert(e.a === ref[i].a && e.b === ref[i].b);
      m.edges++;
      m.ab += Math.round(100 * (e.bounds.ab?.coverage ?? 0));
      m.ba += Math.round(100 * (e.bounds.ba?.coverage ?? 0));
      m.abstainLeft += +(r.left === null);
      m.abstainRight += +(r.right === null);
      m.abstained += +!r.value.scored;
      // Candidate comparisons before residual feasibility pruning. Actual
      // offers below always use the full wait and feasibility checks.
      for (let j = i + 1; j < now.length && now[j].a === e.a; j++) {
        const after = compare(r.value, rated[j].value);
        const before = compare(original[i], original[j]);
        m.comparisons++;
        if (before && !after) m.neutralized++;
        if (!after) continue;
        m.strict++;
        m.reversals += +(before * after < 0);
        const separated =
          e.bounds.lower > now[j].bounds.upper + 1e-12 ||
          now[j].bounds.lower > e.bounds.upper + 1e-12;
        if (!separated) m.overlapPreferences++;
        if (!rules[k].points) assert(separated && before === after);
      }
    }
  }
  return m;
}
export function simulate(index: number, cap: number, t = tape(index)) {
  const evaluate = (members: Tape["views"][number]["members"]) =>
    t.graphs.map((g, w) => candidates(members, g, asOf + w * 7 * day));
  const complete = evaluate(t.people);
  function run(k: Policy, options: Candidate[][]) {
    const schedule = options.map((edges) => choose(n, edges, cap, k));
    return { schedule, ...outcomes(t, schedule) };
  }
  const controls = Object.fromEntries(
    policies.map((k) => [k, run(k, complete)]),
  );
  const baseline = controls.wait;
  const results = t.views.flatMap(({ mask, affected, members }) => {
    const options = mask === "complete" ? complete : evaluate(members);
    return policies.map((k) => {
      const prior = controls[k];
      const current =
        mask === "complete" || k === "wait" ? prior : run(k, options);
      const { offers, schedule, ...metrics } = current;
      assert.equal(metrics.minutes, baseline.minutes);
      assert(
        schedule.every(
          (b, w) =>
            b.length === baseline.schedule[w].length &&
            b.every((p) => t.graphs[w].some((e) => p.a === e.a && p.b === e.b)),
        ),
      );
      const comparison = (ref: typeof current) => {
        const change = paired(t, offers, ref.offers, affected),
          all = change.all;
        assert.equal(all.gained, all.lost);
        assert.equal(
          metrics.distinct - ref.distinct,
          all.distinctGain - all.distinctLoss,
        );
        assert.equal(metrics.waits - ref.waits, all.waitLoss - all.waitGain);
        assert.equal(
          metrics.missSole - ref.missSole,
          all.soleLoss - all.soleGain,
        );
        return {
          change,
          weaker: metrics.weaker - ref.weaker,
          unserved: metrics.unserved - ref.unserved,
        };
      };
      const i = offers.findIndex(
        (x, i) =>
          t.single[i] && arrival(i) > 0 && !!(prior.offers[i] & ~x & during),
      );
      const example =
        i < 0
          ? null
          : {
              index,
              person: i,
              arrival: arrival(i),
              single: t.single[i],
              masked: affected.includes(i),
              before: prior.schedule.flatMap((b, w) =>
                ids(b).includes(i) ? [w] : [],
              ),
              after: schedule.flatMap((b, w) =>
                ids(b).includes(i) ? [w] : [],
              ),
              degrees: t.degree.map((x) => x[i]),
            };
      return {
        mask,
        k,
        metrics,
        rank: rank(k, options, complete),
        wait: comparison(baseline),
        full: comparison(prior),
        example,
      };
    });
  });
  return { index, size: t.size, results };
}
