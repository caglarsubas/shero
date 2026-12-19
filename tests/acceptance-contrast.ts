// Supplemental evidence for the three incomplete axe results in the M5
// assigned-case dialog. Only synthetic fixtures from the marked contrast DB.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { dispatchContact } from "../packages/db/contact";
import { config } from "../packages/db/config";
import { pool } from "../packages/db/core";
import { connect } from "./connect";
import { reset } from "./helpers";
import { login, startWeb, stop, url } from "./services";

const viewport = { width: 390, height: 844 };
const targets = [
  "dialog[open] .case-reader li time",
  "dialog[open] .case-actions > span.small time",
  "dialog[open] .case-effects strong",
  "dialog[open] .case-effects span:first-of-type",
  "dialog[open] .case-effects span:last-of-type",
];

function luminance(channels: number[]) {
  const [r, g, b] = channels.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function inspect(page: Page, png: Buffer) {
  return page.evaluate(
    async ({ targets, image }) => {
      const scanner = (window as unknown as Window & { axe: typeof axe }).axe;
      const run = await scanner.run(document, {
        elementRef: true,
        runOnly: { type: "rule", values: ["color-contrast"] },
      });
      const modal = document.querySelector("dialog[open]:modal");
      if (!modal) throw Error("Expected the active case dialog");
      const bounds = modal.getBoundingClientRect();
      const bytes = Uint8Array.from(atob(image), (ch) => ch.charCodeAt(0));
      const raster = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
      if (
        raster.width !== innerWidth ||
        raster.height !== innerHeight ||
        devicePixelRatio !== 1
      )
        throw Error("Expected a single screenshot pixel per CSS pixel");
      const canvas = document.createElement("canvas");
      canvas.width = raster.width;
      canvas.height = raster.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Missing 2D canvas");
      ctx.drawImage(raster, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const incomplete = run.incomplete.flatMap((rule) => rule.nodes);
      return {
        open_modal: modal.matches(":modal"),
        dialog_bounds: bounds.toJSON(),
        violations: run.violations.map((rule) => rule.id),
        incomplete_count: incomplete.length,
        nodes: targets.map((selector) => {
          const matches = document.querySelectorAll(selector);
          if (matches.length !== 1) throw Error(`Ambiguous target ${selector}`);
          const el = matches[0];
          const flagged = incomplete.find((n) => n.element === el);
          const style = getComputedStyle(el);
          const fg = style.color;
          // Fail closed if there is no simple, opaque background or an effect
          // could change how the browser composites the dialog.
          let bg = "";
          for (
            let ancestor: Element | null = el;
            ancestor;
            ancestor = ancestor.parentElement
          ) {
            const css = getComputedStyle(ancestor);
            if (
              css.opacity !== "1" ||
              css.filter !== "none" ||
              css.mixBlendMode !== "normal" ||
              css.backgroundImage !== "none"
            )
              throw Error("Complex compositing needs manual review");
            if (!bg && css.backgroundColor !== "rgba(0, 0, 0, 0)")
              bg = css.backgroundColor;
            if (ancestor === modal) break;
          }
          const [foreground, background] = [fg, bg].map((value) => {
            const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value);
            if (!match) throw Error("Expected opaque sRGB colors");
            return match.slice(1).map(Number);
          });
          // A wrapped timestamp's bounding box includes unrelated words on
          // adjacent lines. Probe text fragments individually instead.
          const range = document.createRange();
          range.selectNodeContents(el);
          const lines = [...range.getClientRects()]
            .filter((r) => r.width && r.height)
            .map((r) => {
              let tested = 0,
                obscured = 0,
                ink = 0,
                paper = 0,
                unexpected = 0;
              for (let y = Math.ceil(r.top); y < Math.floor(r.bottom); y++) {
                for (let x = Math.ceil(r.left); x < Math.floor(r.right); x++) {
                  tested++;
                  if (!el.contains(document.elementFromPoint(x + 0.5, y + 0.5)))
                    obscured++;
                  const index = (y * canvas.width + x) * 4;
                  if (foreground.every((v, i) => pixels[index + i] === v))
                    ink++;
                  if (background.every((v, i) => pixels[index + i] === v))
                    paper++;
                  // Antialiasing can blend ink and paper between their endpoints.
                  if (
                    foreground.some(
                      (v, i) =>
                        pixels[index + i] < Math.min(v, background[i]) - 1 ||
                        pixels[index + i] > Math.max(v, background[i]) + 1,
                    )
                  )
                    unexpected++;
                }
              }
              return {
                bounds: r.toJSON(),
                inside_dialog_and_viewport:
                  r.top >= Math.max(0, bounds.top) &&
                  r.left >= Math.max(0, bounds.left) &&
                  r.bottom <= Math.min(innerHeight, bounds.bottom) &&
                  r.right <= Math.min(innerWidth, bounds.right),
                tested,
                obscured,
                ink,
                paper,
                unexpected,
              };
            });
          return {
            selector,
            axe_target: flagged?.target ?? null,
            axe_reason: flagged?.any[0]?.message ?? null,
            foreground,
            background,
            font_size: style.fontSize,
            visible_in_modal:
              modal.contains(el) &&
              el.checkVisibility({
                checkOpacity: true,
                checkVisibilityCSS: true,
              }),
            lines,
          };
        }),
      };
    },
    { targets, image: png.toString("base64") },
  );
}

if (!config.test || config.slot !== "contrast")
  throw Error("ISOLATED_CONTRAST_DB_REQUIRED");
await reset();
const web = await startWeb();
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  const { a, d, id } = await connect();
  const { messages } = await d.post(`connections/${id}/messages`, {
    text: "Would tea after work suit you?",
  });
  expect(await dispatchContact()).toBe(true);
  await a.post("safety/reports", {
    connection_id: id,
    category: "other",
    message_ids: [messages[0].id],
  });
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    timezoneId: "America/New_York",
  });
  await login(page.request, "safety");
  await page.goto(`${url}/home`);
  const opener = page.getByRole("button", { name: "Open case", exact: true });
  await opener.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Selected messages" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Acknowledge" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addScriptTag({ content: axe.source });
  const png = await page.screenshot();
  const state = await inspect(page, png);
  const nodes = state.nodes.map((node) => {
    const a = luminance(node.foreground),
      b = luminance(node.background);
    return {
      ...node,
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    };
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(state.violations).toEqual([]);
  expect(state.incomplete_count).toBe(0);
  expect(state.incomplete_count).toBe(
    nodes.filter((node) => node.axe_target).length,
  );
  for (const node of nodes) {
    expect(node.visible_in_modal).toBe(true);
    expect(node.ratio).toBeGreaterThanOrEqual(4.5);
    expect(node.lines.length).toBeGreaterThan(0);
    for (const line of node.lines) {
      expect(line.inside_dialog_and_viewport).toBe(true);
      expect(line.obscured).toBe(0);
      expect(line.unexpected).toBe(0);
      expect(line.ink).toBeGreaterThan(0);
      expect(line.paper).toBeGreaterThan(0);
    }
  }
  const report = {
    synthetic: true,
    completed_at: new Date().toISOString(),
    build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
    viewport,
    browser: `Chromium ${browser.version()}`,
    scanner: `axe-core ${axe.version}`,
    screenshot_sha256: createHash("sha256").update(png).digest("hex"),
    method:
      "Color contrast from opaque sRGB styles. Screenshot checked for ink and paper per text fragment. Hit test at each interior CSS pixel center.",
    limitation:
      "One automated dialog state. Human visual and assistive technology review remain pending.",
    threshold: 4.5,
    escape_restored_focus: true,
    ...state,
    nodes,
  };
  await mkdir(".local", { recursive: true });
  await writeFile(".local/uat-contrast.png", png);
  await writeFile(
    ".local/uat-contrast.json",
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(
    `PASS assigned-case contrast and visibility for ${nodes.length} nodes, ${state.incomplete_count} axe-incomplete`,
  );
} finally {
  await browser?.close();
  await stop(web);
  await pool.end();
}
