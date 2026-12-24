import { expect, test } from "vitest";
import {
  condition,
  inclusion,
  size,
  stages,
  selected,
} from "../scripts/matching-research/intake-sample";
import {
  cells,
  verify,
  profile,
  type Case,
  type Predictor,
} from "../scripts/matching-research/intake-data";
import {
  estimate,
  features,
  predict,
  validate,
  type Fit,
  type Model,
} from "../scripts/matching-research/intake-model";
import {
  choose,
  menus,
  rule,
  sources,
} from "../scripts/matching-research/intake-rule";
import {
  forecasts,
  limits,
  score,
} from "../scripts/matching-research/intake-assessment";
import { panels } from "../scripts/matching-research/intake-panels";
import { menu } from "../scripts/matching-research/loss-rule";
import type { Input } from "../scripts/matching-research/loss-sample";
import { optionFeatures } from "../scripts/matching-research/slot-replay";
import { upperBound } from "../scripts/matching-research/selective-model";

function cases() {
  return Array.from({ length: 200 }, (_, team): Case => {
    const high = team % 2 === 0,
      y = +(team % 10 < (high ? 5 : 2));
    return {
      team,
      p: 0.02,
      priorActual: 0.01,
      y,
      actual: +(y && team % 4 < 2),
      weight: team % 7 ? 1 : 4,
      single: 0,
      kind: "partners",
      qualified: false,
      multiple: true,
      cell: high ? "busy/variable" : "busy/steady",
    };
  });
}
function fakeFit(): Fit {
  const head = (c: boolean) => {
    const x = features(cases()[0], c);
    return { risk: [-8, ...x.map(() => 0)], visible: [0, ...x.map(() => 0)] };
  };
  return { pooled: head(false), conditional: head(true) };
}
test("all model stages and workload panels have distinct team seeds", () => {
  const seen = new Set<number>();
  for (const k of Object.keys(stages) as Array<keyof typeof stages>) {
    const f = stages[k].first;
    expect(() => condition(k, f - 4)).toThrow();
    expect(() => condition(k, f + size(k))).toThrow();
    expect(() => condition(k, f + 1)).toThrow();
    expect(() => verify(k, [])).toThrow();
    for (let i = f; i < f + size(k); i += 4) {
      if (seen.has(i)) throw Error("OVERLAP");
      seen.add(i);
      const c = condition(k, i);
      if (k === "challenge" && (c.panel !== "annual" || !c.variable))
        throw Error("WRONG_CHALLENGE");
    }
  }
  for (const d of Object.values(panels))
    for (let i = d.first; i < d.first + d.pools; i += 4) {
      if (seen.has(i)) throw Error("WORKLOAD_OVERLAP");
      seen.add(i);
    }
  expect(seen.size).toBe((30720 + 10240 + 20480 + 32768 + 10240) / 4);
});
test("inclusion uses only the menu at dispatch, with every rare slot retained", () => {
  for (const [open, qualified, expected] of [
    [0, 0, [0, 0, 0, 0]],
    [1, 0, [0.25, 0, 1, 0]],
    [1, 1, [1, 1, 1, 0]],
    [3, 1, [1, 1, 1, 0]],
    [2, 2, [1, 1, 1, 1]],
  ] as const) {
    expect(
      (Object.keys(stages) as Array<keyof typeof stages>).map((k) =>
        inclusion(k, { open, qualified }),
      ),
    ).toEqual(expected);
  }
  expect(() => inclusion("calibrate", { open: 1, qualified: 2 })).toThrow();
  const draw = (team: number) =>
    selected("calibrate", team, 4, 3, { open: 1, qualified: 0 });
  const seeds = Array.from({ length: 128 }, (_, i) => 1800000 + 4 * i);
  expect(new Set(seeds.map(draw)).size).toBe(2);
  expect(seeds.map(draw)).toEqual(seeds.reverse().map(draw).reverse());
});
test("inverse selection weighting agrees with explicit multiplicity and leaves validation unweighted", () => {
  const data = cases();
  const duplicated = data.flatMap((t) =>
    Array.from({ length: t.weight }, () => ({ ...t, weight: 1 })),
  );
  const v = estimate(data);
  expect(estimate(duplicated)).toEqual(v);
  expect(() => forecasts(data, v)).toThrow();
  expect(() =>
    estimate(data.map((t) => ({ ...t, y: 0, actual: 0 }))),
  ).toThrow();
  const x = { ...data[0], weight: 1 },
    y = { ...x, cell: "busy/steady" };
  expect(predict(v, x, false)).toEqual(predict(v, y, false));
  expect(predict(v, x).risk).toBeGreaterThan(predict(v, y).risk);
  expect(predict(v, x).risk).toBeLessThan(1);
  expect(predict(v, x).actual).toBeLessThanOrEqual(predict(v, x).risk);
});
test("the model remains monotone, condition specific and finite in sparse cells", () => {
  const data = cases().map((t) => ({ ...t, p: t.y ? 0.0005 : 0.9 }));
  const fit = estimate(data);
  validate({ fit, support: {} });
  expect(fit.conditional.risk[1]).toBe(0);
  for (const cell of cells) {
    const x: Predictor = { ...data[0], cell };
    expect(predict(fit, { ...x, p: 0 }).risk).toBeLessThanOrEqual(
      predict(fit, { ...x, p: 1 }).risk,
    );
    expect(predict(fit, x).risk).toBeGreaterThan(0);
  }
  expect(() => features({ ...data[0], cell: "unknown" }, true)).toThrow();
  expect(() => predict(fit, { ...data[0], p: NaN })).toThrow();
  fit.conditional.risk[1] = -1;
  expect(() => validate({ fit, support: {} })).toThrow();
});
function fixture() {
  const refs = sources();
  for (const h of Object.values(refs.current.fit)) {
    h.any.weights.fill(0);
    h.any.weights[0] = -8;
    h.any.platt = { slope: 1, intercept: 0 };
  }
  for (const [key, h] of Object.entries(refs.prior)) {
    h.weights.fill(0);
    h.weights[0] = key === "safeGain" ? -1 : -8;
    h.platt = { slope: 1, intercept: 0 };
  }
  const input: Input = {
    pool: 0,
    week: 5,
    people: [],
    options: [1, 2].map((index) => ({
      index,
      open: true,
      qualified: true,
      nominee: index === 1,
      key: "standard/paced/initial/singleSingle",
      people: [],
      x: optionFeatures.map((k) => +(k === "open")),
    })),
  };
  const ctx = { panel: "standard", variable: false } as const;
  const model: Model = { fit: fakeFit(), support: {} };
  return { refs, input, ctx, model };
}
test("all original checks including the worst competing partner remain binding", () => {
  const { input, refs, ctx, model } = fixture();
  const f = refs.current.fit,
    p = refs.prior;
  const old = menu(f, p, input);
  const same = menu(f, p, input, (_a, _b, raw) => raw);
  expect(same.tested).toEqual(old.tested);
  const bad = menu(f, p, input, (_a, b) => (b === 0 ? 0.002 : 0.011));
  expect(bad.tested.map((t) => t.reason)).toEqual(["future", "future"]);
  expect(bad.recommend("limits")).toBeUndefined();
  expect(() => menu(f, p, input, () => NaN)).toThrow();
  expect(() =>
    menus(input, { ...ctx, panel: "pressure" }, model.fit, refs),
  ).toThrow();
  const x = profile(ctx, input, 1, 2, 0.15);
  expect(x).toEqual(profile(ctx, input, 2, 1, 0.15));
  input.options[1].open = false;
  expect(() => profile(ctx, input, 1, 2, 0.15)).toThrow();
});
test("a grant in a different intake, schedule or choice group never allows a retry", () => {
  const { input, refs, ctx, model } = fixture();
  const view = menus(input, ctx, model.fit, refs),
    v = view.conditional.recommend("limits");
  if (!v) throw Error("MISSING_TEST_MENU");
  const proof = (teams: number) => {
    const upper = upperBound(teams, 0);
    return {
      teams,
      proposals: teams,
      wins: teams,
      harms: 0,
      firstTeams: 0,
      futureTeams: 0,
      immediateTeams: 0,
      upper,
      firstUpper: upper,
      lower: 1 - upper,
    };
  };
  const key = `${v.group}/steady`;
  model.support[key] = proof(59);
  validate(model);
  const decide = rule(model, refs.prior, refs.current, ctx);
  expect(decide(input)).toBe(v.index);
  expect(decide(input)).toBe(0);
  expect(
    rule(model, refs.prior, refs.current, { ...ctx, variable: true })(input),
  ).toBe(0);
  const single = structuredClone(input);
  single.options[1].qualified = false;
  const held = rule(model, refs.prior, refs.current, ctx);
  expect(held(single)).toBe(0);
  expect(held(input)).toBe(0);
  const other = structuredClone(input);
  for (const o of other.options) o.key = "standard/paced/after/singleSingle";
  expect(
    choose(
      "conditional",
      [menus(other, ctx, model.fit, refs), view],
      ctx,
      model,
      refs.current,
    ),
  ).toBeNull();
  model.support[key] = proof(58);
  expect(choose("conditional", [view], ctx, model, refs.current)).toBeNull();
  model.support[key].upper = 0;
  expect(() => validate(model)).toThrow();
});
test("the threshold includes 1% exactly and the interval counts independent positive teams", () => {
  const rows = cases().map((t) => ({ ...t, weight: 1, p: 0.01 }));
  const x = forecasts(rows, estimate(rows));
  expect(limits(x, "current").within.n).toBe(200);
  expect(limits(x, "current").near.n).toBe(200);
  expect(score(x, "risk")?.vsCurrent.interval).not.toBeNull();
  expect(
    score(
      x.map((t) => ({ ...t, team: t.team % 2 })),
      "risk",
    )?.vsCurrent.interval,
  ).toBeNull();
  expect(score([], "risk")).toBeNull();
});
