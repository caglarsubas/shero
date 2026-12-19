import { expect, test } from "@playwright/test";
import { member, reset } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

test("M5 the focused answer and Send stay reachable as the visible area shrinks and rotates", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await member("A", false);
    await login(page.request, "A");
    await page.goto(`${url}/interview`);
    await page.getByRole("button", { name: "Start typing" }).tap();
    const answer = page.getByLabel("Your answer");
    const send = page.getByRole("button", { name: "Send answer" });
    await answer.tap();
    await answer.fill(input);
    // Model a keyboard opening after focus and a rotation with an unsent draft.
    // No locator actions that could scroll the controls into view before measurement.
    for (const [width, height] of [
      [390, 362],
      [844, 162],
      [320, 328],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(answer).toBeFocused();
      await expect(answer).toHaveValue(input);
      for (const control of [answer, send]) {
        await expect
          .poll(() =>
            control.evaluate((element) => {
              const r = element.getBoundingClientRect();
              const v = window.visualViewport;
              if (!v) throw Error("Missing visual viewport");
              return (
                r.top >= v.offsetTop &&
                r.bottom <= v.offsetTop + v.height &&
                r.left >= 0 &&
                r.right <= v.width &&
                element.contains(
                  document.elementFromPoint(
                    r.left + r.width / 2,
                    r.top + r.height / 2,
                  ),
                )
              );
            }),
          )
          .toBe(true);
      }
    }
    const bounds = await send.boundingBox();
    if (!bounds) throw Error("SEND_NOT_VISIBLE");
    await page.touchscreen.tap(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await expect(page.getByText(/Saved answer/)).toBeVisible();
  } finally {
    await stop(web);
  }
});
