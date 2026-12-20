import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { apiFor, member, reset } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));

test.beforeEach(async ({ page }) => {
  await reset();
  await member("A", false);
  await apiFor("A").post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  await page.getByLabel("Your answer").fill(input);
  await button(page, "Send answer").press("Enter");
  await expect(page.locator("main h1")).toContainText("You mentioned running");
});

async function talk(page: Page) {
  await button(page, "Talk").press("Enter");
  await button(page, "Allow simulated voice").press("Enter");
  await expect(page.getByLabel("Voice sample")).toBeFocused();
}

test("M13 each miss focuses a safe recovery control with the same question and one explanation", async ({
  page,
}) => {
  const question = await page.locator("main h1").innerText();
  await talk(page);
  for (const first of [true, false]) {
    await page.getByLabel("Voice sample").selectOption("silence");
    await button(page, "Play answer").press("Enter");
    const control = first
      ? button(page, "Type instead")
      : page.getByLabel("Your answer");
    await expect(control).toBeFocused();
    await expect(control).toHaveAccessibleDescription(
      first ? /I missed that\. Try again/ : /I missed that again/,
    );
    await expect(control).toHaveAccessibleDescription(/You mentioned running/);
    await expect(page.locator("main h1")).toHaveText(question);
    await expect(
      page.getByRole("status").filter({ hasText: /missed/i }),
    ).toHaveCount(0);
    if (first) await button(page, "Try again").press("Enter");
  }
  await expect(page.getByLabel("Your answer")).toHaveValue("");
  expect((await apiFor("A").get("interviews")).last_answer).toBe(input);
});

test("M13 an unsent caption and muted draft stay distinct from the full sample and the last saved reply", async ({
  page,
}) => {
  await talk(page);
  const option = button(page, "Type instead");
  await button(page, "Show partial").press("Enter");
  await expect(option).toBeFocused();
  await expect(option).toHaveAccessibleDescription(
    /Unsent caption.*I can meet/,
  );
  await expect(button(page, "I’m done")).toHaveAccessibleDescription(
    /full sample.*I can meet on weeknights/,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: ".local/inspection/m13-voice-caption.png",
    fullPage: true,
  });
  await button(page, "Mute").press("Enter");
  await expect(option).toBeFocused();
  await expect(option).toHaveAccessibleDescription(
    /Muted.*Unsent caption.*I can meet/,
  );
  await expect(button(page, "I’m done")).toHaveCount(0);
  await page.keyboard.press("Enter");
  const field = page.getByLabel("Your answer");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("I can meet");
  await expect(field).toHaveAccessibleDescription(
    /You mentioned running.*Draft on this page/,
  );
  await expect(button(page, "Discard draft")).toHaveAccessibleDescription(
    /clears unsent text/,
  );
  await button(page, "Pause").press("Enter");
  await button(page, "Resume").press("Enter");
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(
    /You mentioned running.*Draft on this page/,
  );
  await button(page, "Discard draft").press("Enter");
  await expect(field).toBeFocused();
  await expect(field).not.toHaveAccessibleDescription(/Draft on this page/);
  expect((await apiFor("A").get("interviews")).last_answer).toBe(input);
});

test("M13 a deliberate voice submission describes the save once and keeps the clock out of the progress control name", async ({
  page,
}) => {
  await talk(page);
  await button(page, "Show partial").press("Enter");
  await button(page, "I’m done").press("Enter");
  const heading = page.locator("main h1");
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription("Voice answer saved.");
  await expect(page.getByText(/Saved answer/)).toContainText(
    "I can meet on weeknights.",
  );
  const summary = page.locator(".interview-progress summary");
  await expect(summary).toHaveAccessibleName("3 of 5 answered");
  await expect(page.getByRole("timer")).toHaveAttribute("aria-live", "off");
  await summary.press("Enter");
  await page.screenshot({
    path: ".local/inspection/m13-voice-saved.png",
    fullPage: true,
  });
});

test("M13 reduced motion and doubled text preserve the voice controls and current topic", async ({
  page,
}) => {
  await talk(page);
  await expect(page.getByLabel("Voice sample")).toHaveAccessibleDescription(
    /Listening.*You mentioned running/,
  );
  await expect(button(page, "Play answer")).toHaveAccessibleDescription(
    /Playback submits/,
  );
  const stage = page.locator(".voice-stage");
  expect(
    await stage.evaluate(
      (el) => getComputedStyle(el, "::before").animationName,
    ),
  ).toBe("none");
  await button(page, "Show partial").press("Enter");
  await expect(button(page, "I’m done")).toBeVisible();
  await page.locator(".interview-progress summary").press("Enter");
  const size = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.documentElement).fontSize),
  );
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 750 });
    for (const x of [1, 2]) {
      const result = await page.evaluate(async (fontSize) => {
        const root = document.documentElement;
        root.style.fontSize = `${fontSize}px`;
        await document.fonts.ready;
        const small = [
          ...document.querySelectorAll(
            "main button, main select, main summary",
          ),
        ]
          .filter((el) => {
            const b = el.getBoundingClientRect();
            return !!b.width && (b.width < 44 || b.height < 44);
          })
          .map((el) => el.tagName);
        return { small, overflow: root.scrollWidth > innerWidth };
      }, x * size);
      expect(result).toEqual({ small: [], overflow: false });
    }
  }
});

test("M13 keyboard playback can be interrupted without sending the sample or losing focus", async ({
  page,
}) => {
  await talk(page);
  await page.evaluate(() => {
    // Hold the clip open without a clock race against the interrupt action.
    HTMLMediaElement.prototype.play = async () => {};
  });
  for (const control of ["Play question", "Play answer"]) {
    await button(page, control).press("Enter");
    await expect(button(page, "Interrupt")).toBeFocused();
    if (control === "Play answer")
      await expect(page.getByTestId("partial")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(button(page, "Type instead")).toBeFocused();
    await expect(button(page, "Type instead")).toHaveAccessibleDescription(
      /Stopped/,
    );
    if (control === "Play question")
      await button(page, "Start listening").press("Enter");
  }
  expect((await apiFor("A").get("interviews")).last_answer).toBe(input);
});
