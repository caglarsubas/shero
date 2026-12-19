import { expect, test } from "vitest";
import { rehearseFraudNotices } from "../packages/domain/fraud-rehearsal";

const monday = "2027-02-08T15:00:00.000Z";
const tuesday = "2027-02-09T18:00:00.000Z";
const initiated_at = "2027-02-10T21:00:00.000Z";
const due = "2027-02-11T21:00:00.000Z";
const later = "2027-02-11T21:00:00.001Z";
const permission = { member: "A", channel: "email", consent: true };
const review = {
  case_id: "case-1",
  kind: "fraud_ban",
  subject: "B",
  initiated_at,
  reviewed_at: initiated_at,
  approved: true,
  permissions: [permission],
  delays: [],
};
const received = { from: "B", to: "A", at: monday, state: "received" };
const reply = { from: "A", to: "B", at: tuesday, state: "received" };
const fixture = {
  synthetic: true,
  exchanges: [received, reply],
  reviews: [review],
};

test("§11 a Monday receipt and Tuesday reply use the later exchange. Sent-only, other pairs, queued, suppressed and post-initiation events are excluded", () => {
  const trial = rehearseFraudNotices({
    ...fixture,
    exchanges: [
      reply,
      { ...reply, from: "C" },
      received,
      { ...received, to: "C", state: "queued" },
      { ...received, to: "D", state: "suppressed" },
      { ...received, to: "E", at: initiated_at },
      { ...reply, at: later },
      { ...received, at: later, to: "F" },
      { ...reply, to: "C", at: due },
      received,
    ],
    reviews: [
      {
        ...review,
        permissions: ["A", "C", "D", "E", "F"].map((member) => ({
          ...permission,
          member,
        })),
      },
    ],
  });
  expect(trial.deliveries).toBe(0);
  expect(trial.receipts).toEqual([
    {
      case_id: "case-1",
      profile: "B",
      recipient: "A",
      channel: "email",
      last_exchange_at: tuesday,
      review_due_at: due,
      checklist: [
        "fraud_warning",
        "money_and_financial_details_warning",
        "support_contact",
        "prevention_information",
      ],
    },
  ]);
  expect(trial.audit.map((row) => row.member)).toEqual(["A"]);
  expect(
    rehearseFraudNotices({ ...fixture, exchanges: [reply] }).audit[0].result,
  ).toBe("no_recipient");
});

test("§11 approval, dedicated channel consent, delay audit, exact fixture deadline and replay are independent", () => {
  const hold = { member: "A", reference: "delay-1", until: later };
  const trial = rehearseFraudNotices({
    ...fixture,
    reviews: [
      { ...review, approved: false },
      { ...review, permissions: [] },
      { ...review, permissions: [{ ...permission, consent: false }] },
      { ...review, reviewed_at: due, delays: [hold] },
      { ...review, reviewed_at: later, delays: [hold] },
      { ...review, reviewed_at: later },
    ],
  });
  expect(trial.audit.map((row) => row.result)).toEqual([
    "needs_approval",
    "no_permission",
    "no_permission",
    "delayed",
    "recorded",
    "duplicate",
  ]);
  expect(trial.audit[3]).toMatchObject({
    deadline: "due",
    delay_reference: "delay-1",
    delay_until: later,
  });
  expect(trial.audit[4].deadline).toBe("past_due");
  expect(trial.receipts).toHaveLength(1);
  expect(trial.deliveries).toBe(0);
});

test("§11 case replays deduplicate by recipient and preserve unrelated cases", () => {
  const other = { ...permission, member: "C", channel: "text" };
  const approved = { ...review, permissions: [permission, other] };
  const trial = rehearseFraudNotices({
    ...fixture,
    exchanges: [received, { ...received, to: "C" }],
    reviews: [review, approved, approved, { ...review, case_id: "case-2" }],
  });
  expect(trial.receipts.map((row) => [row.case_id, row.recipient])).toEqual([
    ["case-1", "A"],
    ["case-1", "C"],
    ["case-2", "A"],
  ]);
  expect(() =>
    rehearseFraudNotices({
      ...fixture,
      reviews: [review, { ...review, subject: "D" }],
    }),
  ).toThrow("CONFLICTING_CASE");
});

test("§11 ordinary blocks, unconfirmed reports and other bans create no trial receipt", () => {
  const trial = rehearseFraudNotices({
    ...fixture,
    reviews: ["block", "unconfirmed_report", "other_ban"].map(
      (kind, index) => ({
        ...review,
        case_id: `case-${index + 1}`,
        kind,
      }),
    ),
  });
  expect(trial.receipts).toEqual([]);
  expect(trial.audit.every((row) => row.result === "excluded")).toBe(true);
});

test("§11 reject content, addresses, reminder settings, contradictory permissions and non-synthetic inputs", () => {
  for (const input of [
    { ...fixture, synthetic: false },
    { ...fixture, exchanges: [{ ...received, body: "excluded" }] },
    { ...fixture, reviews: [{ ...review, reminders: true }] },
    {
      ...fixture,
      reviews: [
        { ...review, permissions: [{ ...permission, address: "excluded" }] },
      ],
    },
    {
      ...fixture,
      reviews: [
        {
          ...review,
          permissions: [permission, { ...permission, consent: false }],
        },
      ],
    },
    { ...fixture, reviews: [{ ...review, reviewed_at: monday }] },
  ])
    expect(() => rehearseFraudNotices(input)).toThrow(
      "INVALID_SYNTHETIC_METADATA",
    );
});
