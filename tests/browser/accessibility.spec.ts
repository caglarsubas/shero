import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import axe from "axe-core";
import { dispatchContact } from "../../packages/db/contact";
import { connect } from "../connect";
import { member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

// A keyboard browser with reduced motion. No production data, microphone
// permission, remote scanner, screenshots, DOM or element text in the report.
test.use({
  isMobile: false,
  hasTouch: false,
  viewport: { width: 390, height: 844 },
});
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
const tags = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];
const widths = [320, 390, 768, 1280];
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function tabTo(
  page: Page,
  target: Locator,
  direction: "Tab" | "Shift+Tab" = "Tab",
) {
  // On WebKit, ordinary Tab skips anchors. Option+Tab visits every
  // interactive element, including links. Keep the same focus assertions.
  const key =
    page.context().browser()?.browserType().name() === "webkit"
      ? `Alt+${direction}`
      : direction;
  for (let n = 0; n < 40; n++) {
    if (await target.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
  expect(
    await target.evaluate(
      (el) =>
        el.matches(":focus-visible") &&
        getComputedStyle(el).outlineStyle !== "none",
    ),
  ).toBe(true);
}

async function open(page: Page, actor: string, path: string) {
  await page.goto("about:blank");
  await login(page.request, actor);
  await page.goto(url + path);
  await expect(page.locator("main h1")).toBeVisible();
}

async function audit(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready);
  if (!(await page.evaluate(() => "axe" in window)))
    await page.addScriptTag({ content: axe.source });
  const results = await page.evaluate(async (tags) => {
    const scanner = (window as unknown as Window & { axe: typeof axe }).axe;
    const run = await scanner.run(document, {
      elementRef: true,
      runOnly: { type: "tag", values: tags },
    });
    const summary = (rule: axe.Result) => ({
      id: rule.id,
      impact: rule.impact,
      count: rule.nodes.length,
    });
    // axe may leave overlapping layers in a native dialog unresolved. Keep
    // its flags and also measure solid foreground/background pairs. Gradients,
    // translucency and other complex backgrounds still need a human check.
    function luminance(rgb: string) {
      const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
      if (!match) return null;
      const [r, g, b] = match.slice(1).map((part) => {
        const c = Number(part) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function contrast(el: Element | undefined, paint: "fill" | "color") {
      if (!el) return null;
      const fg = luminance(getComputedStyle(el)[paint]);
      if (fg === null) return null;
      while (el) {
        const style = getComputedStyle(el);
        if (style.backgroundImage !== "none" || style.opacity !== "1")
          return null;
        const color = style.backgroundColor;
        if (color !== "rgba(0, 0, 0, 0)") {
          const bg = luminance(color);
          return bg === null
            ? null
            : (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        }
        el = el.parentElement ?? undefined;
      }
      return null;
    }
    return {
      passes: run.passes.length,
      violations: run.violations.map(summary),
      incomplete: run.incomplete.map(summary),
      supplemental_contrast: run.incomplete
        .filter((r) => r.id === "color-contrast")
        .flatMap((r) => r.nodes.map((n) => contrast(n.element, "color"))),
      // The link arrows are decorative vectors, outside axe's text rule.
      source_icon_contrast: Array.from(
        document.querySelectorAll(".recap a svg path"),
        (path) => contrast(path, "fill"),
      ),
    };
  }, tags);
  const reflow: {
    width: number;
    scale: string;
    zoom: number;
    rootSize: number;
    overflow: number;
  }[] = [];
  for (const [width, scale] of [
    ...widths.map((width) => [width, "normal"] as const),
    [768, "zoom"] as const,
    [390, "text"] as const,
  ]) {
    await page.setViewportSize({ width, height: 844 });
    const measurement = await page.evaluate(async (scale) => {
      const root = document.documentElement;
      const original = getComputedStyle(root).fontSize;
      if (scale === "zoom") root.style.zoom = "2";
      if (scale === "text")
        root.style.fontSize = `${2 * parseFloat(original)}px`;
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      const rootSize = parseFloat(getComputedStyle(root).fontSize);
      const zoom = parseFloat(getComputedStyle(root).zoom);
      const overflow = Math.max(
        0,
        root.scrollWidth - window.innerWidth,
        ...[...document.querySelectorAll("dialog[open]")].map(
          (node) => node.scrollWidth - node.clientWidth,
        ),
      );
      if (scale === "zoom") root.style.removeProperty("zoom");
      if (scale === "text") root.style.removeProperty("font-size");
      return { rootSize, zoom, overflow };
    }, scale);
    reflow.push({ width, scale, ...measurement });
  }
  return { state, ...results, reflow };
}

test("M5 representative keyboard, reflow and axe checks for members, reviewers, safety and support", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const states = [];
  const { a, d, id } = await connect();
  await member("H", false);
  await page.goto(`${url}/join`);
  await expect(button(page, "Start as member A")).toBeVisible();
  states.push(await audit(page, "welcome"));
  await tabTo(page, button(page, "Start as member A"));
  await open(page, "H", "/interview");
  await tabTo(page, button(page, "Start typing"));
  await page.keyboard.press("Enter");
  const answer = page.getByLabel("Your answer");
  await expect(answer).toBeVisible();
  await tabTo(page, answer);
  await page.keyboard.type("I want commitment.");
  await tabTo(page, button(page, "Send answer"));
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Saved answer/)).toBeVisible();
  await expect(page.locator("main h1")).toBeFocused();
  states.push(await audit(page, "typed interview"));
  await open(page, "A", "/review");
  await expect(page.getByText(/What I heard/i).first()).toBeVisible();
  states.push(await audit(page, "private review"));
  const recap = page.getByRole("region", { name: "Your private summary" });
  const links = recap.getByRole("link");
  await expect(links).toHaveCount(3);
  for (const [index, link] of (await links.all()).entries()) {
    // The source follows the summary. Return by keyboard in reverse order
    // instead of circling the entire page through every permission control.
    await tabTo(page, link, index === 0 ? "Tab" : "Shift+Tab");
    await expect(link).toHaveAccessibleName(/See source for .+/);
    const target = (await link.getAttribute("href")) ?? "";
    expect(target).toMatch(/^#fact-/);
    await page.keyboard.press("Enter");
    const source = page.locator(target);
    await expect(source).toBeFocused();
    await expect(source).toBeInViewport();
    await expect(source).toHaveCSS("outline-style", "solid");
  }
  await page.screenshot({ path: ".local/inspection/m8-source-focus.png" });
  const { messages } = await d.post(`connections/${id}/messages`, {
    text: "Would tea after work suit you?",
  });
  expect(await dispatchContact()).toBe(true);
  await open(page, "A", "/connection");
  await expect(page.locator(".thread-log")).toBeVisible();
  await expect(button(page, "Choose times and places")).toBeVisible();
  states.push(await audit(page, "chat"));
  await tabTo(page, button(page, "Report"));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await tabTo(page, button(page, "Show messages"));
  await page.keyboard.press("Enter");
  await expect(dialog.locator(".evidence-choices")).toBeVisible();
  states.push(await audit(page, "report dialog"));
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button(page, "Report")).toBeFocused();
  await a.post("safety/reports", {
    connection_id: id,
    category: "other",
    message_ids: [messages[0].id],
  });
  await open(page, "A", "/help/safety");
  await expect(button(page, "Save safety report")).toBeVisible();
  states.push(await audit(page, "safety center"));
  await open(page, "reviewer", "/home");
  await expect(
    page.getByRole("heading", { name: "DC pool", exact: true }),
  ).toBeVisible();
  await page.locator(".review-pair summary").first().press("Enter");
  states.push(await audit(page, "review queue"));
  await open(page, "safety", "/home");
  await expect(button(page, "Open case")).toBeVisible();
  states.push(await audit(page, "safety assignments"));
  await button(page, "Open case").press("Enter");
  await expect(
    dialog.getByRole("heading", { name: "Selected messages" }),
  ).toBeVisible();
  states.push(await audit(page, "assigned case"));
  await tabTo(page, button(page, "Acknowledge"));
  await page.keyboard.press("Enter");
  const status = dialog.getByRole("heading", { name: "Case status" });
  await expect(dialog).toContainText("Acknowledged");
  await expect(status).toBeFocused();
  await expect(status).toHaveAccessibleDescription("Acknowledged");
  await expect(status).toHaveCSS("outline-style", "solid");
  await page.screenshot({ path: ".local/inspection/m8-case-focus.png" });
  await page.keyboard.press("Escape");
  await expect(button(page, "Open case")).toBeFocused();
  await open(page, "support", "/home");
  await expect(
    page.getByRole("heading", { name: "28-day member reach" }),
  ).toBeVisible();
  await expect(page.getByText(/0 pending/).first()).toBeVisible();
  await page
    .getByText("Manage responder coverage", { exact: true })
    .press("Enter");
  states.push(await audit(page, "support"));
  const report = {
    synthetic: true,
    completed_at: new Date().toISOString(),
    scan_width: 390,
    scanner: `axe-core ${axe.version}`,
    browser: browser.browserType().name(),
    tags,
    keyboard: [
      "Tab focus indicators",
      "type and submit",
      "focus on next prompt",
      "follow three private summary links to visible, focused sources",
      "open and dismiss report dialog",
      "acknowledge a case and focus its updated status",
      "restore focus",
    ],
    states,
    limitations: [
      "Automated rules cover sampled Chromium states. Incomplete rules need manual review.",
      "A doubled root font and 200% CSS zoom test reflow separately from viewport widths. Browser zoom and device text scaling need manual review.",
      "No physical devices, assistive technology or human assessment of announcements, contrast over artwork or reading order.",
    ],
  };
  await writeFile(
    ".local/accessibility.json",
    `${JSON.stringify(report, null, 2)}\n`,
  );
  for (const row of states) {
    expect.soft(row.violations, row.state).toEqual([]);
    expect
      .soft(
        row.incomplete.filter((rule) => rule.id === "color-contrast"),
        row.state,
      )
      .toEqual([]);
    expect.soft(row.passes, row.state).toBeGreaterThan(0);
    if (row.state === "private review") {
      expect(row.source_icon_contrast).toHaveLength(3);
      for (const ratio of row.source_icon_contrast)
        expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
    for (const ratio of row.supplemental_contrast)
      if (ratio !== null)
        expect.soft(ratio, row.state).toBeGreaterThanOrEqual(4.5);
    expect
      .soft(row.reflow.find((item) => item.scale === "text")?.rootSize)
      .toBe(2 * row.reflow[0].rootSize);
    expect.soft(row.reflow.find((item) => item.scale === "zoom")?.zoom).toBe(2);
    expect
      .soft(
        row.reflow.filter((item) => item.overflow > 1),
        row.state,
      )
      .toEqual([]);
  }
});
