import { beforeEach, expect, test } from "vitest";
import { classifyMeeting, meetingWindows } from "../packages/domain/meetings";
import { pool } from "../packages/db/core";
import type { Again, Attendance } from "../packages/contracts/meetings";
import { connect } from "./connect";
import { advance, apiFor, reset, type Api } from "./helpers";

beforeEach(async () => {
  await reset();
});

async function pair() {
  const { a, d, id } = await connect();
  const plans = `connections/${id}/plans` as const;
  const checks = `connections/${id}/outcomes` as const;
  const slots = (await a.get(plans)).windows.map((w) => w.id);
  const plan = async (api: Api, body: object) =>
    api.post(plans, {
      expected_revision: (await api.get(plans)).revision,
      ...body,
    });
  const answer = async (api: Api, body: object) =>
    api.post(checks, {
      expected_revision: (await api.get(checks)).revision,
      ...body,
    });
  const offer = (api: Api, windows = [slots[0]], zones = ["central"]) =>
    plan(api, { action: "offer", windows, zones });
  async function agree(index = 0) {
    await offer(a, [slots[index]]);
    const options = await offer(d, [slots[index]]);
    await plan(a, {
      action: "suggest",
      venue: options.venues[0].id,
      window: slots[index],
    });
    return plan(d, { action: "agree" });
  }
  // Offline measurement only. No member route returns the comparison.
  async function tally() {
    const { rows } = await pool.query<{
      attendance: Attendance;
      met_on: string | null;
      again: Again | null;
    }>(
      "SELECT attendance,to_char(met_on,'YYYY-MM-DD') met_on,again FROM outcomes WHERE connection_id=$1 ORDER BY member_id",
      [id],
    );
    return classifyMeeting(rows[0], rows[1]);
  }
  return { a, d, id, plans, checks, slots, plan, answer, offer, agree, tally };
}

const met = { action: "attendance", attendance: "yes", met_on: "2027-02-08" };
const feedback = {
  action: "feedback",
  again: "yes",
  impression: "The place was loud.",
};
const remind = { action: "reminder", allowed: true };

test("M4-01 only mutual time and area combinations reveal places. Decline, reschedule or cancel independently", async () => {
  const { a, d, plans, slots, offer, plan, tally } = await pair();
  expect(slots).toHaveLength(14);
  await offer(a, [slots[0], slots[8]], ["east", "west"]);
  expect(await d.get(plans)).toMatchObject({
    offered: null,
    state: "empty",
    shared_windows: [],
    shared_zones: [],
    venues: [],
  });
  expect(await offer(d, [slots[1]], ["east"])).toMatchObject({
    state: "no_overlap",
    shared_zones: [],
    venues: [],
  });
  expect(await offer(d, [slots[8]], ["central"])).toMatchObject({
    state: "no_overlap",
    shared_windows: [],
    venues: [],
  });
  const result = await offer(d, [slots[8]], ["west", "central"]);
  expect(result).toMatchObject({
    state: "options",
    shared_windows: [slots[8]],
    shared_zones: ["west"],
    offered: { windows: [slots[8]], zones: ["west", "central"] },
  });
  expect(result.venues).toHaveLength(2);
  expect(result.venues.every((v) => v.zone === "west")).toBe(true);
  const choice = {
    action: "suggest",
    venue: result.venues[0].id,
    window: slots[8],
  };
  for (const bad of [{ window: slots[0] }, { venue: "east-social" }])
    await expect(plan(a, { ...choice, ...bad })).rejects.toMatchObject({
      status: 409,
    });
  const proposed = await plan(d, choice);
  expect(proposed.suggested_by_me).toBe(true);
  await expect(plan(d, { action: "agree" })).rejects.toMatchObject({
    status: 409,
  });
  expect((await plan(a, { action: "decline" })).suggestion).toBeNull();
  await plan(a, choice);
  await expect(
    d.post(plans, { action: "agree", expected_revision: proposed.revision }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await plan(d, { action: "agree" })).state).toBe("agreed");
  expect((await offer(a, [slots[9]])).agreed).toBeNull();
  expect((await plan(d, { action: "cancel" })).offered).toBeNull();
  expect((await a.get(plans)).state).toBe("waiting");
  expect((await tally()).status).toBe("unknown");
});

test("M4-03 MK-09 agreement, time and cancellation never infer attendance. Alerts require both opt-ins and expire on a change", async () => {
  const { a, d, agree, plan, plans, offer, slots, tally } = await pair();
  await agree(1);
  await expect(plan(a, remind)).rejects.toMatchObject({ status: 403 });
  await a.post("me/consents", { alerts: true });
  const partnerBefore = await d.get(plans);
  expect((await plan(a, remind)).reminder).toBe(true);
  expect(await d.get(plans)).toEqual(partnerBefore);
  const alerts = async () => (await a.get("me/controls")).inbox;
  expect(await alerts()).toEqual([]);
  await advance(8 * 3600);
  expect(await alerts()).toEqual(["You have an update from Shero."]);
  expect((await d.get("me/controls")).inbox).toEqual([]);
  await a.post("me/pause", {});
  await a.post("me/resume", {});
  expect(await alerts()).toEqual([]);
  await plan(a, remind);
  await a.post("me/consents", { alerts: false });
  await a.post("me/consents", { alerts: true });
  expect(await alerts()).toEqual([]);
  await plan(a, remind);
  await offer(d, [slots[2]]);
  expect(await alerts()).toEqual([]);
  await plan(a, { action: "cancel" });
  await advance(4 * 86400);
  expect(await tally()).toEqual({
    status: "unknown",
    met_on: null,
    paired: false,
    mutual_interest: null,
  });
  await expect(offer(d, [slots[2]])).rejects.toMatchObject({ status: 409 });
});

test("M4-03 private attendance first, one-sided and disputed answers, explicit skips and two yeses with no contact", async () => {
  const { a, d, checks, answer, tally } = await pair();
  const untouched = await d.get(checks);
  expect(untouched.attendance).toBeNull();
  await expect(answer(a, feedback)).rejects.toMatchObject({ status: 409 });
  for (const invalid of [
    { met_on: undefined },
    { met_on: "2027-02-09" },
    { met_on: "2027-02-07" },
    { attendance: "no" },
    { again: "yes" },
  ])
    await expect(answer(a, { ...met, ...invalid })).rejects.toMatchObject({
      status: 422,
    });
  for (const attendance of ["planning", "rescheduled", "no", "skip"]) {
    expect(await answer(a, { action: "attendance", attendance })).toMatchObject(
      { attendance, met_on: null, again: null },
    );
    await expect(answer(a, feedback)).rejects.toMatchObject({ status: 409 });
  }
  await answer(a, met);
  await answer(a, feedback);
  expect(await d.get(checks)).toEqual(untouched);
  expect((await tally()).status).toBe("one_sided");
  await answer(d, { action: "attendance", attendance: "no" });
  expect((await tally()).status).toBe("disputed");
  await advance(86400);
  await answer(d, { ...met, met_on: "2027-02-09" });
  expect((await tally()).status).toBe("disputed");
  await answer(d, met);
  expect(await tally()).toMatchObject({
    status: "confirmed",
    paired: false,
    mutual_interest: null,
  });
  for (const again of ["skip", "unsure", "no", "yes"]) {
    await answer(d, { action: "feedback", again });
    expect(await tally()).toMatchObject({
      paired: again !== "skip",
      mutual_interest: again === "skip" ? null : again === "yes",
    });
  }
  expect((await pool.query("SELECT 1 FROM messages")).rowCount).toBe(0);
  expect((await pool.query("SELECT 1 FROM plans")).rowCount).toBe(0);
  expect((await pool.query("SELECT 1 FROM outcomes")).rowCount).toBe(2);
});

test("M4-04 dismissal, approval, scoped edit, forget and retry affect only the owner's venue suggestions", async () => {
  const { a, d, plans, checks, offer, answer } = await pair();
  await offer(a);
  const partner = await offer(d);
  const profile = await a.get("me/profile"),
    criteria = await a.get("me/candidates");
  await answer(a, met);
  await expect(
    answer(a, { ...feedback, impression: "x".repeat(241) }),
  ).rejects.toMatchObject({ status: 422 });
  expect(
    (await answer(a, { ...feedback, impression: "The bar was not loud." }))
      .suggestion,
  ).toBeNull();
  expect(await answer(a, feedback)).toMatchObject({
    suggestion: "pending",
    quiet: null,
  });
  expect((await answer(a, { action: "dismiss" })).suggestion).toBe("dismissed");
  await expect(
    answer(a, { action: "approve", quiet: "prefer" }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await answer(a, feedback)).suggestion).toBe("dismissed");
  expect((await answer(a, { ...feedback, again: "no" })).suggestion).toBe(
    "dismissed",
  );
  const pending = await answer(a, {
    ...feedback,
    impression: "The bar was too loud.",
  });
  expect((await a.get(plans)).quiet_first).toBe(false);
  const approval = {
    action: "approve",
    expected_revision: pending.revision,
    quiet: "prefer",
  };
  const approved = await a.post(checks, approval, "quiet-once");
  expect(await answer(a, met)).toEqual(approved);
  expect(
    await answer(a, { ...feedback, impression: "The bar was too loud." }),
  ).toEqual(approved);
  expect(await a.post(checks, approval, "quiet-once")).toEqual(approved);
  expect((await a.get(plans)).venues[0].id).toBe("central-quiet");
  await answer(a, { action: "revise", quiet: "require" });
  expect((await a.get(plans)).venues).toHaveLength(1);
  expect(await d.get(plans)).toEqual(partner);
  expect(JSON.stringify(await d.get(checks))).not.toContain("loud");
  const forgotten = await answer(a, { action: "forget" });
  expect(forgotten).toMatchObject({
    quiet: null,
    suggestion: null,
    impression: null,
    again: "yes",
  });
  expect(await a.post(checks, approval, "quiet-once")).toEqual(forgotten);
  expect((await a.get(plans)).venues).toEqual(partner.venues);
  expect(await a.get("me/profile")).toEqual(profile);
  expect(await a.get("me/candidates")).toEqual(criteria);
});

test("M4-02 former participants retain private answers, never another's plan or response", async () => {
  const { a, d, plans, checks, agree, plan, answer } = await pair();
  await agree();
  await a.post("me/consents", { alerts: true });
  await plan(a, remind);
  for (const path of [plans, checks]) {
    await expect(apiFor("B").get(path)).rejects.toMatchObject({ status: 404 });
    await expect(apiFor("reviewer").get(path)).rejects.toMatchObject({
      status: 403,
    });
  }
  await d.post("blocks", { actor: "A", blocked: true });
  expect((await a.get("me/controls")).inbox).toEqual([]);
  await expect(a.get(plans)).rejects.toMatchObject({ status: 409 });
  await answer(a, met);
  await answer(a, feedback);
  await answer(a, { action: "approve", quiet: "prefer" });
  expect((await d.get(checks)).attendance).toBeNull();
  await a.delete("me", { confirm: true });
  for (const table of ["plans", "plan_offers", "outcomes", "venue_preferences"])
    expect((await pool.query(`SELECT 1 FROM ${table}`)).rowCount).toBe(0);
});

test("dated DC windows stay at local hours through daylight saving changes", () => {
  const spring = meetingWindows(new Date("2027-03-12T22:00:00Z"));
  expect(spring[0].id).toBe("2027-03-12T23:00:00.000Z");
  expect(spring[2].id).toBe("2027-03-14T18:00:00.000Z");
  expect(spring[7].week).toBe(2);
});

test("M4-03 competing accept and cancellation cannot agree stale choices or create orphan reminders", async () => {
  const { a, d, offer, plan, plans, checks, answer } = await pair();
  await offer(a);
  const options = await offer(d);
  const suggested = await plan(a, {
    action: "suggest",
    window: options.shared_windows[0],
    venue: options.venues[0].id,
  });
  const expected_revision = suggested.revision;
  const changes = await Promise.allSettled([
    a.post(plans, { action: "cancel", expected_revision }),
    d.post(plans, { action: "agree", expected_revision }),
  ]);
  expect(changes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(changes.find((r) => r.status === "rejected")).toMatchObject({
    reason: { code: "STALE" },
  });
  if ((await d.get(plans)).agreed) await plan(d, { action: "cancel" });
  expect(await a.get(plans)).toMatchObject({
    agreed: null,
    suggestion: null,
    reminder: false,
  });

  await answer(a, met);
  const preview = await answer(a, feedback);
  await answer(a, { action: "approve", quiet: "prefer" });
  await expect(
    a.post(checks, { action: "dismiss", expected_revision: preview.revision }),
  ).rejects.toMatchObject({ status: 409 });
  const changed = await answer(a, { ...feedback, again: "no" });
  expect(changed).toMatchObject({ quiet: "prefer", suggestion: null });
  expect(
    await answer(a, { action: "attendance", attendance: "rescheduled" }),
  ).toMatchObject({
    met_on: null,
    quiet: null,
    again: null,
    impression: null,
    suggestion: null,
  });
});

test("M4-01 a reminder revision stays private and never repeats after toggles, pause, consent changes or replacement", async () => {
  const { a, d, plans, agree, plan } = await pair();
  await agree();
  await a.post("me/consents", { alerts: true });
  const peer = await d.get(plans);
  const first = await a.get(plans);
  const changes = [
    async () => {
      await plan(a, { action: "reminder", allowed: false });
    },
    async () => {
      await a.post("me/pause", {});
      await a.post("me/resume", {});
    },
    async () => {
      await a.post("me/consents", { alerts: false });
      await a.post("me/consents", { alerts: true });
    },
  ];
  for (const change of changes) {
    const before = await a.get(plans);
    const enabled = await plan(a, remind);
    expect(enabled.revision).toBeGreaterThan(before.revision);
    await change();
    const after = await a.get(plans);
    expect(after.revision).toBeGreaterThan(enabled.revision);
    await expect(
      a.post(plans, { ...remind, expected_revision: before.revision }),
    ).rejects.toMatchObject({ code: "STALE" });
    expect((await a.get(plans)).reminder).toBe(false);
    expect(await d.get(plans)).toEqual(peer);
  }
  const beforeCancel = await a.get(plans);
  const cancelled = await plan(a, { action: "cancel" });
  expect(cancelled.revision).toBeGreaterThan(beforeCancel.revision);
  await agree();
  await expect(
    a.post(plans, { ...remind, expected_revision: first.revision }),
  ).rejects.toMatchObject({ code: "STALE" });
});

test("M4-03 an agreed plan stays visible through its two-hour window without accepting a past reminder or offer", async () => {
  const { a, d, plans, plan, agree, offer, slots, tally } = await pair();
  const scheduled = await agree();
  await a.post("me/consents", { alerts: true });
  await plan(a, remind);
  await advance(8 * 3600);
  for (const member of [a, d]) {
    const active = await member.get(plans);
    expect(active).toMatchObject({
      agreed: scheduled.agreed,
      agreed_label: scheduled.agreed_label,
      state: "agreed",
      in_progress: true,
      reminder: false,
      alerts_allowed: false,
      venues: scheduled.venues,
    });
    expect(active.windows.some((w) => w.id === slots[0])).toBe(false);
    await expect(offer(member, [slots[0]])).rejects.toMatchObject({
      code: "STALE",
    });
  }
  expect((await a.get("me/controls")).inbox).toEqual([]);
  await expect(plan(a, remind)).rejects.toMatchObject({ code: "STALE" });
  await advance(7199);
  expect((await a.get(plans)).agreed).toEqual(scheduled.agreed);
  await advance(1);
  expect(await d.get(plans)).toMatchObject({
    in_progress: false,
    agreed: null,
    agreed_label: null,
  });
  expect((await tally()).status).toBe("unknown");
});

// A new, separately staffed batch after closing AD lets A enter a second
// private check-in without using a fabricated connection or member identity.
async function nextCheck(a: Api, former: string) {
  await a.post(`connections/${former}/close`, {});
  await a.post("me/readiness", { intent_current: true, can_meet: true });
  const reviewer = apiFor("reviewer"),
    b = apiFor("B");
  await pool.query("UPDATE review_batches SET current_batch=false");
  await pool.query("INSERT INTO review_batches(staffed_by) VALUES($1)", [
    reviewer.owner,
  ]);
  const option = async () =>
    (await reviewer.get("reviews")).pool?.options.find(
      (o) => o.members.join("") === "AB",
    );
  const draft = await option();
  if (!draft) throw new Error("NO_SECOND_PAIR");
  const { members, expected_revisions } = draft;
  await reviewer.post("reviews", { members, expected_revisions });
  for (const member of [a, b]) {
    const [request] = (await member.get("me/introductions")).requests;
    await member.post(`reviews/${request.id}/intent`, { current: true });
  }
  const review = (await option())?.review;
  if (!review) throw new Error("NO_SECOND_REVIEW");
  await reviewer.post(`reviews/${review.id}/approve`, {
    review_version: review.review_version,
    expected_revisions,
  });
  const proposal = (await a.get("me/introductions")).proposal;
  if (!proposal) throw new Error("NO_SECOND_PROPOSAL");
  const decide = `proposals/${proposal.id}/decisions` as const;
  await a.post(decide, { decision: "accept" });
  const connection = (await b.post(decide, { decision: "accept" }))
    .connection_id;
  if (!connection) throw new Error("NO_SECOND_CONNECTION");
  const path = `connections/${connection}/outcomes` as const;
  return async (body: object) =>
    a.post(path, { ...body, expected_revision: (await a.get(path)).revision });
}
test("M4-04 forgetting a new preview erases both its evidence and the prior approved source without touching other answers", async () => {
  const { a, d, id, answer, checks } = await pair();
  await answer(a, met);
  await answer(a, feedback);
  await answer(a, { action: "approve", quiet: "prefer" });
  await answer(d, met);
  const other = await answer(d, {
    ...feedback,
    impression: "I enjoyed the conversation.",
  });
  const second = await nextCheck(a, id);
  await second(met);
  expect(
    await second({
      ...feedback,
      again: "unsure",
      impression: "The venue was noisy.",
    }),
  ).toMatchObject({ quiet: "prefer", suggestion: "pending" });
  expect(await second({ action: "forget" })).toMatchObject({
    attendance: "yes",
    again: "unsure",
    impression: null,
    suggestion: null,
    quiet: null,
  });
  expect(await a.get(checks)).toMatchObject({
    attendance: "yes",
    again: "yes",
    impression: null,
    suggestion: null,
    quiet: null,
  });
  expect(await d.get(checks)).toEqual(other);
});
test("M4-04 a retained venue choice remains editable after the original partner deletes their account", async () => {
  const { a, d, id, answer } = await pair();
  await answer(a, met);
  await answer(a, feedback);
  await answer(a, { action: "approve", quiet: "prefer" });
  const second = await nextCheck(a, id);
  await second(met);
  await second({ ...feedback, impression: "We talked all evening." });
  await d.delete("me", { confirm: true });
  expect(await second({ action: "revise", quiet: "require" })).toMatchObject({
    quiet: "require",
  });
  expect(await second({ action: "forget" })).toMatchObject({
    quiet: null,
    impression: "We talked all evening.",
    again: "yes",
  });
});
