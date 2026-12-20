import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { apiFor, member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const a = apiFor("A");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const answer = (page: Page) => page.getByLabel("Your answer");
const heading = (page: Page) => page.locator("main h1");
const turn = () => a.get("interviews");
const goal = "I want a committed relationship.";

test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async ({ page }) => {
  await reset();
  await member("A", false);
  await a.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  await expect(answer(page)).toBeVisible();
});
async function listen(page: Page) {
  await button(page, "Talk").press("Enter");
  await button(page, "Allow simulated voice").press("Enter");
  await expect(page.getByLabel("Voice sample")).toBeFocused();
}
async function inspect(page: Page, name: string) {
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  for (const width of [320, 749, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const fontSize of ["200%", "100%"]) {
      expect(
        await page.evaluate(async (size) => {
          const root = document.documentElement;
          root.style.fontSize = size;
          await document.fonts.ready;
          return [
            root.scrollWidth - innerWidth,
            ...Array.from(
              document.querySelectorAll(
                "main button, main summary, main select",
              ),
            )
              .filter(
                (node) =>
                  node.getClientRects().length &&
                  node.getBoundingClientRect().height < 44,
              )
              .map((node) => node.textContent),
          ];
        }, fontSize),
      ).toEqual([0]);
    }
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: `.local/inspection/m21-${name}.png`,
    fullPage: true,
  });
}

test("P0-01 switch from the full sample to a corrected, unsent draft and save once", async ({
  page,
}) => {
  await listen(page);
  const open = await turn();
  await button(page, "Show partial").press("Enter");
  await expect(page.getByTestId("partial")).toContainText("I want a");
  const edit = button(page, "Edit full sample");
  await expect(edit).toBeVisible();
  await inspect(page, "caption");
  await edit.press("Enter");
  await expect(answer(page)).toBeFocused();
  await expect(answer(page)).toHaveValue(goal);
  await expect(answer(page)).toHaveAccessibleDescription(/Unsent draft/);
  await expect(heading(page)).toHaveText(open.prompt);
  expect(await turn()).toMatchObject({
    mode: "text",
    capture_id: null,
    turn_count: 0,
  });
  await expect(
    a.post(`interviews/${open.id}/voice`, {
      action: "final",
      capture_id: open.capture_id,
      sample: "commitment",
    }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  await answer(page).fill("I want commitment.");
  await button(page, "Pause").click();
  await button(page, "Resume").click();
  await expect(answer(page)).toHaveValue("I want commitment.");
  await inspect(page, "draft");
  await button(page, "Send answer").click();
  await expect(heading(page)).toContainText("You mentioned commitment");
  expect(await turn()).toMatchObject({
    turn_count: 1,
    last_answer: "I want commitment.",
  });
});

test("P0-01 unrecognized text can be revised or replaced with a topic example before sending", async ({
  page,
}) => {
  const prompt = (await turn()).prompt;
  const text = "A weekend by the river.";
  await answer(page).fill(text);
  await button(page, "Send answer").press("Enter");
  const hint = page.getByRole("heading", { name: "Try another answer" });
  await expect(hint).toBeFocused();
  await expect(answer(page)).toHaveValue(text);
  await expect(heading(page)).toHaveText(prompt);
  await expect(page.getByText("Answer saved", { exact: true })).toHaveCount(0);
  await inspect(page, "example");
  await button(page, "Use example").press("Enter");
  await expect(answer(page)).toBeFocused();
  await expect(answer(page)).toHaveValue(goal);
  expect(await turn()).toMatchObject({ turn_count: 0, mode: "text" });
  expect((await a.get("me/setup")).voice).toBe(false);
  await button(page, "Discard draft").click();
  await button(page, "Skip").click();
  await expect(page.locator(".interview-progress summary")).toContainText(
    "4 open",
  );
  await page.locator(".interview-progress summary").press("Enter");
  await button(page, "Revisit What you want").press("Enter");
  await expect(heading(page)).toHaveText(prompt);
});

test("P0-01 a failed audio element cannot submit a late end event or lose the current question", async ({
  page,
}) => {
  await listen(page);
  const open = await turn();
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = async function () {
      const ended = this.onended;
      document.addEventListener("stale", () =>
        ended?.call(this, new Event("ended")),
      );
      throw Error("playback unavailable");
    };
  });
  await button(page, "Play answer").click();
  await expect(answer(page)).toBeFocused();
  await page.evaluate(() => document.dispatchEvent(new Event("stale")));
  await expect(heading(page)).toHaveText(open.prompt);
  await expect(answer(page)).toHaveAccessibleDescription(/couldn’t play/i);
  expect(await turn()).toMatchObject({
    turn_count: 0,
    mode: "text",
    capture_id: null,
  });
});

test("P0-01 another tab cannot attach a partial to a new question", async ({
  page,
}) => {
  await listen(page);
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toContainText("I want a");
  const open = await turn();
  await a.post(`interviews/${open.id}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: goal,
    expected_interview_revision: open.revision,
  });
  await expect(heading(page)).toHaveText("Your question changed.", {
    timeout: 7500,
  });
  await expect(page.getByLabel("Earlier draft")).toHaveValue("I want a");
  await expect(button(page, "Send answer")).toHaveCount(0);
  await button(page, "Discard draft").click();
  await expect(answer(page)).toHaveValue("");
  expect(await turn()).toMatchObject({ turn_count: 1, last_answer: goal });
});

test("P0-01 Help withdrawing voice preserves a caption, withdrawing processing closes the interview", async ({
  page,
}) => {
  await listen(page);
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toContainText("I want a");
  const help = await page.context().newPage();
  await help.goto(`${url}/help`);
  await button(help, "Withdraw voice permission").click();
  await expect(answer(page)).toHaveValue("I want a");
  await expect(page).toHaveURL(`${url}/interview`);
  expect(await turn()).toMatchObject({
    turn_count: 0,
    capture_id: null,
    mode: "text",
  });
  await button(page, "Discard draft").click();
  await button(page, "Talk").click();
  await button(page, "Keep typing").click();
  await answer(page).fill("I want commitment.");
  await button(help, "Withdraw service processing").click();
  await help
    .getByRole("dialog")
    .getByRole("button", { name: "Withdraw service processing" })
    .click();
  await expect(page).toHaveURL(`${url}/join`);
  await expect(answer(page)).toHaveCount(0);
});

test("P0-01 a replacement capture requires an explicit return before editing", async ({
  page,
}) => {
  await listen(page);
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toContainText("I want a");
  const open = await turn();
  const other = await a.post(`interviews/${open.id}/voice`, {
    action: "start",
    expected_interview_revision: open.revision,
  });
  await expect(heading(page)).toHaveText("Your interview is open elsewhere.", {
    timeout: 7500,
  });
  await expect(page.getByLabel("Voice sample")).toHaveCount(0);
  expect((await turn()).capture_id).toBe(other.capture_id);
  await button(page, "Resume here").click();
  await expect(answer(page)).toHaveValue("I want a");
  await expect(answer(page)).toBeFocused();
  expect(await turn()).toMatchObject({
    turn_count: 0,
    mode: "text",
    capture_id: null,
  });
});

test("P0-01 a lost mode switch reply keeps the full draft without retrying recognition", async ({
  page,
}) => {
  await listen(page);
  const open = await turn();
  const calls: string[] = [];
  await page.route("**/interviews/*/voice", async (route) => {
    const payload = route.request().postDataJSON();
    calls.push(payload.action);
    expect(payload.expected_interview_revision).toBe(open.revision);
    if (payload.action === "text") {
      await route.fetch();
      return route.abort();
    }
    await route.continue();
  });
  await button(page, "Show partial").click();
  await button(page, "Edit full sample").click();
  await button(page, "Check saved voice answer").click();
  await expect(answer(page)).toHaveValue(goal);
  expect(calls).toEqual(["partial", "text", "recover"]);
  expect(await turn()).toMatchObject({
    turn_count: 0,
    mode: "text",
    capture_id: null,
  });
});

test("P0-01 an acknowledged change in another tab cannot swallow an unsent edit during recovery", async ({
  page,
}) => {
  await listen(page);
  await button(page, "Show partial").click();
  await page.route("**/interviews/*/voice", async (route) => {
    if (route.request().postDataJSON().action === "text") {
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await button(page, "Edit full sample").click();
  const check = button(page, "Check saved voice answer");
  await expect(check).toBeVisible();
  const current = await turn();
  await a.post(`interviews/${current.id}/turns`, {
    mode: "text",
    client_turn_id: crypto.randomUUID(),
    text: "I want commitment.",
    expected_interview_revision: current.revision,
  });
  await check.click();
  await expect(heading(page)).toHaveText("Your question changed.");
  await expect(page.getByLabel("Earlier draft")).toHaveValue(goal);
  await expect(button(page, "Send answer")).toHaveCount(0);
  expect(await turn()).toMatchObject({
    turn_count: 1,
    last_answer: "I want commitment.",
  });
});

test("P0-01 a late partial after a voice withdrawal cannot replace the typed draft", async ({
  page,
}) => {
  await listen(page);
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = async function () {
      const ended = this.onended;
      document.addEventListener("late-end", () =>
        ended?.call(this, new Event("ended")),
      );
    };
  });
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let pending = false;
  await page.route("**/interviews/*/voice", async (route) => {
    if (route.request().postDataJSON().action !== "partial")
      return route.continue();
    const response = await route.fetch();
    pending = true;
    await hold;
    await route.fulfill({ response });
  });
  await button(page, "Play answer").click();
  await expect.poll(() => pending).toBe(true);
  await a.post("me/consents", { voice: false });
  await expect(answer(page)).toBeFocused({ timeout: 7500 });
  const text = "I want commitment.";
  await answer(page).fill(text);
  const delivered = page.waitForResponse("**/interviews/*/voice");
  release();
  await delivered;
  await page.evaluate(() => document.dispatchEvent(new Event("late-end")));
  await expect(answer(page)).toHaveValue(text);
  await expect(page.getByTestId("partial")).toHaveCount(0);
  expect(await turn()).toMatchObject({
    turn_count: 0,
    capture_id: null,
    mode: "text",
  });
});
