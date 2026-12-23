import assert from "node:assert/strict";
import { draws, sum } from "./simulate";
import { type Group, setting, studies, type Study } from "./arrival-sample";
import {
  loadModel,
  loadOffsets,
  predict,
  regions,
  region,
} from "./proposal-model";
import { names } from "./proposal-state";
import {
  adjust,
  design,
  events,
  features,
  forecast,
  prior,
  targets,
  validate,
  type Calibration,
  type Event,
} from "./arrival-risk";
import { teamSize } from "./shared-types";

const round = (x: number) => Number(x.toFixed(8));
export function claimWeights(keys: string[]) {
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, 1 + (counts.get(k) ?? 0));
  return keys.map((k) => 1 / (counts.size * Number(counts.get(k))));
}
export function prepare(stage: Study, groups: Group[]) {
  const { first, pools } = studies[stage];
  assert.equal(groups.length * teamSize, pools);
  const model = loadModel(),
    offsets = loadOffsets();
  return groups.map(({ id, rows }, i) => {
    assert.equal(id, first + i * teamSize);
    const d = setting(stage, id);
    const seen = new Set<string>();
    const claims = rows.map((r) => {
      const key = [r.week, r.pool].join("/");
      assert(!seen.has(key) && r.first === id && r.allow && r.chosen);
      seen.add(key);
      assert(
        r.opened !== undefined &&
          r.opened >= 0 &&
          r.opened < r.week &&
          r.week < d.activeWeeks,
      );
      assert(Number.isSafeInteger(r.pool) && r.pool >= 0 && r.pool < teamSize);
      assert(
        r.x[names.indexOf("paced")] === Number(d.paced) &&
          region(r.x) === d.regime,
      );
      assert(r.y.approved === (r.status === "approved"));
      return [r.pool, r.claim, r.opened].join("/");
    });
    const weights = claimWeights(claims);
    if (rows.length) assert(Math.abs(sum(weights) - 1) < 1e-8);
    return {
      id,
      regime: d.regime,
      claims: new Set(claims).size,
      rows: rows.map((r, j) => ({
        prior: prior(predict(r.x, model.models, offsets)),
        x: features(r.x),
        weight: weights[j],
        approved: r.y.approved,
        labels: targets(r.y),
      })),
    };
  });
}
type Data = ReturnType<typeof prepare>;
type Point = Data[number]["rows"][number];

// Fit a logistic correction with the previous log odds as an offset.
// All features are binary. Each cyclic Newton step updates one coefficient.
// The penalty and total weight stay identical in the request-weighted control.
export function fitHead(rows: Point[], k: Event, weights: number[]) {
  assert(rows.length && rows.length === weights.length);
  const coef = design.features.map(() => 0 as number),
    z = rows.map(() => 0);
  const columns = coef.map((_, j) =>
    rows.flatMap((r, i) => (r.x[j] ? [i] : [])),
  );
  for (let iter = 0; iter < 300; iter++) {
    let change = 0;
    for (const [j, indices] of columns.entries()) {
      let gradient = design.penalty * coef[j],
        hessian: number = design.penalty;
      for (const i of indices) {
        const p = adjust(rows[i].prior[k], z[i]);
        gradient += weights[i] * (p - Number(rows[i].labels[k]));
        hessian += weights[i] * p * (1 - p);
      }
      const delta = Math.min(1, Math.max(-1, -gradient / hessian));
      coef[j] += delta;
      for (const i of indices) z[i] += delta;
      change = Math.max(change, Math.abs(delta));
    }
    if (change < 1e-7) return coef;
  }
  throw new Error("TEAM_FIT_DID_NOT_CONVERGE");
}
export function fit(data: Data, byTeam: boolean): Calibration {
  const rows = data.flatMap((t) => t.rows);
  const covered = data.filter((t) => t.rows.length).length;
  const weights = rows.map((r) => (byTeam ? r.weight : covered / rows.length));
  const c = {} as Calibration;
  for (const k of events) c[k] = fitHead(rows, k, weights);
  validate(c);
  return c;
}
function sizes(data: Data) {
  return {
    teams: data.length,
    empty: data.filter((t) => !t.rows.length).length,
    claims: sum(data.map((t) => t.claims)),
    submissions: sum(data.map((t) => t.rows.length)),
    approvals: sum(data.map((t) => t.rows.filter((r) => r.approved).length)),
  };
}
export function coverage(data: Data) {
  return {
    ...sizes(data),
    regimes: Object.fromEntries(
      regions.map((g) => [g, sizes(data.filter((t) => t.regime === g))]),
    ),
  };
}
const scoreKeys = ["before", "request", "team"] as const;
type Scored = {
  id: number;
  regime: string;
  rows: (Point & { team: Point["prior"]; request: Point["prior"] })[];
};
function loss(t: Scored, k: Event) {
  const observed = sum(t.rows.map((r) => r.weight * Number(r.labels[k])));
  return {
    observed,
    hits: t.rows.filter((r) => r.labels[k]).length,
    ...(Object.fromEntries(
      scoreKeys.map((a) => {
        const score = (r: Scored["rows"][number]) =>
          a === "before" ? r.prior[k] : r[a][k];
        return [
          a,
          {
            p: sum(t.rows.map((r) => r.weight * score(r))),
            brier: sum(
              t.rows.map(
                (r) => r.weight * (score(r) - Number(r.labels[k])) ** 2,
              ),
            ),
          },
        ];
      }),
    ) as Record<(typeof scoreKeys)[number], { p: number; brier: number }>),
  };
}
type TeamLoss = ReturnType<typeof loss>;
function metrics(rows: TeamLoss[]) {
  if (!rows.length) return null;
  const average = (f: (r: TeamLoss) => number) =>
    round(sum(rows.map(f)) / rows.length);
  return {
    teams: rows.length,
    positiveTeams: rows.filter((r) => r.hits).length,
    positive: sum(rows.map((r) => r.hits)),
    observed: average((r) => r.observed),
    ...(Object.fromEntries(
      scoreKeys.map((a) => [
        a,
        {
          predicted: average((r) => r[a].p),
          brier: average((r) => r[a].brier),
        },
      ]),
    ) as Record<
      (typeof scoreKeys)[number],
      { predicted: number; brier: number }
    >),
  };
}
// Pair scores on identical held-out decisions. Draw whole teams, with
// replacement, within each staffing and duration regime.
function bootstrap(groups: TeamLoss[][]) {
  const draw = draws("shero-arrival/bootstrap", 0);
  const trials = Array.from({ length: design.resamples }, () => {
    let prior = 0,
      request = 0,
      n = 0;
    for (const stratum of groups)
      for (let j = 0; j < stratum.length; j++) {
        const r = stratum[draw(stratum.length)];
        prior += r.team.brier - r.before.brier;
        request += r.team.brier - r.request.brier;
        n++;
      }
    return { prior: prior / n, request: request / n };
  });
  const interval = (key: "prior" | "request") => {
    const sorted = trials.map((t) => t[key]).sort((a, b) => a - b);
    return [0.025, 0.975].map((p) =>
      round(sorted[Math.floor(sorted.length * p)]),
    );
  };
  return { vsPrior: interval("prior"), vsRequest: interval("request") };
}
export function evaluate(data: Data, c: Calibration, control: Calibration) {
  const scored = data
    .filter((t) => t.rows.length)
    .map((t) => ({
      ...t,
      rows: t.rows.map((r) => ({
        ...r,
        team: forecast(c, r.x, r.prior),
        request: forecast(control, r.x, r.prior),
      })),
    }));
  assert(scored.length);
  return Object.fromEntries(
    events.map((k) => {
      const groups = regions.map((g) =>
        scored.filter((t) => t.regime === g).map((t) => loss(t, k)),
      );
      const all = metrics(groups.flat());
      assert(all);
      return [
        k,
        {
          ...all,
          brierDelta95: bootstrap(groups),
          byRegime: Object.fromEntries(
            regions.map((g, i) => [g, metrics(groups[i])]),
          ),
        },
      ];
    }),
  );
}
