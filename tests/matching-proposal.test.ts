import { test, expect } from "vitest";
import { success } from "../scripts/matching-research/benchmark-proposal";
import {
  runStream,
  setupStream,
  streamTeam,
} from "../scripts/matching-research/continuous-trial";
import { personalRule } from "../scripts/matching-research/counterfactual-policy";
import { loadInstrument } from "../scripts/matching-research/counterfactual-model";
import { offset } from "../scripts/matching-research/proposal-fit";
import {
  assess,
  buildRule,
  burdens,
  loadModel,
  predict,
  region,
  shift,
  validateModel,
  transported,
  type Scores,
} from "../scripts/matching-research/proposal-model";
import {
  designFor,
  disposition,
  outcomes,
  sample,
} from "../scripts/matching-research/proposal-pairs";
import {
  names,
  proposalPolicy,
  type Input,
} from "../scripts/matching-research/proposal-state";
import type { DeskTicket } from "../scripts/matching-research/shared-types";

const valid: Input = {
  x: names.map(() => 0),
  legacy: { rank: 1, block: null },
  futureAccess: 0.2,
  futureRepeat: 0.1,
  affordable: true,
  timely: true,
  due: false,
};
const limits = { access: 0.15, repeat: 0.06, meeting: 0.05, recovery: 0.03 };
const zero = Object.fromEntries(outcomes.map((k) => [k, 0])) as Scores;

test("the 48-hour reply boundary and expired confirmations stay separate from declines and no response", () => {
  const example = {
    status: "incomplete",
    sent: 3,
    events: [{ id: 1, at: 2879, answer: "decline" }],
  } as DeskTicket;
  expect(disposition(example)).toBe("decline");
  example.events[0].at = 2880;
  expect(disposition(example)).toBe("late");
  example.events[0] = { id: 1, at: null, answer: "silent" };
  expect(disposition(example)).toBe("silent");
  expect(disposition({ ...example, status: "stale" })).toBe("stale");
  expect(disposition({ ...example, status: "unreviewed" })).toBe("unreviewed");
  expect(disposition({ ...example, status: "workload", sent: undefined })).toBe(
    "workload",
  );
  expect(() => disposition({ ...example, sent: undefined })).toThrow(
    "INVALID_PROPOSAL_DISPOSITION",
  );
});

test("individual limits take precedence even for a high forecast of future benefit", () => {
  const p = { ...zero, pairGain: 0.9, recoveryGain: 0.99, laterGain: 0.8 };
  const blocked = {
    ...valid,
    legacy: { rank: -1, block: "member" as const, id: 32 },
  };
  expect(assess(blocked, p, limits, true)).toMatchObject({
    allow: false,
    reason: "individual",
    rank: -1,
  });
  for (const [key, reason] of [
    ["currentAccess", "access"],
    ["futureAccess", "access"],
    ["otherAccess", "access"],
    ["currentRepeat", "repeat"],
    ["futureRepeat", "repeat"],
    ["otherRepeat", "repeat"],
    ["pairLoss", "meeting"],
    ["recoveryLoss", "recovery"],
  ] as const)
    expect(assess(valid, { ...p, [key]: 0.2 }, limits, true)).toMatchObject({
      allow: false,
      reason,
    });
  expect(assess(valid, { ...p, pairLoss: 0.1 }, limits, false).allow).toBe(
    true,
  );
  expect(
    assess(valid, { ...zero, recoveryLoss: limits.recovery }, limits, true)
      .allow,
  ).toBe(true);
  expect(burdens({ ...zero, futureAccess: 0.9, otherAccess: 0.6 }).access).toBe(
    1,
  );
  expect(() => burdens({ ...zero, otherRepeat: NaN })).toThrow(
    "INVALID_PROPOSAL_FORECAST",
  );
  expect(() =>
    assess(valid, p, { ...limits, recovery: Infinity }, true),
  ).toThrow("INVALID_PROPOSAL_LIMIT");
});

test("a due claimant receives additional recovery weight within the inherited priority band", () => {
  const high = { ...valid, legacy: { rank: 4.2, block: null } };
  const p = { ...zero, recoveryGain: 0.3 };
  const score = (x: Input, q: Scores) => assess(x, q, limits, true).rank;
  expect(score({ ...valid, due: true }, p)).toBeGreaterThan(score(valid, p));
  expect(score(high, zero)).toBeGreaterThan(
    score(
      { ...valid, due: true },
      { ...zero, pairGain: 1, laterGain: 1, recoveryGain: 1 },
    ),
  );
  expect(score(valid, { ...zero, pairGain: 0.1 })).toBeGreaterThan(
    score(valid, { ...zero, pairLoss: 0.01 }),
  );
});

test("calibration can move in either direction, shrinks sparse corrections and preserves impossible events", () => {
  const high = offset([0.2, 0.2], 2),
    low = offset([0.8, 0.8], 0);
  expect(high).toBeGreaterThan(0);
  expect(high).toBeCloseTo(-low);
  expect(offset([0.5, 0.5], 1)).toBeCloseTo(0);
  expect(offset(Array(100).fill(0.2), 100)).toBeGreaterThan(high);
  expect(shift(0, high)).toBe(0);
  expect(shift(1, low)).toBe(1);
  expect(shift(0.2, high)).toBeGreaterThan(0.2);
  expect(() => offset([], 0)).toThrow("INVALID_CALIBRATION");
  expect(() => offset([0.2], 2)).toThrow("INVALID_CALIBRATION");
  expect(() => shift(0.5, 2)).toThrow("INVALID_OFFSET");
});

test("before any replies a request that cannot fit has zero approval probability but may affect the queue", () => {
  const m = loadModel(),
    x = [...valid.x];
  const p = predict(x, m.models);
  expect(p.approved).toBe(0);
  expect(p.otherAccess).toBeGreaterThan(0);
  x[names.indexOf("affordable")] = 1;
  expect(predict(x, m.models).approved).toBeGreaterThan(0);
  x[names.indexOf("annual")] = 1;
  x[names.indexOf("pressure")] = 1;
  expect(region(x)).toBe("annualPressure");
  expect(() => predict([...x, 0], m.models)).toThrow(
    "INVALID_PROPOSAL_FEATURES",
  );
  expect(() => buildRule(m, "recalibrated")).toThrow(
    "INVALID_PROPOSAL_VARIANT",
  );
  m.models.pairGain.weights.pop();
  expect(() => validateModel(m)).toThrow();
});

test("without the new limits the same eligibility, contacts, scheduling and realized histories are preserved", () => {
  const start = 270072,
    d = designFor(start),
    setup = setupStream(),
    team = streamTeam(start, d, setup),
    model = loadInstrument();
  const reference = runStream(team, d, setup, {
    desk: "together",
    model: "none",
    adaptive: true,
    paceBudget: d.paced,
    ...personalRule(team, d, model, "deadlineReserve").controls,
  });
  const seen = new Set<number>();
  const candidate = runStream(
    team,
    d,
    setup,
    proposalPolicy(team, d, model, d.paced, undefined, (c, input) => {
      expect(input.x).toHaveLength(names.length);
      expect(input.x[names.indexOf("minutes")]).toBe(
        reference.weeks[c.snapshot.week].available / 40,
      );
      expect(Object.keys(c).sort()).toEqual([
        "available",
        "checkpoint",
        "pool",
        "present",
        "proposal",
        "snapshot",
      ]);
      seen.add(c.snapshot.week);
    }),
  );
  expect(seen.size).toBeGreaterThan(1);
  expect(candidate.weeks).toEqual(reference.weeks);
  expect(candidate.rows.map((x) => x.trial.run.history)).toEqual(
    reference.rows.map((x) => x.trial.run.history),
  );
  expect(() =>
    runStream(
      team,
      d,
      setup,
      proposalPolicy(team, d, model, d.paced, () => ({ allow: true, rank: 1 })),
    ),
  ).toThrow("INVALID_PROPOSAL_RULE");
}, 60000);

test("full-team intervention labels include alternate partners, unapproved requests and actual spillovers", () => {
  const rows = sample("train", 270072, 4);
  expect(rows).toHaveLength(59);
  expect(rows.filter((r) => r.chosen)).toHaveLength(41);
  expect(rows.filter((r) => r.chosen && r.allow)).toHaveLength(36);
  const pick = (week: number, id: number) =>
    rows.find((r) => r.week === week && r.claim === id && r.chosen);
  expect(pick(11, 38)).toMatchObject({
    pool: 0,
    partner: 42,
    status: "workload",
    y: { approved: false, otherAccess: true },
  });
  expect(pick(16, 43)).toMatchObject({
    pool: 0,
    partner: 53,
    status: "silent",
    y: { approved: false, otherAccess: true },
  });
  const alternatives = rows.filter(
    (r) => r.week === 8 && r.claim === 28 && r.pool === 0,
  );
  expect(alternatives.map((x) => x.partner).sort((a, b) => a - b)).toEqual([
    8, 27, 30, 34,
  ]);
  expect(alternatives.find((r) => r.partner === 27)).toMatchObject({
    chosen: false,
    allow: true,
    status: "silent",
  });
  expect(alternatives.filter((r) => r.chosen)).toHaveLength(1);
  expect(rows.filter((r) => !r.allow).length).toBeGreaterThan(0);
  expect(() => sample("train", 270073, 4)).toThrow("INVALID_STAGE");
  expect(() => sample("audit", 270072, 4)).toThrow("INVALID_STAGE");
}, 120000);

test("benchmark success requires fewer repeats and no erosion of access, total pairs or exact overdue claims", () => {
  const baseline = {
    repeated: 10,
    laterMet: 5,
    laterOffered: 9,
    pairs: 11,
    recovered: 3,
  };
  const good = { ...baseline, repeated: 9 };
  expect(success(good, baseline)).toBe(true);
  expect(success(baseline, baseline)).toBe(false);
  for (const k of ["pairs", "laterMet", "laterOffered", "recovered"] as const)
    expect(success({ ...good, [k]: good[k] - 1 }, baseline)).toBe(false);
});

test("single-outcome percentiles move with the correction while the two composite ceilings remain fixed", () => {
  const correction = { ...zero, pairLoss: -0.4, recoveryLoss: 1.12 };
  const moved = transported(limits, correction);
  expect(moved.access).toBe(limits.access);
  expect(moved.repeat).toBe(limits.repeat);
  for (const q of [0, 0.029, 0.03, 0.04, 0.05, 0.051, 1]) {
    expect(shift(q, correction.pairLoss) > moved.meeting).toBe(
      q > limits.meeting,
    );
    expect(shift(q, correction.recoveryLoss) > moved.recovery).toBe(
      q > limits.recovery,
    );
  }
});
