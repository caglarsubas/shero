import { expect, test } from "vitest";
import {
  dimensions,
  differences,
  scopes,
  validateInput,
  vectors,
} from "../scripts/matching-research/loss-features";
import {
  component,
  counts,
  event,
  verify,
} from "../scripts/matching-research/loss-fit";
import {
  probabilities,
  validate,
  type Fit,
  type Model,
} from "../scripts/matching-research/loss-model";
import {
  choose,
  comparePair,
  gate,
  loss,
  menu,
  rule,
} from "../scripts/matching-research/loss-rule";
import {
  partition,
  stages,
  type Input,
} from "../scripts/matching-research/loss-sample";
import {
  localFeatures,
  optionFeatures,
} from "../scripts/matching-research/slot-replay";
import {
  loadModel as previous,
  type Features,
} from "../scripts/matching-research/slot-model";
import { upperBound } from "../scripts/matching-research/selective-model";

function option(index: number): Features {
  const nominee = index === 1;
  return {
    index,
    nominee,
    key: "standard/paced/initial/singleSingle",
    open: true,
    qualified: true,
    x: optionFeatures.map((k) =>
      k === "gain" ? 1 / index : k === "gap" ? index / 10 : +(k === "open"),
    ),
    people: [
      {
        id: 7,
        x: localFeatures.map(
          (k) =>
            +(
              k === "limited" ||
              (k === "partner" && nominee) ||
              (k === "connected" && !nominee)
            ),
        ),
      },
    ],
  };
}
const input = (): Input => ({
  pool: 2,
  week: 8,
  people: [
    { pool: 2, id: 7, single: true, later: true, age: 3 },
    { pool: 0, id: 7, single: false, later: true, age: 1 },
  ],
  options: [option(1), option(2)],
});
function model(): Model {
  const train = { n: 90, any: 10, both: 1, observedOnly: 8, observedBoth: 1 };
  const head = (n: number, b: number) => ({
    weights: [b, ...Array<number>(n).fill(0)],
    platt: { slope: 1, intercept: 0 },
  });
  const fit = Object.fromEntries(
    scopes.map((k) => [
      k,
      {
        train,
        calibrate: train,
        any: head(dimensions(k).spread, -8),
        side: head(dimensions(k).direction, 0),
      },
    ]),
  ) as Fit;
  fit.person.side.weights[differences.indexOf("gain") + 1] = 3;
  return { fit, support: {} };
}
function prior() {
  const p = previous().fit;
  for (const [k, m] of Object.entries(p)) {
    m.weights.fill(0);
    m.weights[0] = k === "safeGain" ? -1 : -8;
    m.platt = { intercept: 0, slope: 1 };
  }
  return p;
}
const confirm = (n: number) => {
  const upper = upperBound(n, 0);
  return {
    proposals: n,
    teams: n,
    wins: n,
    harms: 0,
    immediateTeams: 0,
    firstTeams: 0,
    futureTeams: 0,
    firstUpper: upper,
    upper,
    lower: 1 - upper,
  };
};
test("the paired law transposes for every ordered partner comparison including retain", () => {
  const m = model(),
    x = input();
  validate(m);
  validateInput(x);
  for (const [a, b] of [
    [0, 1],
    [0, 2],
    [1, 2],
  ]) {
    const u = vectors(x, a, b),
      v = vectors(x, b, a);
    expect(u.team.spread).toEqual(v.team.spread);
    expect(u.team.direction.map((n, i) => n + v.team.direction[i])).toEqual(
      u.team.direction.map(() => 0),
    );
    for (const k of scopes) {
      const one = probabilities(
        m.fit[k],
        k,
        k === "person" ? u.person(x.people[0]) : u.team,
      );
      const two = probabilities(
        m.fit[k],
        k,
        k === "person" ? v.person(x.people[0]) : v.team,
      );
      expect(one.neither + one.leftOnly + one.rightOnly + one.both).toBeCloseTo(
        1,
        14,
      );
      expect(one.left).toBe(two.right);
      expect(one.observedRight).toBe(two.observedLeft);
      expect(one.leftOnly).toBe(two.rightOnly);
      expect(one.both).toBe(two.both);
      expect(one.observedLeft).toBeLessThanOrEqual(one.left);
    }
  }
  const q = comparePair(m.fit, x, 1, 2);
  expect(q.people[0].left).toBeGreaterThan(q.people[0].right);
  expect(q.people[0].both).toBeGreaterThan(0);
  expect(loss(q, "left")).toEqual(loss(comparePair(m.fit, x, 2, 1), "right"));
});
test("existing and future risk can change independently with no member reidentification", () => {
  const m = model(),
    s = input(),
    old = comparePair(m.fit, s, 1, 2);
  m.fit.future.any.weights[0] = 1;
  const next = comparePair(m.fit, s, 1, 2);
  expect(next.people).toEqual(old.people);
  expect(next.existing).toEqual(old.existing);
  expect(next.future.left).toBeGreaterThan(old.future.left);
  expect(loss(next, "left").first).toBeGreaterThan(loss(old, "left").first);
  const p = prior();
  for (const t of menu(m.fit, p, s).tested) expect(t.reason).toBe("future");
  for (const item of s.people) item.id += 17;
  for (const o of s.options) o.people[0].id += 17;
  validateInput(s);
  expect(comparePair(m.fit, s, 1, 2)).toEqual(next);
});
test("invalid, stale and duplicate contexts fail closed, pool-local counter values may coincide", () => {
  const s = input(),
    m = model();
  validateInput(s);
  expect(() => vectors(s, 1, 1)).toThrow();
  expect(() => vectors(s, 0, 3)).toThrow();
  expect(() =>
    validateInput({ ...s, people: [s.people[0], s.people[0]] }),
  ).toThrow();
  expect(() => validateInput({ ...s, people: s.people.slice(1) })).toThrow();
  expect(() =>
    validateInput({ ...s, options: [s.options[0], s.options[0]] }),
  ).toThrow();
  s.options[1].x[0] = 1;
  expect(() => validateInput(s)).toThrow();
  m.fit.person.side.platt.intercept = 0.01;
  expect(() => validate(m)).toThrow();
  const b = model();
  b.fit.existing.any.weights[1] = NaN;
  expect(() => validate(b)).toThrow();
  const e = model();
  e.fit.person.train.observedBoth = 2;
  expect(() => validate(e)).toThrow();
});
test("simultaneous existing and future losses are allowed, no artificial event is counted twice", () => {
  const r = { future: true, people: [1, 4] };
  expect(event("person", r, 1)).toBe(true);
  expect(event("person", r, 2)).toBe(false);
  expect(event("existing", r, -1)).toBe(true);
  expect(event("future", r, -1)).toBe(true);
  expect(() => event("person", r, -1)).toThrow();
  const x = {
    spread: [1],
    direction: [1],
    left: true,
    right: true,
    observedLeft: false,
    observedRight: true,
  };
  expect(counts([x])).toEqual({
    n: 1,
    any: 1,
    both: 1,
    observedOnly: 0,
    observedBoth: 1,
  });
  expect(() => counts([{ ...x, right: false }])).toThrow();
  expect(() => component("person", [x], [x])).toThrow();
});
test("fitting the mirrored sample does not double the advertised evidence", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({
    spread: [i % 4],
    direction: [i % 2 === 0 ? 1 : -1],
    left: i % 6 === 0,
    right: i % 5 === 0,
    observedLeft: false,
    observedRight: false,
  }));
  const fit = component("person", rows, rows.slice(2));
  const reverse = rows.map((r) => ({
    ...r,
    direction: r.direction.map((x) => -x),
    left: r.right,
    right: r.left,
  }));
  const again = component("person", reverse, reverse.slice(2));
  expect(fit.train.n).toBe(40);
  expect(fit.side.weights[0]).toBe(0);
  expect(probabilities(fit, "person", rows[1]).left).toBeCloseTo(
    probabilities(again, "person", rows[1]).left,
    10,
  );
});
test("one evidence check per team, unqualified partners and forged or sparse support cannot bypass it", () => {
  const m = model(),
    p = prior(),
    s = input();
  const first = menu(m.fit, p, s),
    selected = first.recommend("limits");
  if (!selected) throw Error("no option");
  expect(choose([first, first], m, "pairedLoss")).toBeNull();
  m.support[selected.group] = confirm(59);
  validate(m);
  const decide = rule(m, p);
  expect(decide(s)).toBe(selected.index);
  expect(decide(s)).toBe(0);
  const fail = input();
  fail.options.forEach((t) => {
    t.key = "busy/paced/initial/singleSingle";
  });
  expect(choose([menu(m.fit, p, fail), first], m, "pairedLoss")).toBeNull();
  const hold = rule(m, p);
  expect(hold(fail)).toBe(0);
  expect(hold(s)).toBe(0);
  const one = input();
  one.options[1].qualified = false;
  expect(rule(m, p)(one)).toBe(0);
  one.options[0].qualified = false;
  expect(menu(m.fit, p, one).recommend("priorPaired")).toBeUndefined();
  m.support[selected.group] = confirm(58);
  expect(rule(m, p)(s)).toBe(0);
  m.support[selected.group].upper = 0;
  expect(() => validate(m)).toThrow();
});
test("risks cover the retained assignment and every competing qualified partner", () => {
  const s = input(),
    m = model(),
    p = prior();
  const original = menu(m.fit, p, s);
  const chosen = original.recommend("openPaired");
  s.options.reverse();
  expect(menu(m.fit, p, s).recommend("openPaired")).toEqual(chosen);
  for (const r of original.tested) {
    const comparisons = [0, 3 - r.index].map((i) =>
      loss(original.pair(r.index, i), "left"),
    );
    expect(r.risk.peak).toBe(Math.max(...comparisons.map((t) => t.peak)));
    expect(r.risk.future).toBe(Math.max(...comparisons.map((t) => t.future)));
  }
  const g = {
    peak: 0.001,
    existing: 0.002,
    future: 0.001,
    first: 0.003,
    immediate: 0.001,
    harm: 0.02,
    gain: 0.04,
  };
  expect(gate(g)).toBe("pass");
  expect(gate({ ...g, first: NaN })).toBe("invalid");
  expect(gate({ ...g, peak: 0.015, existing: 0.016, first: 0.017 })).toBe(
    "member",
  );
  expect(gate({ ...g, existing: 0.06, first: 0.061, harm: 0.062 })).toBe(
    "first",
  );
  expect(gate({ ...g, immediate: 0.06, harm: 0.07 })).toBe("immediate");
  expect(gate({ ...g, harm: 0.13 })).toBe("harm");
  expect(gate({ ...g, gain: 0.001 })).toBe("gain");
});
test("generation splits cover separate complete teams", () => {
  const seeds = new Set<number>();
  for (const [name, { first, size }] of Object.entries(stages)) {
    const k = name as keyof typeof stages;
    for (let i = first; i < first + size * 5; i += 4) {
      partition(k, i);
      if (seeds.has(i)) throw Error("overlap");
      seeds.add(i);
    }
    expect(() => partition(k, first + 1)).toThrow();
    expect(() => partition(k, first + size * 5)).toThrow();
    expect(() => verify(k, [])).toThrow();
  }
  expect(seeds.size).toBe(8960);
});
