import { type Page, expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { advance, apiFor, member, reset } from "../helpers";
import {
  enter,
  input,
  login,
  startWeb,
  startWorker,
  stop,
  url,
} from "../services";
import { pool } from "../../packages/db/core";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(async () => {
  await stop(web);
});
test.beforeEach(async ({ page }) => {
  await reset();
  await page.addInitScript(() => {
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = () => {
        localStorage.setItem("mic-requested", "true");
        throw new Error("denied");
      };
  });
});
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const smallTargets = await page
    .locator(
      "button:visible, a:visible, summary:visible, label:has(input):visible",
    )
    .evaluateAll((items) =>
      items
        .filter((item) => {
          const box = item.getBoundingClientRect();
          return box.height < 44 || box.width < 44;
        })
        .map((item) => item.tagName),
    );
  expect(smallTargets).toEqual([]);
  await mkdir(".local/inspection", { recursive: true });
  await page.screenshot({
    path: `.local/inspection/${name}.png`,
    fullPage: true,
  });
}

test("M0-01 web restarts with same database, session, security headers and fresh health check", async ({
  page,
  request,
}) => {
  const api = `${url}/api/v1/`;
  expect((await request.get(`${api}me/home`)).status()).toBe(401);
  const csrf = await login(page.request, "A");
  const bad = {
    Origin: url,
    "X-CSRF-Token": "wrong",
    "Idempotency-Key": crypto.randomUUID(),
  };
  for (const headers of [
    bad,
    { ...bad, Origin: "http://example.invalid", "X-CSRF-Token": csrf },
  ]) {
    expect(
      (
        await page.request.post(`${api}me/consents`, {
          data: { area: "dc" },
          headers,
        })
      ).status(),
    ).toBe(403);
  }
  expect(
    (
      await page.request.post(`${api}me/consents`, {
        data: { area: "dc" },
        headers: { Origin: url, "X-CSRF-Token": csrf },
      })
    ).status(),
  ).toBe(422);
  const missing = await page.request.post(`${api}interviews`, {
    data: {},
    headers: { ...bad, "X-CSRF-Token": csrf },
  });
  expect(missing.status()).toBe(403);
  expect(await missing.json()).toMatchObject({
    code: "SETUP_REQUIRED",
    request_id: expect.any(String),
    recovery: expect.any(String),
  });
  await stop(web);
  web = await startWeb();
  const restored = await page.request.get(`${api}me/setup`);
  expect(restored.headers()["cache-control"]).toContain("no-store");
  expect(await restored.json()).toMatchObject({ actor: "A", area: null });
});

test("M1-01 no code, no service permission, underage and unsupported area give no intake", async ({
  page,
}) => {
  await page.goto(`${url}/join`);
  await button(page, "Start as member A").click();
  await page.getByText(/No invitation/).click();
  await page.getByLabel("I control this local account").check();
  await page.getByLabel("Washington, DC").check();
  await page.getByLabel("18 or older").check();
  await expect(button(page, "Join waitlist")).toBeVisible();
  await expect(button(page, "Start typing")).toHaveCount(0);
  await page.goto(`${url}/join`);
  await button(page, "Redeem invitation").click();
  await page.getByLabel("I control this local account").check();
  await page.getByLabel("Washington, DC").check();
  await page.getByLabel("Under 18").check();
  await expect(page.getByText(/adults only/)).toBeVisible();
  await expect(button(page, "Join waitlist")).toHaveCount(0);
  await button(page, "Confirm under 18").click();
  await expect
    .poll(async () => (await apiFor("A").get("me/setup")).adult)
    .toBe(false);
  await login(page.request, "B");
  await page.goto(`${url}/join`);
  await button(page, "Redeem invitation").click();
  await page.getByLabel("I control this local account").check();
  await page.getByLabel("Washington, DC").check();
  await page.getByLabel("18 or older").check();
  await button(page, "Start typing").click();
  await expect(page).toHaveURL(/setup/);
  await expect(page.getByLabel("I agree to service processing")).toBeFocused();
  await page.getByLabel("Outside DC").check();
  await page.getByLabel(/Let me know/).check();
  await button(page, "Join waitlist").click();
  await expect(page.getByText("Request saved")).toBeVisible();
  expect((await apiFor("A").get("me/setup")).can_interview).toBe(false);
  expect((await pool.query("SELECT 1 FROM outbox")).rowCount).toBe(0);
});

test("M1-02 CR-05 M1-03 M1-04 M1-07 keyboard, lost acknowledgement, offline review, correction, owner-only return", async ({
  page,
  browser,
}) => {
  const unexpected: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(url)) unexpected.push("external");
  });
  await page.goto(`${url}/join`);
  await expect(button(page, "Start as member A")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    await capture(page, `welcome-${width}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const press = async (name: string) => {
    const b = button(page, name);
    await expect(b).toBeEnabled();
    await b.focus();
    await expect(b).toBeFocused();
    await b.press("Enter");
  };
  await press("Start as member A");
  await press("Redeem invitation");
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
    "I agree to service processing",
  ])
    await page.getByLabel(label).press("Space");
  await press("Start typing");
  const area = page.getByLabel("Your answer");
  await expect(area).toBeVisible();
  await capture(page, "interview");
  await press("Skip");
  await expect(page.getByText(/Your week · Typing/)).toBeVisible();
  await area.fill(input);
  await page.route(
    "**/turns",
    async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await press("Send answer");
  await expect(
    page.getByRole("alert").filter({ hasText: /connection/ }),
  ).toContainText(/connection/);
  await expect(area).toHaveValue(input);
  await press("Send answer");
  await expect(page.getByText(/Saved answer/)).toBeVisible();
  await expect(page.locator("main h1")).toBeFocused();
  const prompt = await page.locator("main h1").innerText();
  await press("Pause");
  await expect(button(page, "Resume")).toBeVisible();
  await page.reload();
  // Move to the field as soon as the resumed screen is committed, before
  // its scheduled heading focus. A later paint must not take focus back.
  await expect(button(page, "Resume")).toBeVisible();
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const field = document.querySelector<HTMLTextAreaElement>(
        "main textarea:enabled",
      );
      if (field) {
        observer.disconnect();
        field.focus();
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
    });
  });
  await press("Resume");
  await expect(page.locator("main h1")).toHaveText(prompt);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(area).toBeFocused();
  await area.fill("Keep ROUTE-X private");
  await press("Send answer");
  await expect(page.locator("p.last")).toHaveText(/Saved answer.*ROUTE-X/);
  await page.getByLabel("Prepare a private reflection").press("Space");
  await press("Finish");
  const running = page.getByRole("region", { name: "Running", exact: true });
  await expect(running.getByRole("heading")).toHaveText("Saturday");
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );

  await running
    .getByRole("button", { name: "Preview exact wording", exact: true })
    .press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Matching stays off");
  await press("Allow this wording");
  await expect(page.locator("blockquote")).toHaveText("I enjoy weekend runs");
  const owner = apiFor("A");
  expect(
    (await pool.query("SELECT 1 FROM turns WHERE member_id=$1", [owner.owner]))
      .rowCount,
  ).toBe(2);
  expect(await owner.countRuns()).toBe(1);
  const change = async () => {
    await press("Change a detail");
    await page
      .getByLabel("What should I change?")
      .fill("I can travel 30 minutes.");
    await press("Preview changes");
    await expect(page.getByText("Check your changes")).toBeVisible();
  };
  await change();
  await press("Cancel");
  await expect(page.getByRole("heading", { name: "20 minutes" })).toBeVisible();
  await change();
  await press("Confirm selected changes");
  await expect(page.getByRole("heading", { name: "30 minutes" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "ROUTE-X" })).toBeVisible();
  await expect(page.locator("blockquote")).toHaveText("I enjoy weekend runs");
  await capture(page, "review");
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture(page, "desktop-review");
  await page.setViewportSize({ width: 768, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.zoom = "200%";
  });
  await capture(page, "zoom-review");
  await page.evaluate(() => {
    document.documentElement.style.zoom = "100%";
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await capture(page, "large-text-review");
  await page.getByRole("link", { name: "My report" }).click();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  const process = startWorker();
  try {
    await expect(page.getByTestId("report-state")).toHaveAttribute(
      "data-state",
      "ready",
      { timeout: 15000 },
    );
  } finally {
    await stop(process);
  }
  await expect(page.locator("blockquote")).toContainText("I run on Saturdays");
  await capture(page, "reflection");
  const second = await browser.newPage();
  try {
    await login(second.request, "A");
    await second.goto(`${url}/report`);
    await expect(second.locator("blockquote")).toContainText(
      "I run on Saturdays",
    );
    const id = (await owner.get("interviews")).id;
    await member("B", false);
    for (const actor of ["B", "reviewer"]) {
      await login(second.request, actor);
      const read = await second.request.get(`${url}/api/v1/me/report`);
      if (actor === "B") expect(await read.json()).toBeNull();
      else expect(read.status()).toBe(403);
      const source = await second.request.get(`${url}/api/v1/interviews/${id}`);
      expect([403, 404]).toContain(source.status());
      await second.goto(`${url}/report`);
      await expect(second.locator("main h1")).toBeVisible();
      await expect(second.locator("body")).not.toContainText("ROUTE-X");
      await expect(second.locator("blockquote")).toHaveCount(0);
    }
  } finally {
    await second.close();
  }
  const profile = await owner.get("me/profile");
  await press("Edit reflection");
  await page
    .getByLabel("Private observation")
    .fill("I like a quiet start to the weekend.");
  await press("Preview edit");
  await press("Confirm reflection edit");
  await expect(page.getByText("Your edit")).toBeVisible();
  expect(await owner.get("me/profile")).toEqual(profile);
  await press("Delete report");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete report" })
    .click();
  await expect(page.getByText("No private reflection on file.")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("mic-requested")),
  ).toBeNull();
  expect(unexpected).toEqual([]);
});

test("M1-05 CR-12 delay, timeout and retry on Home and report", async ({
  page,
}) => {
  const api = await member("A", false);
  await api.post("interviews", {});
  await enter(page, "A", true);
  await button(page, "Finish").click();
  await page.getByTestId("confirm-fact").first().waitFor();
  await advance(90);
  await page.goto(`${url}/home`);
  await expect(page.getByText(/taking longer/)).toBeVisible();
  await advance(90);
  await page.getByRole("link", { name: "My report" }).click();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "timed_out",
  );
  await button(page, "Retry").click();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  expect(await api.countRuns()).toBe(2);
});

test("M1-09 J waiting fixture and reviewer escalation after two weekly confirmations", async ({
  page,
}) => {
  await login(page.request, "J");
  await page.goto(`${url}/home`);
  await expect(page.getByText(/Thursday, February 11/)).toBeVisible();
  await capture(page, "waiting");
  for (let i = 0; i < 2; i++) {
    await advance(7 * 86400);
    await page.reload();
    await page.getByRole("button", { name: /My intent/ }).click();
    await expect(page.getByText("Still looking")).toBeVisible();
  }
  await login(page.request, "reviewer");
  await page.reload();
  await expect(page.getByText(/Member J · 14 days/)).toBeVisible();
  await login(page.request, "J");
  await page.reload();
  await button(page, "Pause search").click();
  await expect(page.getByText("Search paused")).toBeVisible();
  await page.reload();
  await button(page, "Return to setup").click();
  await expect(page.getByText("Ready to meet?")).toBeVisible();
});

test("M1-01 M1-03 CR-01 complete core without a report, check privacy and revoke processing", async ({
  page,
}) => {
  const api = await member("A", false);
  await api.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  for (const text of [
    "I want commitment. I run on Saturdays. I can travel 20 minutes.",
    "I can meet on weeknights.",
    "I prefer a non-smoker.",
  ]) {
    const area = page.getByLabel("Your answer");
    await area.fill(text);
    await button(page, "Send answer").click();
    await expect(page.getByText(`Saved answer · “${text}”`)).toBeVisible();
  }
  await expect(
    page.getByLabel("Prepare a private reflection"),
  ).not.toBeChecked();
  await button(page, "Review now").click();
  await expect(page.getByText("No private reflection on file.")).toBeVisible();
  expect(await api.countRuns()).toBe(0);
  await expect(page.getByText("Still needed")).toHaveCount(0);
  await page.getByRole("link", { name: "Help" }).click();
  await button(page, "Report a bug").click();
  await expect(page.getByText(/Ticket saved locally/)).toBeVisible();
  await button(page, "Withdraw service processing").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Withdraw service processing" })
    .click();
  await expect(
    page.getByLabel("I agree to service processing"),
  ).not.toBeChecked();
  expect((await page.request.get(`${url}/api/v1/me/profile`)).status()).toBe(
    403,
  );
  await button(page, "Member A").click();
  await button(page, "Sign out").click();
  await expect(button(page, "Start as member A")).toBeVisible();
  expect((await page.request.get(`${url}/api/v1/me/home`)).status()).toBe(401);
});

test("MK-01 offline Finish replay preserves one interview and only permitted report work on another browser", async ({
  page,
  browser,
}) => {
  // The harness starts web only. Keep the worker stopped through the second session.
  for (const [actor, enabled] of [
    ["A", true],
    ["B", false],
  ] as const) {
    const api = await member(actor, enabled);
    const { id } = await api.post("interviews", {});
    const answer = await api.post(`interviews/${id}/turns`, {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text: input,
    });
    const csrf = await login(page.request, actor);
    const key = crypto.randomUUID();
    const path = `interviews/${id}/finish`;
    const finish = async () => {
      const response = await page.request.post(`${url}/api/v1/${path}`, {
        headers: { Origin: url, "X-CSRF-Token": csrf, "Idempotency-Key": key },
        data: {
          expected_interview_revision: answer.revision,
          request_private_report: enabled,
        },
      });
      expect(response.status()).toBe(200);
      return response.json();
    };
    const result = await finish();
    expect(result).toMatchObject({
      interview_state: "finished",
      report: enabled ? { state: "queued", attempt: 1 } : null,
    });
    expect(await finish()).toEqual(result);

    const other = await browser.newPage();
    try {
      await login(other.request, actor);
      await other.goto(`${url}/home`);
      await other.getByRole("link", { name: "Review my details" }).click();
      await expect(
        other.getByRole("heading", { name: "Saturday" }),
      ).toBeVisible();
      await expect(other.getByTestId("confirm-fact").first()).toBeEnabled();
      if (enabled)
        await expect(other.getByTestId("report-state")).toHaveAttribute(
          "data-state",
          "queued",
        );
      else
        await expect(
          other.getByText("No private reflection on file."),
        ).toBeVisible();
    } finally {
      await other.close();
    }

    expect(
      (
        await pool.query(
          "SELECT id,status FROM interviews WHERE member_id=$1",
          [api.owner],
        )
      ).rows,
    ).toEqual([{ id, status: "finished" }]);
    expect(
      (
        await pool.query(
          "SELECT 1 FROM command_receipts WHERE member_id=$1 AND method='POST' AND path=$2 AND key=$3",
          [api.owner, path, key],
        )
      ).rowCount,
    ).toBe(1);
    expect(await api.countRuns()).toBe(Number(enabled));
    const jobs = await pool.query(
      `SELECT r.state FROM outbox o JOIN report_runs r ON o.aggregate_id=r.id
      WHERE r.member_id=$1 AND o.event_type='report.requested'`,
      [api.owner],
    );
    expect(jobs.rows).toEqual(enabled ? [{ state: "queued" }] : []);
  }
});

test("MK-04 capacity, verification and report delays offer distinct next actions without supply promises", async ({
  page,
}) => {
  const noPromise = async () =>
    expect(page.locator("main")).not.toContainText(
      /\b\d+\s+(?:matches|members|people|candidates)|queue position|guaranteed match|match (?:in|by|within)\b/i,
    );
  await login(page.request, "I");
  await page.goto(`${url}/join`);
  await button(page, "Redeem invitation").click();
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
  ])
    await page.getByLabel(label).check();
  await expect(button(page, "Join waitlist")).toBeVisible();
  await expect(button(page, "Start typing")).toHaveCount(0);
  await page.getByLabel(/Let me know/).check();
  await button(page, "Join waitlist").click();
  await expect(page.getByText(/No date is scheduled/)).toBeVisible();
  await noPromise();
  expect(await apiFor("I").get("me/setup")).toMatchObject({
    waitlisted: true,
    can_interview: false,
    admitted: false,
  });
  expect(
    await apiFor("I")
      .get("interviews")
      .catch((error) => error.code),
  ).toBe("SETUP_REQUIRED");

  for (const [actor, enabled] of [
    ["B", false],
    ["A", true],
  ] as const) {
    const api = await member(actor, enabled);
    await api.post("interviews", {});
    await enter(page, actor, enabled);
    await button(page, "Finish").click();
    await expect(page.getByTestId("confirm-fact").first()).toBeEnabled();
    if (enabled) await advance(90);
    await page.goto(`${url}/home`);
    await expect(
      page.getByText(/complete setup and verification/),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Review my details" }),
    ).toBeVisible();
    await expect(button(page, "Join waitlist")).toHaveCount(0);
    const report = page.getByRole("link", { name: "My report" });
    await noPromise();
    if (enabled) {
      await expect(page.getByText(/taking longer/)).toBeVisible();
      await report.click();
      await expect(page.getByTestId("report-state")).toHaveAttribute(
        "data-state",
        "queued",
      );
      expect(await api.get("me/report")).toMatchObject({
        delayed: true,
        elapsed_seconds: 90,
      });
    } else {
      await expect(report).toHaveCount(0);
      await expect(
        page.getByText("No private reflection on file."),
      ).toBeVisible();
    }
    expect(await api.countRuns()).toBe(Number(enabled));
  }
});
