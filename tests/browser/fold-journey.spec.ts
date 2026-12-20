import { mkdir } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { prepareTest } from "../../packages/db/bootstrap";
import { runDraftRecovery, runFoldJourney } from "../fold/journey";
import { startWeb, stop, url } from "../services";

test("M16 a live interview returns with its draft, a new page returns with only the saved answer", async ({
  page,
}) => {
  await prepareTest();
  const web = await startWeb();
  try {
    const captures: string[] = [];
    const steps = await runDraftRecovery(page, {
      touch: (item) => item.tap(),
      async capture(p, name) {
        expect(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        captures.push(name);
      },
      async background() {
        // Browser substitute for the Android Home/STOPPED/resume sequence.
        await page.evaluate(() => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await expect(
          page.getByRole("button", { name: "Resume", exact: true }),
        ).toBeVisible();
        await page.evaluate(() => {
          Reflect.deleteProperty(document, "hidden");
          document.dispatchEvent(new Event("visibilitychange"));
        });
        return page;
      },
      async restart(p) {
        const fresh = await p.context().newPage();
        await p.close();
        await fresh.goto(`${url}/join`);
        return fresh;
      },
    });
    expect(steps).toHaveLength(4);
    expect(captures).toEqual(["typed-draft", "paused", "resumed", "restarted"]);
  } finally {
    await stop(web);
  }
});

test("M15 from a narrow draft to a wide introduction and private safety receipt", async ({
  page,
}) => {
  await prepareTest();
  const web = await startWeb();
  try {
    await mkdir(".local/inspection", { recursive: true });
    await page.setViewportSize({ width: 412, height: 880 });
    const steps = await runFoldJourney(page, {
      touch: (item) => item.tap(),
      changeDisplay: (p) => p.setViewportSize({ width: 840, height: 925 }),
      async capture(p, name) {
        expect(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await p.screenshot({ path: `.local/inspection/m15-${name}.png` });
      },
      async interruptOffer(p, whileAway) {
        // The USB run uses actual Android activity switches. These events
        // exercise the same assertions in desktop browser engines.
        const masked = await p.evaluate(() => {
          Object.defineProperty(document, "hidden", {
            value: true,
            configurable: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          return !document.querySelector(
            "main article, dialog[open], main time",
          );
        });
        expect(masked).toBe(true);
        await whileAway?.();
        await p.setViewportSize(
          whileAway ? { width: 840, height: 925 } : { width: 360, height: 762 },
        );
        await p.evaluate(() => {
          Reflect.deleteProperty(document, "hidden");
          document.dispatchEvent(new Event("visibilitychange"));
        });
        return p;
      },
    });
    expect(steps).toHaveLength(7);
  } finally {
    await stop(web);
  }
});
