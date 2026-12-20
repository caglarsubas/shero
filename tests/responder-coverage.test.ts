import { beforeEach, expect, test } from "vitest";
import { apiFor, advance, reset, start } from "./helpers";
import { connect, offered } from "./connect";
import { pool } from "../packages/db/core";
import { dispatchContact } from "../packages/db/contact";
import { dispatchProposal } from "../packages/db/proposals";

beforeEach(async () => reset());

const primary = apiFor("safety"),
  support = apiFor("support");
function coverage(
  expected_revision: number,
  primary: boolean,
  backup: boolean,
) {
  return support.post("operations", {
    action: "coverage",
    primary,
    backup,
    expected_revision,
  });
}
function resume(expected_revision: number) {
  return support.post("operations", { action: "resume", expected_revision });
}

test("P0-03 an absent primary loses an urgent case and its selected evidence without resetting the deadline", async () => {
  const { a, d, id } = await connect();
  await d.post("me/consents", { alerts: true });
  const chat = `connections/${id}/messages` as const;
  await a.post(chat, { text: "Keep this out" });
  await a.post(chat, { text: "Selected for the case" });
  expect((await pool.query("SELECT FROM messages WHERE alert")).rowCount).toBe(
    2,
  );
  const { messages } = await a.get(`connections/${id}/evidence`);
  const receipt = await a.post("safety/reports", {
    connection_id: id,
    category: "scam",
    message_ids: [messages[1].id],
  });
  const path = `operations/cases/${receipt.id}` as const,
    details = `safety/cases/${receipt.id}` as const;
  const urgent = await primary.post(path, {
    action: "urgent",
    reason: "danger",
    expected_revision: 0,
  });
  expect(urgent).toMatchObject({
    service_open: false,
    unresolved: true,
    tasks: [{ revision: 1, urgent_reason: "danger" }],
  });
  await advance(1200);
  await coverage(1, false, true);
  expect((await primary.get("operations")).tasks).toEqual([]);
  await expect(primary.get(details)).rejects.toMatchObject({ status: 404 });
  await expect(
    primary.post(path, { action: "acknowledge", expected_revision: 1 }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(support.get(details)).rejects.toMatchObject({ status: 403 });
  await expect(d.get(details)).rejects.toMatchObject({ status: 403 });
  await expect(d.post(chat, { text: "During stop" })).rejects.toMatchObject({
    code: "SERVICE_PAUSED",
  });
  await dispatchContact();
  expect((await d.get(chat)).messages).toEqual([]);
  expect(
    (
      await pool.query(
        "SELECT FROM messages WHERE alert OR suppressed_at IS NULL",
      )
    ).rowCount,
  ).toBe(0);
  const backup = apiFor("backup");
  expect(await backup.get("operations")).toMatchObject({
    responder: "backup",
    tasks: [{ revision: 2, due_at: urgent.tasks?.[0].due_at, overdue: false }],
  });
  const detail = await backup.get(details);
  expect(detail.messages).toHaveLength(1);
  expect(detail.messages[0].text).toBe("Selected for the case");
  await advance(2400);
  expect((await backup.get("operations")).tasks).toMatchObject([
    { overdue: true },
  ]);
  await backup.post(path, { action: "acknowledge", expected_revision: 2 });
  await coverage(2, true, true);
  await expect(resume(3)).rejects.toMatchObject({ code: "COVERAGE_REQUIRED" });
  await backup.post(path, { action: "resolve", expected_revision: 3 });
  expect((await resume(3)).service_open).toBe(true);
  const appeal = `operations/appeals/${receipt.id}` as const;
  await a.post(appeal, { expected_revision: 4 });
  expect((await support.get("operations")).service_open).toBe(false);
  await expect(primary.get(details)).rejects.toMatchObject({ status: 404 });
  await backup.post(path, { action: "uphold", expected_revision: 5 });
  expect((await a.get("operations/appeals")).reports).toEqual([
    { id: receipt.id, revision: 6, state: "upheld" },
  ]);
  expect((await resume(5)).service_open).toBe(true);
  expect((await d.get(chat)).messages).toEqual([]);
  expect(
    (
      await pool.query(
        "SELECT previous_responder,responder_id,case_revision FROM safety_assignments_log WHERE case_id=$1 ORDER BY case_revision",
        [receipt.id],
      )
    ).rows,
  ).toEqual([
    { previous_responder: null, responder_id: primary.owner, case_revision: 0 },
    {
      previous_responder: primary.owner,
      responder_id: backup.owner,
      case_revision: 2,
    },
  ]);
  expect(
    (
      await pool.query(
        "SELECT responder_id FROM safety_case_access WHERE case_id=$1 AND action='open'",
        [receipt.id],
      )
    ).rows,
  ).toEqual([{ responder_id: backup.owner }]);
});

test("P0-03 new reports reach the backup during primary absence, even while outreach is stopped", async () => {
  const { a } = await offered();
  await coverage(0, false, true);
  const { id } = await a.post("safety/reports", { category: "impersonation" });
  expect((await primary.get("safety/cases")).cases).toEqual([]);
  const backup = apiFor("backup");
  await expect(
    primary.post("operations", {
      action: "coverage",
      primary: true,
      backup: true,
      expected_revision: 1,
    }),
  ).rejects.toMatchObject({ status: 403 });
  const urgent = await backup.post(`operations/cases/${id}`, {
    action: "urgent",
    reason: "underage",
    expected_revision: 0,
  });
  expect(urgent).toMatchObject({
    mode: "incident",
    unresolved: true,
    service_open: false,
    tasks: [{ state: "open", revision: 1, urgent_reason: "underage" }],
  });
  expect(await dispatchProposal()).toBe(true);
  expect(await dispatchProposal()).toBe(true);
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
  expect(
    (
      await pool.query(
        "SELECT FROM job_effects WHERE effect_type='proposal.suppressed'",
      )
    ).rowCount,
  ).toBe(2);
  await a.post("blocks", { actor: "D", blocked: true });
  await a.delete("me", { confirm: true });
  expect((await backup.get(`safety/cases/${id}`)).category).toBe(
    "impersonation",
  );
  await expect(backup.get("operations/metrics")).rejects.toMatchObject({
    status: 403,
  });
});

test("P0-03 no responder means sealed intake until coverage returns, without extending time", async () => {
  const { id } = await apiFor("B").post("safety/reports", {
    category: "harassment",
  });
  await coverage(0, false, false);
  const added = await apiFor("A").post("safety/reports", { category: "other" });
  expect((await primary.get("safety/cases")).cases).toEqual([]);
  const backup = apiFor("backup");
  expect((await backup.get("safety/cases")).cases).toEqual([]);
  expect(await support.get("operations")).not.toHaveProperty("tasks");
  await advance(86400);
  await coverage(1, false, true);
  const serving = await backup.get("operations");
  expect(serving.tasks).toHaveLength(2);
  expect(serving.tasks?.map((t) => t.id).sort()).toEqual([id, added.id].sort());
  expect(
    serving.tasks?.every(
      (t) => t.overdue && Date.parse(t.due_at) === Date.parse(start) + 86400000,
    ),
  ).toBe(true);
  await expect(resume(2)).rejects.toMatchObject({ code: "COVERAGE_REQUIRED" });
});

test("P0-03 a suspended responder cannot satisfy coverage or silently restart queued outreach", async () => {
  const { a } = await offered();
  const { id } = await a.post("safety/reports", { category: "other" });
  await pool.query("UPDATE members SET suspended=true WHERE actor='safety'");
  expect(await support.get("operations")).toMatchObject({
    mode: "coverage",
    primary: false,
    backup: true,
    service_open: false,
  });
  expect((await apiFor("backup").get("operations")).tasks).toMatchObject([
    { id },
  ]);
  await expect(coverage(1, true, true)).rejects.toMatchObject({
    code: "COVERAGE_REQUIRED",
  });
  await pool.query("UPDATE members SET suspended=false WHERE actor='safety'");
  expect((await support.get("operations")).service_open).toBe(false);
  expect((await coverage(1, true, true)).service_open).toBe(false);
  expect((await resume(2)).service_open).toBe(true);
  await dispatchProposal();
  await dispatchProposal();
  expect((await pool.query("SELECT FROM proposal_deliveries")).rowCount).toBe(
    0,
  );
});
