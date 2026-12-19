import { beforeEach, expect, test } from "vitest";
import { tick } from "../apps/worker/jobs";
import { context, pool, transaction } from "../packages/db/core";
import { acceptVerification } from "../packages/db/setup";
import { approvedWording, communityUses } from "../packages/domain/setup";
import { reflection } from "../packages/domain/report";
import { simulatedChecks } from "../packages/providers/setup";
import {
  setMeetingPreferences,
  apiFor,
  member,
  reset,
  type Api,
} from "./helpers";

beforeEach(async () => reset());

const add = { action: "add", fixture: "park", expected_revision: 0 };
const start = { action: "start", consent: true };
const grantLead = (photo_id: string) => ({
  action: "share",
  photo_id,
  allowed: true,
  expected_revision: 1,
});
const join = { expected_revision: 0, action: "join" };
const match = { expected_revision: 1, action: "matching", allowed: true };
const share = { expected_revision: 2, action: "sharing", allowed: true };
const ready = { intent_current: true, can_meet: true };

async function complete(api: Api, report = false) {
  const { id } = await api.post("interviews", {});
  const { revision } = await api.post(`interviews/${id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I want commitment. I can meet on weeknights. I can travel 20 minutes.",
  });
  const profile = await api.post(`interviews/${id}/finish`, {
    expected_interview_revision: revision,
    request_private_report: report,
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
}

test("M2-04 S06 requires a completed interview and rejects real media, cross-owner access and unapproved uploads", async () => {
  const a = await member("A", false);
  await expect(a.post("me/photos", add)).rejects.toMatchObject({
    code: "REVIEW_FIRST",
  });
  await expect(apiFor("I").post("me/photos", add)).rejects.toMatchObject({
    status: 403,
  });
  await complete(a);
  for (const invalid of [
    { ...add, fixture: "untrusted-address" },
    { ...add, share_allowed: true },
    { ...add, file: "fake" },
  ]) {
    await expect(a.post("me/photos", invalid)).rejects.toMatchObject({
      status: 422,
    });
  }
  const {
    photos: [portrait],
  } = await a.post("me/photos", add, "first");
  await a.post("me/photos", add, "first");
  expect((await a.get("me/photos")).photos).toHaveLength(1);
  expect(portrait).toMatchObject({
    lead: true,
    share_allowed: false,
    fixture: "park",
  });
  const b = await member("B", false);
  await complete(b);
  expect((await b.get("me/photos")).photos).toEqual([]);
  await expect(
    b.post("me/photos", { ...grantLead(portrait.id), expected_revision: 0 }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(apiFor("reviewer").get("me/photos")).rejects.toMatchObject({
    status: 403,
  });
});

test("M2-04 reorder, lead, separate disclosure and removal work while the report stays queued", async () => {
  const a = await member("B", true);
  await complete(a, true);
  const first = await a.post("me/photos", add);
  const pair = await a.post("me/photos", {
    ...add,
    fixture: "studio",
    expected_revision: first.revision,
  });
  const second = pair.photos[1].id;
  const led = await a.post("me/photos", {
    action: "move",
    photo_id: second,
    position: 0,
    expected_revision: 2,
  });
  expect(led.photos.map((p) => [p.fixture, p.lead])).toEqual([
    ["studio", true],
    ["park", false],
  ]);
  await expect(
    a.post("me/photos", { ...grantLead(second), expected_revision: 2 }),
  ).rejects.toMatchObject({ status: 409 });
  const approved = await a.post("me/verification", {
    ...start,
    expected_revision: 3,
  });
  expect(approved.checks).toMatchObject({
    photo: true,
    shared_photo: false,
    complete: false,
  });
  await expect(a.post("me/readiness", ready)).rejects.toMatchObject({
    status: 403,
  });
  await a.post("me/photos", { ...grantLead(second), expected_revision: 4 });
  await expect(
    a.post("me/readiness", { intent_current: true, can_meet: true }),
  ).rejects.toMatchObject({ status: 403 });
  await setMeetingPreferences(a);
  const home = await a.post("me/readiness", ready);
  expect(home.gate?.eligible).toBe(true);
  expect(home.report?.state).toBe("queued");
  const removed = await a.post("me/photos", {
    action: "remove",
    photo_id: second,
    expected_revision: 5,
  });
  expect(removed.photos).toEqual(first.photos);
  expect(removed.checks).toMatchObject({
    account: true,
    adult: true,
    photo: false,
    shared_photo: false,
    complete: false,
  });
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  expect(await a.countRuns()).toBe(1);
  await tick();
  expect((await a.get("me/report"))?.state).toBe("ready");
});

test("M2-04 optional quick taps reuse preview, keep permissions separate and preserve unrelated details", async () => {
  const a = await member("A", false);
  await complete(a);
  for (const [text, field] of [
    ["I can meet on weekends.", "availability"],
    ["I can travel 30 minutes.", "travel_limit"],
  ]) {
    const before = await a.get("me/profile");
    const expected_profile_revision = before.profile_revision;
    const preview = await a.post("me/edits/preview", {
      expected_profile_revision,
      text,
    });
    expect(await a.get("me/profile")).toEqual(before);
    const after = await a.post(`me/edits/${preview.edit_id}/confirm`, {
      expected_profile_revision,
      fact_ids: [preview.changes[0].fact_id],
    });
    expect(after.review.facts.find((f) => f.field === field)).toMatchObject({
      confirmed: true,
      use_for_matching: false,
      share_allowed: false,
    });
    expect(after.review.facts.filter((f) => f.field !== field)).toEqual(
      before.review.facts.filter((f) => f.field !== field),
    );
  }
});

test("M2-05 MK-05 a community link is attribution only until an explicit opt-in", async () => {
  const a = apiFor("A");
  await a.post("invitations/redeem", { code: "DC-LOCAL", via_link: true });
  expect((await pool.query("SELECT 1 FROM community_claims")).rowCount).toBe(0);
  await expect(a.get("me/communities")).rejects.toMatchObject({ status: 403 });
  await member("A", false);
  expect(await a.get("me/communities")).toMatchObject({
    status: "invited",
    matching: false,
    sharing: false,
  });
  await expect(
    a.post("me/communities", { ...match, expected_revision: 0 }),
  ).rejects.toMatchObject({ status: 409 });
  await a.post("me/communities", { action: "skip", expected_revision: 0 });
  expect((await pool.query("SELECT 1 FROM community_claims")).rowCount).toBe(0);
  const joined = await a.post("me/communities", {
    ...join,
    expected_revision: 1,
  });
  expect(joined).toMatchObject({
    status: "joined",
    matching: false,
    sharing: false,
    wording: null,
  });
  for (const role of ["organizer", "reviewer", "support", "safety"]) {
    await expect(apiFor(role).get("me/communities")).rejects.toMatchObject({
      status: 403,
    });
  }
  expect(
    (await pool.query("SELECT 1 FROM readiness WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(0);
});

test("M2-05 two-sided matching and disclosure are independent, revoked claims cannot be replayed", async () => {
  const a = await member("A", false);
  const b = await member("B", false);
  await complete(a);
  await a.post("me/communities", join);
  const privateB = await b.post("me/communities", join);
  const aMatch = await a.post("me/communities", match, "match-once");
  const bMatch = await b.post("me/communities", match);
  expect(communityUses(aMatch, privateB)).toEqual({
    matching: false,
    disclosure: null,
  });
  const aShare = await a.post("me/communities", share);
  expect(communityUses(aShare, bMatch)).toEqual({
    matching: true,
    disclosure: null,
  });
  const bShare = await b.post("me/communities", share);
  expect(communityUses(aShare, bShare)).toEqual({
    matching: true,
    disclosure: approvedWording,
  });
  const hidden = await a.post("me/communities", {
    ...match,
    expected_revision: 3,
    allowed: false,
  });
  expect(communityUses(hidden, bShare)).toEqual({
    matching: false,
    disclosure: approvedWording,
  });
  const revoked = await a.post("me/communities", {
    ...share,
    expected_revision: 4,
    allowed: false,
  });
  expect(communityUses(revoked, bShare)).toEqual({
    matching: false,
    disclosure: null,
  });
  await a.post("me/communities", { ...match, expected_revision: 5 });
  const profile = await a.get("me/profile");
  const preview = await a.post("me/edits/preview", {
    expected_profile_revision: profile.profile_revision,
    text: "I can travel 30 minutes.",
  });
  const left = await a.post("me/communities", {
    action: "leave",
    expected_revision: 6,
  });
  expect(communityUses(left, bShare)).toEqual({
    matching: false,
    disclosure: null,
  });
  expect(await a.post("me/communities", match, "match-once")).toEqual(left);
  await expect(
    a.post(`me/edits/${preview.edit_id}/confirm`, {
      expected_profile_revision: profile.profile_revision,
      fact_ids: [preview.changes[0].fact_id],
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    await a.post("me/communities", { ...join, expected_revision: 7 }),
  ).toMatchObject({ matching: false, sharing: false });
  expect(JSON.stringify(await a.get("me/profile"))).not.toContain(bShare.name);
  expect((await b.get("me/communities")).status).toBe("joined");
});

test("M2-06 CR-10 prohibited input never persists, one structured alignment choice stays private", async () => {
  const a = await member("A", true);
  const interview = await a.post("interviews", {});
  for (const text of [
    "I only date people of one ethnicity.",
    "I have a health diagnosis.",
    "My political affiliation matters.",
  ]) {
    await expect(
      a.post(`interviews/${interview.id}/turns`, {
        mode: "text",
        text,
        client_turn_id: crypto.randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 422 });
  }
  expect(
    (await pool.query("SELECT 1 FROM turns WHERE member_id=$1", [a.owner]))
      .rowCount,
  ).toBe(0);
  await complete(a, true);
  const profile = await a.get("me/profile");
  await expect(
    a.post("me/values", {
      alignment: "important",
      religion: "ignored",
      expected_revision: 0,
    }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(
    a.post("me/values", { alignment: "political", expected_revision: 0 }),
  ).rejects.toMatchObject({ status: 422 });
  await a.post("me/values", { alignment: "important", expected_revision: 0 });
  expect((await a.get("me/photos")).alignment).toBe("important");
  expect(await a.get("me/profile")).toEqual(profile);
  const sent: string[] = [];
  await tick({
    async provider(input) {
      sent.push(JSON.stringify(input));
      return reflection(input);
    },
  });
  expect(sent).toHaveLength(1);
  expect(
    JSON.stringify([
      sent,
      profile,
      await a.get("me/report"),
      await a.get("me/home"),
    ]),
  ).not.toMatch(/alignment|important|ethnicity|diagnosis|political/);
  await a.post("me/values", { alignment: null, expected_revision: 1 });
  expect((await pool.query("SELECT 1 FROM private_values")).rowCount).toBe(0);
});

test("M2-07 failed capture, appeal, retry and duplicate callbacks produce one approved simulated decision", async () => {
  const a = await member("A", false);
  await complete(a);
  await expect(
    a.post("me/verification", { ...start, expected_revision: 0 }),
  ).rejects.toMatchObject({ status: 409 });
  const added = await a.post("me/photos", add);
  await a.post("me/photos", grantLead(added.photos[0].id));
  await expect(
    a.post("me/verification", {
      ...start,
      expected_revision: 2,
      result: "pass",
    }),
  ).rejects.toMatchObject({ status: 422 });
  const failed = await a.post("me/verification", {
    ...start,
    expected_revision: 2,
  });
  expect(failed).toMatchObject({
    verification: "failed_capture",
    checks: { account: true, adult: true, photo: false, complete: false },
  });
  const appeal = await a.post("me/verification", {
    action: "appeal",
    expected_revision: 3,
  });
  expect(appeal.verification).toBe("appeal_pending");
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  await expect(a.post("me/readiness", ready)).rejects.toMatchObject({
    status: 403,
  });
  const retry = { action: "retry", consent: true, expected_revision: 4 };
  const pass = await a.post("me/verification", retry, "single-retry");
  expect(await a.post("me/verification", retry, "single-retry")).toEqual(pass);
  expect(pass).toMatchObject({
    simulated: true,
    verification: "approved",
    checks: { account: true, adult: true, photo: true, complete: true },
  });
  const { rows } = await pool.query(
    "SELECT id,attempt,state FROM verification_attempts WHERE member_id=$1 ORDER BY attempt",
    [a.owner],
  );
  expect(rows.map((r) => r.state)).toEqual(["failed_capture", "pass"]);
  for (const row of rows) {
    const duplicate = simulatedChecks(row.id, "A", row.attempt);
    expect(
      await transaction(async (db) =>
        acceptVerification(await context(db, a.owner), duplicate),
      ),
    ).toBe(false);
    expect(JSON.stringify(pass)).not.toContain(row.id);
  }
  expect(
    (
      await pool.query(
        "SELECT kind FROM verification_checks WHERE member_id=$1",
        [a.owner],
      )
    ).rowCount,
  ).toBe(3);
  expect((await a.get("me/home")).gate?.eligible).toBe(true);
  await a.post("me/verification", { action: "withdraw", expected_revision: 5 });
  expect((await a.get("me/home")).gate?.eligible).toBe(false);
  expect((await a.get("me/photos")).photos[0].share_allowed).toBe(true);
});

test("M2-04 M2-05 M2-07 service withdrawal clears setup permissions and cannot restore them on re-entry", async () => {
  const a = await member("B", false);
  await complete(a);
  const first = await a.post("me/photos", add);
  await a.post("me/photos", grantLead(first.photos[0].id));
  await a.post("me/verification", { ...start, expected_revision: 2 });
  await a.post("me/values", { alignment: "important", expected_revision: 3 });
  await a.post("me/communities", join);
  await a.post("me/communities", match);
  await a.post("me/communities", share);
  await a.post("me/consents", { processing: false });
  await expect(a.get("me/photos")).rejects.toMatchObject({ status: 403 });
  await a.post("me/consents", { processing: true });
  expect(await a.get("me/photos")).toMatchObject({
    checks: { complete: false },
    alignment: null,
    photos: [{ share_allowed: false }],
  });
  expect(await a.get("me/communities")).toMatchObject({
    status: "left",
    matching: false,
    sharing: false,
  });
});
