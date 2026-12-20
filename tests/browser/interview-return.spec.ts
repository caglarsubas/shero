import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { apiFor, member, reset, advance } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const owner = apiFor("A");
const draft = "I can meet on Thursdays.";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page) => page.locator("main h1");
const field = (page: Page) => page.getByLabel("Your answer");
const capture = (page: Page, name: string) =>
  page.screenshot({
    path: `.local/inspection/m16-${name}.png`,
    fullPage: true,
  });

test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await member("A", false);
  await owner.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  await field(page).fill(input);
  await button(page, "Send answer").click();
  await expect(heading(page)).toContainText("You mentioned running");
});

async function away(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function concealed(page: Page) {
  await expect(field(page)).toHaveCount(0);
  for (const text of [input, draft, "You mentioned running", "Unsent caption"])
    await expect(page.locator("main")).not.toContainText(text);
  await expect(button(page, "Finish")).toHaveCount(0);
}

test("M16 offline interruption conceals the draft and waits for a confirmed pause", async ({
  page,
}) => {
  await field(page).fill(draft);
  await page.context().setOffline(true);
  await expect(page.getByText(/Disconnected/)).toBeVisible();
  await away(page);
  await concealed(page);
  await expect(page.getByText(/Reconnect to pause/)).toBeVisible();
  await expect(button(page, "Resume")).toHaveCount(0);
  await capture(page, "offline");
  await page.context().setOffline(false);
  await expect(button(page, "Resume")).toBeEnabled();
  await concealed(page);
  await expect(heading(page)).toHaveAccessibleDescription(
    /Your place is saved.*Draft on this page/,
  );
  await capture(page, "paused");
  await advance(600);
  await button(page, "Resume").press("Enter");
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue(draft);
  await expect(heading(page)).toContainText("You mentioned running");
  await expect(button(page, "Finish")).toBeDisabled();
  expect(await owner.get("interviews")).toMatchObject({
    turn_count: 1,
    active_seconds: 0,
    last_answer: input,
  });
});

for (const commit of [false, true]) {
  test(`M16 pagehide protects a caption through a lost pause ${commit ? "reply" : "request"}`, async ({
    page,
  }) => {
    await button(page, "Talk").click();
    await button(page, "Allow simulated voice").click();
    await button(page, "Show partial").click();
    await expect(page.getByTestId("partial")).toBeVisible();
    await page.route(
      "**/pause",
      async (route) => {
        if (commit) expect((await route.fetch()).ok()).toBe(true);
        await route.abort("failed");
      },
      { times: 1 },
    );
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent("pagehide")),
    );
    await concealed(page);
    await expect(button(page, "Retry pause")).toBeEnabled();
    expect((await owner.get("interviews")).status).toBe(
      commit ? "paused" : "active",
    );
    if (commit) await capture(page, "retry");
    await button(page, "Retry pause").click();
    await expect(button(page, "Resume")).toBeEnabled();
    expect(await owner.get("interviews")).toMatchObject({
      turn_count: 1,
      status: "paused",
      mode: "text",
      capture_id: null,
    });
    await button(page, "Resume").click();
    await expect(field(page)).toHaveValue("I can meet");
    await expect(field(page)).toBeFocused();
  });
}

test("M16 a second tab advancing while paused cannot attach a draft to the next question", async ({
  page,
}) => {
  await field(page).fill(draft);
  await away(page);
  await expect(button(page, "Resume")).toBeEnabled();
  const other = await owner.post("interviews", {});
  const latest = await owner.post(`interviews/${other.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    skip: true,
  });
  await button(page, "Resume").click();
  await expect(heading(page)).toHaveText("Your question changed.");
  await expect(
    page.getByRole("textbox", { name: "Earlier draft" }),
  ).toHaveValue(draft);
  await expect(button(page, "Send answer")).toHaveCount(0);
  await expect(button(page, "Finish")).toHaveCount(0);
  await capture(page, "changed");
  await button(page, "Discard draft").click();
  await expect(heading(page)).toHaveText(latest.prompt);
  await expect(field(page)).toHaveValue("");
  expect(await owner.get("interviews")).toMatchObject({
    turn_count: 2,
    last_answer: input,
  });
});

test("M16 a fresh page closes an abandoned capture and restores only submitted progress", async ({
  page,
}) => {
  await button(page, "Talk").click();
  await button(page, "Allow simulated voice").click();
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toBeVisible();
  // A new document with no unload notification from the first one.
  const fresh = await page.context().newPage();
  await fresh.goto(`${url}/interview`);
  await expect(button(fresh, "Resume")).toBeEnabled();
  await expect(fresh.getByText(/Unsent text isn’t saved/)).toBeVisible();
  await capture(fresh, "restart");
  expect(await owner.get("interviews")).toMatchObject({
    turn_count: 1,
    mode: "text",
    capture_id: null,
  });
  await button(fresh, "Resume").click();
  await expect(heading(fresh)).toContainText("You mentioned running");
  await expect(field(fresh)).toHaveValue("");
  await expect(fresh.getByText(/Saved answer/)).toContainText(input);
  await expect(fresh.getByLabel("Voice sample")).toHaveCount(0);
});
for (const commit of [false, true]) {
  test(`M16 interruption during a voice final checks a ${commit ? "saved" : "missing"} receipt without replay`, async ({
    page,
  }) => {
    await button(page, "Talk").click();
    await button(page, "Allow simulated voice").click();
    await page.getByLabel("Voice sample").selectOption("plans");
    await button(page, "Show partial").click();
    await expect(page.getByTestId("partial")).toBeVisible();
    let finals = 0;
    await page.route("**/voice", async (route) => {
      if (route.request().postDataJSON().action !== "final")
        return route.continue();
      finals++;
      if (commit) expect((await route.fetch()).ok()).toBe(true);
      await away(page);
      await route.abort("failed");
    });
    await button(page, "I’m done").click();
    await expect(button(page, "Resume")).toBeEnabled();
    await concealed(page);
    await button(page, "Resume").click();
    await button(page, "Check saved voice answer").click();
    await expect(field(page)).toHaveValue(
      commit ? "" : "I can meet on weeknights.",
    );
    expect(finals).toBe(1);
    expect(await owner.get("interviews")).toMatchObject({
      turn_count: commit ? 2 : 1,
      last_answer: commit ? "I can meet on weeknights." : input,
    });
  });
}

test("M16 hiding again while Resume is in flight requires a new explicit return", async ({
  page,
}) => {
  await field(page).fill(draft);
  await away(page);
  await expect(button(page, "Resume")).toBeEnabled();
  const before = await owner.get("interviews");
  await page.route(
    "**/interviews",
    async (route) => {
      const response = await route.fetch();
      await away(page);
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await button(page, "Resume").click();
  await expect
    .poll(async () => (await owner.get("interviews")).revision)
    .toBe(before.revision + 2);
  await concealed(page);
  await button(page, "Resume").click();
  await expect(field(page)).toHaveValue(draft);
  await expect(field(page)).toBeFocused();
});

test("M16 Resume never inherits another tab’s active voice controls", async ({
  page,
}) => {
  await field(page).fill(draft);
  await away(page);
  await expect(button(page, "Resume")).toBeEnabled();
  const other = await owner.post("interviews", {});
  await owner.post("me/consents", { voice: true });
  await owner.post(`interviews/${other.id}/voice`, {
    action: "start",
    expected_interview_revision: other.revision,
  });
  expect((await owner.get("interviews")).capture_id).toBeTruthy();
  await button(page, "Resume").click();
  await expect(field(page)).toHaveValue(draft);
  await expect(field(page)).toBeFocused();
  await expect(page.getByLabel("Voice sample")).toHaveCount(0);
  expect(await owner.get("interviews")).toMatchObject({
    turn_count: 1,
    mode: "text",
    capture_id: null,
  });
});

test("M16 a page already hidden when the interview loads requires Resume", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    }),
  );
  await page.goto(`${url}/interview`);
  await expect(button(page, "Resume")).toBeEnabled();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await concealed(page);
  await button(page, "Resume").click();
  await expect(heading(page)).toContainText("You mentioned running");
  await expect(field(page)).toHaveValue("");
});

test("M16 a background pause racing Finish opens a neutral review link", async ({
  page,
}) => {
  await field(page).fill(draft);
  const current = await owner.get("interviews");
  await owner.post(`interviews/${current.id}/finish`, {
    expected_interview_revision: current.revision,
    request_private_report: false,
  });
  await away(page);
  await expect(heading(page)).toHaveText("This interview has finished");
  await concealed(page);
  await expect(page.getByRole("link", { name: "Open review" })).toHaveAttribute(
    "href",
    "/review",
  );
  await expect(button(page, "Retry pause")).toHaveCount(0);
});
