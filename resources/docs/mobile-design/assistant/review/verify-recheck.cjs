const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const { fileURLToPath, pathToFileURL } = require("node:url");
const { chromium, webkit } = require("@playwright/test");
const root = path.resolve(__dirname, "../../../validation");
const current = path.join(root, "ask-reliability");
const previous = path.join(root, "ask-landing");
const build = "7p2ki40q9AtxBgZSbIATR";
const devices = { s22: "s22", ios: "ios", pixel: "pixel-ime" };
const primary = Array.from(
  { length: 15 },
  (_, i) => "J" + String(i + 1).padStart(2, "0"),
);
const ids = [
  ...primary,
  "J04-preview",
  "J04-voice",
  "J06-closed",
  "J07-unsent",
  "J07-multiline",
  "J08-unsaved",
  "J13-closed",
];
const file = path.join(__dirname, "recheck.html");
const read = (f) => readFileSync(f, "utf8");
const hash = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
function verifyEvidence() {
  for (const [folder, checksum] of [
    [
      current,
      "4bb1e9cb76273f6ff77390c49888e014c0292af89c461a86b39e7f41b563c064",
    ],
    [
      previous,
      "1871f7f1b892b39ce67feaaef74a31d93a0cbad6ba769627cdf8030d36d2983b",
    ],
  ]) {
    const manifest = path.join(folder, "evidence.sha256");
    assert.equal(hash(manifest), checksum);
    for (const line of read(manifest).trim().split("\n")) {
      const [known, name] = line.split("  ");
      assert.equal(hash(path.join(folder, name)), known, name);
    }
  }
  for (const [device, before] of Object.entries(devices)) {
    const run = JSON.parse(read(path.join(current, device, "run.json")));
    const old = JSON.parse(read(path.join(previous, before, "run.json")));
    assert.equal(run.build, build);
    assert.equal(old.build, "Lw7bAftDeoO4QpdixrvXv");
    assert.equal(run.checks.length, 19);
    assert.equal(
      run.checks.filter((check) => check.includes("Local LLM.")).length,
      11,
    );
    assert.equal(run.synthetic, true);
    const records = run.captures.map((c) => c.file || c.name + ".png");
    for (const id of ids) assert(records.includes(id + ".png"), id);
    assert.equal(new Set(records).size, records.length);
    assert.equal(records.length, ids.length + Number(device === "ios"));
    assert.deepEqual([...run.checks].sort(), [...old.checks].sort());
    if (device !== "ios") {
      const physical = device === "s22";
      assert.equal(run.mode, physical ? "--ask-s22" : "--ask-avd");
      if (physical) {
        assert.equal(run.environment, "USB Galaxy S22 Ultra SM-S908E");
        assert.equal(run.api, "36");
        assert.deepEqual(
          [...run.measurements.map((m) => m.shot)].sort(),
          ids
            .filter(
              (id) =>
                !["J07-unsent", "J07-multiline", "J08-unsaved"].includes(id),
            )
            .sort(),
        );
        for (const m of run.measurements) {
          assert.equal(m.actions, m.shot === "J04-voice" ? 4 : 3);
          assert.deepEqual(
            [m.menuTaps, m.clarifications, m.approvals],
            [0, 0, 0],
          );
        }
      }
      assert.equal(run.android, "16");
      const landings = run.measurements.flatMap((m) => m.landings ?? []);
      assert.deepEqual(landings.map((l) => l.shot).sort(), [
        "J07-multiline",
        "J07-unsent",
        "J08-unsaved",
      ]);
      for (const g of landings) {
        const screen = run.captures.find((c) => c.name === g.shot);
        assert(
          Math.abs(screen.height - g.height) < 1 &&
            Math.abs(screen.width - g.width) < 1,
        );
        assert.equal(g.bounds.length, 3);
        for (const b of g.bounds)
          assert(
            b.hit &&
              b.top >= 0 &&
              b.bottom <= g.height - 8 &&
              b.left >= 0 &&
              b.right <= g.width,
          );
        if (g.shot.startsWith("J07")) {
          assert(g.bounds[2].height >= 52 && g.bounds[2].width >= 52);
          assert.equal(
            (g.height - g.bounds[2].bottom).toFixed(1),
            physical ? "127.9" : "134.2",
          );
        }
      }
      const link = run.measurements.find(
        (m) => m.shot === "J04-preview",
      ).review;
      assert(link.hit && link.height >= 44 && link.clearance >= 8);
      assert.equal(link.clearance.toFixed(1), physical ? "18.9" : "109.1");
      for (const id of ids) {
        const shot = run.captures.find((c) => c.name === id);
        assert.equal(shot.overflow, 0);
        if (physical) {
          assert.equal(shot.posture, "DEFAULT");
          assert.equal(shot.overrideActive, false);
          assert.equal(shot.width, 384);
          assert.equal(shot.height, id.startsWith("J07-") ? 406 : 748);
        }
        if (["J04-preview", "J08-unsaved"].includes(id))
          assert.equal(shot.imeVisible, false);
        if (id.startsWith("J07-")) assert.equal(shot.imeVisible, true);
      }
    }
    if (device === "ios") {
      assert.match(run.browser, /Simulator/);
      assert(records.includes("keyboard.png"));
      const checks = read(path.join(current, device, "checks.txt"));
      assert(checks.includes(build));
      assert.match(checks, /link bottom to text input top 55.0 XCUI points/);
    }
    const changed = ids.filter(
      (id) =>
        hash(path.join(current, device, id + ".png")) !==
        hash(path.join(previous, before, id + ".png")),
    );
    if (device === "s22")
      assert.deepEqual(changed.sort(), [
        "J04",
        "J04-preview",
        "J04-voice",
        "J07-multiline",
      ]);
    console.log(
      device,
      ids.length,
      "frames,",
      changed.length,
      device === "ios"
        ? "files differ including system chrome"
        : "files differ",
    );
  }
  const engine = JSON.parse(read(path.join(current, "browser/engine.json")));
  assert.equal(engine.build, build);
  assert(engine.profileUnchanged && engine.recheckWithoutInference);
  assert.equal(engine.checks.length, 5);
  assert.equal(engine.browserOffOriginRequests, 0);
  assert.deepEqual(
    engine.checks.filter((c) => c.kind === "unavailable").map((c) => c.journey),
    ["J06", "J07"],
  );
  assert(engine.checks.every((c) => c.router === "engine" && c.status === 200));
  for (const browser of ["chromium", "webkit"]) {
    const plan = JSON.parse(
      read(path.join(current, "handoff-" + browser + ".json")),
    );
    assert.equal(plan.build, build);
    assert.deepEqual(
      [
        plan.fullySpecified,
        plan.direct,
        plan.assisted,
        plan.confirmed,
        plan.serviceStateUnchanged,
      ],
      [4, 5, 6, 0, true],
    );
  }
  for (const [, href] of read(path.join(__dirname, "RECHECK.md")).matchAll(
    /\]\(([^)]+)\)/g,
  )) {
    if (!href.startsWith("https://"))
      assert(existsSync(path.resolve(__dirname, href.split("#")[0])), href);
  }
}
function verifyTimings() {
  const samples = (name) =>
    read(path.join(current, name + ".jsonl"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
  const replay = samples("queue").filter((row) => row.kind !== "background");
  assert.equal(replay.length, 60);
  for (const row of replay) {
    assert.equal(row.calls, 1);
    assert.equal(row.journey, row.id);
    if (row.router === "engine") assert.equal(row.status, 200);
    else {
      assert.equal(row.router, "fallback");
      assert.equal(row.error, "TimeoutError");
    }
  }
  const accepted = (rows) =>
    rows.filter((row) => row.router === "engine").length;
  for (const [series, counts] of [
    ["4500ms-before", [3, 12, 1]],
    ["8000ms-after", [4, 12, 4]],
    ["8000ms-confirmation", [4, 12, 4]],
  ]) {
    const groups = ["cold", "warm", "loaded"].map((condition) =>
      replay.filter((r) => r.series === series && r.kind === condition),
    );
    assert.deepEqual(
      groups.map((rows) => rows.length),
      [4, 12, 4],
    );
    assert.deepEqual(groups.map(accepted), counts);
  }
  const configured = samples("configured");
  for (const [phase, n, hits] of [
    ["saturated", 4, 0],
    ["recovering", 4, 3],
    ["final", 12, 12],
  ]) {
    const rows = configured.filter((r) => r.phase === phase);
    assert.equal(rows.length, n);
    assert.equal(accepted(rows), hits);
    assert(
      rows.every(
        (r) =>
          r.key === r.journey &&
          (r.router === "engine"
            ? r.status === 200
            : r.exception === "TimeoutError"),
      ),
    );
    if (phase === "final")
      assert.deepEqual(
        [
          Math.min(...rows.map((r) => r.elapsed)),
          Math.max(...rows.map((r) => r.elapsed)),
        ],
        [583, 752],
      );
  }
  const log = read(path.join(current, "checks.txt"));
  const delays = [
    ...log.matchAll(/Provider fixture 2 · Local rules · (\d+) ms/g),
  ].map((m) => Number(m[1]));
  assert.deepEqual(delays, [8381, 8369]);
  assert.equal(log.match(/40 passed/g)?.length, 2);
  console.log(
    "Verified the controlled replay, configured service and stalled responses",
  );
}

async function verifyPage(engine) {
  const browser = await engine.launch();
  try {
    const errors = [],
      links = new Set();
    let n = 0;
    for (const [width, height, font] of [
      [1440, 1050, 1],
      [910, 820, 1],
      [749, 740, 1],
      [412, 839, 1],
      [384, 749, 1],
      [320, 568, 1],
      [320, 668, 2],
    ]) {
      const page = await browser.newPage({ viewport: { width, height } });
      page.setDefaultTimeout(5000);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("requestfailed", (r) => errors.push(r.url()));
      await page.goto(pathToFileURL(file).href);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator("code").first().innerText(), build);
      const field = page.locator("#state"),
        device = page.locator("#device");
      assert.equal(await field.inputValue(), "J04-preview");
      assert.deepEqual(
        await field
          .locator("option")
          .evaluateAll((set) => set.map((e) => e.value).sort()),
        [...ids].sort(),
      );
      assert.deepEqual(
        await device
          .locator("option")
          .evaluateAll((set) => set.map((e) => e.value)),
        Object.keys(devices),
      );
      await page.evaluate(
        (scale) =>
          (document.documentElement.style.fontSize = scale * 100 + "%"),
        font,
      );
      for (const [to, from] of Object.entries(devices)) {
        await device.selectOption(to);
        await page.waitForFunction(
          (id) =>
            document
              .querySelector("#receipt")
              .href.endsWith("/" + id + "/run.json"),
          to,
        );
        for (const id of ids) {
          await field.selectOption(id);
          const next = path.join(current, to, id + ".png");
          await page.waitForFunction(
            (src) => document.querySelector("#board img").src === src,
            pathToFileURL(next).href,
          );
          const data = await page.evaluate(async () => {
            await Promise.all([...document.images].map((i) => i.decode()));
            return {
              images: [...document.images].map((i) => i.src),
              links: [...document.links].map((a) => a.href),
              overflow: document.documentElement.scrollWidth - innerWidth,
            };
          });
          assert(
            data.overflow <= 0,
            [width, font, to, id, data.overflow].join(" "),
          );
          assert.deepEqual(
            data.images.map((url) => fileURLToPath(url)),
            [
              next,
              path.join(previous, from, id + ".png"),
              path.join(
                __dirname,
                "reference",
                (id === "J04-preview" ? "preview" : id.slice(0, 3)) + ".png",
              ),
            ],
          );
          for (const link of data.links) links.add(fileURLToPath(link));
          n++;
        }
      }
      await page.locator("#preview").click();
      await page.waitForFunction(
        () => document.querySelector("#state").value === "J04-preview",
      );
      await page.reload();
      assert.equal(await device.inputValue(), Object.keys(devices).at(-1));
      assert.equal(await field.inputValue(), "J04-preview");
      await page.close();
    }
    for (const l of links) assert(existsSync(l), l);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      n,
      "layouts and",
      links.size,
      "local destinations passed",
    );
  } finally {
    await browser.close();
  }
}
async function main() {
  verifyEvidence();
  verifyTimings();
  await verifyPage(chromium);
  await verifyPage(webkit);
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
