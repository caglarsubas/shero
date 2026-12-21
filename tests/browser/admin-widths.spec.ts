import { expect, test } from "@playwright/test";
import { runAdmin } from "../fold/admin";
import { reset } from "../helpers";
import { startWeb, stop } from "../services";

// Replay the measured CSS sizes in desktop engines even without a USB device.
// This checks reflow, not hardware, system overlays or the folding transition.
test.use({ hasTouch: true, isMobile: false });
for (const [width, height] of [
  [411, 869],
  [749, 750],
]) {
  test(`FG-18 browser reflow through handoff at ${width}x${height}`, async ({
    page,
    browserName,
  }) => {
    await reset();
    const web = await startWeb();
    try {
      await page.setViewportSize({ width, height });
      const stages: string[] = [];
      const checks = await runAdmin(page, {
        touch: async (item) => {
          await item.tap();
        },
        capture: async (current, name) => {
          expect(
            await current.evaluate(() => {
              const modal = document.querySelector("dialog[open]");
              return (
                document.documentElement.scrollWidth <= innerWidth &&
                (!modal || modal.scrollWidth <= modal.clientWidth)
              );
            }),
            name,
          ).toBe(true);
          if (["offer", "pending", "accepted"].includes(name)) {
            const notice = current.locator(".case-effects");
            await expect(notice).toBeInViewport({ ratio: 1 });
            await expect(notice).toContainText("No messages are sent.");
          }
          await current.screenshot({
            path: `.local/inspection/${browserName}-${width}-${name}.png`,
          });
          stages.push(name);
        },
      });
      expect(new Set(stages).size).toBe(8);
      expect(checks).toHaveLength(7);
    } finally {
      await stop(web);
    }
  });
}
