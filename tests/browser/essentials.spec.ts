import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { member, reset } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
test.beforeEach(async () => reset());

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function earlyFinish(page: Page, answer = input) {
  const a = await member("A", false);
  const interview = await a.post("interviews", {});
  const turn = await a.post(`interviews/${interview.id}/turns`, {
    client_turn_id: crypto.randomUUID(),
    text: answer,
    mode: "text",
  });
  await a.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: false,
  });
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  await button(page, "Review essentials").click();
  return a;
}

async function inspect(page: Page, name: string) {
  const panel = page.getByRole("region", { name: "Your essentials" });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["100%", "200%"]) {
      expect(
        await panel.evaluate(async (el, scale) => {
          const root = document.documentElement;
          root.style.fontSize = scale;
          await document.fonts.ready;
          return [
            root.scrollWidth - innerWidth,
            ...Array.from(el.querySelectorAll("button,a,label"))
              .filter((item) => item.getBoundingClientRect().height < 44)
              .map((item) => item.tagName),
          ];
        }, size),
      ).toEqual([0]);
    }
  }
  await page.evaluate(() =>
    document.documentElement.style.removeProperty("font-size"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.screenshot({ path: `.local/inspection/m8-${name}.png` });
}

test("M8 early Finish lets a member add missing essentials privately, then grant each use explicitly", async ({
  page,
}) => {
  const a = await earlyFinish(page, `${input} Keep ROUTE-X private.`);
  const panel = page.getByRole("region", { name: "Your essentials" });
  const before = await a.get("me/profile");
  const preview = button(page, "Preview answers");
  await expect(preview).toBeDisabled();
  await expect(panel.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(panel).not.toContainText(/ROUTE-X|Sundays/);
  await page.getByLabel("A committed relationship", { exact: true }).check();
  await page.getByLabel("Weeknights", { exact: true }).check();
  await inspect(page, "essentials");
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () =>
    (
      await (window as unknown as { axe: typeof axe }).axe.run(document)
    ).violations.map((v) => v.id),
  );
  expect(violations).toEqual([]);
  await preview.click();
  await expect(
    panel.getByRole("heading", { name: "Check your answers" }),
  ).toBeFocused();
  await expect(panel).toContainText("I can meet on weeknights.");
  await expect(panel).not.toContainText("I can travel 20 minutes.");
  await button(page, "Revise answers").click();
  await expect(page.getByLabel("Weeknights", { exact: true })).toBeChecked();
  await preview.click();
  await button(page, "Cancel").click();
  expect(await a.get("me/profile")).toEqual(before);
  await button(page, "Review essentials").click();
  await page.getByLabel("A committed relationship", { exact: true }).check();
  await page.getByLabel("Weeknights", { exact: true }).check();
  await preview.click();
  await inspect(page, "essentials-preview");
  await button(page, "Save privately").click();
  await expect(panel).toContainText("Matching off");
  await page.reload();
  const saved = await a.get("me/profile");
  expect(saved.review).toMatchObject({
    missing_required: [],
    portrait: [],
    matching: [],
  });
  expect(
    saved.review.facts.filter((f) => f.confirmed).map((f) => f.quote),
  ).toEqual(["I want a committed relationship", "I can meet on weeknights"]);
  expect(await a.countRuns()).toBe(0);
  for (const label of ["Relationship goal", "Time to meet", "Travel limit"]) {
    if (!(await panel.isVisible()))
      await button(page, "Review essentials").click();
    await panel.getByRole("link", { name: new RegExp(label) }).click();
    const row = page.getByRole("region", { name: label, exact: true });
    await expect(row).toBeFocused();
    await row.getByLabel("Use for matching").check();
    await row.getByTestId("confirm-fact").click();
    await expect(row.getByText("Stop using for matching")).toBeVisible();
  }
  await page.reload();
  await button(page, "Review essentials").click();
  await expect(panel).toContainText("3 of 3 approved for matching");
  await expect(panel).toContainText("Check setup");
  await inspect(page, "essentials-set");
  const home = await a.get("me/home");
  expect(home.gate).toMatchObject({ eligible: false, missing: [] });
  expect((await a.get("me/profile")).review.portrait).toEqual([]);
  expect(
    (await a.get("me/profile")).review.facts.find((f) => f.field === "route"),
  ).toMatchObject({
    private_only: true,
    use_for_matching: false,
    share_allowed: false,
  });
});

test("M8 partial completion honors a skipped choice and rejects a stale preview", async ({
  page,
}) => {
  const a = await earlyFinish(page);
  const before = await a.get("me/profile");
  await page.getByLabel("Weekends", { exact: true }).check();
  await button(page, "Preview answers").click();
  await expect(button(page, "Save privately")).toBeVisible();
  const travel = before.review.facts.find((f) => f.field === "travel_limit");
  if (!travel) throw Error("Missing travel fixture");
  const other = await a.post("me/profile/confirm", {
    expected_profile_revision: before.profile_revision,
    facts: [
      {
        fact_id: travel.fact_id,
        use_for_matching: true,
        share_allowed: false,
        strength: "preference",
      },
    ],
  });
  await button(page, "Save privately").click();
  await expect(page.getByText("(STALE)", { exact: true })).toBeVisible();
  expect(await a.get("me/profile")).toEqual(other);
  await page.reload();
  await button(page, "Review essentials").click();
  await page.getByLabel("Weekends", { exact: true }).check();
  await button(page, "Preview answers").click();
  await button(page, "Save privately").click();
  await expect(page.getByText("Matching off", { exact: true })).toBeVisible();
  expect((await a.get("me/profile")).review).toMatchObject({
    missing_required: ["relationship_intent"],
    matching: other.review.matching,
    portrait: [],
  });
});
