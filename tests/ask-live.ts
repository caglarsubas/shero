import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { config } from "../packages/db/config";
import { pool } from "../packages/db/core";
import { reset } from "./helpers";
import { finishReport } from "./report-fixtures";
import { startWeb, login, stop, url } from "./services";
import { resolveIntent } from "../packages/providers/ask";

if (!config.test || process.env.SHERO_ASK_ENGINE !== "1")
  throw Error("EXPLICIT_LOCAL_ENGINE_REQUIRED");
await reset();
const { a } = await finishReport([
  "I run on Saturdays. ROUTE-X",
  "I can travel 30 minutes.",
]);
const web = await startWeb();
const dir = ".local/ask-engine";
const readBuild = async () =>
  (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim();
const build = await readBuild();
const cases = [
  ["J04", "Could folks tell that I jog?"],
  ["J05", "When might I get an update?"],
  ["J06", "What makes us compatible?"],
  ["J07", "How do I begin talking?"],
  ["J11", "Can I put this on hold?"],
] as const;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await mkdir(dir, { recursive: true });
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  const profile = await a.get("me/profile");
  const checks = [];
  const panel = page.getByRole("dialog", { name: "Ask Shero" });
  let offOrigin = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).origin !== url) offOrigin++;
  });
  for (const [id, text] of cases) {
    expect(resolveIntent(text).journey).toBeNull();
    await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
    await panel
      .getByRole("textbox", { name: "Ask Shero", exact: true })
      .fill(text);
    const response = page.waitForResponse(
      (r) =>
        r.url() === `${url}/api/v1/me/requests/resolve` &&
        r.request().method() === "POST",
    );
    await panel.getByRole("button", { name: "Ask", exact: true }).click();
    const r = await response;
    const result = await r.json();
    console.log(id, r.status(), result.router, result.journey);
    expect(result.router).toBe("engine");
    expect(result.journey).toBe(id);
    expect(result.decision).toBeUndefined();
    expect(JSON.stringify(result)).not.toMatch(
      /ROUTE-X|Saturday|API_KEY|Bearer/,
    );
    await expect(panel.getByText("Local LLM · rehearsal")).toBeVisible();
    await expect(panel.locator(`[data-ask-journey="${id}"]`)).toBeVisible();
    if (id === "J04") {
      await expect(panel).toContainText("Nothing about running is shared");
      await page.screenshot({ path: `${dir}/engine.png` });
      const next = await page.waitForResponse(
        (r) => r.url().endsWith("/me/requests/resolve"),
        { timeout: 6000 },
      );
      expect(next.request().postDataJSON().refresh).toBe(true);
      expect(await next.json()).toMatchObject({ journey: id, router: "local" });
    }
    await panel.getByRole("button", { name: "Close", exact: true }).click();
    checks.push({
      journey: id,
      status: r.status(),
      router: result.router,
      kind: result.kind,
    });
  }
  expect(await a.get("me/profile")).toEqual(profile);
  expect(offOrigin).toBe(0);
  expect(await readBuild()).toBe(build);
  await writeFile(
    `${dir}/engine.json`,
    `${JSON.stringify(
      {
        build,
        synthetic: true,
        transport: "Local LLM Engine via the authenticated server",
        finished: new Date().toISOString(),
        checks,
        profileUnchanged: true,
        browserOffOriginRequests: offOrigin,
        recheckWithoutInference: true,
      },
      null,
      2,
    )}\n`,
  );
} finally {
  await browser?.close();
  await stop(web);
  await pool.end();
}
