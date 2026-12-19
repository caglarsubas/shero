import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { claim, deliver, sweep, tick } from "../apps/worker/jobs";
import { pool } from "../packages/db/core";
import { reflection, validateDraft } from "../packages/domain/report";
import type { Evidence, Report } from "../packages/contracts/report";
import { advance, apiFor, member, reset } from "./helpers";

beforeEach(async () => reset());
type Client = Awaited<ReturnType<typeof member>>;
async function report(api: Client): Promise<Report> {
  const current = await api.get("me/report");
  if (!current) throw new Error("EXPECTED_REPORT");
  return current;
}
const first = { report_revision: 1, attempt: 1 };

async function finish(
  text = "I run on Saturdays. On Sundays I work. I can travel 20 minutes.",
) {
  const api = await member("A", true);
  const interview = await api.post("interviews", {});
  const path = `interviews/${interview.id}`;
  const turn = await api.post(`${path}/turns`, {
    mode: "text",
    text,
    client_turn_id: randomUUID(),
  });
  await api.post(`${path}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: true,
  });
  return api;
}

async function counts() {
  const {
    rows: [row],
  } = await pool.query(`
    select (select count(*)::int from outbox where event_type='report.requested') jobs,
           (select count(*)::int from job_effects where effect_type='report.completed') effects,
           (select count(*)::int from report_sections) published`);
  return row;
}

function runWorker(mode: "health" | "crash" | "restart") {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "apps/worker/index.ts",
        mode === "health" ? "--health" : "--once",
      ],
      {
        env: {
          ...process.env,
          SHERO_REPORT_DELAY_MS: mode === "crash" ? "300" : "0",
          SHERO_REPORT_FAILURE: "0",
        },
        timeout: 12_000,
      },
    );
    let log = "";
    child.stdout.on("data", (chunk) => {
      log += chunk.toString();
      // A committed checking stage means the provider has already returned.
      if (mode === "crash" && log.includes("report checking"))
        child.kill("SIGKILL");
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      const ok =
        mode === "crash"
          ? signal === "SIGKILL" && log.includes("report checking")
          : code === 0 &&
            log.includes(
              mode === "health" ? "worker healthy" : "report checking",
            );
      if (ok) resolve();
      else reject(new Error(`WORKER_PROCESS_${mode}_${signal ?? code}`));
    });
  });
}

test("M0-01 M0-03 M1-06 real worker killed after response reclaims its lease, double delivery has one effect", async () => {
  const api = await finish();
  await runWorker("health");
  expect(await counts()).toEqual({ jobs: 1, effects: 0, published: 0 });
  await runWorker("crash");
  expect((await report(api)).state).toBe("checking");
  expect(await claim()).toBeNull();
  await advance(30);
  await runWorker("restart");
  await runWorker("health");
  expect(await tick()).toBe(false);
  expect((await report(api)).state).toBe("ready");
  expect(await counts()).toEqual({ jobs: 1, effects: 1, published: 1 });
});

test("M0-03 simultaneous claims and duplicate delivery of one lease only publish once", async () => {
  const api = await finish();
  const jobs = (await Promise.all([claim(), claim()])).filter(
    (x) => x !== null,
  );
  expect(jobs).toHaveLength(1);
  const [job] = jobs;
  await deliver(job);
  await deliver(job);
  expect((await report(api)).state).toBe("ready");
  expect(await counts()).toEqual({ jobs: 1, effects: 1, published: 1 });
});

test("M0-03 graceful stop during an adapter delay hands off immediately", async () => {
  const api = await finish();
  const controller = new AbortController();
  await tick({
    delayMs: 180_000,
    signal: controller.signal,
    onStage() {
      controller.abort();
    },
  });
  expect((await report(api)).state).toBe("assembling");
  expect(await tick()).toBe(true);
  expect((await report(api)).state).toBe("ready");
});

test("M1-04 persisted stages, owner-only report, no ranking effect or private provider input", async () => {
  const api = await finish("I run on Saturdays. ROUTE-X. I want children.");
  const other = await member("B", true);
  const profile = await api.get("me/profile");
  const stages: string[] = [];
  let sent: Evidence[] = [];
  await tick({
    async onStage(stage) {
      const current = await report(api);
      expect(current).toMatchObject({
        state: stage,
        content: null,
        next_action: "wait",
      });
      stages.push(stage);
    },
    async provider(input) {
      sent = input;
      return reflection(input);
    },
  });
  expect(stages).toEqual(["assembling", "drafting", "checking"]);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    quote: "I run on Saturdays",
    field: "running_day",
  });
  expect(JSON.stringify(sent)).not.toMatch(/ROUTE-X|children/i);
  expect(await report(api)).toMatchObject({
    state: "ready",
    content: { quote: "I run on Saturdays", edited: false },
  });
  expect(await report(apiFor("A"))).toEqual(await report(api));
  expect(await api.get("me/profile")).toEqual(profile);
  expect(await other.get("me/report")).toBeNull();
  await expect(apiFor("reviewer").get("me/report")).rejects.toMatchObject({
    status: 403,
  });
  await expect(other.post("me/report/retry", first)).rejects.toMatchObject({
    status: 409,
  });
  await expect(
    other.delete("me/report", { expected_report_revision: 1 }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    other.post("me/report/edits/preview", {
      expected_report_revision: 1,
      text: "A different answer.",
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await report(api)).state).toBe("ready");
  const events = await pool.query("select * from outbox");
  expect(JSON.stringify(events.rows)).not.toMatch(
    /ROUTE-X|children|Saturdays/i,
  );
});

// Pause inside a provider, outside transactions. Keep assertions in the test
// process so the worker cannot mistake a failed assertion for a provider fault.
async function stall() {
  let accept!: () => void;
  let resume!: () => void;
  const accepted = new Promise<void>((resolve) => {
    accept = resolve;
  });
  const pending = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const worker = tick({
    async provider(evidence) {
      accept();
      await pending;
      return reflection(evidence);
    },
  });
  await Promise.race([
    accepted,
    worker.then(() => {
      throw new Error("PROVIDER_NOT_CALLED");
    }),
  ]);
  return async () => {
    resume();
    await worker;
  };
}

test("M1-05 CR-12 at 89/90/180, concurrent retry creates one successor, old provider returns last", async () => {
  const api = await finish();
  const profile = await api.get("me/profile");
  const release = await stall();
  // Even a worker whose lease extends past the deadline cannot hold the
  // member in progress or displace their explicit retry.
  await pool.query(
    "update job_leases set expires_at=expires_at+interval '180 seconds'",
  );
  await advance(89);
  expect(await report(api)).toMatchObject({
    state: "drafting",
    elapsed_seconds: 89,
    delayed: false,
  });
  await advance(1);
  expect(await report(api)).toMatchObject({
    state: "drafting",
    elapsed_seconds: 90,
    delayed: true,
  });
  expect(await api.get("me/profile")).toEqual(profile);
  await expect(api.post("me/report/retry", first)).rejects.toMatchObject({
    status: 409,
  });
  await advance(90);
  expect(await report(api)).toMatchObject({
    state: "timed_out",
    elapsed_seconds: 180,
    next_action: "retry",
    content: null,
  });
  const retries = await Promise.all([
    api.post("me/report/retry", first),
    api.post("me/report/retry", first),
  ]);
  for (const r of retries)
    expect(r).toMatchObject({
      state: "queued",
      attempt: 2,
      elapsed_seconds: 0,
    });
  await tick();
  await release();
  expect(await report(api)).toMatchObject({
    state: "ready",
    attempt: 2,
    content: { quote: "I run on Saturdays" },
  });
  expect(await counts()).toEqual({ jobs: 2, effects: 2, published: 1 });
  const { rows } = await pool.query(
    "select state from report_runs order by attempt",
  );
  expect(rows).toEqual([{ state: "timed_out" }, { state: "ready" }]);
});

test("M0-03 M1-06 stale lease cannot publish under the same attempt after a second worker claims it", async () => {
  const api = await finish();
  const release = await stall();
  await advance(30);
  const replacement = await claim();
  if (!replacement) throw new Error("MISSING_RECLAIM");
  await release();
  expect(await report(api)).toMatchObject({
    state: "drafting",
    content: null,
    attempt: 1,
  });
  await deliver(replacement);
  expect(await report(api)).toMatchObject({ state: "ready", attempt: 1 });
  expect(await counts()).toEqual({ jobs: 1, effects: 1, published: 1 });
});

test.each(["claim", "sweep", "publish"])(
  "M1-05 deadline enforced on %s even with no member read",
  async (mode) => {
    await finish();
    if (mode === "publish") {
      await tick({
        async onStage(stage) {
          if (stage === "checking") await advance(180);
        },
      });
    } else {
      await advance(180);
      if (mode === "claim") expect(await claim()).toBeNull();
      else await sweep();
    }
    expect((await pool.query("select state from report_runs")).rows).toEqual([
      { state: "timed_out" },
    ]);
    expect(await counts()).toEqual({ jobs: 1, effects: 1, published: 0 });
  },
);

test("M1-06 adapter failure, invalid model draft and explicit retries preserve first failure", async () => {
  const api = await finish();
  await tick({
    async provider() {
      throw new Error("SIMULATED");
    },
  });
  expect(await report(api)).toMatchObject({
    state: "failed",
    next_action: "retry",
    content: null,
  });
  await api.post("me/report/retry", first);
  await tick({
    async provider(evidence) {
      return { ...reflection(evidence), observation: "You run on Sundays." };
    },
  });
  expect(await report(api)).toMatchObject({
    state: "failed",
    attempt: 2,
    content: null,
  });
  await api.post("me/report/retry", { report_revision: 1, attempt: 2 });
  await tick();
  expect(await report(api)).toMatchObject({ state: "ready", attempt: 3 });
  expect(
    (await pool.query("select state from report_runs order by attempt")).rows,
  ).toEqual([{ state: "failed" }, { state: "failed" }, { state: "ready" }]);
  expect(await counts()).toEqual({ jobs: 3, effects: 3, published: 1 });
});

test("M1-08 CR-06 CR-07 report writer rejects changed day, merged number, extra keys, unsupported quote", () => {
  const source: Evidence[] = [
    {
      field: "running_day",
      quote: "I run on Saturdays",
      source_turn_id: randomUUID(),
      evidence_span: { start: 0, end: 18 },
    },
  ];
  const draft = reflection(source);
  expect(validateDraft(draft, source)).toEqual(draft);
  for (const bad of [
    { ...draft, observation: "You always run on Sundays." },
    {
      ...draft,
      observation: "A 45-minute commute and 20-minute date mean 65 minutes.",
    },
    { ...draft, evidence: { ...source[0], quote: "I run on Sundays" } },
    { ...draft, evidence: { ...source[0], source_turn_id: randomUUID() } },
    { ...draft, share_allowed: true },
  ])
    expect(validateDraft(bad, source)).toBeNull();
});

test("M1-06 CR-14 correction in flight supersedes old evidence, later correction hides a ready draft", async () => {
  const api = await finish("I can travel 20 minutes.");
  const correct = async (minutes: number) => {
    const { profile_revision } = await api.get("me/profile");
    const preview = await api.post("me/edits/preview", {
      expected_profile_revision: profile_revision,
      text: `I can travel ${minutes} minutes.`,
    });
    await api.post(`me/edits/${preview.edit_id}/confirm`, {
      expected_profile_revision: profile_revision,
      fact_ids: [preview.changes[0].fact_id],
    });
  };
  const release = await stall();
  await correct(30);
  await release();
  expect(await report(api)).toMatchObject({
    state: "queued",
    report_revision: 2,
    source_changed: true,
    content: null,
  });
  expect(await counts()).toEqual({ jobs: 2, effects: 1, published: 0 });
  await tick();
  expect((await report(api)).content?.quote).toContain("30");
  await correct(40);
  expect(await report(api)).toMatchObject({
    report_revision: 3,
    content: null,
  });
  expect((await counts()).published).toBe(0);
  await tick();
  expect((await report(api)).content?.quote).toContain("40");
});

test("M1-04 M1-07 CR-11 private preview, edit and replay leave the profile alone", async () => {
  const api = await finish();
  await tick();
  const before = await report(api);
  const profile = await api.get("me/profile");
  const expected = { expected_report_revision: 1 };
  const text = "I like to have time to myself.";
  const preview = await api.post("me/report/edits/preview", {
    ...expected,
    text,
  });
  expect(preview).toMatchObject({
    before: before.content?.observation,
    after: text,
  });
  expect(await report(api)).toEqual(before);
  const path = `me/report/edits/${preview.edit_id}/confirm`;
  const key = randomUUID();
  await api.post(path, expected, key);
  await api.post(path, expected, key);
  await expect(api.post(path, expected)).rejects.toMatchObject({ status: 409 });
  expect(await report(api)).toMatchObject({
    report_revision: 2,
    content: { edited: true, observation: text, quote: before.content?.quote },
  });
  expect(await api.get("me/profile")).toEqual(profile);
  await expect(api.delete("me/report", expected)).rejects.toMatchObject({
    status: 409,
  });
  await api.delete("me/report", { expected_report_revision: 2 });
  expect(await api.get("me/report")).toBeNull();
  await expect(api.post(path, expected, key)).rejects.toMatchObject({
    status: 403,
  });
  expect((await counts()).published).toBe(0);
});

test("M1-06 CR-14 delete while provider runs, late result and later edits cannot regenerate", async () => {
  const api = await finish("I can travel 20 minutes.");
  const release = await stall();
  await api.delete("me/report", { expected_report_revision: 1 });
  await release();
  const { profile_revision } = await api.get("me/profile");
  const preview = await api.post("me/edits/preview", {
    expected_profile_revision: profile_revision,
    text: "I can travel 30 minutes.",
  });
  await api.post(`me/edits/${preview.edit_id}/confirm`, {
    expected_profile_revision: profile_revision,
    fact_ids: [preview.changes[0].fact_id],
  });
  expect(await api.get("me/report")).toBeNull();
  expect(await tick()).toBe(false);
  expect(await counts()).toEqual({ jobs: 1, effects: 1, published: 0 });
});

test("M1-04 sparse draft has no manufactured quotation", async () => {
  const api = await finish("ROUTE-X.");
  await tick();
  expect(await report(api)).toMatchObject({
    state: "ready",
    content: { quote: null },
  });
});

test("M1-06 CR-14 withdrawal before dispatch prevents even a synthetic provider call", async () => {
  const api = await finish();
  let calls = 0;
  await tick({
    async onStage(stage) {
      if (stage === "assembling")
        await api.post("me/consents", { report: false });
    },
    async provider(input) {
      calls++;
      return reflection(input);
    },
  });
  expect(calls).toBe(0);
  expect(await api.get("me/report")).toBeNull();
  expect(await counts()).toEqual({ jobs: 1, effects: 1, published: 0 });
});

test("M1-06 CR-14 forgetting the only source during generation erases evidence from the successor", async () => {
  const api = await finish("I run on Saturdays.");
  const release = await stall();
  const profile = await api.get("me/profile");
  await api.post("me/profile/forget", {
    fact_id: profile.review.facts[0].fact_id,
    expected_profile_revision: profile.profile_revision,
  });
  await release();
  expect(await report(api)).toMatchObject({
    state: "queued",
    content: null,
    source_changed: true,
  });
  await tick();
  expect(await report(api)).toMatchObject({
    state: "ready",
    content: { quote: null },
  });
  expect(
    (await pool.query("select 1 from turns where member_id=$1", [api.owner]))
      .rowCount,
  ).toBe(0);
});

test("M1-04 CR-14 preview expires, sensitive text is rejected and expired evidence is inaccessible before sweep", async () => {
  const api = await finish();
  await tick();
  const expected = { expected_report_revision: 1 };
  await expect(
    api.post("me/report/edits/preview", {
      ...expected,
      text: "A health diagnosis.",
    }),
  ).rejects.toMatchObject({ status: 422 });
  const p = await api.post("me/report/edits/preview", {
    ...expected,
    text: "One idea of my own.",
  });
  await advance(600);
  await expect(
    api.post(`me/report/edits/${p.edit_id}/confirm`, expected),
  ).rejects.toMatchObject({ status: 409 });
  await advance(90 * 86400 - 600);
  expect(await api.get("me/report")).toBeNull();
  await sweep();
  expect((await counts()).published).toBe(0);
  expect((await pool.query("select 1 from report_previews")).rowCount).toBe(0);
});
