import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  reviewRoster,
  type Conditions,
} from "../scripts/matching-research/review-roster";
import { draws } from "../scripts/matching-research/simulate";

test("extending a deterministic roster never resamples its intake weeks", () => {
  for (const condition of ["standard", "tight", "open"] as const) {
    const full = reviewRoster(17103, 11, condition);
    for (const weeks of [1, 7, 8, 9, 10, 11])
      expect(reviewRoster(17103, weeks, condition)).toEqual(
        full.slice(0, weeks),
      );
    const copy = reviewRoster(17103, 11, condition);
    copy[0].base = 0;
    expect(copy[1]).toEqual(full[1]);
    expect(reviewRoster(17103, 11, condition)).toEqual(full);
  }
  expect(reviewRoster(17103, 8, "standard")).not.toEqual(
    reviewRoster(17104, 8, "standard"),
  );
  expect(reviewRoster(0, 11, "open")).toEqual(
    Array(11).fill({ base: 3, movable: true, standby: true, available: true }),
  );
});

test("tight calendars keep the same absences and can only remove options", () => {
  for (let i = 0; i < 200; i++) {
    const standard = reviewRoster(i, 11, "standard");
    const tight = reviewRoster(i, 11, "tight");
    for (const [t, week] of tight.entries()) {
      assert.equal(week.base, standard[t].base);
      for (const key of ["movable", "standby", "available"] as const)
        if (week[key]) assert(standard[t][key]);
    }
  }
});

test("a two-week blackout removes only incoming standby approvals during intake", () => {
  for (const condition of ["standard", "tight"] as const) {
    let lostApprovals = 0,
      movableDuringBlock = 0;
    for (let i = 0; i < 200; i++) {
      const block = draws("shero-review-roster-v1/blackout", i);
      const approved = draws("shero-review-roster-v1/approval", i);
      const enabled = block(100) < (condition === "standard" ? 35 : 60);
      const start = block(7);
      for (const [t, week] of reviewRoster(i, 11, condition).entries()) {
        const wouldApprove =
          approved(100) < (condition === "standard" ? 75 : 50);
        const unavailable = enabled && (t === start || t === start + 1);
        assert.equal(week.standby, wouldApprove && !unavailable);
        if (unavailable && wouldApprove) lostApprovals++;
        if (unavailable && week.movable) movableDuringBlock++;
      }
    }
    expect(lostApprovals).toBeGreaterThan(0);
    expect(movableDuringBlock).toBeGreaterThan(0);
  }
});

test("staff, movement, standby and same-day attendance vary at the intended rates", () => {
  for (const condition of ["standard", "tight"] as const) {
    const standard = condition === "standard";
    const rows = Array.from({ length: 2000 }, (_, i) =>
      reviewRoster(i, 11, condition),
    );
    const weeks = rows.flat();
    for (const w of weeks) {
      assert(w.base === 2 || w.base === 3);
      if (w.movable) assert.equal(w.base, 3);
      if (w.available) assert(w.standby);
    }
    const full = weeks.filter((w) => w.base === 3);
    const announced = weeks.filter((w) => w.standby);
    expect(full.length / weeks.length).toBeCloseTo(0.85, 1);
    expect(full.filter((w) => w.movable).length / full.length).toBeCloseTo(
      standard ? 0.7 : 0.4,
      1,
    );
    expect(
      announced.filter((w) => w.available).length / announced.length,
    ).toBeCloseTo(standard ? 0.85 : 0.65, 1);
    // Both viable and impossible transfer calendars occur, before checking demand.
    const viable = rows.filter((row) =>
      row
        .slice(0, 7)
        .some(
          (w, t) => w.movable && row.slice(t + 1, 8).some((r) => r.available),
        ),
    );
    expect(viable.length).toBeGreaterThan(0);
    expect(viable.length).toBeLessThan(rows.length);
  }
});

test("bad pool indices, horizons and conditions are rejected before generating a roster", () => {
  for (const index of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    expect(() => reviewRoster(index, 8, "open")).toThrow("INVALID_POOL_INDEX");
  for (const weeks of [0, -1, 1.5, 12, Infinity, NaN])
    expect(() => reviewRoster(0, weeks, "open")).toThrow("INVALID_WEEKS");
  expect(() => reviewRoster(0, 8, "unknown" as Conditions)).toThrow(
    "INVALID_CONDITIONS",
  );
});
