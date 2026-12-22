// Run with node from a checkout containing the reviewed gallery.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const { fileURLToPath, pathToFileURL } = require("node:url");
const { chromium, webkit } = require("@playwright/test");

const landing = process.argv.includes("--landing");
const followUp = landing || process.argv.includes("--follow-up");
const edition = {
  original: {
    folder: "ask-shero",
    build: "PSHPRNLHKXNMVxmEVHEGo",
    manifest:
      "6ea32089730c8c8cc844adb1fcc6cda46c6e3f911322d544b9cd07468bcdf0ac",
    page: "index.html",
    notes: "README.md",
    initial: "J04",
    compare: "follow-up.html",
  },
  engine: {
    folder: "ask-engine",
    build: "ZWTYDCVyuUvDUjIWzkeze",
    manifest:
      "4918862ae28184e9c60f419f8e2c48b9c667304c245995ff166491fccc2dbbf3",
    page: "follow-up.html",
    notes: "FOLLOW_UP.md",
    initial: "J04-preview",
    compare: "index.html",
  },
  landing: {
    folder: "ask-landing",
    build: "Lw7bAftDeoO4QpdixrvXv",
    manifest:
      "1871f7f1b892b39ce67feaaef74a31d93a0cbad6ba769627cdf8030d36d2983b",
    page: "decision.html",
    notes: "DECISION.md",
    initial: "J07-unsent",
    compare: "follow-up.html",
  },
}[landing ? "landing" : followUp ? "engine" : "original"];
const { build, notes } = edition;
const gallery = path.resolve(__dirname, "../../../validation", edition.folder);
const filename = path.join(__dirname, edition.page);
const devices = landing
  ? ["s22", "ios", "pixel-ime"]
  : ["ios", "pixel", "cover", "inner"];
const primary = Array.from(
  { length: 15 },
  (_, i) => "J" + String(i + 1).padStart(2, "0"),
);
const shots = [...primary, "J04-voice", "J06-closed", "J13-closed"];
if (followUp) shots.push("J04-preview");
const deviceImages = followUp ? [...shots, "J07-unsent", "J08-unsaved"] : shots;
if (landing) deviceImages.push("J07-multiline");
const cases = [...deviceImages, "preview"];
const hash = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const receipt = (name) =>
  JSON.parse(readFileSync(path.join(gallery, name + ".json"), "utf8"));

function evidence() {
  // Pin the original evidence so a later gallery cannot silently replace this review.
  const manifest = path.join(gallery, "evidence.sha256");
  assert.equal(hash(manifest), edition.manifest);
  for (const line of readFileSync(manifest, "utf8").trim().split("\n")) {
    const [expected, file] = line.split("  ");
    assert.equal(hash(path.join(gallery, file)), expected, file);
    if (landing && file.endsWith(".json"))
      assert.equal(receipt(file.slice(0, -5)).build, build, file);
  }
  // Retain the earlier Pixel and browser checks separately from the phone board.
  const targets = landing
    ? [...devices, "pixel", "viewports/411", "viewports/749"]
    : devices;
  for (const device of targets) {
    const run = receipt(device + "/run");
    assert.equal(run.build, build);
    assert.equal(run.checks.length, shots.length);
    const viewport = device.startsWith("viewports/");
    if (viewport) {
      assert.equal(run.physicalDevice, false);
      assert.equal(run.viewport.width, Number(device.split("/")[1]));
      assert.match(run.platform, /Chromium/);
    }
    if (landing && !viewport) {
      assert.deepEqual(
        [...run.checks].sort(),
        receipt("ios/run").checks.sort(),
      );
      assert.equal(
        run.captures.length,
        deviceImages.length + Number(device === "ios"),
      );
    }
    if (device === "s22") {
      assert.equal(run.mode, "--ask-s22");
      assert.equal(run.environment, "USB Galaxy S22 Ultra SM-S908E");
      assert.equal(run.android, "16");
    }
    if (landing && !viewport && device !== "ios") {
      if (device !== "pixel") {
        const capture = (id) => run.captures.find((c) => c.name === id);
        for (const id of ["J07-unsent", "J07-multiline"]) {
          assert.equal(capture(id).imeVisible, true, device + " " + id);
          assert(capture(id).height < capture("J07").height);
        }
        for (const id of ["J04-preview", "J08-unsaved"])
          assert.equal(capture(id).imeVisible, false, device + " " + id);
      }
      const groups = run.measurements.flatMap((m) => m.landings ?? []);
      assert.deepEqual(groups.map((g) => g.shot).sort(), [
        "J07-multiline",
        "J07-unsent",
        "J08-unsaved",
      ]);
      for (const { shot, width, height, bounds } of groups) {
        const screen = run.captures.find((c) => c.name === shot);
        assert(Math.abs(width - screen.width) < 1);
        assert(Math.abs(height - screen.height) < 1);
        assert.equal(bounds.length, 3);
        for (const b of bounds) {
          assert(b.hit && b.left >= 0 && b.right <= width, device + " " + shot);
          assert(b.top >= 0 && b.bottom <= height - 8, device + " " + shot);
        }
        if (shot.startsWith("J07")) {
          assert(bounds[2].height >= 52 && bounds[2].width >= 52);
          if (device === "s22")
            assert.equal((height - bounds[2].bottom).toFixed(1), "127.9");
        }
      }
    }
    if (followUp) {
      const classified = run.checks.filter((line) =>
        line.includes("Local LLM."),
      );
      assert.equal(classified.length, 11);
      assert.deepEqual(
        [...new Set(classified.map((line) => line.slice(0, 3)))].sort(),
        ["J03", "J04", "J05", "J06", "J07", "J08", "J10", "J11", "J14"],
      );
    }
    for (const id of deviceImages) {
      const capture = run.captures.find(
        (c) => c.name === id || c.file === id + ".png" || c === id + ".png",
      );
      assert(capture, device + " " + id);
      if (shots.includes(id))
        assert(
          run.checks.some(
            (s) => s.startsWith(id + " ·") && s.includes("No new commands"),
          ),
        );
      if (!viewport && device !== "ios") assert.equal(capture.overflow, 0);
      if (device === "s22") {
        assert.equal(capture.posture, "DEFAULT");
        assert.equal(capture.overrideActive, false);
        assert.equal(capture.width, 384);
        const png = readFileSync(path.join(gallery, device, id + ".png"));
        assert(
          Math.abs(png.readUInt32BE(16) / capture.scale - capture.width) < 1,
        );
        assert(
          Math.abs(png.readUInt32BE(20) / capture.scale - capture.height) < 1,
        );
      }
      if (landing && device === "pixel-ime" && !id.startsWith("J07-")) {
        assert.equal(
          hash(path.join(gallery, device, id + ".png")),
          hash(path.join(gallery, "pixel", id + ".png")),
          "Pixel rerun changed " + id,
        );
      }
      if (device === "inner" || device === "cover") {
        assert.match(run.environment, /USB Fold7/);
        assert.equal(capture.posture, device === "inner" ? "OPENED" : "CLOSED");
        assert.equal(capture.overrideActive, false);
      }
    }
  }
  if (followUp) {
    const engine = receipt("engine"),
      keyboard = receipt("keyboard/run");
    assert.equal(engine.build, build);
    assert.equal(engine.checks.length, 5);
    assert(
      engine.checks.every(
        (check) => check.router === "engine" && check.status === 200,
      ),
    );
    assert.equal(engine.profileUnchanged, true);
    assert.equal(keyboard.build, build);
    assert.equal(keyboard.checks.length, 4);
    const restored = keyboard.measurements.find(
      (m) => m.file === "preview-restored.png",
    );
    assert(!restored.ime && restored.cancel.hit && restored.approve.hit);
    if (!landing)
      for (const device of ["cover", "inner"]) {
        const result = receipt(device + "/run");
        const chat = result.captures.find((c) => c.name === "J07-unsent");
        assert.equal(chat.height, device === "cover" ? 543 : 428);
      }
  }
  for (const engine of ["chromium", "webkit"]) {
    if (followUp) {
      const count = receipt("handoff-" + engine);
      assert.equal(count.build, build);
      if (landing) assert.equal(count.fullySpecified, 4);
      assert.deepEqual(
        [
          count.assisted,
          count.direct,
          count.confirmed,
          count.serviceStateUnchanged,
        ],
        [6, 5, 0, true],
      );
    }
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
    path.join(__dirname, notes),
    "utf8",
  ).matchAll(/\]\(([^)]+)\)/g)) {
    if (target.startsWith("https://")) continue;
    const [file, anchor] = target.split("#");
    assert(existsSync(path.resolve(__dirname, file)), target);
    if (file === path.basename(filename) && anchor)
      assert(cases.includes(anchor), anchor);
  }
  console.log(
    "Evidence checksums, target receipts, both browser records and local review links passed.",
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
    if (landing)
      assert.match(
        await page.locator(".scope").innerText(),
        /Phone design approved.*Galaxy S22 Ultra.*physical device/s,
      );
    const journey = page.locator("#journey"),
      view = page.locator("#view");
    assert.equal(await journey.inputValue(), edition.initial);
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
                (key === "preview" || key === "J04-preview"
                  ? "preview"
                  : key.slice(0, 3)) +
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
        if (landing) {
          const previous = id === "J07-multiline" ? "J07-unsent" : id;
          assert.equal(
            await page.locator("#edition").evaluate((el) => el.href),
            new URL(edition.compare + "#" + previous, page.url()).href,
          );
        }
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
    await page.locator("#edition").click();
    await page.waitForFunction(
      () => document.querySelector("#journey").value === "preview",
    );
    assert.equal(path.basename(fileURLToPath(page.url())), edition.compare);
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
