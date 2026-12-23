import { expect, test, type Page } from "@playwright/test";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async () => reset());
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function capture(page: Page, name: string) {
  const engine = page.context().browser()?.browserType().name();
  await page.screenshot({
    path: `.local/commute-review/${engine}/${name}.png`,
  });
}
async function seed(page: Page) {
  const { a, review } = await finishReport(
    ["My commute is 45 minutes. I can travel 30 minutes."],
    false,
  );
  const commute = review.review.facts.find((f) => f.field === "example");
  const travel = review.review.facts.find((f) => f.field === "travel_limit");
  if (!commute || !travel) throw Error("Missing trips");
  const before = await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: travel.fact_id,
        strength: travel.strength,
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  await login(page.request, "A");
  return { a, before, commute };
}
async function start(page: Page) {
  const { a, before, commute } = await seed(page);
  await page.goto(`${url}/review#fact-${commute.fact_id}`);
  await page
    .locator(`#fact-${commute.fact_id}`)
    .getByRole("button", { name: "Correct", exact: true })
    .press("Enter");
  return { a, before, input: page.getByLabel("What should I change?") };
}

test("the private commute is the first keyboard correction from the memory link at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { a, before } = await seed(page);
  await page.goto(`${url}/home`);
  await button(page, "Ask Shero").press("Enter");
  const panel = page.getByRole("dialog", { name: "Ask Shero" });
  const question = panel.getByRole("textbox", { name: "Ask Shero" });
  await question.fill("Who can see my commute?");
  await question.press("Enter");
  await expect(panel).toContainText("Your commute stays private");
  await expect(panel).not.toContainText(/30 minutes|45 minutes/);
  await panel.getByRole("link", { name: "Review my choices" }).press("Enter");
  await expect(page.locator("#memory")).toBeFocused();
  await page.keyboard.press("Tab");
  const shortcut = button(page, "Correct my commute");
  await expect(shortcut).toBeFocused();
  await expect(shortcut).toBeInViewport({ ratio: 1 });
  await capture(page, "memory-320");
  await page.keyboard.press("Enter");
  const input = page.getByLabel("What should I change?");
  await expect(input).toBeFocused();
  await expect(input).toHaveAccessibleDescription(
    /Private commute.*45 minutes/,
  );
  const source = page.getByText("Private commute · My commute is 45 minutes");
  await expect(source).toBeInViewport({ ratio: 1 });
  await expect(input).toBeInViewport({ ratio: 1 });
  await input.fill("Change my commute.");
  await button(page, "Preview changes").press("Enter");
  await expect(input).toBeFocused();
  const help = page.getByRole("main").getByRole("alert");
  await expect(help).toContainText("My commute is 20 minutes");
  await expect(help).toBeInViewport({ ratio: 1 });
  await expect(source).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Preview changes")).toBeInViewport({ ratio: 1 });
  await capture(page, "editor-320");
  await button(page, "Cancel").press("Enter");
  expect(await a.get("me/profile")).toEqual(before);
});
test("Direct Review keeps a named commute correction private and leaves the matched date limit alone", async ({
  page,
}) => {
  const { a, before, input } = await start(page);
  await input.fill("Change my commute to 20 minutes.");
  await button(page, "Preview changes").press("Enter");
  await expect(
    page.getByRole("heading", { name: "Check your changes" }),
  ).toBeFocused({ timeout: 4000 });
  const preview = page
    .locator("section.note")
    .filter({ has: button(page, "Confirm selected changes") })
    .last();
  await expect(preview).toContainText("After · My commute is 20 minutes");
  await expect(preview).toContainText("Your date travel limit stays unchanged");
  await expect(preview).not.toContainText("30 minutes");
  expect(await a.get("me/profile")).toEqual(before);
  await capture(page, "preview");
  await button(page, "Confirm selected changes").press("Enter");
  await expect(
    page.getByRole("heading", { name: "My commute is 20 minutes" }),
  ).toBeVisible();
  const saved = await a.get("me/profile");
  expect(saved.review.facts.find((f) => f.field === "example")).toMatchObject({
    value: "My commute is 20 minutes",
    private_only: true,
    quote: "Change my commute to 20 minutes",
    can_match: false,
    share_allowed: false,
  });
  expect(saved.review.facts.find((f) => f.field === "travel_limit")).toEqual(
    before.review.facts.find((f) => f.field === "travel_limit"),
  );
  expect(saved.review.matching).toEqual(before.review.matching);
  expect(saved.review.portrait).toEqual(before.review.portrait);
});
test("Direct Review keeps recovery on the selected trip while explicit date travel remains available", async ({
  page,
}) => {
  const { a, before, input } = await start(page);
  await expect(input).toHaveAttribute("placeholder", /commute/i);
  const sample = page.getByLabel("Voice correction");
  await expect(sample).toHaveValue("");
  await expect(page.locator(".correction-form")).not.toContainText(
    "I can travel",
  );
  await expect(button(page, "Play correction")).toHaveCount(0);
  await expect(
    page.getByText("Private commute · My commute is 45 minutes"),
  ).toBeInViewport({ ratio: 1 });
  await input.fill("Change my commute.");
  await button(page, "Preview changes").press("Enter");
  const warning = page.getByRole("main").getByRole("alert");
  await expect(warning).toContainText("My commute is 20 minutes");
  await expect(warning).not.toContainText("I can travel");
  await expect(input).toBeFocused();
  await expect(input).toHaveAccessibleDescription(/My commute is 20 minutes/);
  await expect(warning).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Confirm selected changes")).toHaveCount(0);
  await capture(page, "recovery");
  await sample.selectOption("travel_edit");
  await expect(button(page, "Play correction")).toBeVisible();
  await expect(input).toHaveValue("Change my commute.");
  await sample.selectOption("");
  await input.fill("My commute is 20 minutes.");
  await expect(warning).toHaveCount(0);
  await button(page, "Preview changes").press("Enter");
  await expect(
    page.getByText("My commute is 20 minutes", { exact: true }),
  ).toBeVisible();
  await button(page, "Revise").press("Enter");
  await input.fill("I can travel 20 minutes for a date.");
  await button(page, "Preview changes").press("Enter");
  await expect(
    page.getByText(/Saving will replace your 30-minute limit/),
  ).toBeVisible();
  await capture(page, "explicit-date");
  await button(page, "Cancel").press("Enter");
  await expect(button(page, "Confirm selected changes")).toHaveCount(0);
  expect(await a.get("me/profile")).toEqual(before);
});

for (const [index, phrase] of [
  "I can travel 20 minutes.",
  "I can  travel 20 minutes.",
  "I can travel 20 minutes .",
  "I’ll travel 20 minutes.",
  "Actually, I can travel 20 minutes.",
  "I can travel 20 minutes. Please leave the rest alone.",
  "I’ll  travel 20 minutes . Please leave the rest alone.",
  "Actually, I can travel 20 minutes and leave the rest alone.",
  "I can travel 20 minutes!",
  "I can travel 20 minutes; leave the rest alone.",
  "I can travel 20 minutes,",
].entries()) {
  test(`G1-${index} the old travel example in a commute editor requires an explicit trip before any date preview`, async ({
    page,
  }) => {
    const { a, before, input } = await start(page);
    const previews: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/v1/me/edits/preview")
        previews.push(request.postDataJSON().text);
    });
    await input.fill(phrase);
    await button(page, "Preview changes").press("Enter");
    const question = page.getByText(
      "Is 20 minutes for your commute or travel to a date?",
      { exact: true },
    );
    await expect(question).toBeFocused({ timeout: 2500 });
    await expect(button(page, "Confirm selected changes")).toHaveCount(0);
    if (!index) await capture(page, "which-trip");
    await button(page, "My commute").press("Enter");
    await expect(page.getByText(/My commute is 20 minutes\./)).toBeFocused();
    expect(previews).toEqual([]);
    await button(page, "Edit my answer").press("Enter");
    await expect(input).toBeFocused();
    await button(page, "Preview changes").press("Enter");
    await button(page, "Travel for dates").press("Enter");
    await expect(
      page.getByText(/Saving will replace your 30-minute limit/),
    ).toBeVisible();
    expect(previews).toHaveLength(1);
    await button(page, "Cancel").press("Enter");
    expect(await a.get("me/profile")).toEqual(before);
  });
}

test("Play and interrupt the correction. Unchanged values in Review and Ask never offer a save", async ({
  page,
  browserName,
}) => {
  const { runTrips } = await import("../fold/trips");
  await page.setViewportSize({ width: 384, height: 749 });
  const observations: object[] = [];
  const checks = await runTrips(
    page,
    {
      touch: async (control) => control.click(),
      capture: async (p, name) => {
        await p.waitForTimeout(250);
        await p.screenshot({
          path: `.local/trip-tests/${browserName}/${name}.png`,
        });
      },
    },
    observations,
  );
  expect(checks).toHaveLength(7);
});

test("Private commute field, action and Cancel stay inside a shortened viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 749, height: 750 });
  const { input } = await start(page);
  await input.fill("Change my commute.");
  await page.setViewportSize({ width: 749, height: 428 });
  const { editingBounds } = await import("../fold/trips");
  for (const name of ["03-keyboard", "04-retry"]) {
    if (name === "04-retry") await button(page, "Preview changes").click();
    await expect(input).toBeFocused();
    await page.waitForTimeout(550);
    await editingBounds(page, name);
  }
});
