import { beforeEach, expect, test } from "vitest";
import { dispatchContact } from "../packages/db/contact";
import { pool, transaction } from "../packages/db/core";
import { connect } from "./connect";
import { apiFor, reset } from "./helpers";

beforeEach(async () => {
  await reset();
});
const safety = apiFor("safety");

test("M4-02 MK-10 block commits before dispatch, queued contact disappears, reporting still works after closure", async () => {
  const { id, a, d } = await connect();
  const chat = `connections/${id}/messages` as const;
  const evidence = `connections/${id}/evidence` as const;
  await a.post("me/consents", { alerts: true });
  await d.post(chat, { text: "Delivered and selected" });
  expect(await dispatchContact()).toBe(true);
  await d.post(chat, { text: "Private and unselected" });
  expect(await dispatchContact()).toBe(true);
  await a.post(chat, { text: "Selected reply" });
  expect(await dispatchContact()).toBe(true);
  const sent = await d.post(chat, { text: "Hold and suppress" });
  const held = sent.messages[3].id;
  const options = await a.get(evidence);
  expect(options.messages.map((m) => m.text)).toEqual([
    "Delivered and selected",
    "Private and unselected",
    "Selected reply",
  ]);
  await expect(
    a.post("safety/reports", {
      category: "scam",
      connection_id: id,
      message_ids: [held],
      block_now: true,
    }),
  ).rejects.toMatchObject({ code: "INVALID_SELECTION" });
  expect((await a.get("me/controls")).blocked).toEqual([]);
  expect(
    (await pool.query("SELECT count(*)::int AS n FROM safety_reports")).rows[0]
      .n,
  ).toBe(0);
  await a.post("blocks", { actor: "D", blocked: true });
  await dispatchContact();
  const queued = await pool.query(
    "SELECT delivered_at,suppressed_at,alert FROM messages WHERE id=$1",
    [held],
  );
  expect(queued.rows).toEqual([
    { delivered_at: null, suppressed_at: expect.any(Date), alert: false },
  ]);
  expect((await a.get("me/controls")).inbox).toEqual([]);
  expect((await a.get("me/connections")).connections[0].closed).toBe(true);
  await expect(d.post(chat, { text: "Cannot deliver" })).rejects.toMatchObject({
    code: "CONNECTION_CLOSED",
  });
  expect(await a.get(evidence)).toEqual(options);
  expect((await d.get(evidence)).messages.at(-1)).toMatchObject({
    id: held,
    mine: true,
  });
  await expect(
    a.post("safety/reports", {
      category: "scam",
      connection_id: id,
      message_ids: [held],
    }),
  ).rejects.toMatchObject({ code: "INVALID_SELECTION" });
  const receipt = await a.post("safety/reports", {
    category: "scam",
    connection_id: id,
    message_ids: [options.messages[2].id, options.messages[0].id],
  });
  const list = await safety.get("safety/cases");
  expect(list.cases).toEqual([
    { id: receipt.id, category: "scam", submitted_at: expect.any(String) },
  ]);
  const detail = await safety.get(`safety/cases/${receipt.id}`);
  expect(detail).toEqual({
    ...list.cases[0],
    messages: [
      {
        position: 1,
        text: "Delivered and selected",
        reporter: false,
        sent_at: expect.any(String),
      },
      {
        position: 2,
        text: "Selected reply",
        reporter: true,
        sent_at: expect.any(String),
      },
    ],
  });
  expect(
    (await pool.query("SELECT count(*)::int AS n FROM case_evidence")).rows[0]
      .n,
  ).toBe(2);
  const { rows: audit } = await pool.query("SELECT * FROM safety_case_access");
  expect(audit).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        action: "list",
        case_id: null,
        responder_id: safety.owner,
      }),
      expect.objectContaining({
        action: "open",
        case_id: receipt.id,
        responder_id: safety.owner,
      }),
    ]),
  );
  expect(JSON.stringify(audit)).not.toMatch(/selected|Private|scam|suppress/);
});

test("M4-02 selection must belong to this participant and thread, and reports never expose private choices to the other participant", async () => {
  const { a, d, id } = await connect();
  const outsider = apiFor("C");
  const chat = `connections/${id}/messages` as const;
  const path = `connections/${id}/evidence` as const;
  const { messages } = await a.post(chat, { text: "Self-authored example" });
  const body = {
    connection_id: id,
    category: "harassment",
    message_ids: [messages[0].id],
  };
  await expect(outsider.get(path)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(outsider.post("safety/reports", body)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(
    a.post("safety/reports", {
      ...body,
      message_ids: [messages[0].id, crypto.randomUUID()],
    }),
  ).rejects.toMatchObject({ code: "INVALID_SELECTION" });
  for (const change of [
    { message_ids: [messages[0].id, messages[0].id] },
    { text: "Invent evidence" },
    { reported_id: outsider.owner },
    { sender_id: d.owner },
    { assigned_to: safety.owner },
    { message_ids: [1] },
    { block_now: "true" },
    { category: "unsupported" },
  ])
    await expect(
      a.post("safety/reports", { ...body, ...change }),
    ).rejects.toMatchObject({ code: "INVALID_FIELDS" });
  const before = [
    await d.get(chat),
    await d.get("me/connections"),
    await d.get("me/controls"),
  ];
  const key = crypto.randomUUID();
  const first = await a.post("safety/reports", body, key);
  expect(await a.post("safety/reports", body, key)).toEqual(first);
  expect((await safety.get("safety/cases")).cases).toHaveLength(1);
  expect([
    await d.get(chat),
    await d.get("me/connections"),
    await d.get("me/controls"),
  ]).toEqual(before);
  expect(await d.get(path)).toEqual({ connection_id: id, messages: [] });
  for (const actor of [
    a,
    d,
    outsider,
    apiFor("support"),
    apiFor("reviewer"),
    apiFor("organizer"),
  ]) {
    await expect(actor.get("safety/cases")).rejects.toMatchObject({
      code: "ACCESS_DENIED",
    });
    await expect(actor.get(`safety/cases/${first.id}`)).rejects.toMatchObject({
      code: "ACCESS_DENIED",
    });
  }
  await expect(safety.get(chat)).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
  await expect(safety.get(path)).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
});

test("M4-02 safety access is rechecked on every open and its SQL role cannot query live chat, reports, raw evidence or profile records", async () => {
  const { a, id } = await connect();
  const receipt = await a.post("safety/reports", {
    category: "other",
    connection_id: id,
  });
  const path = `safety/cases/${receipt.id}` as const;
  expect((await safety.get(path)).messages).toEqual([]);
  await pool.query("UPDATE safety_cases SET assigned_to=NULL WHERE id=$1", [
    receipt.id,
  ]);
  expect(await safety.get("safety/cases")).toEqual({ cases: [] });
  await expect(safety.get(path)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await pool.query("UPDATE safety_cases SET assigned_to=$1 WHERE id=$2", [
    safety.owner,
    receipt.id,
  ]);
  await pool.query("UPDATE members SET suspended=true WHERE id=$1", [
    safety.owner,
  ]);
  await expect(safety.get(path)).rejects.toMatchObject({
    code: "ACCESS_DENIED",
  });
  await transaction(async (db) => {
    await db.query("SELECT set_config('shero.responder',$1,true)", [
      safety.owner,
    ]);
    await db.query("SET LOCAL ROLE shero_safety_reader");
    expect(
      (await db.query("SELECT * FROM assigned_safety_cases")).rows,
    ).toEqual([]);
    for (const table of [
      "messages",
      "facts",
      "turns",
      "members",
      "safety_reports",
      "safety_cases",
      "case_evidence",
      "safety_case_access",
      "report_runs",
    ]) {
      const access = await db.query(
        "SELECT has_table_privilege(current_user,$1,'SELECT') AS permitted",
        [table],
      );
      expect(access.rows[0].permitted).toBe(false);
    }
  });
});

test("M4-02 optional immediate block and the selected evidence snapshot survive retries and erasure of the chat", async () => {
  const { a, d, id } = await connect();
  const chat = `connections/${id}/messages` as const;
  await d.post(chat, { text: "Never retained" });
  await dispatchContact();
  await a.post(chat, { text: "Retained by explicit selection" });
  const own = await a.get(`connections/${id}/evidence`);
  const body = {
    category: "impersonation",
    connection_id: id,
    message_ids: [own.messages[1].id],
    block_now: true,
  };
  const key = crypto.randomUUID();
  const report = await a.post("safety/reports", body, key);
  expect((await a.get("me/controls")).blocked).toEqual(["D"]);
  expect((await a.get("me/connections")).connections[0].closed).toBe(true);
  await dispatchContact();
  expect(await a.post("safety/reports", body, key)).toEqual(report);
  await d.delete("me", { confirm: true });
  await a.delete("me", { confirm: true });
  expect((await pool.query("SELECT * FROM messages")).rows).toEqual([]);
  const record = await safety.get(`safety/cases/${report.id}`);
  expect(record.messages).toEqual([
    {
      position: 1,
      reporter: true,
      text: "Retained by explicit selection",
      sent_at: expect.any(String),
    },
  ]);
  expect(JSON.stringify(record)).not.toContain("Never retained");
});
