import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { seedPool } from "../../packages/db/pairing";
import { apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const a = apiFor("A");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
const goal = "Preview relationship goal";
const allow = "Allow this wording";

test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await seedPool();
  for (const f of (await a.get("me/profile/audience")).wording)
    await a.post("me/permissions/revoke", {
      fact_id: f.id,
      purpose: "sharing",
    });
  await a.post("me/pause", {});
  await a.post("me/resume", {});
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  await page.getByRole("link", { name: "Review sharing choices" }).click();
  await expect(heading(page, "A reason to introduce you")).toBeVisible();
});

test("M12 keyboard preview, cancel, targeted approval and withdrawal leave search off", async ({
  page,
}) => {
  const initial = await a.get("me/profile");
  await button(page, goal).focus();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Check this wording")).toBeFocused();
  await expect(page.locator("main")).toContainText(
    "I’m looking for a committed relationship",
  );
  await expect(page.locator("main")).toContainText(
    "You both want a committed relationship.",
  );
  await expect(page.locator("main")).not.toContainText(
    /ROUTE-X|Saturday|30 minutes|running/i,
  );
  await page.screenshot({
    path: ".local/inspection/m12-reason-preview.png",
    fullPage: true,
  });
  await button(page, "Cancel preview").click();
  await expect(button(page, goal)).toBeFocused();
  expect(await a.get("me/profile")).toEqual(initial);
  await button(page, goal).click();
  await button(page, allow).focus();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Sharing approved")).toBeFocused();
  expect((await a.get("me/profile")).review.portrait).toEqual([
    "I’m looking for a committed relationship",
  ]);
  expect((await a.get("me/home")).search).toBe("reconfirm");
  await page.reload();
  await button(page, "Stop sharing goal").click();
  await expect(heading(page, "Sharing stopped")).toBeFocused();
  await page.getByRole("link", { name: "Check readiness" }).click();
  await expect(page.getByText("Introductions are on hold.")).toBeVisible();
  expect((await a.get("me/profile")).review.facts).toEqual(
    initial.review.facts,
  );
  expect((await a.get("me/home")).search).toBe("reconfirm");
});

test("M12 matching withdrawal on another device retires the preview", async ({
  page,
}) => {
  await button(page, goal).click();
  const fact = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "relationship_intent",
  );
  await a.post("me/permissions/revoke", {
    fact_id: fact?.fact_id,
    purpose: "matching",
  });
  await expect(heading(page, "Check your choices again")).toBeVisible({
    timeout: 8000,
  });
  await expect(button(page, allow)).toHaveCount(0);
  await button(page, "Review current choices").click();
  await expect(button(page, goal)).toHaveCount(0);
  expect((await a.get("me/profile")).review.portrait).toEqual([]);
});

test("M12 a lost approval acknowledgement refreshes the current permissions without a second write", async ({
  page,
}) => {
  let writes = 0;
  await page.route("**/api/v1/me/profile/sharing", async (route) => {
    writes++;
    await route.fetch();
    await route.abort();
  });
  await button(page, goal).click();
  await button(page, allow).click();
  await expect(heading(page, "Check your choices again")).toBeVisible();
  await button(page, "Review current choices").click();
  await expect(button(page, "Stop sharing goal")).toBeVisible();
  expect(writes).toBe(1);
});

test("M12 the running preview includes a possible difference and stays accessible at double text size", async ({
  page,
}) => {
  await button(page, "Preview running").click();
  await expect(page.locator("main")).toContainText(
    "You enjoy running at different points in the week.",
  );
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await page.locator("main").evaluate(async (el, size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return (
            document.documentElement.scrollWidth === innerWidth &&
            Array.from(el.querySelectorAll("button,a")).every(
              (x) => x.getBoundingClientRect().height >= 44,
            )
          );
        }, size),
      ).toBe(true);
    }
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: ".local/inspection/m12-reason-running.png",
    fullPage: true,
  });
});
