import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { claim, deliver } from "../../apps/worker/jobs";
import { pool } from "../../packages/db/core";
import { advance, apiFor, member, reset } from "../helpers";
import { login, startWeb, startWorker, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => reset());
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(
        "button:visible,a:visible,summary:visible,label:has(input):visible",
      )
      .evaluateAll((items) =>
        items
          .filter((item) => {
            const rect = item.getBoundingClientRect();
            return rect.height < 44 || rect.width < 44;
          })
          .map((item) => `${item.tagName} ${item.getAttribute("aria-label")}`),
      ),
  ).toEqual([]);
  await mkdir(".local/inspection", { recursive: true });
  await page.screenshot({
    path: `.local/inspection/${name}.png`,
    fullPage: true,
  });
}

test("MK-05 M2-01 M2-04 M2-07 community referral, speech recovery, setup with offline report and late retry", async ({
  page,
  browser,
}) => {
  const a = apiFor("A");
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(url)) external.push("unexpected request");
  });
  await page.goto(`${url}/join/community`);
  await button(page, "Start as member A").click();
  await expect(
    page.getByRole("heading", { name: "Your community invitation" }),
  ).toBeVisible();
  await button(page, "Redeem invitation").click();
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
    "I agree to service processing",
  ])
    await page.getByLabel(label).check();
  await button(page, "Continue to community choices").click();
  await expect(button(page, "Skip community")).toBeVisible();
  expect((await a.get("me/setup")).from_link).toBe(true);
  expect((await a.get("me/communities")).status).toBe("invited");
  await button(page, "Skip community").click();
  await expect(page.getByText(/Skipped. You can/)).toBeVisible();
  expect(
    (
      await pool.query("SELECT 1 FROM community_claims WHERE member_id=$1", [
        a.owner,
      ])
    ).rowCount,
  ).toBe(0);
  await link(page, "Continue interview").click();
  await button(page, "Start typing").click();
  await button(page, "Talk").click();
  await button(page, "Allow simulated voice").click();
  await page.getByLabel("Voice sample").selectOption("noise");
  await capture(page, "voice");
  await button(page, "Play answer").click();
  await expect(button(page, "Try again")).toBeVisible();
  await button(page, "Type instead").click();
  await page
    .getByLabel("Your answer")
    .fill("I run on Sundays. I can travel 20 minutes.");
  await button(page, "Send answer").click();
  await expect(page.getByText(/Saved answer.*Sundays/)).toBeVisible();
  await page.getByLabel("Prepare a private reflection").check();
  await button(page, "Finish").click();
  await expect(page.getByTestId("confirm-fact").first()).toBeEnabled();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  await link(page, "Photos and verification").click();
  await button(page, "Add Park").click();
  await page.getByLabel("Share Park").click();
  await expect(page.getByLabel("Share Park")).toBeChecked();
  await expect(page.getByText(/The shared lead can/)).toBeVisible();
  await button(page, "Start simulated checks").click();
  await expect(page.getByText("Capture failed")).toBeVisible();
  await button(page, "Request an appeal").click();
  await expect(page.getByText("Appeal pending", { exact: true })).toBeVisible();
  await capture(page, "photos-appeal");
  await page.reload();
  await button(page, "Retry capture").click();
  await expect(page.getByText("Simulated pass", { exact: true })).toHaveCount(
    3,
  );
  expect((await a.get("me/photos")).alignment).toBeNull();
  expect((await a.get("me/report"))?.state).toBe("queued");
  await link(page, "About me").click();
  await button(page, "No thanks").click();
  await expect(page.getByText("Alerts are off", { exact: true })).toBeVisible();
  await page.reload();
  await expect(button(page, "Allow local alerts")).toBeVisible();
  await expect(button(page, "No thanks")).toHaveCount(0);
  await capture(page, "account");
  await expect(button(page, "Delete account")).toBeVisible();
  await expect(link(page, "Safety Center")).toBeVisible();
  const late = await claim();
  if (!late) throw Error("EXPECTED_FIRST_ATTEMPT");
  await advance(90);
  await link(page, "Home").click();
  await expect(page.getByText(/taking longer/)).toBeVisible();
  await advance(90);
  await link(page, "My report").click();
  await button(page, "Retry").click();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  const worker = startWorker();
  try {
    await expect(page.getByTestId("report-state")).toHaveAttribute(
      "data-state",
      "ready",
      { timeout: 15000 },
    );
    await deliver(late);
    expect(await a.get("me/report")).toMatchObject({
      state: "ready",
      attempt: 2,
    });
    await link(page, "Home").click();
    await link(page, "Review my details").click();
    await button(page, "Change a detail").click();
    await page.getByLabel("Voice correction").selectOption("saturday");
    await button(page, "Play correction").click();
    await expect(page.getByLabel("What should I change?")).toHaveValue(
      /Saturdays/,
      { timeout: 10000 },
    );
    await button(page, "Preview changes").click();
    await button(page, "Confirm selected changes").click();
    await expect(
      page.getByRole("heading", { name: "Saturday", exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Saturday", exact: true }),
    ).toBeVisible();
    expect((await a.get("me/controls")).inbox).toEqual([]);
    await expect(page.getByTestId("report-state")).toHaveAttribute(
      "data-state",
      "ready",
    );
    expect(JSON.stringify(await a.get("me/report"))).not.toMatch(/Sundays/);
  } finally {
    await stop(worker);
  }
  const reviewer = await browser.newPage();
  try {
    await login(reviewer.request, "reviewer");
    await reviewer.goto(`${url}/home`);
    await expect(reviewer.getByText(/No extended waits/)).toBeVisible();
    await expect(reviewer.locator("body")).not.toContainText(
      /District Walks|Saturdays|Sundays|20 minutes/,
    );
    for (const path of [
      "interviews",
      "me/profile",
      "me/communities",
      "me/report",
      "me/photos",
    ])
      expect(
        (await reviewer.request.get(`${url}/api/v1/${path}`)).status(),
      ).toBe(403);
  } finally {
    await reviewer.close();
  }
  expect(external).toEqual([]);
});

test("M2-05 independent community grants, withdrawal and leave survive navigation", async ({
  page,
}) => {
  const b = await member("B", false);
  await login(page.request, "B");
  await page.goto(`${url}/communities`);
  await button(page, "Join privately").click();
  const match = page.getByLabel("Use for matching"),
    share = page.getByLabel("Allow disclosure");
  await expect(share).not.toBeChecked();
  await match.click();
  await expect(match).toBeChecked();
  await expect(page.getByText("Matching choice saved")).toBeVisible();
  await expect(share).not.toBeChecked();
  await share.click();
  await expect(share).toBeChecked();
  await expect(page.getByText(/Approved wording/)).toBeVisible();
  await page.reload();
  await expect(match).toBeChecked();
  await expect(share).toBeChecked();
  await capture(page, "community");
  await match.click();
  await expect(match).not.toBeChecked();
  await expect(page.getByText("Matching choice saved")).toBeVisible();
  await share.click();
  await expect(share).not.toBeChecked();
  await expect(page.getByText("Membership stays hidden.")).toBeVisible();
  await button(page, "Leave community").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Leave community" })
    .click();
  await expect(page.getByText(/You left/)).toBeVisible();
  expect(await b.get("me/communities")).toMatchObject({
    status: "left",
    sharing: false,
    matching: false,
    wording: null,
  });
});

test("M2-04 M2-06 reorder photos and preview optional details on small and wide screens", async ({
  page,
}) => {
  const api = await member("C", false);
  const start = await api.post("interviews", {});
  await api.post(`interviews/${start.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: start.revision,
  });
  await login(page.request, "C");
  await page.goto(`${url}/setup/photos`);
  await expect(button(page, "Add Studio")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await capture(page, `setup-${width}`);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  await button(page, "Add Studio").click();
  await button(page, "Add Coast").click();
  await button(page, "Make Coast lead").click();
  await expect(page.getByText("Coast · Lead")).toBeVisible();
  await page.getByText(/Quick details/).click();
  await page.getByLabel("Important", { exact: true }).click();
  await expect(page.getByLabel("Important", { exact: true })).toBeChecked();
  await expect(page.getByText("Private choice saved")).toBeVisible();
  await button(page, "30 minutes").click();
  await button(page, "Confirm change").click();
  await expect(page.getByText("Detail saved privately")).toBeVisible();
  expect(
    (await api.get("me/profile")).review.facts.map((f) => f.value),
  ).toEqual(["30 minutes"]);
  await page.reload();
  await expect(page.getByText("Coast · Lead")).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.zoom = "200%";
  });
  await page.setViewportSize({ width: 768, height: 860 });
  await capture(page, "photos-zoom");
});

test("M2-04 safety, block, pause and account deletion with reporting after closure", async ({
  page,
  browser,
}) => {
  await login(page.request, "J");
  const other = await browser.newPage();
  try {
    await login(other.request, "J");
    await page.goto(`${url}/me`);
    await button(page, "Pause search").click();
    await expect(page.getByText("Search paused")).toBeVisible();
    await link(page, "Help").click();
    await button(page, "Report a bug").click();
    await expect(page.getByText(/Ticket saved locally/)).toBeVisible();
    await link(page, "Safety Center").click();
    await page.getByLabel("Fictional member letter").fill("D");
    await button(page, "Block account").click();
    await expect(button(page, "Unblock D")).toBeVisible();
    await link(page, "Help").click();
    await link(page, "Account settings").click();
    await button(page, "Delete account").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel" })
      .click();
    expect((await other.request.get(`${url}/api/v1/me/profile`)).status()).toBe(
      200,
    );
    await button(page, "Delete account").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete account" })
      .click();
    await expect(page.getByText(/Account deleted/)).toBeVisible();
    expect((await other.request.get(`${url}/api/v1/me/profile`)).status()).toBe(
      401,
    );
    await page.getByText("Try another local account").click();
    await button(page, "Open session").click();
    await expect(page.getByText(/local account was deleted/)).toBeVisible();
    await page.getByRole("combobox", { name: "Concern" }).selectOption("scam");
    await button(page, "Save safety report").click();
    await expect(page.getByText(/Safety report saved locally/)).toBeVisible();
    await expect(link(page, "About me")).toHaveCount(0);
  } finally {
    await other.close();
  }
});
