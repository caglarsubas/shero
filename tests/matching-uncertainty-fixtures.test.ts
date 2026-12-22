import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { replay } from "../scripts/matching-research/dynamic";
import { schedule } from "../scripts/matching-research/dynamic-fixtures";
import { draws } from "../scripts/matching-research/simulate";
import {
  signals,
  uncertainSchedule,
  type Regime,
} from "../scripts/matching-research/uncertainty-fixtures";

const regimes: Regime[] = ["independent", "correlated", "stress"];

test("every regime preserves arrivals, queue ages and balanced scheduling signals", () => {
  for (const index of [0, 1, 10, 199]) {
    const people = signals(index);
    expect(people).toHaveLength(40);
    expect(people.filter((p) => p.constrained)).toHaveLength(20);
    for (let group = 0; group < 8; group++)
      expect(people.filter((p) => p.group === group)).toHaveLength(5);
    expect(signals(index)).toEqual(people);
    expect(signals(index + 1)).not.toEqual(people);
    const baseline = schedule(index, "arrivals");
    for (const regime of regimes) {
      const tape = uncertainSchedule(index, regime);
      expect(tape.arrival).toEqual(baseline.arrival);
      expect(tape.initialWaitHours).toEqual(baseline.initialWaitHours);
      expect(tape.weeks).toHaveLength(8);
      expect(uncertainSchedule(index, regime)).toEqual(tape);
    }
  }
});

test("the same exit shock removes two established members but spares the new arrival", () => {
  const cohort = signals(2).flatMap((p, id) => (p.group === 0 ? [id] : []));
  expect(cohort).toEqual([14, 20, 26, 33, 37]);
  const exit = draws("shero-uncertainty-v1/exit/group", 2);
  const rolls = Array.from({ length: 24 }, () => exit(100));
  expect([rolls[8], rolls[16]]).toEqual([1, 2]);
  const correlated = uncertainSchedule(2, "correlated");
  const independent = uncertainSchedule(2, "independent");
  expect(correlated.weeks[1].withdrawals).toEqual([14, 20]);
  expect(correlated.arrival[26]).toBe(1);
  expect(correlated.weeks[1].reconfirmed).toContain(26);
  expect(correlated.weeks[2].withdrawals).toContain(26);
  expect(independent.weeks[1].withdrawals).toEqual([]);
  expect(independent.weeks[2].withdrawals).not.toContain(26);
});

test("each weekly event matches its pre-drawn ID or group roll, including gaps and resumed readiness", () => {
  let resumed = 0;
  for (let index = 0; index < 16; index++) {
    const people = signals(index);
    const base = schedule(index, "arrivals");
    // Index the complete draw sequences directly. No member's withdrawal or
    // missed renewal may shift another member's draws, even in later weeks.
    const rolls = (name: string) => {
      const draw = draws(`shero-uncertainty-v1/${name}`, index);
      const shared = name.endsWith("/group");
      const size = shared ? 8 : 40;
      const values = Array.from({ length: 8 * size }, () => draw(100));
      return (week: number, id: number) =>
        values[week * size + (shared ? people[id].group : id)];
    };
    const exit = rolls("exit/personal");
    const cancel = rolls("cancel/personal");
    const renew = rolls("renew/personal");
    for (const regime of regimes) {
      const unit = regime === "independent" ? "individual" : "group";
      const groupExit = rolls(`exit/${unit}`);
      const groupCancel = rolls(`cancel/${unit}`);
      const disrupted = rolls(`disruption/${unit}`);
      const stress = regime === "stress";
      const tape = uncertainSchedule(index, regime);
      for (const [t, events] of tape.weeks.entries()) {
        const expected = base.weeks[t].edges.filter(
          ({ a, b }) =>
            Math.min(disrupted(t, a), disrupted(t, b)) >= (stress ? 24 : 12),
        );
        assert.deepEqual(events.edges, expected);
      }
      for (const [id, start] of tape.arrival.entries()) {
        const constrained = people[id].constrained;
        const leave = tape.weeks.findIndex(
          (_, t) =>
            t > start &&
            (exit(t, id) < (stress ? 4 : 2) ||
              groupExit(t, id) < (stress ? 7 : 3)),
        );
        for (const [t, events] of tape.weeks.entries()) {
          const participating = t >= start && (leave < 0 || t < leave);
          assert.equal(events.withdrawals.includes(id), t === leave);
          const prior = tape.weeks[t - 1]?.reconfirmed.includes(id);
          const threshold = constrained ? (prior ? 78 : 50) : prior ? 95 : 72;
          const ready =
            t === start ||
            (participating && renew(t, id) < threshold - (stress ? 10 : 0));
          assert.equal(events.reconfirmed.includes(id), ready);
          if (ready && t > start && !prior) resumed++;
          const personal = stress
            ? constrained
              ? 32
              : 9
            : constrained
              ? 20
              : 4;
          const shock =
            cancel(t, id) < personal || groupCancel(t, id) < (stress ? 10 : 5);
          assert.equal(
            events.cancellations.includes(id),
            participating && shock,
          );
        }
      }
      replay(tape, 1, ({ week, ids, waits }) => {
        for (const [i, id] of ids.entries())
          assert.equal(
            waits[i],
            tape.initialWaitHours[id] + (week - tape.arrival[id]) * 168,
          );
        return [];
      });
    }
  }
  expect(resumed).toBeGreaterThan(0);
});
