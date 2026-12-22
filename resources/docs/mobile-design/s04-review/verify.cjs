// Run from the repository root with Playwright's Chromium and WebKit installed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL, fileURLToPath } = require("node:url");
const { chromium, webkit } = require("@playwright/test");

const reviews = [
  ["index.html", "first-build", ["ios", "pixel"], 6],
  ["follow-up.html", "../../validation/s04-review", ["ios", "pixel"], 9],
  [
    "fold7.html",
    "../../validation/s04-follow-up",
    ["cover", "inner", "ios", "pixel"],
    11,
  ],
];

async function check(engine) {
  const browser = await engine.launch();
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (request) => errors.push(request.url()));
  try {
    for (const [file, folder, devices, count] of reviews) {
      await page.goto(pathToFileURL(path.join(__dirname, file)).href);
      await page.evaluate(() => document.fonts.ready);
      const build = await page.locator("footer code").first().textContent();
      for (const device of devices) {
        const receipt = JSON.parse(
          fs.readFileSync(
            path.resolve(__dirname, folder, device, "run.json"),
            "utf8",
          ),
        );
        assert.equal(receipt.build, build, device);
        assert.equal(receipt.checks.length, count, device);
      }
      const choices = await page
        .locator("[data-view]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.view));
      assert(choices.length > 0);
      const local = new Set();
      let states = 0;
      for (const [width, height, scale] of [
        [1440, 1000, 1],
        [768, 930, 1],
        [390, 844, 1],
        [320, 568, 1],
        [320, 667, 2],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate((factor) => {
          document.documentElement.style.fontSize = factor * 100 + "%";
        }, scale);
        for (const choice of choices) {
          const button = page.locator('[data-view="' + choice + '"]');
          await button.click();
          await page.waitForSelector(
            '[data-view="' + choice + '"][aria-pressed="true"]',
          );
          const reference = page.locator("#ref");
          const modes = (await reference.isVisible())
            ? ["study", "ios", "pixel"]
            : [null];
          for (const mode of modes) {
            if (mode) await reference.selectOption(mode);
            const state = await page.evaluate(async () => {
              const images = [...document.images];
              await Promise.all(images.map((image) => image.decode()));
              return {
                overflow: document.documentElement.scrollWidth - innerWidth,
                links: [...document.links].map((link) => link.href),
                images: images.map((image) => image.src),
                zoom: images.every(
                  (image) =>
                    image.alt && image.closest("a")?.href === image.src,
                ),
              };
            });
            const label = [
              engine.name(),
              file,
              width,
              scale,
              choice,
              mode,
            ].join(" ");
            assert(
              state.overflow <= 1,
              label + " overflows by " + state.overflow,
            );
            assert.equal(state.images.length, 3, label);
            assert(state.zoom, label + " missing original or alt text");
            if (file === "fold7.html") {
              assert(
                state.images[1].endsWith("/cover/" + choice + ".png"),
                label,
              );
              assert(
                state.images[2].endsWith("/inner/" + choice + ".png"),
                label,
              );
            }
            for (const link of state.links)
              if (link.startsWith("file:")) local.add(fileURLToPath(link));
            states++;
          }
        }
      }
      for (const link of local) assert(fs.existsSync(link), link);
      assert.deepEqual(errors, []);
      console.log(
        engine.name(),
        file,
        states,
        "comparisons,",
        local.size,
        "local targets verified",
      );
    }
  } finally {
    await browser.close();
  }
}
Promise.all([check(chromium), check(webkit)]).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
