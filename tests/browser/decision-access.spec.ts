import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { offered } from "../connect";
import { advance, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

test.use({ isMobile: false, hasTouch: false });
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(() => reset());

for (const expires of [false, true])
  test(`M15 Safety Center keeps keyboard focus as the interrupted offer ${expires ? "expires" : "returns"}`, async ({
    page,
    browserName,
  }) => {
    const { a } = await offered();
    await login(page.request, "A");
    await page.goto(`${url}/proposal`);
    await page
      .getByRole("button", { name: "Report", exact: true })
      .press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Concern").selectOption("scam");
    const safety = page.getByRole("link", { name: "Safety Center" });
    await page.context().setOffline(true);
    try {
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeFocused();
      await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
      await expect(safety).toBeFocused();
      if (expires) await advance(48 * 3600);
    } finally {
      await page.context().setOffline(false);
    }
    await expect(page.locator("main h1")).toHaveText(
      expires ? "This introduction has closed." : "Would you like to meet?",
    );
    await expect(safety).toBeFocused();
    await expect(safety).toBeInViewport({ ratio: 1 });
    await expect(safety).toHaveCSS("outline-style", "solid");
    await page.screenshot({
      path: `.local/inspection/m15-safety-${expires ? "closed" : "open"}.png`,
    });
    await page.keyboard.press("Enter");
    await expect(page.locator("main h1")).toHaveText("Safety Center");
    await expect(page.getByRole("combobox", { name: "Concern" })).toHaveValue(
      "",
    );
    await expect(
      page.getByRole("button", { name: "Save safety report" }),
    ).toBeEnabled();
    expect((await a.get("operations/appeals")).reports).toEqual([]);
    expect((await a.get("me/controls")).blocked).toEqual([]);
  });

test("M15 Safety Center stays reachable while a private answer is saving", async ({
  page,
}) => {
  const { d } = await offered();
  const before = await d.get("me/introductions");
  await login(page.request, "A");
  await page.goto(`${url}/proposal`);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/proposals/*/decisions", async (route) => {
    await pending;
    await route.continue();
  });
  const safety = page.getByRole("link", { name: "Safety Center" });
  try {
    await page.getByRole("button", { name: "I’d like to meet" }).press("Enter");
    await expect(page.getByText("Checking your introduction…")).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
    await safety.focus();
    await expect(safety).toBeFocused();
  } finally {
    release();
  }
  await expect(page.locator("main h1")).toHaveText("Your answer is saved");
  await expect(safety).toBeFocused();
  await expect(safety).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page.locator("main h1")).toHaveText("Safety Center");
  expect(await d.get("me/introductions")).toEqual(before);
});
