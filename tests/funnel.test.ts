import { expect, test } from "vitest";
import {
  proposalCounts,
  scorecard,
  supportPairWindow,
} from "../packages/domain/metrics";
import {
  cutoff,
  pairWindow,
  pilotSample,
  verification,
} from "../scripts/metrics";

test("M7 support cannot subtract mature dates or interest to expose two recent pairs", () => {
  const { entrants, meetings } = pairWindow();
  const scope = (delta: number) =>
    scorecard(
      entrants,
      [],
      [...meetings, ...meetings],
      new Date(+cutoff + delta),
    );
  const atCutoff = scope(0);
  expect(atCutoff.pairs.confirmed).toBe(7);
  expect(atCutoff.conversion_14d).toEqual({ count: 6, total: 10, rate: 0.6 });
  expect(supportPairWindow(atCutoff)).toEqual({
    conversion_14d: null,
    interest_14d: null,
  });
  expect(supportPairWindow(scope(-1)).conversion_14d).toEqual({
    count: 0,
    total: 0,
    rate: null,
  });
  expect(supportPairWindow(scope(1)).conversion_14d).toMatchObject({
    count: 7,
    total: 12,
  });
});

test("M7 operational volume uses proposal IDs and 48-hour expiry even before a sweep", () => {
  const { releases } = pilotSample();
  const draft = { ...releases[10], closed_at: null, expired: false };
  const records = [
    draft,
    draft,
    { ...draft, id: "accepted", accepted_at: draft.released_at },
    {
      ...draft,
      id: "pass",
      closed_at: draft.released_at,
      member_decision: true,
    },
    { ...draft, id: "cancelled", closed_at: draft.released_at },
    { ...draft, id: "future", released_at: cutoff },
  ];
  const before = new Date(+draft.expires_at - 1);
  expect(proposalCounts(records, before)).toEqual({
    proposals: 4,
    batches: 1,
    resolved: 2,
    cancelled: 1,
    expired: 0,
  });
  expect(proposalCounts(records, draft.expires_at)).toEqual({
    proposals: 4,
    batches: 1,
    resolved: 3,
    cancelled: 1,
    expired: 1,
  });
});

test("M7 five staffed batches stay distinct from actual second dates and member reach", () => {
  const {
    pilot: { full, incomplete },
  } = verification();
  expect(full).toMatchObject({
    resolved: 24,
    batches: 5,
    expired: 5,
    accepted: 10,
    reach: { count: 6, total: 40 },
    date_conversion_14d: { count: 6, total: 10 },
    interest_14d: { count: 3, total: 5 },
    second_dates: {
      confirmed: { count: 1, total: 6 },
      coverage: { count: 4, total: 6 },
      disputed: 1,
      one_sided: 1,
      unknown: 1,
      not_met: 1,
      pending: 1,
    },
  });
  expect(incomplete).toMatchObject({
    accepted: 10,
    date_conversion_14d: { count: 6, total: 6 },
    reach: { rate: null },
  });
});

test("M7 no shared date without a later matching day and a complete first meeting on that connection", () => {
  const { meetings, entrants } = pilotSample();
  const [pair] = meetings;
  if (!pair.left || !pair.right) throw Error("MISSING_FIRST");
  const result = () =>
    scorecard(entrants, [], [...meetings, ...meetings].reverse(), cutoff);
  const first = pair.left;
  pair.left = { ...first, again: "no" };
  expect(result()).toMatchObject({
    pairs: { positive: 2 },
    second_dates: { confirmed: { count: 1, total: 6 } },
  });
  pair.left = { ...first, second_answered_at: new Date(+cutoff + 1) };
  expect(result().second_dates).toMatchObject({
    confirmed: { count: 0 },
    one_sided: 2,
  });
  pair.left = { ...first, second_met_on: first.met_on };
  expect(result().second_dates?.confirmed.count).toBe(0);
  pair.left = { ...first, second_attendance: "skip", second_met_on: null };
  expect(result().second_dates).toMatchObject({ one_sided: 2, not_met: 1 });
  pair.left = {
    ...first,
    second_met_on: "2027-03-15",
    second_answered_at: new Date("2027-03-15T03:59:59Z"),
  };
  expect(result().second_dates).toMatchObject({ one_sided: 2 });
  pair.left = { ...first, met_on: "2027-02-17" };
  expect(result().second_dates?.confirmed).toEqual({
    count: 0,
    total: 5,
    rate: 0,
  });
  pair.left = null;
  meetings.push({ ...pair, id: "later", left: first, right: null });
  expect(result().second_dates?.confirmed.total).toBe(5);
});

test("M7 suppress a small second-date group and a small recent interest group despite duplicates", () => {
  const { meetings, entrants } = pilotSample();
  const rows = meetings.slice(0, 2);
  expect(
    scorecard(entrants, [], [...rows, ...rows], cutoff).second_dates,
  ).toBeNull();
  const last = meetings.at(-1);
  if (!last) throw Error("MISSING_LAST");
  last.opened_at = new Date(+last.opened_at + 1);
  expect(scorecard(entrants, [], meetings, cutoff)).toMatchObject({
    accepted_pairs: 10,
    conversion_14d: { total: 9 },
    interest_14d: null,
  });
});
