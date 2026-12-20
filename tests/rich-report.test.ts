import { richEdit } from "./rich-fixture";
import { test, expect, beforeEach, assert } from "vitest";
import { tick } from "../apps/worker/jobs";
import { reflection } from "../packages/domain/report";
import { member, reset, apiFor, advance } from "./helpers";
import { fullReport, finishReport } from "./report-fixtures";
import { pool, transaction, context } from "../packages/db/core";
import { requestReport } from "../packages/db/report";
import { seedPool } from "../packages/db/pairing";
import { reviewedOffer } from "./connect";

beforeEach(async () => reset());

test("P0-02 immediate opted-out review queues nothing, including a repeated read", async () => {
  const { a, review } = await finishReport(["I run on Saturdays."], false);
  expect(review.review.facts).toHaveLength(1);
  expect(await a.get("me/report")).toBeNull();
  expect(await a.countRuns()).toBe(0);
});

test.each(
  [
    [],
    ["ROUTE-X."],
    ["I run on Saturdays."],
    ["I run on Saturdays. I run on Sundays."],
  ].map((answers) => ({ answers })),
)(
  "P0-02 sparse answers $answers never create contrasts or false requirements",
  async ({ answers }) => {
    const { a, review } = await finishReport(answers);
    expect(review.report?.state).toBe("queued");
    await tick();
    const report = await a.get("me/report");
    expect(report?.content?.schema_version).toBe(2);
    assert(report?.content);
    const sections = report.content.sections;
    expect(sections).toHaveLength(10);
    expect(
      sections.filter((s) => s.state === "supported").map((s) => s.key),
    ).toEqual(answers[0] === "I run on Saturdays." ? ["story"] : []);
    for (const row of sections.filter((s) => s.state === "open"))
      expect(row).toMatchObject({
        observation: null,
        evidence: [],
        edited: false,
      });
    expect(JSON.stringify(report)).not.toContain("ROUTE-X");
  },
);

test("P0-02 invalid provider section rejects the entire report and permits a clean retry", async () => {
  const { a } = await finishReport(["I run on Saturdays."]);
  await tick({
    provider: async (input) => {
      const draft = reflection(input);
      return {
        ...draft,
        sections: draft.sections?.map((s, i) =>
          i ? s : { ...s, observation: "An invented claim" },
        ),
      };
    },
  });
  expect(await a.get("me/report")).toMatchObject({
    state: "failed",
    content: null,
  });
  expect((await pool.query("SELECT FROM report_sections")).rowCount).toBe(0);
  await a.post("me/report/retry", { report_revision: 1, attempt: 1 });
  await tick();
  expect((await a.get("me/report"))?.content?.sections).toHaveLength(10);
});

test("P0-02 ten sections use live owner evidence and only confirmed requirements", async () => {
  const { a, report } = await fullReport();
  const facts = (await a.get("me/profile")).review.facts;
  expect(report.content.sections).toHaveLength(10);
  expect(
    report.content.sections.find((s) => s.key === "requirements"),
  ).toMatchObject({
    kind: "requirement",
    evidence: [{ field: "boundary", requirement: true }],
  });
  for (const section of report.content.sections) {
    expect(section.edited).toBe(false);
    expect(section.evidence.length).toBeGreaterThan(0);
    for (const e of section.evidence)
      expect(facts.find((f) => f.fact_id === e.fact_id)).toMatchObject({
        source_turn_id: e.source_turn_id,
        revision: e.source_revision,
        evidence_span: e.evidence_span,
        quote: e.quote,
      });
  }
  expect((await a.get("me/home")).report?.content).toBeNull();
  expect((await a.get("me/report/status"))?.content).toBeNull();
  for (const role of ["safety", "backup", "reviewer", "support", "organizer"]) {
    await expect(apiFor(role).get("me/report")).rejects.toMatchObject({
      status: 403,
    });
  }
  const other = await member("B", true);
  expect(await other.get("me/report")).toBeNull();
  await expect(
    other.post("me/report/sections/remove", {
      section_key: "story",
      expected_report_revision: report.report_revision,
    }),
  ).rejects.toMatchObject({ status: 409 });
  const boundary = facts.find((f) => f.field === "boundary");
  assert(boundary);
  const id = boundary.fact_id;
  await a.post("me/profile/confirm", {
    expected_profile_revision: (await a.get("me/profile")).profile_revision,
    facts: [
      {
        fact_id: id,
        strength: "preference",
        use_for_matching: false,
        share_allowed: false,
      },
    ],
  });
  expect((await a.get("me/report"))?.content).toBeNull();
  await tick();
  expect(
    (await a.get("me/report"))?.content?.sections.find(
      (s) => s.key === "requirements",
    )?.state,
  ).toBe("open");
});

test("P0-02 section revisions isolate previews, removal survives stale retries, source erasure retires edited prose", async () => {
  const { a, report } = await fullReport();
  const before = await a.get("me/profile");
  const audience = await a.get("me/profile/audience");
  const edit = {
    expected_report_revision: report.report_revision,
    text: richEdit,
    section_key: "story",
  };
  const proposed = await a.post("me/report/edits/preview", edit);
  const competing = await a.post("me/report/edits/preview", {
    ...edit,
    section_key: "communication",
  });
  const confirm = `me/report/edits/${proposed.edit_id}/confirm` as const;
  const key = crypto.randomUUID();
  const edited = await a.post(
    confirm,
    { expected_report_revision: report.report_revision },
    key,
  );
  expect(edited?.content?.sections[0]).toMatchObject({
    kind: "member",
    edited: true,
    observation: richEdit,
    question: null,
  });
  expect(edited?.content?.sections.slice(1)).toEqual(
    report.content.sections.slice(1),
  );
  await expect(
    a.post(`me/report/edits/${competing.edit_id}/confirm`, {
      expected_report_revision: report.report_revision,
    }),
  ).rejects.toMatchObject({ status: 409 });
  const remove = {
    expected_report_revision: edited?.report_revision,
    section_key: "communication",
  };
  const command = crypto.randomUUID();
  const removed = await a.post("me/report/sections/remove", remove, command);
  expect(removed?.content?.sections[2]).toMatchObject({
    state: "removed",
    evidence: [],
    observation: null,
    question: null,
  });
  expect(await a.post("me/report/sections/remove", remove, command)).toEqual(
    removed,
  );
  expect(
    await a.post(
      confirm,
      { expected_report_revision: report.report_revision },
      key,
    ),
  ).toEqual(removed);
  expect(await a.get("me/profile")).toEqual(before);
  expect(await a.get("me/profile/audience")).toEqual(audience);
  await expect(
    a.post("me/report/edits/preview", {
      ...remove,
      text: richEdit,
      expected_report_revision: removed?.report_revision,
    }),
  ).rejects.toMatchObject({ status: 409 });
  // Correct an unrelated source in a different turn, then fail the first job.
  const change = await a.post("me/edits/preview", {
    expected_profile_revision: before.profile_revision,
    text: "I can travel 35 minutes.",
  });
  const fresh = await a.post(`me/edits/${change.edit_id}/confirm`, {
    expected_profile_revision: before.profile_revision,
    fact_ids: change.changes.map((c) => c.fact_id),
  });
  await tick({ provider: async () => null });
  const failed = await a.get("me/report");
  expect(failed?.state).toBe("failed");
  await a.post("me/report/retry", {
    report_revision: failed?.report_revision,
    attempt: 1,
  });
  await tick();
  const later = await a.get("me/report");
  expect(later?.content?.sections[0].observation).toBe(richEdit);
  expect(later?.content?.sections[2].state).toBe("removed");
  await a.post("me/profile/forget", {
    expected_profile_revision: fresh.profile_revision,
    fact_id: fresh.review.facts.find((f) => f.field === "running_day")?.fact_id,
  });
  expect((await a.get("me/report"))?.content).toBeNull();
  expect(
    JSON.stringify(
      (await pool.query("SELECT passage_choices FROM report_heads")).rows,
    ),
  ).not.toContain(richEdit);
  await tick();
  const current = await a.get("me/report");
  // The remaining restaurant example can support a fresh story, but
  // neither the deleted quote nor the edit based on it can survive.
  expect(current?.content?.sections[0]).toMatchObject({
    state: "supported",
    edited: false,
    evidence: [{ quote: expect.stringContaining("I booked a table") }],
  });
  expect(JSON.stringify(current)).not.toContain(richEdit);
  expect(JSON.stringify(current)).not.toContain("I run on Saturdays");
  expect(current?.content?.sections[2].state).toBe("removed");
  await a.delete("me/report", {
    expected_report_revision: current?.report_revision,
  });
  expect(
    (
      await pool.query(
        "SELECT FROM report_heads WHERE passage_choices <> '{}'::jsonb",
      )
    ).rowCount,
  ).toBe(0);
  expect((await pool.query("SELECT FROM report_sections")).rowCount).toBe(0);
});

test("P0-02 splitting one turn to erase a private route cannot turn two clauses into a pattern", async () => {
  const { a, review } = await finishReport([
    "I booked a table a week ahead. I enjoyed an unplanned picnic. ROUTE-X.",
  ]);
  await a.post("me/profile/forget", {
    expected_profile_revision: review.profile_revision,
    fact_id: review.review.facts.find((f) => f.field === "route")?.fact_id,
  });
  await tick();
  const current = await a.get("me/report");
  expect(
    current?.content?.sections.find((s) => s.key === "blind_spots")?.state,
  ).toBe("open");
  expect(JSON.stringify(current)).not.toContain("ROUTE-X");
});

test("P0-02 replacing a source hides all content from a stalled draft and the replacement expires with its evidence", async () => {
  const { a, review } = await finishReport(["I run on Saturdays."]);
  const change = await a.post("me/edits/preview", {
    expected_profile_revision: review.profile_revision,
    text: "I run on Sundays.",
  });
  await tick({
    provider: async (evidence) => {
      await a.post(`me/edits/${change.edit_id}/confirm`, {
        expected_profile_revision: review.profile_revision,
        fact_ids: change.changes.map((c) => c.fact_id),
      });
      return reflection(evidence);
    },
  });
  expect(await a.get("me/report")).toMatchObject({
    state: "queued",
    source_changed: true,
    content: null,
  });
  await tick();
  const fresh = await a.get("me/report");
  expect(fresh?.content?.sections[0].evidence[0].quote).toContain("Sundays");
  expect(JSON.stringify(fresh)).not.toContain("Saturdays");
  await advance(90 * 86400);
  expect(await a.get("me/report")).toBeNull();
});

test("P0-02 revising one of two details in the same anecdote does not make independent examples", async () => {
  const { a, review } = await finishReport([
    "I booked a table a week ahead. I enjoyed an unplanned picnic.",
  ]);
  const change = await a.post("me/edits/preview", {
    expected_profile_revision: review.profile_revision,
    text: "I booked a table two days ahead.",
  });
  await a.post(`me/edits/${change.edit_id}/confirm`, {
    expected_profile_revision: review.profile_revision,
    fact_ids: change.changes.map((c) => c.fact_id),
  });
  await tick();
  const current = await a.get("me/report");
  expect(
    current?.content?.sections.find((s) => s.key === "blind_spots")?.state,
  ).toBe("open");
  expect(current?.content?.sections[0].evidence[0].quote).toContain(
    "two days ahead",
  );
});

test("P0-02 preview losing a source and require fresh confirmation of a corrected firm limit", async () => {
  const { a, review } = await finishReport([
    "I want commitment. I can travel 30 minutes.",
  ]);
  const fact_id = review.review.facts.find(
    (f) => f.field === "travel_limit",
  )?.fact_id;
  const firm = await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id,
        strength: "requirement",
        share_allowed: false,
        use_for_matching: false,
      },
    ],
  });
  await tick();
  const change = await a.post("me/edits/preview", {
    expected_profile_revision: firm.profile_revision,
    text: "I no longer want commitment. I can travel 45 minutes.",
  });
  expect(change.changes).toHaveLength(2);
  for (const c of change.changes)
    expect(c.affected_outputs).toContain("private_report");
  const revised = await a.post(`me/edits/${change.edit_id}/confirm`, {
    expected_profile_revision: firm.profile_revision,
    fact_ids: change.changes.map((c) => c.fact_id),
  });
  expect(revised.review.facts.find((f) => f.fact_id === fact_id)).toMatchObject(
    { strength: "requirement", confirmed: false, use_for_matching: false },
  );
  await tick();
  const sections = (await a.get("me/report"))?.content?.sections;
  for (const key of ["vision", "requirements"])
    expect(sections?.find((s) => s.key === key)?.state).toBe("open");
  await a.post("me/profile/matching", {
    expected_profile_revision: revised.profile_revision,
    changes: [{ fact_id, allowed: true }],
  });
  await tick();
  expect(
    (await a.get("me/report"))?.content?.sections.find(
      (s) => s.key === "requirements",
    )?.evidence,
  ).toMatchObject([
    { quote: expect.stringContaining("45 minutes"), requirement: true },
  ]);
});

test("P0-02 a failed report with expired sources offers no stale retry even without a worker", async () => {
  const { a } = await finishReport(["I run on Saturdays."]);
  await tick({ provider: async () => null });
  expect((await a.get("me/report"))?.next_action).toBe("retry");
  await advance(90 * 86400);
  expect(await a.get("me/report/status")).toBeNull();
  expect((await a.get("me/home")).report).toBeNull();
});

test("P0-02 private edits cannot change reviewer options or either member's live card", async () => {
  await seedPool();
  const owner = apiFor("A"),
    reviewer = apiFor("reviewer");
  // This fixture already finished intake. Seed an explicitly authorized
  // queue entry without changing the existing pool or opening a new API.
  await owner.post("me/consents", { report: true });
  await transaction(async (db) => {
    const ctx = await context(db, owner.owner);
    assert(ctx.reportAllowed);
    await requestReport(ctx);
  });
  await tick();
  const before = await reviewer.get("reviews");
  expect(
    before.pool?.options.some((option) => option.members.join("") === "AD"),
  ).toBe(true);
  const report = await owner.get("me/report");
  assert(report?.content);
  const preview = await owner.post("me/report/edits/preview", {
    section_key: "story",
    expected_report_revision: report.report_revision,
    text: richEdit,
  });
  const saved = await owner.post(`me/report/edits/${preview.edit_id}/confirm`, {
    expected_report_revision: report.report_revision,
  });
  assert(saved?.content);
  expect(saved.content.sections[0].observation).toBe(richEdit);
  expect(await reviewer.get("reviews")).toEqual(before);
  const { a, d, proposal } = await reviewedOffer();
  const path = `proposals/${proposal.id}` as const;
  const visible = async () =>
    Promise.all([a.get(path), d.get(path), reviewer.get("reviews")]);
  const cards = await visible();
  expect(cards[1].card).toBeTruthy();
  expect(JSON.stringify(cards)).not.toContain(richEdit);
  await owner.post("me/report/sections/remove", {
    section_key: "story",
    expected_report_revision: saved.report_revision,
  });
  expect(await visible()).toEqual(cards);
});
