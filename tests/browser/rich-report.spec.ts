import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { tick } from "../../apps/worker/jobs";
import { sectionTitles } from "../../packages/contracts/report";
import { advance, reset, member } from "../helpers";
import { finishReport, fullReport } from "../report-fixtures";
import { richEdit, richAnswers } from "../rich-fixture";
import { login, startWeb, stop, url } from "../services";

let server: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  server = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(server));
test.beforeEach(async ({ page }) => {
  await reset();
  await page.setViewportSize({ width: 390, height: 844 });
});
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function explore(page: Page) {
  await login(page.request, "A");
  await page.goto(`${url}/report`);
  await expect(page.locator("#report-sections")).not.toBeVisible();
  await button(page, "Explore my report").press("Enter");
  await expect(
    page.getByRole("heading", { name: "Your ten sections" }),
  ).toBeFocused();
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
  for (const width of [320, 390, 749, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await page.evaluate(async (fontSize) => {
          document.documentElement.style.fontSize = fontSize;
          await document.fonts.ready;
          const small = Array.from(
            document.querySelectorAll("main button, main a"),
          )
            .filter(
              (node) =>
                node.getClientRects().length &&
                node.getBoundingClientRect().height < 44,
            )
            .map((n) => n.textContent);
          return [document.documentElement.scrollWidth - innerWidth, ...small];
        }, size),
      ).toEqual([0]);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: `.local/inspection/m20-${name}.png`,
    fullPage: true,
  });
}
test("P0-02 ten passages link the owner to the exact current answers", async ({
  page,
}) => {
  const { report } = await fullReport();
  await explore(page);
  if (!report.content) throw new Error("Expected a ready report");
  const sections = report.content.sections;
  expect(sections).toHaveLength(10);
  await inspect(page, "contents");
  for (const section of sections) {
    const toggle = button(page, sectionTitles[section.key]);
    await toggle.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const panel = page.locator(`#passage-${section.key}`);
    if (!section.observation) throw new Error("Missing observation");
    await expect(panel).toContainText(section.observation);
    await expect(panel.locator("blockquote")).toHaveCount(0);
    await button(page, "See my words").press("Enter");
    await expect(panel.locator("blockquote")).toHaveCount(
      section.evidence.length,
    );
    for (const [i, fact] of section.evidence.entries()) {
      await expect(panel.locator("blockquote").nth(i)).toHaveText(
        `“${fact.quote}”`,
      );
      await expect(
        panel
          .getByRole("link", { name: "Correct the source", exact: true })
          .nth(i),
      ).toHaveAttribute("href", `/review#fact-${fact.fact_id}`);
    }
    if (section.key === "blind_spots") {
      expect(section.evidence.length).toBeGreaterThan(1);
      await inspect(page, "sources");
    }
  }
  const last = sections[sections.length - 1].evidence[0];
  await page
    .getByRole("link", { name: "Correct the source", exact: true })
    .first()
    .click();
  const source = page.locator(`#fact-${last.fact_id}`);
  await expect(source).toBeFocused();
  await expect(source).toContainText(last.quote);
  await expect(
    source.getByRole("button", { name: "Correct", exact: true }),
  ).toBeVisible();
});
test("P0-02 preview, revise, save and remove only one passage without changing matching or sharing", async ({
  page,
}) => {
  const { a, report } = await fullReport();
  const profile = await a.get("me/profile"),
    audience = await a.get("me/profile/audience");
  await explore(page);
  const story = button(page, "Your story"),
    edit = button(page, "Edit this passage");
  await story.press("Enter");
  await edit.press("Enter");
  const field = page.getByRole("textbox", {
    name: "Private passage",
    exact: true,
  });
  await expect(field).toBeFocused();
  await field.fill(richEdit);
  await page.keyboard.press("Tab");
  const preview = button(page, "Preview passage");
  await expect(preview).toBeFocused();
  await preview.press("Enter");
  const heading = page.getByRole("heading", { name: "Check this passage" });
  await expect(heading).toBeFocused();
  await inspect(page, "preview");
  expect(await a.get("me/report")).toEqual(report);
  await button(page, "Revise").press("Enter");
  await expect(field).toHaveValue(richEdit);
  await button(page, "Cancel").press("Enter");
  await expect(edit).toBeFocused();
  await edit.click();
  await field.fill(richEdit);
  await preview.click();
  await button(page, "Confirm passage edit").press("Enter");
  await expect(story).toBeFocused();
  await expect(page.locator("#passage-story")).toContainText("Your wording");
  await expect(page.locator("#passage-story")).toContainText(richEdit);
  await page.reload();
  await button(page, "Explore my report").click();
  await story.click();
  await expect(page.locator("#passage-story")).toContainText(richEdit);
  const remove = button(page, "Remove");
  await remove.click();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await button(page, "Remove passage").press("Enter");
  await expect(story).toBeFocused();
  await expect(page.locator("#section-story")).toContainText("Removed");
  await expect(page.locator("main")).not.toContainText(richEdit);
  await expect(edit).toHaveCount(0);
  const updated = await a.get("me/report");
  expect(updated?.content?.sections.slice(1)).toEqual(
    report.content?.sections.slice(1),
  );
  expect(await a.get("me/profile")).toEqual(profile);
  expect(await a.get("me/profile/audience")).toEqual(audience);
});
for (const [scenario, answers] of [
  ["one example", ["I run on Saturdays."]],
  ["no usable evidence", []],
] as const) {
  test(`P0-02 ${scenario} keeps unsupported sections open and skippable`, async ({
    page,
  }) => {
    const { a } = await finishReport(answers);
    await tick();
    const before = await a.get("me/report");
    const profile = await a.get("me/profile");
    await explore(page);
    const contents = page.locator("#report-sections");
    await expect(contents.getByText("Still open", { exact: true })).toHaveCount(
      answers.length ? 9 : 10,
    );
    await button(page, sectionTitles.blind_spots).click();
    await expect(contents.locator("blockquote")).toHaveCount(0);
    await expect(button(page, "See my words")).toHaveCount(0);
    await expect(button(page, "Edit this passage")).toHaveCount(0);
    if (!answers.length) await inspect(page, "open");
    await button(page, "Skip").click();
    await expect(button(page, sectionTitles.blind_spots)).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(await a.get("me/report")).toEqual(before);
    expect(await a.get("me/profile")).toEqual(profile);
  });
}
test("P0-02 a private edit needs a fresh preview after interruption, and withdrawal clears it", async ({
  page,
  context,
}) => {
  const { a, report } = await fullReport();
  await explore(page);
  await button(page, "Your story").click();
  await button(page, "Edit this passage").click();
  const field = page.getByRole("textbox", {
    name: "Private passage",
    exact: true,
  });
  await field.fill(richEdit);
  const preview = button(page, "Preview passage"),
    confirm = button(page, "Confirm passage edit");
  await preview.click();
  await expect(confirm).toBeVisible();
  await advance(600);
  await confirm.click();
  await expect(field).toHaveValue(richEdit);
  await expect(page.getByText(/preview expired/i)).toBeVisible();
  await preview.click();
  await expect(confirm).toBeVisible();
  await context.setOffline(true);
  await expect(confirm).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(richEdit);
  await context.setOffline(false);
  await expect(field).toHaveValue(richEdit);
  await expect(confirm).toHaveCount(0);
  await preview.click();
  await expect(confirm).toBeVisible();
  await a.delete("me/report", {
    expected_report_revision: report.report_revision,
  });
  await confirm.click();
  await expect(page.getByText("No private reflection on file.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(richEdit);
  await expect(confirm).toHaveCount(0);
  await expect(button(page, "Explore my report")).toHaveCount(0);
});

test("J03 to J04 a typed Finish works before the writer starts and a private confirmation completes all ten sections", async ({
  page,
}) => {
  const owner = await member("A", true);
  await owner.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  for (const answer of richAnswers) {
    await page.getByLabel("Your answer").fill(answer);
    await button(page, "Send answer").click();
    await expect(page.getByText(/Saved answer/)).toContainText(
      answer.slice(0, 22),
    );
  }
  await page.getByLabel("Prepare a private reflection").check();
  await button(page, "Finish").click();
  const state = page.getByTestId("report-state");
  await expect(state).toHaveAttribute("data-state", "queued");
  const boundary = page
    .locator(".fact")
    .filter({ hasText: "Smoking is a dealbreaker" });
  await boundary.getByLabel("Make this a requirement").check();
  await expect(boundary.getByLabel("Use for matching")).not.toBeChecked();
  await boundary.getByTestId("confirm-fact").click();
  await expect(boundary).toContainText("Confirmed");
  await expect(state).toContainText("An answer changed");
  await tick();
  await expect(state).toHaveAttribute("data-state", "ready");
  await page.getByRole("link", { name: "My report", exact: true }).click();
  await button(page, "Explore my report").click();
  await expect(page.locator(".section-toggle")).toHaveCount(10);
  await expect(page.getByText("Still open", { exact: true })).toHaveCount(0);
  await button(page, "Your non-negotiables").click();
  await expect(page.locator("#passage-requirements")).toContainText(
    "Confirmed requirement",
  );
  expect((await owner.get("me/profile")).review.matching).toEqual([]);
});

test("P0-02 a rapid keyboard move to another heading keeps focus through the next frame", async ({
  page,
}) => {
  await fullReport();
  await explore(page);
  const next = button(page, "Your preferences");
  await button(page, "Your non-negotiables").evaluate(async (element) => {
    if (!(element instanceof HTMLButtonElement))
      throw Error("Expected a report control");
    element.focus();
    element.click();
    await Promise.resolve();
    document.getElementById("heading-preferences")?.focus();
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(next).toHaveAttribute("aria-expanded", "true");
});
