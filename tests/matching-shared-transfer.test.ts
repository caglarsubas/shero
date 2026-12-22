import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { sharedBenchmark } from "../scripts/matching-research/benchmark-shared";
import { transferBenchmark } from "../scripts/matching-research/benchmark-shared-transfer";
import { round } from "../scripts/matching-research/simulate";

function read<T>(name: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/shared-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
test("the follow-up is limited to the three large decision samples", () => {
  expect(() => transferBenchmark("open" as never)).toThrow("INVALID_PANEL");
});
for (const panel of ["confirmation", "replication", "scarce"] as const) {
  test(`${panel} scores both models on the same approvals and reproduces the original multi-shift decisions`, () => {
    const b = read<ReturnType<typeof sharedBenchmark>>(panel);
    const p = read<ReturnType<typeof transferBenchmark>>(`transfer-${panel}`);
    expect(p).toMatchObject({
      panel,
      first: b.first,
      pools: b.pools,
      synthetic: true,
      seed: b.seed,
      rule: "together",
      teamSize: b.teamSize,
      load: b.load,
      pace: b.pace,
      conditions: b.conditions,
      regime: b.regime,
    });
    const ref = b.results.find((x) => x.policy === p.rule);
    assert(ref?.desk);
    const [old, recalibrated] = p.results;
    expect([old.policy, recalibrated.policy]).toEqual(["old", "recalibrated"]);
    const { contact, blocked, vsFirstDispatch, activity, loss } = ref;
    expect(recalibrated.counts).toEqual({
      approved: contact.offered,
      coordinated: contact.coordinateOffered,
      coordinatedMet: contact.coordinateMet,
      laterMet28: vsFirstDispatch.later.met28,
      laterLostMeeting: vsFirstDispatch.later.lostMeeting,
      laterLostOffer: vsFirstDispatch.later.lostOffer,
      bothMet28: vsFirstDispatch.both.met28,
      blockedMet28: blocked.all.trialMet28,
      overdueDelivered: blocked.all.overdueDelivered,
      minutes: ref.minutes,
      prompts: contact.prompts,
      pairs: activity.met,
    });
    expect(recalibrated.active.events).toEqual({
      n: loss.activated,
      offer: loss.offer,
      meeting: loss.meeting,
      access: loss.access,
    });
    expect(recalibrated.multiple.events).toEqual({
      n: loss.repeated,
      offer: loss.repeatOffer,
      meeting: loss.repeatMeeting,
      access: loss.repeatAccess,
    });
    for (const arm of p.results) {
      expect(arm.multiple.events.n + arm.active.events.n).toBeLessThanOrEqual(
        arm.counts.approved,
      );
      for (const sample of [arm.active, arm.multiple]) {
        for (const key of ["offer", "meeting", "access"] as const) {
          expect(sample.observed[key]).toBe(
            sample.events[key] / sample.events.n,
          );
          for (const model of ["old", "recalibrated"] as const) {
            const { predicted, signedError, brier } = sample[model];
            expect(signedError[key]).toBeCloseTo(
              predicted[key] - sample.observed[key],
              10,
            );
            expect(brier[key]).toBeGreaterThanOrEqual(
              signedError[key] ** 2 - 1e-12,
            );
            expect(brier[key]).toBeLessThanOrEqual(1);
          }
          expect(sample[arm.policy].predicted[key]).toBeLessThanOrEqual(
            b.caps.balanced[key],
          );
        }
      }
    }
    for (const key of [
      "blockedMet28",
      "laterMet28",
      "minutes",
      "pairs",
    ] as const) {
      const v = p.recalibratedMinusOld[key];
      expect(v.higher + v.lower + v.tied).toBe(b.teams);
      expect(v.delta).toBe(
        round((recalibrated.counts[key] - old.counts[key]) / p.pools),
      );
    }
    expect(p.recalibratedMinusOld.protectedLossPools.delta).toBe(
      round(
        (recalibrated.active.events.access - old.active.events.access) /
          p.pools,
      ),
    );
  });
}
