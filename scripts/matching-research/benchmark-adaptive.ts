import assert from "node:assert/strict";
import { adaptiveStaffing, type Timing, type Transfer } from "./adaptive";
import { adaptiveWorld, cohorts } from "./adaptive-fixtures";
import { waitReference } from "./allocator";
import {
  measureMulti,
  multiPolicies,
  multiStrategy,
  type MultiArm,
} from "./benchmark-multi";
import { paired } from "./benchmark-preferences";
import { fitCalibrator, riskBin, type Calibrator } from "./calibration";
import { replay, type Snapshot, type Staffing } from "./dynamic";
import {
  current,
  observe,
  sample,
  trainModels,
  validateModels,
} from "./multi-evaluation";
import { loadCache, type LanguageScorer } from "./multi-language";
import {
  offerInputs,
  predictOffer,
  readinessInput,
  type Model,
} from "./multi-outcome";
import { selectOutcomes } from "./outcome-selection";
import { n, round, seed, sum } from "./simulate";

type Pool = ReturnType<typeof adaptiveWorld>;
type Arm = MultiArm & { transfer?: Timing };
type History = ReturnType<typeof replay>;
type Sample = ReturnType<typeof sample>;

function validation(
  split: "selectionNormal" | "selectionStress",
  score: LanguageScorer,
) {
  const data = sample();
  for (let i = 0; i < cohorts[split].pools; i++) {
    const pool = adaptiveWorld(split, i);
    const decisions: Snapshot[] = [];
    const history = replay(
      pool.w.tape,
      3,
      (s) => {
        decisions.push(s);
        return s.reference;
      },
      pool.resolve,
    );
    observe(data, pool, decisions, history, score);
  }
  return data.rows;
}

export function prepare() {
  const score = loadCache("adaptive-pilot");
  const fits = trainModels();
  const { model, decisions } = selectOutcomes(fits.models, {
    normal: validation("selectionNormal", score),
    stress: validation("selectionStress", score),
  });
  const guard = fitCalibrator(),
    pilot = fitCalibrator(1000, 400);
  const statistical = fits.models.find((m) => m.name === "statistical");
  const stack = fits.models.find((m) => m.name === "stack");
  assert(statistical && stack);
  const safeguarded = { model, protectArrivals: true, protectForecast: true };
  const arms: Arm[] = [
    ...multiPolicies(guard, fits.models, true),
    { policy: "selectedOnly", model },
    { policy: "selectedGuard", ...safeguarded },
    { policy: "selectedEarly", ...safeguarded, timing: "front" },
    { policy: "selectedFloating", ...safeguarded, timing: "floating" },
    { policy: "firstOpening", ...safeguarded, transfer: "firstOpening" },
    { policy: "adaptiveAccess", ...safeguarded, transfer: "access" },
    { policy: "adaptive", ...safeguarded, transfer: "reserve" },
    {
      policy: "adaptiveStack",
      ...safeguarded,
      model: stack,
      transfer: "reserve",
    },
    {
      policy: "adaptiveStatistical",
      ...safeguarded,
      model: statistical,
      transfer: "reserve",
    },
  ];
  return {
    score,
    guard,
    pilot,
    decisions,
    arms: arms.map((arm) => ({ ...arm, score })),
    fits: { ...fits, models: [...fits.models, model] },
  };
}
type Study = ReturnType<typeof prepare>;

// Every earlier timing arm has the same original eight-week planning
// window. No arm can spend the three follow-up weeks' slots in advance.
function extend(staffing: Staffing, weeks: number): Staffing {
  if (weeks === 8 || typeof staffing === "number" || "adjust" in staffing)
    return staffing;
  const { base, addSlot } = staffing;
  return {
    base:
      typeof base === "number" ? base : [...base, ...Array(weeks - 8).fill(3)],
    addSlot: (s) => s.week < 8 && addSlot(s),
  };
}

export function strategy(
  pool: Pool,
  arm: Arm,
  study: Study,
  base: number | readonly number[] = 3,
) {
  const { w } = pool;
  const { ledger, select, staffing } = multiStrategy(
    pool,
    arm,
    study.guard,
    study.pilot,
    3,
  );
  const { model, transfer } = arm;
  if (!transfer || !model)
    return {
      ledger,
      select,
      staffing: extend(staffing, w.tape.weeks.length),
      log: [] as Transfer[],
    };
  const timing = adaptiveStaffing(
    transfer,
    (s) => {
      const e = current(pool, s);
      return {
        choose: select,
        prior: ledger.prior(s),
        people: s.ids.map((id, i) => ({
          later: w.tape.arrival[id] > 0,
          oneWindow: e.signals[i].constrained,
          readiness: model.heads.readiness.calibrated(
            readinessInput(e.signals[i], e.notes[i], study.score),
          ),
        })),
      };
    },
    base,
  );
  return { ledger, select, ...timing };
}

// Audit against ordinary staffing on each decision's own queue, even
// when the actual staffed shortlist changed. A member counts once per week.
export function auditOrdinary(
  pool: Pool,
  decisions: Snapshot[],
  history: History,
  guard: Calibrator,
  model: Model | undefined,
  score: LanguageScorer,
  baseline?: readonly number[],
) {
  const { w } = pool;
  const a = {
    oneWindow: 0,
    later: 0,
    both: 0,
    omittedOneWindow: 0,
    omittedLater: 0,
    omittedBoth: 0,
    changed: 0,
    higherHistoricalRisk: 0,
    higherCancellation: 0,
    lowerMeeting: 0,
  };
  for (const s of decisions) {
    const capacity = baseline?.[s.week] ?? 3;
    const ordinary =
      s.capacity === capacity
        ? s.reference
        : waitReference(s.ids.length, s.edges, capacity).batch;
    const selected = history.rounds[s.week].selected;
    const e = current(pool, s);
    for (const { a: i, b: j } of ordinary)
      for (const k of [i, j]) {
        const id = s.ids[k],
          later = w.tape.arrival[id] > 0,
          one = e.signals[k].constrained;
        if (!later && !one) continue;
        a.oneWindow += Number(one);
        a.later += Number(later);
        a.both += Number(later && one);
        const offer = selected.find((p) => p.a === id || p.b === id);
        if (!offer) {
          a.omittedOneWindow += Number(one);
          a.omittedLater += Number(later);
          a.omittedBoth += Number(later && one);
          continue;
        }
        const partner = s.ids.indexOf(offer.a === id ? offer.b : offer.a);
        if (partner === i || partner === j) continue;
        a.changed++;
        const risk = (x: number, y: number) =>
          guard.bins[riskBin(e.signals[x], e.signals[y])].probability;
        if (risk(k, partner) > risk(i, j)) a.higherHistoricalRisk++;
        if (!model) continue;
        const forecast = (x: number, y: number) => {
          const row = offerInputs(e, x, y, score);
          assert(row);
          return predictOffer(model, "calibrated", row);
        };
        const before = forecast(i, j),
          after = forecast(k, partner);
        if (after.cancellation > before.cancellation) a.higherCancellation++;
        if (after.bounded < before.bounded) a.lowerMeeting++;
      }
  }
  return a;
}

const groups = [
  "all",
  "initial",
  "later",
  "oneWindow",
  "laterOneWindow",
  "finalIntake",
] as const;
type Group = (typeof groups)[number];
function analyze(pool: Pool, arm: Arm, study: Study, data: Sample) {
  const { w } = pool;
  const { ledger, select, staffing, log } = strategy(pool, arm, study);
  const decisions: Snapshot[] = [];
  const history = replay(
    w.tape,
    staffing,
    (s) => {
      decisions.push(s);
      const pairs = select(s);
      ledger.record(s, pairs);
      return pairs;
    },
    pool.resolve,
  );
  if (arm.policy === "preserveWait")
    observe(data, pool, decisions, history, study.score);
  const row = measureMulti(pool, arm, study.guard, 3, decisions, history);
  const check = arm.protectArrivals ? arm.model : undefined;
  const ordinary = auditOrdinary(
    pool,
    decisions,
    history,
    study.guard,
    check,
    study.score,
  );
  if (check && !arm.timing)
    assert.equal(
      ordinary.omittedOneWindow +
        ordinary.omittedLater +
        ordinary.higherHistoricalRisk +
        ordinary.higherCancellation +
        ordinary.lowerMeeting,
      0,
    );
  const schedule = decisions.map((s) => s.capacity);
  const used = decisions.filter(
    (s) => s.capacity > 3 && history.rounds[s.week].selected.length > 3,
  ).length;
  const count = (event: Transfer) => log.filter((x) => x === event).length;
  if (arm.transfer) {
    assert.equal(count("save"), count("release") + count("deadline"));
    assert.equal(row.lateOmitted, 0);
    assert.equal(sum(schedule.slice(0, 8)), 24);
    assert(schedule.slice(8).every((x) => x === 3));
  }
  const timing = {
    saved: count("save"),
    released: count("release"),
    deadline: count("deadline"),
    reserved: count("reserved"),
    held: count("hold"),
    used,
  };
  const outcome = w.tape.arrival.map((start, id) => {
    const within = (t: number) => t >= start && t < start + 4;
    return {
      offered: within(history.first[id]),
      met: within(history.completed[id]),
    };
  });
  return { row, ordinary, timing, schedule, outcome };
}
type Run = ReturnType<typeof analyze>;

export function totals<T extends Record<string, number>>(items: T[]) {
  return Object.fromEntries(
    Object.keys(items[0]).map((k) => [k, sum(items.map((item) => item[k]))]),
  ) as T;
}

function membership(pool: Pool) {
  return pool.w.tape.arrival.map((start, i) => {
    const one = pool.w.context[i].constrained;
    return {
      all: true,
      initial: start === 0,
      later: start > 0,
      oneWindow: one,
      laterOneWindow: start > 0 && one,
      finalIntake: start >= 5,
    };
  });
}

function compareGroup(
  rows: Run[],
  base: Run[],
  members: ReturnType<typeof membership>[],
  group: Group,
) {
  let entrants = 0,
    offered = 0,
    met = 0,
    gained = 0,
    lost = 0;
  const diff = rows.map(({ outcome }, i) => {
    let delta = 0;
    for (const [j, result] of outcome.entries()) {
      if (!members[i][j][group]) continue;
      entrants++;
      offered += Number(result.offered);
      met += Number(result.met);
      const d = Number(result.met) - Number(base[i].outcome[j].met);
      delta += d;
      if (d > 0) gained++;
      if (d < 0) lost++;
    }
    return delta;
  });
  return {
    entrants,
    offered,
    met,
    gained,
    lost,
    minusStackFloor: entrants ? paired(diff) : null,
  };
}

// The first-opening rule emerged from the 95-way comparison. On fresh
// pools repeat it with only the forecasting model changed, alongside
// fixed staffing and the two other transfer rules. Do not refit any head.
function confirmationArms(study: Study) {
  const keep = [
    "preserveWait",
    "stackFloor",
    "selectedGuard",
    "firstOpening",
    "adaptiveAccess",
    "adaptive",
  ];
  const arms = study.arms.filter((a) => keep.includes(a.policy));
  const opening = arms.find((a) => a.policy === "firstOpening");
  assert(opening);
  for (const model of study.fits.models) {
    if (model.name === "stack" || model.name === "statistical")
      arms.push({
        ...opening,
        policy: model.name === "stack" ? "openingStack" : "openingStatistical",
        model,
      });
  }
  return arms;
}

function evaluate(
  study: Study,
  split: "rolling" | "stress" | "original" | "confirmation",
  runs: number,
) {
  const data = sample();
  const confirm = split === "confirmation";
  const arms = confirm ? confirmationArms(study) : study.arms;
  const histories = arms.map((arm) => ({ arm, rows: [] as Run[] }));
  const members: ReturnType<typeof membership>[] = [];
  for (let i = 0; i < runs; i++) {
    const pool = adaptiveWorld(split, i);
    members.push(membership(pool));
    for (const h of histories) h.rows.push(analyze(pool, h.arm, study, data));
  }
  function find(name: string) {
    const match = histories.find((h) => h.arm.policy === name);
    assert(match);
    return match.rows;
  }
  const base = find("stackFloor");
  const results = histories.map(({ arm, rows }) => {
    const {
      oneWindowChanged,
      higherCancellation: oneHigher,
      lowerMeeting: oneLower,
      ...counts
    } = totals(rows.map((r) => r.row));
    const ordinary = totals(rows.map((r) => r.ordinary));
    const { higherCancellation, lowerMeeting, ...access } = ordinary;
    const byGroup = Object.fromEntries(
      groups.map((g) => [g, compareGroup(rows, base, members, g)]),
    ) as Record<Group, ReturnType<typeof compareGroup>>;
    assert.equal(byGroup.all.met, counts.met28);
    assert.equal(byGroup.oneWindow.met, counts.oneWindow28);
    return {
      policy: arm.policy,
      counts,
      ...(arm.model
        ? {
            staffedOneWindowForecast: {
              oneWindowChanged,
              higherCancellation: oneHigher,
              lowerMeeting: oneLower,
            },
          }
        : {}),
      fitPerMeeting: counts.met ? round(counts.points / counts.met) : null,
      access: {
        ...access,
        ...(arm.protectArrivals ? { higherCancellation, lowerMeeting } : {}),
      },
      timing: totals(rows.map((r) => r.timing)),
      weeklySlots: rows[0].schedule.map((_, i) =>
        sum(rows.map((r) => r.schedule[i])),
      ),
      byGroup,
    };
  });
  const comparisons = confirm
    ? [
        ["firstOpening", "stackFloor"],
        ["firstOpening", "selectedGuard"],
        ["firstOpening", "adaptive"],
        ["firstOpening", "adaptiveAccess"],
        ["firstOpening", "openingStack"],
        ["firstOpening", "openingStatistical"],
      ]
    : [
        ["firstOpening", "selectedGuard"],
        ["selectedOnly", "stackMulti"],
        ["selectedGuard", "selectedOnly"],
        ["adaptive", "selectedGuard"],
        ["adaptive", "adaptiveAccess"],
        ["adaptive", "firstOpening"],
        ["adaptive", "adaptiveStack"],
        ["adaptive", "adaptiveStatistical"],
        ["adaptive", "stackEarly"],
        ["adaptive", "stackFloating"],
        ["adaptive", "proactive"],
      ];
  const contrasts = comparisons.map(([policy, reference]) => {
    const a = find(policy),
      b = find(reference);
    const delta = (key: keyof Run["row"]) =>
      paired(a.map((r, i) => r.row[key] - b[i].row[key]));
    const groupDelta = (group: Group) =>
      paired(
        a.map((r, i) =>
          sum(
            r.outcome.map((o, j) =>
              members[i][j][group]
                ? Number(o.met) - Number(b[i].outcome[j].met)
                : 0,
            ),
          ),
        ),
      );
    return {
      policy,
      reference,
      later28: groupDelta("later"),
      laterOneWindow28: groupDelta("laterOneWindow"),
      finalIntake28: cohorts[split].rolling ? groupDelta("finalIntake") : null,
      meetings: delta("met"),
      met28: delta("met28"),
      oneWindow28: delta("oneWindow28"),
      offered28: delta("offered28"),
    };
  });
  const weeks = histories[0].rows[0].schedule.length;
  return {
    runs,
    weeks,
    allocations: runs * weeks * results.length,
    predictions: validateModels(study.fits, data),
    results,
    contrasts,
  };
}

export function adaptiveBenchmark(runs = 200) {
  if (!Number.isSafeInteger(runs) || runs < 2 || runs > 200)
    throw new Error("INVALID_RUNS");
  const study = prepare();
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    cohorts,
    selection: study.decisions,
    rolling: evaluate(study, "rolling", 2 * runs),
    stress: evaluate(study, "stress", runs),
    original: evaluate(study, "original", runs),
    confirmation: evaluate(study, "confirmation", runs),
  };
}
if (import.meta.main) console.log(JSON.stringify(adaptiveBenchmark(), null, 2));
