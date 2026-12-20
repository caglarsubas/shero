import { mkdir, readFile, writeFile } from "node:fs/promises";
import { arch, cpus, platform, release } from "node:os";
import { chromium, type Browser, type Page } from "@playwright/test";
import { tick } from "../apps/worker/jobs";
import { pool } from "../packages/db/core";
import { distribution } from "../packages/domain/latency";
import { reportVersion } from "../packages/providers/report";
import { member, reset } from "./helpers";
import { finishReport } from "./report-fixtures";
import { richAnswers } from "./rich-fixture";
import { enter, startWeb, startWorker, stop } from "./services";

type Measurement = {
  review: number | null;
  delivery: number | null;
  publication: number | null;
  state: string;
  retries: number;
};
async function instrument(page: Page) {
  await page.evaluate(() => {
    if (document.hidden) throw new Error("BACKGROUND_PAGE");
    document.addEventListener(
      "click",
      () => {
        performance.mark("finish");
        const observer = new MutationObserver(() => {
          if (
            !performance.getEntriesByName("review").length &&
            document.querySelector('[data-testid="confirm-fact"]:enabled')
          ) {
            performance.mark("review");
          }
          if (
            document.querySelector(
              '[data-testid="report-state"][data-state="ready"]',
            )
          ) {
            performance.mark("delivered");
            observer.disconnect();
          }
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
        });
      },
      { capture: true, once: true },
    );
  });
}

async function finish(
  page: Page,
  owner: string,
  enabled: boolean,
  offline: boolean,
): Promise<Measurement> {
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page
    .waitForFunction(
      () => performance.getEntriesByName("review").length > 0,
      null,
      { timeout: 10000 },
    )
    .catch(() => null);
  if (enabled && !offline)
    await page
      .waitForFunction(
        () =>
          document.querySelector(
            '[data-state="ready"],[data-state="failed"],[data-state="timed_out"]',
          ),
        null,
        { timeout: 185000 },
      )
      .catch(() => null);
  const times = await page.evaluate(() => {
    if (document.hidden) throw new Error("BACKGROUND_PAGE");
    const [review, delivery] = ["review", "delivered"].map((name) =>
      performance.getEntriesByName(name).length
        ? Math.round(
            performance.measure("elapsed", "finish", name).duration * 10,
          ) / 10
        : null,
    );
    return { review, delivery };
  });
  const { rows } = await pool.query(
    `SELECT state,origin,schema_version,(select jsonb_array_length(passages) from report_sections where run_id=report_runs.id) AS sections,
    EXISTS(SELECT 1 FROM permissions p WHERE p.member_id=$1 AND p.purpose='report' AND p.allowed) AS allowed,
    round(extract(epoch FROM (ready_at-started_at))*1000,1)::float AS ms
    FROM report_runs WHERE member_id=$1`,
    [owner],
  );
  if (!enabled && rows.length) throw new Error("UNREQUESTED_REPORT");
  const run = rows.find((r) => r.origin === "finish");
  if (
    run?.state === "ready" &&
    (run.schema_version !== 2 || run.sections !== 10)
  )
    throw new Error("INCOMPLETE_PUBLICATION");
  if (offline && run?.state !== "queued") throw new Error("EXPECTED_QUEUED");
  return {
    ...times,
    publication: run?.state === "ready" ? run.ms : null,
    state:
      run?.state === "superseded" && !run.allowed
        ? "withdrawn"
        : (run?.state ?? (enabled ? "missing" : "off")),
    retries: rows.filter((r) => r.origin === "retry").length,
  };
}

async function group(browser: Browser, enabled: boolean, offline = false) {
  await reset(true); // no frozen clock, fresh, marked test database
  const pages = await Promise.all(
    ["A", "B", "C"].map(async (actor) => {
      const api = await member(actor, false);
      await api.post("interviews", {});
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        permissions: [],
      });
      await enter(page, actor, enabled);
      await instrument(page);
      return { page, owner: api.owner };
    }),
  );
  try {
    return await Promise.all(
      pages.map(({ page, owner }) => finish(page, owner, enabled, offline)),
    );
  } finally {
    await Promise.all(pages.map(({ page }) => page.close()));
  }
}

async function sample(browser: Browser, enabled: boolean) {
  const results: Measurement[] = [];
  let superseded = 0,
    withdrawn = 0;
  while (results.length < 30) {
    for (const record of await group(browser, enabled)) {
      if (record.state === "withdrawn") {
        withdrawn++;
        continue;
      }
      if (record.state === "superseded") {
        superseded++;
        continue;
      }
      if (results.length < 30) results.push(record);
    }
    if (superseded + withdrawn > 30) throw new Error("TOO_MANY_REPLACEMENTS");
  }
  const review = distribution(
    results.map((r) => r.review),
    2000,
  );
  const reports = enabled
    ? {
        publication: distribution(
          results.map((r) => r.publication),
          60000,
        ),
        visible_from_click: distribution(
          results.map((r) => r.delivery),
          60000,
        ),
        failed: results.filter((r) => r.state === "failed").length,
        timed_out: results.filter((r) => r.state === "timed_out").length,
        retries: results.reduce((n, r) => n + r.retries, 0),
        withdrawn,
        superseded,
      }
    : null;
  return { review, reports, results };
}

// Confirming a requirement replaces the queued Finish revision. Keep this
// gated, direct-service cohort out of the browser first-attempt denominator.
async function sampleSupported() {
  const results = [];
  for (let index = 0; index < 30; index++) {
    await reset(true);
    const { a, review, started } = await finishReport(richAnswers);
    const boundary = review.review.facts.find((f) => f.field === "boundary");
    if (!boundary || boundary.confirmed || review.report?.state !== "queued")
      throw new Error("EXPECTED_PENDING_REQUIREMENT");
    const profile = await a.post("me/profile/confirm", {
      expected_profile_revision: review.profile_revision,
      facts: [
        {
          fact_id: boundary.fact_id,
          strength: "requirement",
          use_for_matching: false,
          share_allowed: false,
        },
      ],
    });
    const fact = profile.review.facts.find(
      (f) => f.fact_id === boundary.fact_id,
    );
    if (
      !fact?.confirmed ||
      fact.strength !== "requirement" ||
      fact.use_for_matching ||
      fact.share_allowed
    )
      throw new Error("EXPECTED_PRIVATE_REQUIREMENT");
    await tick();
    const report = await a.get("me/report");
    const elapsed = performance.now() - started;
    const sections = report?.content?.sections ?? [];
    const supported = sections.filter((s) => s.state === "supported").length;
    if (
      report?.state === "ready" &&
      (report.content?.schema_version !== 2 ||
        report.report_revision <= review.report.report_revision ||
        report.attempt !== 1 ||
        supported !== 10 ||
        !sections.some(
          (s) =>
            s.kind === "requirement" &&
            s.evidence.some((e) => e.fact_id === fact.fact_id && e.requirement),
        ))
    )
      throw new Error("INCOMPLETE_PUBLICATION");
    results.push({
      state: report?.state ?? "missing",
      supported,
      elapsed_ms: report?.state === "ready" ? elapsed : null,
    });
  }
  return {
    results,
    summary: {
      synthetic: true,
      concurrency: 1,
      worker: "single tick after private requirement confirmation",
      finish_to_owner_read: distribution(
        results.map((r) => r.elapsed_ms),
        60000,
      ),
      failed: results.filter((r) => r.state === "failed").length,
      timed_out: results.filter((r) => r.state === "timed_out").length,
    },
  };
}

async function run() {
  await reset(true);
  const web = await startWeb();
  const worker = startWorker();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch();
    await group(browser, true);
    const on = await sample(browser, true);
    const off = await sample(browser, false);
    await stop(worker);
    // Separate fault cohort. Intentional queued jobs never replace first attempts.
    const stalled: Measurement[] = [];
    for (let batch = 0; batch < 10; batch++)
      stalled.push(...(await group(browser, true, true)));
    const offline = distribution(
      stalled.map((r) => r.review),
      2000,
    );
    const supported = await sampleSupported();
    const summary = {
      synthetic: true,
      build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
      system: [platform(), release(), arch(), cpus()[0].model].join(" "),
      node: process.version,
      chromium: browser.version(),
      network: "loopback",
      adapter: reportVersion,
      delay_ms: 0,
      concurrency: 3,
      required_sections_per_publication: 10,
      enabled: { review: on.review, reports: on.reports },
      disabled: { review: off.review },
      ten_supported: supported.summary,
      stopped_worker: {
        review: offline,
        queued: stalled.filter((r) => r.state === "queued").length,
      },
    };
    console.log(JSON.stringify(summary, null, 2));
    await mkdir(".local", { recursive: true });
    await writeFile(
      ".local/benchmark.json",
      JSON.stringify(
        {
          summary,
          on: on.results,
          off: off.results,
          stalled,
          ten_supported: supported.results,
        },
        null,
        2,
      ),
    );
    if (
      on.review.on_time < 27 ||
      off.review.on_time < 27 ||
      offline.on_time < 27 ||
      !on.reports ||
      on.reports.publication.on_time < 27 ||
      on.reports.visible_from_click.missing
    )
      throw new Error("BENCHMARK_MISSED");
    if (supported.summary.finish_to_owner_read.on_time < 27)
      throw new Error("SUPPORTED_BENCHMARK_MISSED");
  } finally {
    await browser?.close();
    await stop(worker);
    await stop(web);
  }
}
run()
  .catch((e) => {
    console.error(
      e instanceof Error && /^[A-Z_]+$/.test(e.message)
        ? e.message
        : "BENCHMARK_ERROR",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
