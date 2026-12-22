import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { engineDevices } from "./ask-journey";
import { reset } from "./helpers";
import { runAsk } from "./fold/ask";
import { startWeb, stop } from "./services";

// Reuse the same fixture stages and checks at these CSS sizes. There is no
// device connection, Android WebView, posture transition or native keyboard.
if (
  process.env.SHERO_RUNTIME !== "test" ||
  process.env.SHERO_TEST_SLOT !== "rotation" ||
  !engineDevices
)
  throw Error("USE_ISOLATED_ROTATION_SLOT_WITH_ENGINE");

const build = async () =>
  (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim();
const expected = await build();
await reset();
const web = await startWeb();
try {
  const browser = await chromium.launch();
  try {
    for (const viewport of [
      { width: 411, height: 869 },
      { width: 749, height: 750 },
    ]) {
      const directory = `.local/ask-viewports/${viewport.width}`;
      await mkdir(directory, { recursive: true });
      const page = await browser.newPage({
        viewport,
        isMobile: true,
        hasTouch: true,
        permissions: [],
        reducedMotion: "reduce",
      });
      const captures: string[] = [];
      const checks = await runAsk(
        page,
        {
          touch: (target) => target.tap(),
          async capture(p, shot) {
            expect(
              await p.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true);
            await p.screenshot({ path: `${directory}/${shot}.png` });
            captures.push(`${shot}.png`);
          },
        },
        [],
      );
      expect(checks).toHaveLength(19);
      expect(new Set(captures).size).toBe(21);
      expect(await build()).toBe(expected);
      await writeFile(
        `${directory}/run.json`,
        `${JSON.stringify(
          {
            build: expected,
            synthetic: true,
            finished: new Date().toISOString(),
            platform: `Playwright Chromium ${browser.version()}`,
            physicalDevice: false,
            scope:
              "CSS viewport only. No handset or device posture. No horizontal overflow.",
            viewport,
            checks,
            captures,
          },
          null,
          2,
        )}\n`,
      );
      console.log(
        "PASS browser viewport",
        viewport.width,
        checks.length,
        captures.length,
        expected,
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  await stop(web);
  await pool.end();
}
