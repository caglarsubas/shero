import assert from "node:assert/strict";
import { settings } from "./claimant-sample";
import { evidence } from "./joint-gain-fit";
import {
  fitLogistic,
  fitPlatt,
  predictLogistic,
  type Observation,
} from "./multi-statistics";
import { coherent, type Proof } from "./screened-model";
import { variable } from "./screened-sample";
import { upperBound } from "./selective-model";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";
import {
  approval,
  best,
  design,
  heads,
  rank,
  validate,
  width,
  type Binary,
  type Fit,
  type Head,
  type Model,
  type Scored,
} from "./slot-model";
import {
  partition,
  stages,
  type Stage,
  type Example,
  type Sample,
} from "./slot-sample";

export function verify(stage: Stage, rows: Sample[]) {
  const s = stages[stage];
  assert.equal(rows.length, (s.size * settings.length) / teamSize);
  for (const [i, t] of rows.entries()) {
    assert(
      t.id === s.first + i * teamSize &&
        t.panel === partition(stage, t.id) &&
        t.variable === variable(t.id),
    );
    const seen = new Set<string>();
    for (const v of t.slots) {
      const slot = [v.week, v.pool].join("/");
      assert(!seen.has(slot));
      seen.add(slot);
      assert(
        v.options.length > 0 &&
          v.options.length < v.count &&
          v.options.filter((o) => o.nominee).length === 1,
      );
      assert.equal(
        new Set(v.options.map((o) => o.partner)).size,
        v.options.length,
      );
      for (const o of v.options) {
        assert(
          o.partner !== v.old &&
            o.partner !== v.claim &&
            o.index > 0 &&
            o.index < v.count,
        );
        assert(o.key.startsWith(`${t.panel}/paced/`) && coherent(o.y));
        assert(!o.qualified || o.open);
        assert(o.people.every((p) => !p.actual || p.robust));
        assert.equal(
          o.y.robust,
          +(o.outside || o.people.some((p) => p.robust)),
        );
        assert(o.future <= o.outside);
        assert.equal(
          o.y.first,
          +(o.actual.all.delayed + o.actual.all.missed > 0),
        );
        assert.equal(
          o.y.robust,
          +[o.actual, o.low, o.high].some(
            (r) => r.all.delayed + r.all.missed > 0,
          ),
        );
      }
    }
  }
}
export function volume(rows: Sample[]) {
  const slots = rows.flatMap((t) => t.slots);
  const options = slots.flatMap((s) => s.options);
  const people = options.flatMap((o) => o.people);
  return {
    pools: rows.length * teamSize,
    teams: rows.length,
    exposed: rows.filter((t) => t.slots.length).length,
    variable: rows.filter((t) => t.variable).length,
    minutes: sum(rows.map((t) => t.minutes)),
    funded: sum(rows.map((t) => t.menus)),
    locked: sum(rows.map((t) => t.locked)),
    available: sum(rows.map((t) => t.available)),
    slots: slots.length,
    multi: slots.filter((s) => s.options.length > 1).length,
    multiOpen: slots.filter((s) => s.options.filter((o) => o.open).length > 1)
      .length,
    multiPass: slots.filter(
      (s) => s.options.filter((o) => o.qualified).length > 1,
    ).length,
    alternatives: options.length,
    open: options.filter((o) => o.open).length,
    pass: options.filter((o) => o.qualified).length,
    ratings: people.length,
    people: sum(
      rows.map(
        (t) =>
          new Set(
            t.slots.flatMap((s) =>
              s.options.flatMap((o) =>
                o.people.map((p) => [s.pool, p.id].join("/")),
              ),
            ),
          ).size,
      ),
    ),
  };
}
export function observations(k: Head, options: Example[]): Observation[] {
  return options.flatMap((o) => {
    if (k === "person" || k === "actualGivenPerson")
      return o.people
        .filter((p) => k === "person" || p.robust)
        .map((p) => ({
          features: [...o.x, ...p.x],
          label: k === "person" ? p.robust : p.actual,
        }));
    if (
      (k === "futureGivenOutside" && !o.outside) ||
      (k === "safeGain" && !o.open)
    )
      return [];
    const label =
      k === "outside"
        ? !!o.outside
        : k === "futureGivenOutside"
          ? !!o.future
          : k === "otherHarm"
            ? !!o.y.unsafe && !o.y.robust
            : !!o.y[k];
    return [{ label, features: o.x }];
  });
}
export function binary(k: Head, t: Observation[], c: Observation[]): Binary {
  assert(
    t.length && c.length && t.every((v) => v.features.length === width(k)),
  );
  const positive = t.filter((v) => v.label).length,
    observed = c.filter((v) => v.label).length;
  const weights = fitLogistic(t, design.penalty);
  // If every non-local loss was a future loss, charge the full outside
  // risk to future entrants. No extrapolation from an unobserved negative.
  const platt =
    k === "futureGivenOutside" &&
    (positive === t.length || observed === c.length)
      ? { slope: 0, intercept: 750 }
      : fitPlatt(
          c.map(({ features, label }) => ({
            score: predictLogistic(weights, features),
            label,
          })),
        );
  return {
    weights,
    platt,
    n: t.length,
    positive,
    calibration: c.length,
    observed,
    mean: positive / t.length,
  };
}
export function fit(train: Sample[], calibrate: Sample[]) {
  verify("train", train);
  verify("calibrate", calibrate);
  const all = (a: Sample[]) =>
    a.flatMap((t) => t.slots.flatMap((s) => s.options));
  const t = all(train),
    c = all(calibrate);
  const f = Object.fromEntries(
    heads.map((k) => [k, binary(k, observations(k, t), observations(k, c))]),
  ) as Fit;
  validate({ fit: f, support: {} });
  return f;
}
export type Rated = Scored<Example>;
export type Case = { team: number; candidate: Rated };
export function proof(rows: Case[]): Proof {
  assert(new Set(rows.map((t) => t.team)).size === rows.length);
  const cert = evidence(
    rows.map(
      ({
        team,
        candidate: {
          o: { y },
        },
      }) => ({
        team,
        harm: !!y.unsafe,
        immediate: !!y.immediate,
        gain: !!y.safeGain,
      }),
    ),
  );
  const firstTeams = rows.filter((r) => r.candidate.o.y.robust).length;
  const futureTeams = rows.filter((r) => r.candidate.o.future).length;
  const p = {
    ...cert,
    firstTeams,
    futureTeams,
    firstUpper: upperBound(rows.length, firstTeams),
  };
  assert(approval(p) !== "invalid");
  return p;
}
export function lock(f: Fit, rows: Sample[]): Model {
  verify("evidence", rows);
  const examples = new Map<string, Case[]>();
  for (const t of rows)
    for (const slot of t.slots) {
      const candidate = best(rank(f, slot.options), "points");
      if (!candidate) continue;
      const g = candidate.group;
      if (!examples.has(g)) examples.set(g, []);
      examples.get(g)?.push({ candidate, team: t.id });
      break;
    }
  const support = Object.fromEntries(
    [...examples]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, rs]) => [k, proof(rs)]),
  );
  const m = { fit: f, support };
  validate(m);
  return m;
}
