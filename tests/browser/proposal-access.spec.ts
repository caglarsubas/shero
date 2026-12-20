import { mkdir } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import axe from "axe-core";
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
test.beforeEach(async () => {
  await reset();
});

const yes = "I’d like to meet";
const saved = "Your answer is saved";
const closed = "This introduction has closed.";
const title = (page: Page) => page.locator("main h1");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function open(page: Page) {
  await login(page.request, "A");
  await page.goto(`${url}/proposal`);
  await expect(button(page, yes)).toBeVisible();
}
async function inspect(page: Page, name: string) {
  await page.addScriptTag({ content: axe.source });
  const failures = await page.evaluate(async () => {
    const { violations } = await (
      window as unknown as { axe: typeof axe }
    ).axe.run(document);
    return violations.map((v) => [v.id, v.nodes.map((n) => n.target)]);
  });
  expect(failures).toEqual([]);
  await page.screenshot({
    path: `.local/inspection/m13-proposal-${name}.png`,
    fullPage: true,
  });
}

async function reflow(page: Page) {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    for (const scale of [2, 1]) {
      const result = await page.evaluate(async (scale) => {
        const root = document.documentElement;
        root.style.removeProperty("font-size");
        if (scale !== 1)
          root.style.fontSize = `${scale * parseFloat(getComputedStyle(root).fontSize)}px`;
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        const modal = document.querySelector("dialog[open]");
        const targets =
          (modal ?? document.querySelector("main"))?.querySelectorAll(
            "summary,a,button,select",
          ) ?? [];
        return {
          overflow:
            root.scrollWidth > innerWidth ||
            !!(modal && modal.scrollWidth > modal.clientWidth + 1),
          small: [...targets]
            .filter((t) => {
              const { width, height } = t.getBoundingClientRect();
              return (width || height) && (width < 44 || height < 44);
            })
            .map((t) => t.textContent),
        };
      }, scale);
      expect(result, `${width} at ${scale}x`).toEqual({
        overflow: false,
        small: [],
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

test("M13 keyboard access to the deadline, pass review and private yes with one unchanged deadline", async ({
  page,
}) => {
  const { proposal, d } = await offered();
  await advance(48 * 3600 - 60);
  await open(page);
  const deadline = page.locator("main time");
  await expect(deadline).toHaveAttribute("datetime", proposal.expires_at);
  await expect(deadline).toContainText(/Feb 10, 2027.*10:00.*EST/);
  await expect(title(page)).toHaveAccessibleDescription(
    /Answer by.*Only two yeses/,
  );
  await reflow(page);
  await inspect(page, "offer");
  await page.getByRole("link", { name: "Review my decision" }).press("Enter");
  const section = page.getByRole("heading", { name: "Your decision" });
  await expect(section).toBeFocused();
  await expect(section).toBeInViewport();
  await expect(button(page, yes)).toHaveAccessibleDescription(
    /Answer by.*Only two yeses/,
  );
  await button(page, "Pass").press("Enter");
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("A reason is optional and always private.");
  await reflow(page);
  await modal.getByRole("button", { name: "Cancel" }).press("Enter");
  await expect(button(page, "Pass")).toBeFocused();
  await button(page, yes).press("Enter");
  await expect(title(page)).toHaveText(saved);
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAccessibleDescription(
    /Decision window ends.*Your yes is private/,
  );
  await expect(deadline).toHaveAttribute("datetime", proposal.expires_at);
  await inspect(page, "saved");
  expect((await d.get("me/introductions")).proposal?.accepted).toBe(false);
  await page.reload();
  await expect(title(page)).toHaveText(saved);
  await expect(button(page, "Withdraw")).toBeEnabled();
});

for (const result of ["truncated", "dropped", "unsent"] as const)
  test(`M13 ${result} private yes refreshes the actual decision without resubmission`, async ({
    page,
  }) => {
    const { a, d } = await offered();
    await open(page);
    let writes = 0;
    await page.route("**/proposals/*/decisions", async (route) => {
      writes++;
      if (result !== "unsent") {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        if (result === "truncated")
          return route.fulfill({ response, body: "{" });
      }
      await route.abort();
    });
    await button(page, yes).press("Enter");
    const committed = result !== "unsent";
    await expect(title(page)).toHaveText(
      committed ? saved : "Would you like to meet?",
    );
    await expect(title(page)).toBeFocused();
    await expect(page.locator("main")).toContainText(
      "We checked your latest decision",
    );
    await expect(page.locator(".error")).toHaveCount(0);
    expect(writes).toBe(1);
    expect((await a.get("me/introductions")).proposal?.accepted).toBe(
      committed,
    );
    expect((await d.get("me/introductions")).proposal?.accepted).toBe(false);
    await expect(button(page, committed ? "Withdraw" : yes)).toBeEnabled();
  });

test("M13 deadline conceals the card and dismisses a pass dialog before a delayed server check", async ({
  page,
}) => {
  const { a, d } = await offered();
  await advance(48 * 3600 - 2);
  await open(page);
  await button(page, "Pass").click();
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await modal.getByLabel("Private reason").selectOption("timing");
  let resume!: () => void;
  const release = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/me/introductions", async (route) => {
    await release;
    await route.continue();
  });
  try {
    await advance(2);
    await expect(page.getByText("Checking the latest status…")).toBeVisible({
      timeout: 3200,
    });
    await expect(modal).toHaveCount(0);
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(
      /Member D|timing|30 minutes/,
    );
  } finally {
    resume();
  }
  await expect(title(page)).toHaveText(closed);
  await expect(title(page)).toBeFocused();
  await expect(page.locator("main time")).toHaveCount(0);
  await inspect(page, "closed");
  for (const member of [a, d])
    expect((await member.get("me/introductions")).proposal).toMatchObject({
      state: "closed",
      card: null,
      own_card: null,
      accepted: false,
      connection_id: null,
    });
});

test("M13 returning to a private yes after expiry restores focus to a neutral closure", async ({
  page,
}) => {
  const { d } = await offered();
  await open(page);
  await button(page, yes).click();
  await expect(title(page)).toHaveText(saved);
  await page.context().setOffline(true);
  try {
    await expect(page.getByRole("article")).toHaveCount(0);
    await advance(48 * 3600);
  } finally {
    await page.context().setOffline(false);
  }
  await expect(title(page)).toHaveText(closed);
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(
    /private yes|answer|timing|Member D|30 minutes/,
  );
  await expect(page.getByRole("link", { name: "Safety Center" })).toBeVisible();
  expect((await d.get("me/introductions")).proposal).toMatchObject({
    state: "closed",
    card: null,
    own_card: null,
    accepted: false,
    connection_id: null,
  });
});
