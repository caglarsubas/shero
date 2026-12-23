import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  data,
  type summarize,
} from "../scripts/matching-research/benchmark-continuation-fit";
import { horizons } from "../scripts/matching-research/claimant-model";
import { settings } from "../scripts/matching-research/claimant-sample";
import {
  binary,
  evidence,
  type Row,
} from "../scripts/matching-research/continuation-fit";
import {
  benefits,
  cellKey,
  design,
  evidenceReason,
  file,
  forecast,
  keys,
  loadModel,
  phase,
  phases,
  reason,
  setting,
  targets,
  validateModel,
  vector,
  type Forecast,
} from "../scripts/matching-research/continuation-model";
import { panels } from "../scripts/matching-research/continuation-panels";
import type { State } from "../scripts/matching-research/continuation-replay";
import {
  collect,
  partition,
  stages,
  type Stage,
} from "../scripts/matching-research/continuation-sample";
import { individualNames } from "../scripts/matching-research/counterfactual-state";
import {
  cells,
  effect,
  features,
} from "../scripts/matching-research/paired-model";
import { panels as previous } from "../scripts/matching-research/selective-panels";

function fixture(): State {
  const partner = individualNames.map(() => 0);
  partner[individualNames.indexOf("partner")] = 1;
  partner[individualNames.indexOf("within28")] = 1;
  return {
    pair: {
      x: features.map(() => 0),
      cell: "singleFlex",
      marginal: { now: 0, next: 0, four: 0, end: 0 },
    },
    partner,
    history: { team: 0, pool: 0, claim: 0, gap: 0 },
  };
}
test("future labels never enter the model and a prior offer prevents a second first-offer gain", () => {
  const m = loadModel(),
    s = fixture();
  expect(phase(s)).toBe("initial");
  const f = forecast(m.fit, s);
  const modified = {
    ...s,
    original: { offer: true },
    swap: { meeting: false },
    before: 0,
    after: null,
  };
  expect(forecast(m.fit, modified)).toEqual(f);
  s.history = { team: 2, pool: 1, claim: 1, gap: 2 };
  expect(phase(s)).toBe("after");
  expect(forecast(m.fit, s)).not.toEqual(f);
  s.partner[individualNames.indexOf("priorOffers")] = 1 / 6;
  expect(forecast(m.fit, s).partner.offer).toEqual(effect(0, 0));
  s.partner[individualNames.indexOf("within28")] = 0;
  const later = forecast(m.fit, s);
  expect(later.partner.meeting).toEqual(effect(0, 0));
  expect(later.partner.opportunity.gain).toBeGreaterThan(0);
  expect(benefits(later)).toBe(false);
  s.history.gap = 0;
  expect(() => vector(s)).toThrow();
  s.history.gap = 1;
  s.history.claim = 2;
  expect(() => vector(s)).toThrow();
});
test("the sparse model uses a training-only rate instead of an extreme fitted probability", () => {
  const rs = (a: number[]) => a.map((before) => ({ before }) as Row);
  const b = binary(rs([0, 0, 1, 1]), rs([1, 1, 1]), (r) => r.before === 1);
  expect(b).toEqual({
    kind: "constant",
    rate: 0.5,
    n: 3,
    positive: 3,
    fitN: 4,
    fitPositive: 2,
  });
  expect(binary([], [], () => true)).toMatchObject({
    kind: "constant",
    rate: 0.5,
  });
});
const observations = (n: number, wins = 0) =>
  Array.from({ length: n }, (_, team) => ({
    team,
    lost: false,
    offer: Number(team < wins),
    meeting: 0,
  }));
test("losses and replacement gains are assessed on distinct teams with harm taking priority over a gain", () => {
  const team = observations(1, 1)[0];
  const repeated = evidence([
    ...Array.from({ length: 80 }, () => team),
    { ...team, lost: true, meeting: -1 },
  ]);
  expect(repeated).toMatchObject({
    teams: 1,
    proposals: 81,
    lossTeams: 1,
    wins: 0,
    harms: 1,
    upper: 1,
    lower: 0,
  });
  expect(evidenceReason(repeated)).toBe("sparse");
  expect(evidenceReason(evidence(observations(29, 29)))).toBe("sparse");
  expect(evidenceReason(evidence(observations(30)))).toBe("unproven");
  expect(evidenceReason(evidence(observations(30, 4)))).toBe("unproven");
  const enough = evidence(observations(30, 5));
  expect(enough.lower).toBeCloseTo(0.05 ** (1 / 5), 12);
  expect(evidenceReason(enough)).toBe("accept");
  expect(
    evidenceReason(evidence([...observations(30, 5), { ...team, lost: true }])),
  ).toBe("unsafe");
  expect(evidenceReason(undefined)).toBe("sparse");
});
test("successful replacements must protect every claimant deadline, pass immediate risk and show incremental timely benefit", () => {
  const yes = effect(0.1, 0.6),
    tie = effect(0, 0);
  const f: Forecast = {
    risk: design.pointLimit,
    scores: { now: yes, next: yes, four: yes, end: yes },
    partner: {
      offer: effect(design.minLift, 1),
      meeting: tie,
      opportunity: yes,
    },
  };
  const e = evidence(observations(30, 5));
  expect(reason("continuation", f, e)).toBe("accept");
  expect(reason("continuation", f)).toBe("sparse");
  expect(reason("unchanged", f, e)).toBe("hold");
  expect(reason("pointChecks", f)).toBe("accept");
  for (const risk of [NaN, -0.1, design.pointLimit + 1e-10, Infinity])
    expect(reason("continuation", { ...f, risk }, e)).toBe("risk");
  for (const h of horizons)
    expect(
      reason(
        "continuation",
        { ...f, scores: { ...f.scores, [h]: effect(0.2, 0.4) } },
        e,
      ),
    ).toBe("decline");
  for (const meeting of [effect(0.1, 0.1), { ...tie, difference: NaN }])
    expect(
      reason("continuation", { ...f, partner: { ...f.partner, meeting } }, e),
    ).toBe("gain");
  expect(
    reason("continuation", { ...f, partner: { ...f.partner, offer: tie } }, e),
  ).toBe("gain");
  expect(
    reason(
      "continuation",
      { ...f, partner: { ...f.partner, offer: tie, meeting: yes } },
      e,
    ),
  ).toBe("accept");
});
test("the 80 evidence groups match operating conditions, history and both schedules exactly", () => {
  expect(new Set(keys).size).toBe(80);
  for (const k of settings)
    for (const pace of [true, false])
      for (const p of phases)
        for (const c of cells)
          expect(keys).toContain(cellKey(p, c, panels[k], pace));
  expect(setting(panels.replication)).toBe("standard");
  expect(() => setting({ ...panels.annual, activeWeeks: 40 })).toThrow();
  expect(() => setting({ ...panels.pressure, busy: false })).toThrow();
  const model = loadModel(),
    k = keys[0],
    e = model.support[k];
  expect(() =>
    validateModel({
      ...model,
      support: { ...model.support, [k]: { ...e, lower: NaN } },
    }),
  ).toThrow();
  expect(() =>
    validateModel({
      ...model,
      support: { ...model.support, [k]: { ...e, upper: 0 } },
    }),
  ).toThrow();
  delete model.support[k];
  expect(() => validateModel(model)).toThrow();
});
test("training, calibration, independent evidence, validation and policy panels have disjoint complete teams", () => {
  let last = Math.max(...Object.values(previous).map((d) => d.first + d.pools));
  for (const k of Object.keys(stages) as Stage[]) {
    const { first, size } = stages[k];
    expect(first).toBeGreaterThanOrEqual(last);
    for (const [i, key] of settings.entries())
      expect(partition(k, first + size * i)).toBe(key);
    last = first + size * settings.length;
    expect(() => collect(k, last, 4)).toThrow();
    expect(() => collect(k, first + 1, 4)).toThrow();
    expect(() => collect(k, first, 5)).toThrow();
    expect(() => data(k, [])).toThrow();
  }
  for (const d of Object.values(panels)) {
    expect(d.first).toBeGreaterThanOrEqual(last);
    last = d.first + d.pools;
  }
});
test("separate fits reconcile with prior abstentions, independent evidence and held-out decisions", () => {
  const saved: ReturnType<typeof summarize> = JSON.parse(
    readFileSync(file, "utf8"),
  );
  const m = loadModel();
  expect(m).toEqual(saved.model);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  for (const p of phases) {
    const n = saved.counts.calibrate.earlier;
    expect(sum(cells.map((c) => m.fit[p].immediate.offsets[c].n))).toBe(
      p === "after" ? n : saved.counts.calibrate.proposals - n,
    );
    const train = saved.counts.train;
    expect(m.fit[p].partner.opportunity.change.fitN).toBe(
      p === "after" ? train.earlier : train.proposals - train.earlier,
    );
  }
  for (const group of ["evidence", "validate"] as const) {
    const c = saved.counts[group],
      v = group === "validate" ? saved.validation : saved.evidence;
    expect(v.after?.n).toBe(c.earlier);
    expect(v.samePool?.n).toBe(c.samePool);
    expect(v.sameClaim?.n).toBe(c.sameClaim);
    expect(v.priorAccepted?.n).toBe(c.priorPolicySwaps);
    assert(v.all && v.initial && v.after);
    expect(v.all.n).toBe(c.proposals);
    expect(v.all.immediate.vsPrevious.delta).toBeCloseTo(
      v.all.immediate.brier - v.all.immediate.previousBrier,
      5,
    );
    expect(v.all.n).toBe(v.initial.n + v.after.n);
    expect(sum(Object.values(v.all.actions))).toBe(c.proposals);
    for (const k of targets) {
      const a = v.all.partner[k];
      expect(a.gains + a.losses).toBeLessThanOrEqual(a.possible);
      expect(a.gains).toBe(
        v.initial.partner[k].gains + v.after.partner[k].gains,
      );
      expect(a.losses).toBe(
        v.initial.partner[k].losses + v.after.partner[k].losses,
      );
      expect(a.gainBrier).toBeGreaterThanOrEqual(0);
      expect(a.vsEligible.delta).toBeCloseTo(a.gainBrier - a.eligibleBrier, 5);
      expect(a.vsEligible.se).toBeGreaterThanOrEqual(0);
    }
  }
  expect(sum(keys.map((k) => m.support[k].proposals))).toBe(
    saved.evidence.qualified?.n ?? 0,
  );
  expect(sum(keys.map((k) => saved.unscreened[k].proposals))).toBe(
    saved.counts.evidence.proposals,
  );
  expect(saved.supported).toEqual(
    keys.filter((k) => evidenceReason(m.support[k]) === "accept"),
  );
});
