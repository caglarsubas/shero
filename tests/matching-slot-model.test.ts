import { expect, test } from "vitest";
import {
  accuracy,
  pairedError,
} from "../scripts/matching-research/slot-assessment";
import { binary, verify } from "../scripts/matching-research/slot-fit";
import {
  approval,
  best,
  design,
  forecast,
  gate,
  group,
  heads,
  rank,
  rule,
  validate,
  width,
  type Features,
  type Model,
  type Fit,
} from "../scripts/matching-research/slot-model";
import { pick } from "../scripts/matching-research/slot-panels";
import {
  optionFeatures,
  localFeatures,
} from "../scripts/matching-research/slot-replay";
import { partition, stages } from "../scripts/matching-research/slot-sample";
import { upperBound } from "../scripts/matching-research/selective-model";
const model = (): Model => ({
  fit: Object.fromEntries(
    heads.map((k) => [
      k,
      {
        n: 10,
        positive: 1,
        mean: 0.1,
        calibration: 10,
        observed: 1,
        weights: [
          k === "safeGain" ? -2 : -7,
          ...Array<number>(width(k)).fill(0),
        ],
        platt: { intercept: 0, slope: 1 },
      },
    ]),
  ) as Fit,
  support: {},
});
const option = (index = 1, nominee = true): Features => ({
  index,
  key: "standard/paced/initial/singleSingle",
  nominee,
  open: true,
  qualified: true,
  x: optionFeatures.map((k) => (k === "gain" ? 1 / index : 0)),
  people: [
    { id: 12, x: localFeatures.map((k) => +(nominee && k === "claim")) },
  ],
});
function evidence(n: number, harms = 0) {
  const upper = upperBound(n, harms);
  return {
    proposals: n,
    teams: n,
    immediateTeams: 0,
    harms,
    wins: n - harms,
    upper,
    lower: 1 - upper,
    firstUpper: upper,
    firstTeams: harms,
    futureTeams: 0,
  };
}
test("the two individual probabilities and residual risk obey their event nesting", () => {
  const m = model(),
    o = option();
  validate(m);
  const p = forecast(m.fit, o);
  expect(p.people[0].actual).toBeLessThan(p.peak);
  expect(p.first).toBeCloseTo(p.outside + p.peak, 12);
  expect(p.future).toBeLessThan(p.outside);
  expect(gate(p)).toBe("pass");
  expect(gate({ ...p, first: p.outside })).toBe("invalid");
  expect(gate({ ...p, people: [{ ...p.people[0], actual: 0.5 }] })).toBe(
    "invalid",
  );
  expect(gate({ ...p, future: p.first })).toBe("invalid");
  expect(gate({ ...p, gain: NaN })).toBe("invalid");
  expect(gate({ ...p, gain: 0 })).toBe("gain");
  expect(gate({ ...p, harm: 0.25 })).toBe("harm");
  expect(gate({ ...p, immediate: 0.06, harm: 0.08 })).toBe("immediate");
  m.fit.futureGivenOutside.weights[0] = 9;
  m.fit.outside.weights[0] = -4;
  expect(gate(forecast(m.fit, o))).toBe("future");
  m.fit.person.weights[0] = -4;
  const indiv = forecast(m.fit, o);
  expect(indiv.first).toBeLessThan(design.maxFirst);
  expect(gate(indiv)).toBe("member");
});
test("small individual risks accumulate even when no single person exceeds the cap", () => {
  const m = model(),
    o = option();
  m.fit.person.weights[0] = -5;
  o.people = Array.from({ length: 9 }, (_, id) => ({ id, x: o.people[0].x }));
  const p = forecast(m.fit, o);
  expect(p.peak).toBeLessThan(0.01);
  expect(gate(p)).toBe("first");
  expect(forecast(m.fit, { ...o, people: [] }).peak).toBe(0);
  expect(() =>
    forecast(m.fit, { ...o, people: [o.people[1], o.people[1]] }),
  ).toThrow();
  expect(() => forecast(m.fit, { ...o, x: o.x.slice(1) })).toThrow();
  expect(() => forecast(m.fit, { ...o, people: [{ id: 1, x: [] }] })).toThrow();
});
test("all-positive conditional risk charges every residual loss to future admissions", () => {
  const o = { label: true, features: option().x };
  const f = model().fit;
  f.futureGivenOutside = binary(
    "futureGivenOutside",
    [o, { ...o, label: false }],
    [o, o],
  );
  validate({ fit: f, support: {} });
  const p = forecast(f, option());
  expect(p.future).toBe(p.outside);
  f.futureGivenOutside.platt.intercept = 1;
  expect(() => validate({ fit: f, support: {} })).toThrow();
});
test("exact support cannot be borrowed across people, teams, menu roles or conditions", () => {
  expect(approval()).toBe("sparse");
  expect(approval(evidence(58))).toBe("unsafe");
  expect(approval(evidence(59))).toBe("accept");
  expect(approval(evidence(120, 1))).toBe("unsafe");
  expect(approval({ ...evidence(80), proposals: 160 })).toBe("invalid");
  expect(approval({ ...evidence(80), firstUpper: 0 })).toBe("invalid");
  expect(approval({ ...evidence(80), wins: 81 })).toBe("invalid");
  const m = model(),
    o = option();
  m.support[group(o, 1)] = evidence(60);
  validate(m);
  expect(rule(m, "individual")([o])).toBe(1);
  expect(rule(m, "individual")([o, option(2, false)])).toBe(0);
  expect(
    rule(m, "individual")([{ ...o, key: "busy/paced/initial/singleSingle" }]),
  ).toBe(0);
  expect(
    rule(m, "individual")([{ ...o, key: "standard/paced/after/singleSingle" }]),
  ).toBe(0);
  expect(() => group({ ...o, key: "unknown" }, 1)).toThrow();
  expect(() => group(o, 0)).toThrow();
});
test("the best eligible option can differ from the nominee and the highest forecast gain", () => {
  const m = model(),
    a = option(),
    b = option(2, false);
  m.fit.person.weights[
    1 + optionFeatures.length + localFeatures.indexOf("claim")
  ] = 1;
  const both = rank(m.fit, [a, b]);
  expect(best(both, "benefit")?.o).toBe(a);
  expect(best(both, "risk")?.o).toBe(b);
  expect(best(both, "points")?.o).toBe(b);
  expect(best(rank(m.fit, [b, a]), "risk")?.o).toBe(b);
  m.support[group(b, 2)] = evidence(62);
  expect(rule(m, "individual")([a, b])).toBe(2);
  expect(rule(m, "individual")([a, { ...b, qualified: false }])).toBe(0);
  expect(
    rule(
      m,
      "individual",
    )([
      { ...a, qualified: false },
      { ...b, open: false },
    ]),
  ).toBe(0);
  expect(() => rank(m.fit, [a, { ...b, index: 1 }])).toThrow();
  expect(() => rank(m.fit, [b])).toThrow();
  expect(() => rank(m.fit, [a, a])).toThrow();
  expect(() => rank(m.fit, [{ ...a, index: 0 }])).toThrow();
});
test("no peeking at replay labels, second chance after an evidence veto or repeat substitution", () => {
  const m = model(),
    o = option();
  m.support[group(o, 1)] = evidence(65);
  const before = {
    options: [{ ...o, qualified: false }],
    get choices() {
      throw Error("leak");
    },
  };
  const after = {
    options: [o],
    get choices() {
      throw Error("leak");
    },
  };
  const veto = { options: [{ ...o, key: "busy/paced/initial/singleSingle" }] };
  expect(pick(m, [before, after], "individual")).toEqual({ i: 1, index: 1 });
  expect(pick(m, [veto, after], "individual")).toBeNull();
  const choose = rule(m, "individual");
  expect(choose([o])).toBe(1);
  expect(choose([o])).toBe(0);
});
test("splits are distinct and calibration uncertainty uses independent reviewer teams", () => {
  const used = new Set<number>();
  for (const [name, v] of Object.entries(stages)) {
    const k = name as keyof typeof stages;
    for (let i = v.first; i < v.first + 5 * v.size; i += 4) {
      partition(k, i);
      if (used.has(i)) throw Error("overlap");
      used.add(i);
    }
    expect(() => partition(k, v.first + 5 * v.size)).toThrow();
    expect(() => partition(k, v.first + 1)).toThrow();
    expect(() => verify(k, [])).toThrow();
  }
  expect(used.size).toBe(13440);
  const rows = Array.from({ length: 12 }, (_, team) => ({
    team,
    delta: team % 2 ? 1 : 0,
  }));
  expect(pairedError(rows)).toEqual(pairedError([...rows, ...rows]));
  expect(pairedError([{ team: 1, delta: 1 }])?.se).toBeNull();
  expect(
    accuracy(rows.map(({ team }) => ({ team, y: +!team, p: 0.01, base: 0.2 })))
      ?.comparison.interval,
  ).toBeNull();
});
