import { pool } from "../../packages/db/core";
import { test, expect, type Page } from "@playwright/test";
import { apiFor, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";
import { tick } from "../../apps/worker/jobs";
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test.beforeEach(async ({ page }) => {
  await reset();
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  await a.post(`interviews/${interview.id}/finish`, {
    request_private_report: false,
    expected_interview_revision: interview.revision,
  });
  await login(page.request, "A");
});
async function hidden(page: Page) {
  await expect(page.locator("main .fixture-portrait")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /Share/ })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(
    /Park|known match|detection|evidence|incident|provider|CSAM/i,
  );
  const current = await apiFor("A").get("me/photos");
  expect(current.photos).toEqual([]);
  expect(current.held).toHaveLength(1);
  for (const variant of ["preview", "thumbnail"]) {
    const res = await page.request.get(
      `${url}/api/v1/me/photos/${current.held[0].id}/${variant}`,
    );
    expect(res.status()).toBe(404);
    expect(await res.text()).not.toMatch(/fixture|park|incident|detection/i);
  }
}
test("M25 pending photo stays hidden until both checks complete, even after reload", async ({
  page,
}) => {
  await page.goto(`${url}/setup/photos`);
  await page.getByText("Try a photo check", { exact: true }).click();
  await button(page, "Pending check").click();
  await expect(
    page.getByRole("heading", { name: "Checking your photo" }),
  ).toBeFocused();
  await hidden(page);
  await page.reload();
  await hidden(page);
  // A simultaneous owner read can cause the worker to skip a locked row.
  await expect
    .poll(async () => {
      await tick();
      return (await apiFor("A").get("me/photos")).held.length;
    })
    .toBe(0);
  await button(page, "Check status").click();
  await expect(page.getByLabel("Share Park")).not.toBeChecked();
  await expect(page.getByRole("article", { name: "Park" })).toContainText(
    "Approved",
  );
  expect((await apiFor("A").get("me/profile/portrait")).photos).toEqual([]);
});
for (const example of ["timeout", "unavailable"] as const) {
  test(`M25 ${example} shows a neutral status, help and safe recovery`, async ({
    page,
  }) => {
    await apiFor("A").post("me/photos", {
      action: "add",
      fixture: "park",
      example,
      expected_revision: 0,
    });
    await page.goto(`${url}/setup/photos`);
    await expect(
      page.getByRole("heading", { name: "Photo unavailable" }),
    ).toBeVisible();
    await hidden(page);
    const help = page.getByRole("link", { name: "Get help", exact: true });
    await expect(help).toHaveAttribute("href", "/help");
    for (const [width, height] of [
      [411, 869],
      [749, 750],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "225%";
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await help.scrollIntoViewIfNeeded();
      await expect(help).toBeInViewport();
    }
    await button(page, "Try again").click();
    if (example === "timeout") {
      await expect(page.getByLabel("Share Park")).toBeFocused();
      await expect(page.getByLabel("Share Park")).not.toBeChecked();
    } else {
      await expect(
        page.getByText("Photo still unavailable", { exact: true }),
      ).toBeVisible();
      await hidden(page);
      await button(page, "Remove photo").click();
      await expect(button(page, "Add Park")).toBeVisible();
      expect((await apiFor("A").get("me/photos")).held).toEqual([]);
    }
  });
}

test("M25 only an authenticated on-call responder can request the restricted status", async ({
  page,
  browser,
}) => {
  const a = apiFor("A");
  await a.post("me/photos", {
    action: "add",
    fixture: "park",
    example: "unavailable",
    expected_revision: 0,
  });
  const route = `${url}/api/v1/safety/images`;
  expect((await page.request.get(route)).status()).toBe(403);
  for (const actor of ["reviewer", "support", "backup", "safety"]) {
    const desk = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    try {
      await login(desk.request, actor);
      if (actor !== "safety") {
        expect((await desk.request.get(route)).status()).toBe(403);
        continue;
      }
      await desk.goto(`${url}/home`);
      const panel = desk.getByRole("region", {
        name: "Restricted image receipts",
      });
      await expect(panel).not.toContainText("Queued for simulated delivery");
      await button(desk, "Check reporting status").click();
      await expect(panel).toContainText("Queued for simulated delivery");
      await tick();
      await button(desk, "Hide receipts").click();
      await button(desk, "Check reporting status").click();
      await expect(panel).toContainText("Simulated report received");
      await expect(panel.getByRole("listitem")).toHaveCount(1);
      await expect(panel).not.toContainText(
        /member A|Park|detection|known match|CSAM|fixture/i,
      );
      await panel.scrollIntoViewIfNeeded();
      await desk.screenshot({ path: ".local/inspection/m25-receipts.png" });
      await button(desk, "Hide receipts").click();
      await expect(panel.getByRole("listitem")).toHaveCount(0);
    } finally {
      await desk.close();
    }
  }
});

test("M25 rechecks an existing gallery when clearance disappears without a revision change", async ({
  page,
}) => {
  const owner = apiFor("A");
  await owner.post("me/photos", {
    action: "add",
    fixture: "park",
    expected_revision: 0,
  });
  const photo = (await owner.get("me/photos")).photos[0];
  await page.goto(`${url}/setup/photos`);
  await expect(page.getByLabel("Share Park")).toBeVisible();
  await pool.query("DELETE FROM image_screenings WHERE photo_id=$1", [
    photo.id,
  ]);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByRole("heading", { name: "Photo status changed" }),
  ).toBeVisible();
  await expect(page.locator("main .fixture-portrait")).toHaveCount(0);
  await button(page, "Reload saved choices").click();
  await expect(
    page.getByRole("heading", { name: "Photo unavailable" }),
  ).toBeVisible();
  await hidden(page);
});
