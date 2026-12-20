import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { pool } from "../../packages/db/core";
import { advance, apiFor, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const a = apiFor("A");
const text = "I run on Saturdays.";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const answers = async () =>
  (await pool.query("SELECT 1 FROM turns WHERE member_id=$1", [a.owner]))
    .rowCount;
test.beforeAll(async () => {
  await mkdir(".local/inspection", { recursive: true });
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await member("A", false);
  await a.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
});

async function inspect(page: Page, name: string) {
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await page.evaluate(async (size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return document.documentElement.scrollWidth - innerWidth;
        }, size),
      ).toBe(0);
    }
  }
  await page.evaluate(() =>
    document.documentElement.style.removeProperty("font-size"),
  );
  await page.screenshot({
    path: `.local/inspection/m10-intake-${name}.png`,
    fullPage: true,
  });
}

test("M10 Pause separates the saved question from a local draft and Resume returns keyboard focus", async ({
  page,
}) => {
  const heading = page.locator("main h1");
  const field = page.getByLabel("Your answer");
  const draft = "I prefer a non-smoker.";
  await field.fill("I want a committed relationship.");
  await button(page, "Send answer").press("Enter");
  await expect(heading).toHaveText(/weekend/);
  await button(page, "Skip").press("Enter");
  await expect(heading).toBeFocused();
  await expect(heading).toHaveText(/compromise/);
  const prompt = await heading.innerText();
  await advance(45);
  await field.fill(draft);
  await button(page, "Pause").press("Enter");
  await expect(heading).toHaveAccessibleDescription(
    /place is saved.*compromise.*Draft on this page/,
  );
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS("outline-style", "solid");
  await expect(page.locator("main")).not.toContainText(draft);
  await expect(page.locator("main textarea")).toHaveCount(0);
  await inspect(page, "pause");
  await advance(600);
  expect(await a.get("interviews")).toMatchObject({
    last_answer: "I want a committed relationship.",
    status: "paused",
    active_seconds: 45,
    skipped: ["Your week"],
    prompt,
  });
  expect(await answers()).toBe(1);
  await button(page, "Resume").press("Enter");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(draft);
  await expect(field).toHaveAccessibleDescription(
    /Leaving or reloading clears unsent text/,
  );
  await expect(heading).toHaveText(prompt);
  await expect(page.getByText(/Saved answer/)).toContainText(
    "committed relationship",
  );
  await page.keyboard.press("Tab");
  await expect(button(page, "Send answer")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading).toBeFocused();
  await page.locator(".interview-progress summary").press("Enter");
  await button(page, "Revisit Your week").press("Enter");
  await expect(heading).toHaveText(/weekend/);
  await expect(heading).toBeFocused();
  expect(await answers()).toBe(2);
  await field.fill(text);
  await button(page, "Pause").press("Enter");
  await expect(page.getByText("Draft on this page")).toBeVisible();
  await page.reload();
  await expect(button(page, "Resume")).toBeVisible();
  await expect(page.getByText("Draft on this page")).toHaveCount(0);
  await button(page, "Resume").press("Enter");
  await expect(field).toHaveValue("");
  expect(await answers()).toBe(2);
});

async function interrupt(page: Page, action: string, commit = true) {
  const submitted: string[] = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/turns"))
      submitted.push(req.postDataJSON().client_turn_id);
  });
  await page.route(
    "**/turns",
    async (route) => {
      if (commit) expect((await route.fetch()).status()).toBe(201);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await button(page, action).press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "connection" }),
  ).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.getByText(/Disconnected/)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/Disconnected|Reconnecting/)).toHaveCount(0);
  return submitted;
}

test("M10 an interrupted Send cannot become a second turn after reconnecting and editing", async ({
  page,
}) => {
  const field = page.getByLabel("Your answer");
  await field.fill(text);
  const submitted = await interrupt(page, "Send answer");
  await expect(page.getByText(/Saved answer/)).toContainText(text);
  await field.press("End");
  await field.press("Space");
  await expect(field).toHaveValue(text);
  await expect(field).not.toBeEditable();
  await expect(field).toHaveAccessibleDescription(
    /matches your last saved answer.*only counts once/,
  );
  expect(submitted).toHaveLength(1);
  await inspect(page, "retry");
  await button(page, "Send answer").press("Enter");
  await expect(field).toHaveValue("");
  await expect(field).toBeEditable();
  await expect(page.locator("main h1")).toBeFocused();
  expect(submitted).toEqual([submitted[0], submitted[0]]);
  expect(await answers()).toBe(1);
});

test("M10 a lost Skip receipt cannot silently skip a second topic", async ({
  page,
}) => {
  const submitted = await interrupt(page, "Skip");
  const retry = button(page, "Retry skip");
  await expect(retry).toBeEnabled();
  await expect(button(page, "Skip")).toHaveCount(0);
  await retry.press("Enter");
  await expect(page.locator("main h1")).toHaveText(/weekend/);
  expect(submitted).toEqual([submitted[0], submitted[0]]);
  expect((await a.get("interviews")).skipped).toEqual(["What you want"]);
  expect(await answers()).toBe(0);
});

test("M10 checking progress instead of retrying never sends the dropped answer", async ({
  page,
}) => {
  const field = page.getByLabel("Your answer");
  await field.fill(text);
  const submitted = await interrupt(page, "Send answer", false);
  const leave = button(page, "Continue without retrying");
  await leave.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel" }).press("Enter");
  await expect(field).toHaveValue(text);
  await leave.press("Enter");
  await dialog
    .getByRole("button", { name: "Continue without retrying" })
    .press("Enter");
  await expect(field).toHaveValue("");
  await expect(field).toBeEditable();
  await expect(page.locator("main h1")).toHaveText(/dating to lead to/);
  expect(submitted).toHaveLength(1);
  expect(await answers()).toBe(0);
});

test("M10 a dropped request interrupted by a pause stays editable after an explicit retry", async ({
  page,
}) => {
  const field = page.getByLabel("Your answer");
  await field.fill(text);
  const submitted = await interrupt(page, "Send answer", false);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(button(page, "Resume")).toBeVisible();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await button(page, "Resume").press("Enter");
  await button(page, "Send answer").press("Enter");
  await expect(page.getByText(/This request didn’t save/)).toBeVisible();
  await expect(field).toHaveValue(text);
  await expect(field).toBeEditable();
  expect(submitted).toEqual([submitted[0], submitted[0]]);
  expect(await answers()).toBe(0);
  await button(page, "Send answer").press("Enter");
  await expect(field).toHaveValue("");
  expect(await answers()).toBe(1);
});
