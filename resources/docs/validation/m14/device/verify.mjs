import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium, webkit } from "@playwright/test";

const worksheet = new URL("./index.html", import.meta.url).href;
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      offline: true,
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("request", (r) => {
      if (r.url() !== worksheet) errors.push("Unexpected request");
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(worksheet);
    const phone = page.getByLabel("Phone and screen reader");
    const size = page.getByLabel("Text size");
    const fields = page
      .getByRole("group", { name: "Guided checks" })
      .getByRole("combobox");
    const outcome = async (expected) =>
      assert.equal(await page.locator("#outcome").textContent(), expected);
    const stopped = async () => {
      await outcome("Stop testing");
      assert(
        await page
          .getByRole("status")
          .evaluate((el) => el === document.activeElement),
      );
      assert(await fields.last().isDisabled());
    };
    const clear = async (confirmed) => {
      page.once("dialog", (dialog) =>
        confirmed ? dialog.accept() : dialog.dismiss(),
      );
      await page.getByRole("button", { name: "Clear sheet" }).click();
    };

    assert.equal(await fields.count(), 6);
    assert(await fields.first().isDisabled());
    await page.getByRole("button", { name: "Stop for defect" }).click();
    await stopped();
    await clear(false);
    await outcome("Stop testing");
    await clear(true);
    await outcome("No observations yet");
    assert(await phone.evaluate((el) => el === document.activeElement));
    await phone.selectOption("VoiceOver");
    assert(await fields.first().isDisabled());
    await size.selectOption("200%");
    await fields.first().selectOption("incomplete");
    await outcome("Incomplete rehearsal");
    assert(await phone.isDisabled());
    await fields.first().selectOption("assisted");
    await outcome("In progress");
    for (const field of (await fields.all()).slice(1))
      await field.selectOption("observed");
    await outcome("Completed with help");

    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const scale of ["100%", "200%"]) {
        const fits = await page.evaluate((size) => {
          const root = document.documentElement;
          root.style.fontSize = size;
          return (
            root.scrollWidth <= root.clientWidth &&
            [...document.querySelectorAll("button, select, a")].every((el) => {
              const rect = el.getBoundingClientRect();
              return (
                rect.height >= 48 &&
                rect.width >= 48 &&
                rect.left >= 0 &&
                rect.right <= root.clientWidth
              );
            })
          );
        }, scale);
        assert(fits, engine.name() + " " + width + " " + scale);
      }
    }
    await page.addScriptTag({ path: axe });
    const violations = await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => v.id),
    );
    assert.deepEqual(violations, []);
    await fields.first().selectOption("observed");
    await outcome("All checks observed");
    await fields.last().selectOption("incomplete");
    await outcome("Incomplete rehearsal");
    await fields.last().selectOption("stop");
    await stopped();
    await page.reload();
    await outcome("No observations yet");
    await phone.selectOption("TalkBack");
    await size.selectOption("Default");
    await fields.nth(1).selectOption("assisted");
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    assert.deepEqual(
      await page
        .locator("select")
        .evaluateAll((nodes) => nodes.map((s) => s.value)),
      Array(8).fill(""),
    );
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "· 8 layouts, 48px controls, 0 axe violations in one filled state, outcomes, stops, clearing and offline checks passed",
    );
  } finally {
    await browser.close();
  }
}
