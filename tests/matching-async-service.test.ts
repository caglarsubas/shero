import { expect, test } from "vitest";
import {
  asyncService,
  caps,
  costs,
  finishReview,
  type AsyncRule,
  type Cutoff,
} from "../scripts/matching-research/async-renewal";
import type { Proposal, Reply } from "../scripts/matching-research/renewal";
import type { RosterWeek } from "../scripts/matching-research/review-roster";

const roster = (base = 3): RosterWeek[] =>
  Array.from({ length: 11 }, () => ({
    base,
    movable: false,
    standby: false,
    available: false,
  }));
const proposal = (
  week: number,
  kind: Proposal["kind"] = "renew",
): Proposal => ({
  week,
  kind,
  opened: 0,
  id: 2,
  partner: 8,
  windows: 4,
  ...(kind === "coordinate" && { mover: 8 }),
});
const confirm = (id = 2, role: Reply["role"] = "renew"): Reply => ({
  id,
  role,
  answer: "confirm",
  window: 4,
});
const one = () => [confirm()];
const both = () => [confirm(2, "keep"), confirm(8, "move")];
const zero = () => ({ offer: 0, meeting: 0, access: 0 });
const risk = () => ({ offer: 0.04, meeting: 0.02, access: 0.05 });
const prompt = { delay: () => 1, lapse: () => Infinity };
const forbidden = (): never => {
  throw new Error("UNEXPECTED_LOOKAHEAD");
};
const sendOne = costs.case + costs.perPrompt;
const sendBoth = sendOne + costs.perPrompt;

test("verification fits within one staffed shift and must finish strictly before cutoff", () => {
  const lastMinute = (end: number) => end - costs.verify;
  expect(finishReview(lastMinute(480), 1440)).toBe(480);
  expect(finishReview(lastMinute(480) + 1, 1440)).toBeUndefined();
  expect(finishReview(lastMinute(480) + 1, 2880)).toBe(1440 + costs.verify);
  expect(finishReview(lastMinute(1920), 2880)).toBe(1920);
  expect(finishReview(lastMinute(1920) + 1, 2880)).toBe(2820 + costs.verify);
  expect(finishReview(lastMinute(2880) - 1, 2880)).toBe(2879);
  expect(finishReview(lastMinute(2880), 2880)).toBeUndefined();
});

test.each([1440, 2880] as const)(
  "a reply exactly at cutoff %i is hidden, while one minute earlier it is visible but too late for review",
  (cutoff) => {
    for (const at of [cutoff - 1, cutoff]) {
      const service = asyncService(
        "reserved",
        roster(),
        { delay: () => at - sendOne, lapse: forbidden },
        risk,
        "normal",
        cutoff,
      );
      const visible = service.deliver(proposal(0), one);
      expect(visible).toStrictEqual(
        at === cutoff
          ? { replies: [{ id: 2, role: "renew", answer: "silent" }] }
          : { replies: one(), withheld: "closed" },
      );
      expect(service.tickets[0]).toMatchObject({
        result: at === cutoff ? "incomplete" : "closed",
        minutes: sendOne,
        events: [{ id: 2, answer: "confirm", at }],
      });
      expect(service.report().spent).toEqual(zero());
    }
  },
);

test("silence, late confirmation and late decline look identical until the opt-out reaches a later opening", () => {
  const next = 7 * 24 * 60;
  for (const answer of ["silent", "confirm", "decline"] as const) {
    const timing = {
      delay: answer === "silent" ? forbidden : () => next + 1 - sendOne,
      lapse: forbidden,
    };
    const service = asyncService("reserved", roster(), timing, risk);
    const visible = service.deliver(proposal(0), () =>
      answer === "confirm" ? one() : [{ id: 2, role: "renew", answer }],
    );
    expect(visible).toStrictEqual({
      replies: [{ id: 2, role: "renew", answer: "silent" }],
    });
    expect(service.stopped(0, 2)).toBe(false);
    expect(service.stopped(1, 2)).toBe(false);
    expect(service.stopped(2, 2)).toBe(answer === "decline");
    expect(service.stopped(2, 8)).toBe(false);
    expect(service.report().minutes[0]).toBe(sendOne);
    expect(service.report().spent).toEqual(zero());
    expect(service.tickets[0].events[0].at).toBe(
      answer === "silent" ? null : next + 1,
    );
  }
});

test("a prompt decline blocks coordination and stops only the person who declined", () => {
  const service = asyncService(
    "reserved",
    roster(),
    { ...prompt, lapse: forbidden },
    risk,
  );
  const replies: Reply[] = [
    confirm(2, "keep"),
    { id: 8, role: "move", answer: "decline" },
  ];
  expect(
    service.deliver(proposal(0, "coordinate"), () => replies),
  ).toStrictEqual({ replies });
  expect(service.stopped(1, 8)).toBe(true);
  expect(service.stopped(1, 2)).toBe(false);
  expect(service.tickets[0]).toMatchObject({
    minutes: sendBoth,
    result: "incomplete",
  });
  expect(service.report().spent).toEqual(zero());
});

test("coordination waits for the slower reply and rechecks both permissions even after verification", () => {
  for (const expired of [2, 8, undefined]) {
    const timing = {
      delay: (week: number, id: number) => {
        expect(week).toBe(3);
        return id === 2 ? 480 - sendBoth : 1;
      },
      lapse: (_: number, id: number) => (id === expired ? 2880 : Infinity),
    };
    const service = asyncService("balancedCap", roster(), timing, risk);
    const visible = service.deliver(proposal(3, "coordinate"), both);
    expect(visible?.replies).toEqual(both());
    expect(visible?.withheld).toBe(expired ? "stale" : undefined);
    expect(service.tickets[0]).toMatchObject({
      reviewed: 1440 + costs.verify,
      minutes: sendBoth + costs.verify,
      result: expired ? "stale" : "approved",
    });
    expect(service.report().spent).toEqual(expired ? zero() : risk());
  }
});

test("renewal also needs the unprompted partner's window through the chosen cutoff", () => {
  for (const cutoff of [1440, 2880] as const) {
    const timing = {
      delay: (_: number, id: number) => (id === 2 ? 1 : forbidden()),
      lapse: (_: number, id: number) => (id === 8 ? 1441 : Infinity),
    };
    const service = asyncService(
      "reserved",
      roster(),
      timing,
      risk,
      "normal",
      cutoff,
    );
    const visible = service.deliver(proposal(0), one);
    expect(visible?.withheld).toBe(cutoff === 1440 ? undefined : "stale");
    expect(service.report().minutes[0]).toBe(sendOne + costs.verify);
  }
});

test("reserving, best effort and unlimited review incur distinct costs on a short shift", () => {
  const plan = proposal(0, "coordinate");
  const noCheck = { ...prompt, lapse: forbidden };
  const reserved = asyncService("reserved", roster(2), noCheck, risk);
  expect(reserved.deliver(plan, forbidden)).toBeUndefined();
  expect(reserved.tickets[0]).toMatchObject({ result: "workload", minutes: 0 });
  const sendOnly = asyncService("bestEffort", roster(2), noCheck, risk);
  expect(sendOnly.deliver(plan, both)).toEqual({
    replies: both(),
    withheld: "unreviewed",
  });
  expect(sendOnly.report().minutes[0]).toBe(sendBoth);
  expect(sendOnly.report().spent).toEqual(zero());
  const unlimited = asyncService("delayOnly", roster(2), prompt, risk, "busy");
  expect(unlimited.deliver(plan, both)).toEqual({ replies: both() });
  expect(unlimited.report().minutes[0]).toBe(sendBoth + costs.verify);
  expect(unlimited.report().spent).toEqual(risk());
});

test("rolling limits use minutes actually spent and release the oldest week only after four openings", () => {
  const service = asyncService("reserved", roster(), prompt, zero);
  service.deliver(proposal(0), one);
  service.deliver(proposal(1, "coordinate"), both);
  for (const t of [2, 3])
    expect(service.deliver(proposal(t), forbidden)).toBeUndefined();
  service.deliver(proposal(4), one);
  service.deliver(proposal(5, "coordinate"), both);
  expect(service.report().minutes.slice(0, 6)).toEqual([7, 9, 0, 0, 7, 9]);
  const busy = asyncService("reserved", roster(), prompt, zero, "busy");
  busy.deliver(proposal(0), () => [{ id: 2, role: "renew", answer: "silent" }]);
  expect(busy.deliver(proposal(1), one)).toEqual({ replies: one() });
  expect(busy.report().minutes.slice(0, 2)).toEqual([
    sendOne,
    sendOne + costs.verify,
  ]);
});

test.each(["offer", "meeting", "access"] as const)(
  "cumulative %s risk allows exact equality but stops real excess before a prompt",
  (head) => {
    const cap = caps.balanced[head];
    const score = (week: number) => ({
      ...zero(),
      [head]:
        week > 1 ? 0.00001 : head === "access" ? (week ? 0.05 : 0.1) : cap / 2,
    });
    const service = asyncService("balancedCap", roster(), prompt, score);
    expect(service.deliver(proposal(0), one)).toEqual({ replies: one() });
    expect(service.deliver(proposal(1), one)).toEqual({ replies: one() });
    const copy = service.report();
    expect(copy.spent[head]).toBe(cap);
    copy.spent[head] = 0;
    copy.minutes[0] = 0;
    expect(service.deliver(proposal(4), forbidden)).toBeUndefined();
    expect(service.tickets[2]).toMatchObject({
      result: "risk",
      minutes: 0,
      events: [],
    });
    expect(service.report().spent[head]).toBe(cap);
    expect(service.report().minutes[0]).toBe(sendOne + costs.verify);
  },
);

test("a zero score at week zero cannot bypass the final-round-only safeguard", () => {
  const service = asyncService("terminalOnly", roster(), prompt, zero);
  for (const t of [0, 9])
    expect(service.deliver(proposal(t), forbidden)).toBeUndefined();
  expect(service.deliver(proposal(10), one)).toEqual({ replies: one() });
  expect(service.tickets.map((t) => t.result)).toEqual([
    "risk",
    "risk",
    "approved",
  ]);
  const unsafe = asyncService("terminalOnly", roster(), prompt, risk);
  expect(unsafe.deliver(proposal(10), forbidden)).toBeUndefined();
});

test("invalid configurations, scores and repeated or out-of-range weeks stop before sending", () => {
  expect(() =>
    asyncService("bad" as AsyncRule, roster(), prompt, zero),
  ).toThrow("INVALID_ASYNC_DESIGN");
  expect(() =>
    asyncService("reserved", roster().slice(1), prompt, zero),
  ).toThrow("INVALID_ASYNC_DESIGN");
  expect(() =>
    asyncService("reserved", roster(), prompt, zero, "normal", 60 as Cutoff),
  ).toThrow("INVALID_ASYNC_DESIGN");
  const short = asyncService("reserved", roster(1), prompt, zero);
  expect(() => short.deliver(proposal(0), forbidden)).toThrow(
    "INVALID_STAFFING",
  );
  for (const offer of [NaN, Infinity, -1, 1.1]) {
    const bad = asyncService("reserved", roster(), prompt, () => ({
      ...zero(),
      offer,
    }));
    expect(() => bad.deliver(proposal(0), forbidden)).toThrow(
      "INVALID_LOSS_SCORE",
    );
    expect(bad.tickets).toHaveLength(0);
  }
  const service = asyncService("reserved", roster(), prompt, zero);
  service.deliver(proposal(2), one);
  for (const t of [-1, 1, 2, 3.5, 11, NaN])
    expect(() => service.deliver(proposal(t), forbidden)).toThrow(
      "INVALID_WEEK",
    );
  expect(service.tickets).toHaveLength(1);
});

test("a missing, extra, misaddressed or wrong-role reply cannot trigger verification or a risk charge", () => {
  const timing = { delay: forbidden, lapse: forbidden };
  for (const raw of [
    [],
    one(),
    [...both(), confirm()],
    [confirm(2, "keep"), confirm(2, "move")],
    [confirm(2, "move"), confirm(8, "keep")],
  ]) {
    const service = asyncService("balancedCap", roster(), timing, risk);
    expect(() => service.deliver(proposal(0, "coordinate"), () => raw)).toThrow(
      "INVALID_DELIVERY",
    );
    expect(service.report().spent).toEqual(zero());
  }
});

test("nonpositive, fractional and excessively late reply times are rejected", () => {
  for (const delay of [0, -1, 1.1, 14 * 24 * 60, NaN, Infinity]) {
    const service = asyncService(
      "reserved",
      roster(),
      { delay: () => delay, lapse: forbidden },
      risk,
    );
    expect(() => service.deliver(proposal(0), one)).toThrow("INVALID_DELAY");
    expect(service.report().spent).toEqual(zero());
  }
});

test("a positive score cannot round down into the structural zero rule", () => {
  const service = asyncService("terminalOnly", roster(), prompt, () => ({
    ...zero(),
    offer: 1e-14,
  }));
  expect(service.deliver(proposal(10), forbidden)).toBeUndefined();
  expect(service.tickets[0].result).toBe("risk");
});
test("an unsolicited or mismatched window never enters verification", () => {
  for (const window of [undefined, 0, 1, 5, 68]) {
    const service = asyncService(
      "reserved",
      roster(),
      { delay: forbidden, lapse: forbidden },
      zero,
    );
    expect(() =>
      service.deliver(proposal(1), () => [{ ...confirm(), window }]),
    ).toThrow("INVALID_DELIVERY");
    expect(service.report().spent).toEqual(zero());
  }
});
