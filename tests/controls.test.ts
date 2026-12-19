import { beforeEach, expect, test } from "vitest";
import { claim, deliver, tick } from "../apps/worker/jobs";
import { seed } from "../packages/db/bootstrap";
import { pool } from "../packages/db/core";
import { setMeetingPreferences, apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());

async function complete(actor = "A") {
  const api = await member(actor, true);
  const interview = await api.post("interviews", {});
  const path = `interviews/${interview.id}`;
  const answer = await api.post(`${path}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: "I want commitment. I can meet on weeknights. I can travel 20 minutes.",
  });
  const profile = await api.post(`${path}/finish`, {
    request_private_report: true,
    expected_interview_revision: answer.revision,
  });
  await api.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: profile.review.facts.map((f) => ({
      fact_id: f.fact_id,
      strength: "preference",
      use_for_matching: true,
      share_allowed: false,
    })),
  });
  return api;
}

test("M2-04 no alert until opt-in, private wording never reaches the local notification", async () => {
  const a = await complete();
  const b = await complete("B");
  await a.post("me/consents", { alerts: true });
  await tick();
  await tick();
  expect((await a.get("me/controls")).inbox).toEqual([
    "You have an update from Shero.",
  ]);
  expect((await b.get("me/controls")).inbox).toEqual([]);
  expect((await b.get("me/report"))?.state).toBe("ready");
  expect(await tick()).toBe(false);
  expect(
    (
      await pool.query(
        "select 1 from job_effects where effect_type='alert.local'",
      )
    ).rowCount,
  ).toBe(1);
  await a.post("me/consents", { alerts: false });
  expect((await a.get("me/controls")).inbox).toEqual([]);
  expect(await a.get("me/setup")).toMatchObject({
    alerts: false,
    alerts_decided: true,
  });
});

test.each(["pause", "withdraw"])(
  "M2-04 %s while the worker is checking suppresses delivery without breaking the review",
  async (action) => {
    const a = await complete();
    await a.post("me/consents", { alerts: true });
    await tick({
      onStage: async (stage) => {
        if (stage !== "checking") return;
        if (action === "pause") await a.post("me/pause", {});
        else await a.post("me/consents", { alerts: false });
      },
    });
    expect((await a.get("me/controls")).inbox).toEqual([]);
    expect((await a.get("me/report"))?.state).toBe("ready");
    expect((await a.get("me/profile")).review.confirmed_fact_ids).toHaveLength(
      3,
    );
  },
);

test("M2-04 M2-07 independent checks gate explicit readiness and taking back permission ends the wait", async () => {
  const a = await complete();
  const input = { intent_current: true, can_meet: true };
  const decide = () => a.post("me/readiness", input);
  await expect(decide()).rejects.toMatchObject({ status: 403 });
  let state = await a.post("me/photos", {
    expected_revision: 0,
    action: "add",
    fixture: "park",
  });
  const photo_id = state.photos[0].id;
  const verify = (action: string) =>
    a.post("me/verification", {
      expected_revision: state.revision,
      action,
      consent: true,
    });
  state = await verify("start");
  expect(state.checks).toMatchObject({
    account: true,
    adult: true,
    photo: false,
  });
  state = await a.post("me/verification", {
    action: "appeal",
    expected_revision: state.revision,
  });
  await expect(decide()).rejects.toMatchObject({ status: 403 });
  state = await verify("retry");
  expect(state.checks.photo).toBe(true);
  await expect(decide()).rejects.toMatchObject({ status: 403 });
  const share = (allowed: boolean) =>
    a.post("me/photos", {
      expected_revision: state.revision,
      action: "share",
      photo_id,
      allowed,
    });
  state = await share(true);
  expect(await a.get("me/home")).toMatchObject({
    search: "setup",
    gate: { eligible: true },
  });
  await expect(
    a.post("me/readiness", { intent_current: true, can_meet: true }),
  ).rejects.toMatchObject({ status: 403 });
  await setMeetingPreferences(a);
  expect(await decide()).toMatchObject({
    search: "looking",
    report: { state: "queued" },
  });
  state = await share(false);
  expect((await a.get("me/home")).search).toBe("setup");
  state = await share(true);
  expect((await a.get("me/home")).search).toBe("setup");
  await decide();
  const travel = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "travel_limit",
  );
  await a.post("me/permissions/revoke", {
    fact_id: travel?.fact_id,
    purpose: "matching",
  });
  await expect(decide()).rejects.toMatchObject({ status: 403 });
  expect((await a.get("me/home")).gate?.missing).toEqual(["travel_limit"]);
});

test("M2-04 safety records, blocks and bugs have separate ownership and receipts", async () => {
  const a = await member("A", false);
  await a.post("help", { category: "bug" });
  const first = await a.post(
    "safety/reports",
    { category: "harassment" },
    "same",
  );
  expect(
    await a.post("safety/reports", { category: "harassment" }, "same"),
  ).toEqual(first);
  expect((await pool.query("select category from help_tickets")).rows).toEqual([
    { category: "bug" },
  ]);
  expect(
    (await pool.query("select category from safety_reports")).rows,
  ).toEqual([{ category: "harassment" }]);
  await expect(
    a.post("blocks", { actor: "A", blocked: true }),
  ).rejects.toMatchObject({ status: 404 });
  expect(
    (await a.post("blocks", { actor: "B", blocked: true })).blocked,
  ).toEqual(["B"]);
  expect((await apiFor("B").get("me/controls")).blocked).toEqual([]);
  expect(
    (await a.post("blocks", { actor: "B", blocked: false })).blocked,
  ).toEqual([]);
  for (const actor of ["reviewer", "support", "organizer", "safety"])
    await expect(apiFor(actor).get("me/controls")).rejects.toMatchObject({
      status: 403,
    });
});

test("M2-04 deletion during generation clears personal records and sessions, keeps safety only, repeat seed cannot reopen", async () => {
  const a = await complete();
  await a.post("me/consents", { voice: true, alerts: true });
  await a.post("me/photos", {
    expected_revision: 0,
    action: "add",
    fixture: "park",
  });
  await a.post("me/verification", {
    expected_revision: 1,
    action: "start",
    consent: true,
  });
  await a.post("me/communities", { expected_revision: 0, action: "join" });
  await a.post("safety/reports", { category: "scam" });
  await expect(a.delete("me", { confirm: false })).rejects.toMatchObject({
    status: 422,
  });
  const job = await claim();
  if (!job) throw Error("expected job");
  await deliver(job, {
    onStage: async (stage) => {
      if (stage === "checking")
        expect(await a.delete("me", { confirm: true }, "delete-once")).toEqual({
          deleted: true,
        });
    },
  });
  await seed();
  expect(await a.delete("me", { confirm: true }, "delete-once")).toEqual({
    deleted: true,
  });
  expect(await a.get("me/setup")).toMatchObject({
    can_interview: false,
    deleted: true,
    processing: false,
  });
  for (const path of [
    "me/controls",
    "me/report",
    "me/communities",
    "me/photos",
    "me/profile",
    "interviews",
  ])
    await expect(a.get(path)).rejects.toMatchObject({ code: "ACCOUNT_CLOSED" });
  for (const table of [
    "profiles",
    "facts",
    "interviews",
    "turns",
    "report_heads",
    "report_runs",
    "report_sections",
    "community_claims",
    "member_photos",
    "verification_attempts",
    "verification_checks",
    "permissions",
    "consent_events",
    "local_inbox",
  ])
    expect(
      (await pool.query(`select 1 from ${table} where member_id=$1`, [a.owner]))
        .rowCount,
    ).toBe(0);
  expect((await pool.query("select 1 from outbox")).rowCount).toBe(0);
  await a.post("safety/reports", { category: "other" });
  expect((await pool.query("select 1 from safety_reports")).rowCount).toBe(2);
});

test("M2-04 processing withdrawal clears permissions, closes voice and suppresses stale work across reconsent", async () => {
  const a = await complete("B");
  await a.post("me/consents", { voice: true, alerts: true });
  await a.post("me/photos", {
    action: "add",
    fixture: "coast",
    expected_revision: 0,
  });
  await a.post("me/values", { alignment: "important", expected_revision: 1 });
  await a.post("me/communities", { action: "join", expected_revision: 0 });
  await a.post("me/consents", { processing: false });
  expect(
    (
      await pool.query(
        "select purpose from permissions where member_id=$1 and allowed",
        [a.owner],
      )
    ).rows,
  ).toEqual([]);
  await a.post("me/consents", { processing: true });
  expect((await a.get("me/profile")).review.matching).toEqual([]);
  expect((await a.get("me/communities")).status).toBe("left");
  expect((await a.get("me/photos")).alignment).toBeNull();
  expect(await a.get("me/report")).toBeNull();
  expect(await tick()).toBe(false);
});

test("M2-06 unknown or sensitive private edits stay out of report previews and receipts", async () => {
  const a = await complete();
  await tick();
  const revision = (await a.get("me/report"))?.report_revision;
  for (const text of [
    "I have asthma.",
    "I prefer a partner of my ethnicity.",
    "I like hiking. My medication is private.",
    "I prefer someone from District Walks.",
  ]) {
    await expect(
      a.post("me/report/edits/preview", {
        expected_report_revision: revision,
        text,
      }),
    ).rejects.toMatchObject({ code: "REFORMULATE" });
  }
  expect((await pool.query("SELECT 1 FROM report_previews")).rowCount).toBe(0);
  expect(
    (
      await pool.query(
        "SELECT 1 FROM command_receipts WHERE path='me/report/edits/preview'",
      )
    ).rowCount,
  ).toBe(0);
  const text = "I like to make plans in advance.";
  expect(
    await a.post("me/report/edits/preview", {
      expected_report_revision: revision,
      text,
    }),
  ).toMatchObject({ after: text });
});
