import { expect, type Locator, type Page, test } from "@playwright/test";
import { connect } from "../connect";
import { reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));

async function fromHome(page: Page, question: string) {
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Ask Shero" });
  await panel.getByRole("textbox", { name: "Ask Shero" }).fill(question);
  await panel.getByRole("button", { name: "Ask", exact: true }).click();
  return panel;
}

async function planDraft(page: Page) {
  const panel = await fromHome(page, "Could we do Thursday after six?");
  await panel
    .getByLabel("When in DC?")
    .selectOption({ label: "Thu, Feb 11 · 6–8 pm DC" });
  await panel.getByLabel("Where?").selectOption({ label: "Central DC" });
  return panel.getByRole("button", { name: "Review availability" });
}

// No locator action may scroll a hidden control into view before this check.
async function visibleGroup(group: Locator, size: number) {
  await expect(group).toHaveCount(size);
  await expect
    .poll(() =>
      group.evaluateAll(async (elements) => {
        const bounds = () =>
          elements.map((el) => {
            const { top, left, width, height, bottom, right } =
              el.getBoundingClientRect();
            const vv = window.visualViewport;
            const inside =
              top >= (vv?.offsetTop ?? 0) + 8 &&
              left >= 0 &&
              bottom + 8 <=
                (vv?.height ?? innerHeight) + (vv?.offsetTop ?? 0) &&
              right <= innerWidth &&
              height > 0 &&
              width > 0;
            return inside &&
              el.contains(
                document.elementFromPoint(left + width / 2, top + height / 2),
              )
              ? top
              : null;
          });
        const initial = bounds();
        await new Promise((resolve) => setTimeout(resolve, 180));
        return initial.every((y, i) => y !== null && y === bounds()[i]);
      }),
    )
    .toBe(true);
}

test("J07 · after keyboard resize the recipient, draft and whole Send button stay together", async ({
  page,
}) => {
  await reset();
  const { a, d, id } = await connect();
  await page.setViewportSize({ width: 749, height: 750 });
  const panel = await fromHome(page, "Help me start a conversation.");
  const books = "Would you like to compare our favorite books?";
  await panel.getByLabel("Private draft").fill(books);
  await panel.getByRole("button", { name: "Use as a draft" }).click();
  const draft = page.getByLabel("Message", { exact: true });
  const actions = page.locator(
    '#chat-recipient, #chat-draft, #chat button[type="submit"]',
  );
  await expect(draft).toHaveValue(books);
  await expect(draft).toBeFocused();
  await expect(page.locator("#chat-recipient")).toHaveText("To member D");
  await expect(page.getByText("Optional opener")).toHaveCount(0);
  for (const viewport of [
    { width: 749, height: 428 },
    { width: 411, height: 543 },
    { width: 320, height: 345 },
  ]) {
    await page.setViewportSize(viewport);
    await draft.fill(books);
    await visibleGroup(actions, 3);
    await draft.fill(
      "A question about books.\nWhich one did you like?\nI could bring mine.",
    );
    await visibleGroup(actions, 3);
  }
  // Move to the plan link during the same input event, before a layout
  // callback could reclaim focus on the first typed character.
  await draft.fill("");
  const link = page.getByRole("link", { name: "Plan together", exact: true });
  await link.evaluate((plan) => {
    window.addEventListener("input", () => plan.focus(), { once: true });
  });
  await draft.press("B");
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  await expect(link).toBeFocused();
  await expect(draft).toHaveValue("B");
  expect((await a.get(`connections/${id}/messages`)).messages).toEqual([]);
  expect((await d.get(`connections/${id}/messages`)).messages).toEqual([]);
});

test("J08 · late chat layout leaves the plan, all reviewed choices and checked area visible", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  const path = `connections/${id}/plans` as const;
  const current = await a.get(path);
  const first = current.windows[0];
  const before = await a.post(path, {
    action: "offer",
    expected_revision: current.revision,
    windows: [first.id],
    zones: ["west"],
  });
  const review = await planDraft(page);
  let resume = () => {};
  const delayed = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route(
    `**/connections/${id}/messages`,
    async (route) => {
      await delayed;
      await route.continue();
    },
    { times: 1 },
  );
  const summary = page.locator("#availability-summary");
  try {
    await review.click();
    await expect(summary).toContainText("Thu, Feb 11");
    await expect(summary).toContainText(first.label);
    for (const area of ["Central DC", "West DC"])
      await expect(summary).toContainText(area);
  } finally {
    resume();
  }
  await expect(page.getByText("Optional opener")).toBeVisible();
  const group = page.locator(
    "#plan-heading, #availability-summary, .meeting-plan fieldset label:first-child:has(input:checked)",
  );
  for (const viewport of [
    { width: 749, height: 750 },
    { width: 411, height: 869 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.locator("#plan-heading")).toBeFocused();
    await visibleGroup(group, 3);
  }
  await page.getByLabel("West DC", { exact: true }).uncheck();
  await expect(summary).not.toContainText("West DC");
  await expect(summary).toContainText("Central DC");
  expect(await a.get(path)).toEqual(before);
});

test("J08 · revision change after preflight rejects arrival once and retains the latest offer", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  const path = `connections/${id}/plans` as const;
  const review = await planDraft(page);
  let advanced = false;
  await page.route(
    `**/${path}`,
    async (route) => {
      // Capture the valid preflight, then let another tab replace the offer.
      const preflight = await route.fetch();
      const prior = await preflight.json();
      await a.post(path, {
        action: "offer",
        expected_revision: prior.revision,
        windows: [prior.windows[0].id],
        zones: ["east"],
      });
      advanced = true;
      await route.fulfill({ response: preflight });
    },
    { times: 1 },
  );
  await review.click();
  await expect(page).toHaveURL(`${url}/connection`);
  expect(advanced).toBe(true);
  const failure = page.getByText(
    "No availability was added. Your plans changed. Review the latest availability first.",
  );
  await expect(failure).toBeFocused();
  await expect(failure).toBeInViewport({ ratio: 1 });
  if (page.context().browser()?.browserType().name() === "chromium") {
    await page.waitForTimeout(550);
    await expect(failure).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: ".local/ask-handoff/rejected.png" });
  }
  await expect(page.locator("#availability-summary")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit availability" }).click();
  await expect(failure).toHaveCount(0);
  await expect(page.getByLabel("East DC", { exact: true })).toBeChecked();
  await expect(
    page.getByLabel("Central DC", { exact: true }),
  ).not.toBeChecked();
  await expect(page.getByLabel(/Thu, Feb 11/)).not.toBeChecked();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Edit availability" }),
  ).toBeVisible();
  await expect(failure).toHaveCount(0);
  await expect(page.locator("#availability-summary")).toHaveCount(0);
  expect((await a.get(path)).offered?.zones).toEqual(["east"]);
});
