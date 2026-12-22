// Run with node from a checkout containing the reviewed gallery.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const { fileURLToPath, pathToFileURL } = require("node:url");
const { chromium, webkit } = require("@playwright/test");

const gallery = path.resolve(__dirname, "../../../validation/ask-shero");
const build = "PSHPRNLHKXNMVxmEVHEGo";
const filename = path.join(__dirname, "index.html");
const devices = ["ios", "pixel", "cover", "inner"];
const primary = Array.from(
  { length: 15 },
  (_, i) => "J" + String(i + 1).padStart(2, "0"),
);
const shots = [...primary, "J04-voice", "J06-closed", "J13-closed"];
const cases = [...shots, "preview"];
const hash = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const receipt = (name) =>
  JSON.parse(readFileSync(path.join(gallery, name + ".json"), "utf8"));

function evidence() {
  // Pin the original evidence so a later gallery cannot silently replace this review.
  const manifest = path.join(gallery, "evidence.sha256");
  assert.equal(
    hash(manifest),
    "6ea32089730c8c8cc844adb1fcc6cda46c6e3f911322d544b9cd07468bcdf0ac",
  );
  for (const line of readFileSync(manifest, "utf8").trim().split("\n")) {
    const [expected, file] = line.split("  ");
    assert.equal(hash(path.join(gallery, file)), expected, file);
  }
  for (const device of devices) {
    const run = receipt(device + "/run");
    assert.equal(run.build, build);
    assert.equal(run.checks.length, shots.length);
    for (const id of shots) {
      const capture = run.captures.find(
        (c) => c.name === id || c.file === id + ".png",
      );
      assert(capture, device + " " + id);
      assert(
        run.checks.some(
          (s) => s.startsWith(id + " ·") && s.includes("No new commands"),
        ),
      );
      if (device !== "ios") assert.equal(capture.overflow, 0);
      if (device === "inner" || device === "cover") {
        assert.match(run.environment, /USB Fold7/);
        assert.equal(capture.posture, device === "inner" ? "OPENED" : "CLOSED");
        assert.equal(capture.overrideActive, false);
      }
    }
  }
  for (const engine of ["chromium", "webkit"]) {
    const run = receipt(engine);
    assert.equal(run.build, build);
    for (const id of primary) {
      const c = run.comparisons.find((row) => row.shot === id);
      assert.deepEqual(
        [c.actions, c.menuTaps, c.clarifications, c.approvals],
        [3, 0, 0, 0],
      );
    }
  }
  for (const [, target] of readFileSync(
    path.join(__dirname, "README.md"),
    "utf8",
  ).matchAll(/\]\(([^)]+)\)/g)) {
    if (target.startsWith("https://")) continue;
    const [file, anchor] = target.split("#");
    assert(existsSync(path.resolve(__dirname, file)), target);
    if (file === "index.html" && anchor) assert(cases.includes(anchor), anchor);
  }
  console.log(
    "Evidence checksums, 4 device receipts, 2 browser records and local review links passed.",
  );
}

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    const errors = [],
      links = new Set();
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("requestfailed", (r) => errors.push(r.url()));
    await page.goto(pathToFileURL(filename).href);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator("footer code").innerText(), build);
    const journey = page.locator("#journey"),
      view = page.locator("#view");
    assert.equal(await journey.inputValue(), "J04");
    const ids = await journey
      .locator("option")
      .evaluateAll((nodes) => nodes.map((o) => o.value));
    assert.deepEqual(ids.sort(), [...cases].sort());
    let layouts = 0;
    for (const [width, height, scale] of [
      [1620, 960, 1],
      [1280, 800, 1],
      [749, 750, 1],
      [411, 869, 1],
      [390, 844, 1],
      [320, 568, 1],
      [320, 667, 2],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        (n) => (document.documentElement.style.fontSize = n * 100 + "%"),
        scale,
      );
      for (const id of ids) {
        await journey.selectOption(id);
        await page.waitForFunction(
          (key) =>
            location.hash === "#" + key &&
            document.querySelector("#board img").getAttribute("src") ===
              "reference/" +
                (key === "preview" ? key : key.slice(0, 3)) +
                ".png",
          id,
        );
        const options = await view
          .locator("option")
          .evaluateAll((nodes) => nodes.map((n) => n.value));
        const names =
          id === "preview"
            ? [
                "browser/exact",
                "browser/large-320-decision",
                "browser/approved",
              ]
            : devices;
        assert.deepEqual(options, ["all", ...names]);
        for (const mode of options) {
          await view.selectOption(mode);
          const info = await page.evaluate(async () => {
            const images = [...document.images];
            await Promise.all(images.map((img) => img.decode()));
            return {
              overflow: document.documentElement.scrollWidth - innerWidth,
              files: images.map((img) => img.src),
              links: [...document.links].map((link) => link.href),
            };
          });
          assert(
            info.overflow <= 0,
            [width, scale, id, mode, info.overflow].join(" "),
          );
          const expected = (mode === "all" ? names : [mode]).map((n) =>
            path.join(gallery, n + (id === "preview" ? "" : "/" + id) + ".png"),
          );
          assert.deepEqual(
            info.files.slice(1).map((url) => fileURLToPath(url)),
            expected,
          );
          for (const link of info.links) links.add(link);
          layouts++;
        }
      }
    }
    await page.locator("#next").click();
    await page.waitForFunction(
      () => document.querySelector("#journey").value === "J04-voice",
    );
    await page.locator("#prev").click();
    await page.waitForFunction(
      () => document.querySelector("#journey").value === "preview",
    );
    for (const url of links) assert(existsSync(fileURLToPath(url)), url);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      layouts,
      "comparison layouts passed at 7 sizes or text settings,",
      links.size,
      "local destinations checked",
    );
  } finally {
    await browser.close();
  }
}
(async () => {
  evidence();
  await check(chromium);
  await check(webkit);
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
