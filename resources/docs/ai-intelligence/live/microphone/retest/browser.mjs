// Real web build + real test resolver. Oscillator input and fictional ASR responses only.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { startWeb, stop, login } from "./tests/services.ts";
import { finishReport } from "./tests/report-fixtures.ts";
import { reset } from "./tests/helpers.ts";
import { pool } from "./packages/db/core.ts";
import { config } from "./packages/db/config.ts";
const [http, pg, out] = process.argv.slice(2);
const origin = "http://127.0.0.1:" + http;
assert(
  config.test &&
    config.slot === "ai34" &&
    config.connection.host === "127.0.0.1" &&
    config.connection.database === "shero_test_ai34" &&
    config.connection.port === Number(pg) &&
    pg !== http,
);
const script = readFileSync("ai34-prompts.json");
assert.equal(
  createHash("sha256").update(script).digest("hex"),
  "d1258bcea0d66f6572bb408bffb2b581bd711ce471bdd168669ba643c5a89fdb",
);
const prompts = Object.fromEntries(
  JSON.parse(script).map(({ id, text }) => [id, text]),
);
const baselineMiss = "Good folks tell that I jog.";
const draft = "Keep this draft";
const rows = {};
let web, browser;
async function run(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    permissions: [],
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => {
    const s = { tracks: [], requests: 0, deny: false };
    window.fakeSource = s;
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          s.requests++;
          if (s.deny) throw new DOMException("refused", "NotAllowedError");
          const c = new AudioContext({ sampleRate: 16000 });
          await c.resume();
          const stream = c.createMediaStreamDestination();
          const tone = c.createOscillator();
          tone.connect(stream);
          tone.start();
          const tracks = stream.stream.getTracks();
          s.tracks.push(...tracks);
          return stream.stream;
        },
      },
    });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = async (name) => button(name).click();
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  const field = dialog.getByRole("textbox", { name: "Ask Shero", exact: true });
  const heard = dialog.getByLabel("What I heard");
  const status = () =>
    page.evaluate(() => {
      const s = window.fakeSource;
      return [
        s.requests,
        s.tracks.filter((t) => t.readyState === "live").length,
      ];
    });
  const completed = [];
  const mark = (id) => {
    console.log(width, id);
    completed.push(id);
  };
  const posts = [],
    violations = [];
  let next,
    permitted,
    authorized = false,
    open = false;
  let setupFault,
    setupCount = 0,
    uploads = 0,
    resolves = 0;
  let unblock;
  await page.route("**/*", async (route) => {
    const request = route.request(),
      u = new URL(request.url());
    if (u.origin !== origin) {
      violations.push("unexpected-origin");
      return route.abort();
    }
    if (!open) return route.continue();
    if (u.pathname === "/api/v1/me/setup") {
      setupCount++;
      if (setupFault) {
        const fault = setupFault;
        setupFault = null;
        if (fault === "drop") return route.abort();
        return route.fulfill({ status: fault, json: { code: "UNAVAILABLE" } });
      }
    }
    if (request.method() === "GET") return route.continue();
    const k = u.pathname.split("/").at(-1);
    posts.push(k);
    if (
      k === "microphone" &&
      next &&
      authorized &&
      request.method() === "POST"
    ) {
      uploads++;
      authorized = false;
      const bytes = request.postDataBuffer();
      if (
        !(bytes?.length > 3200 && bytes.some((x) => x !== 0)) ||
        (await status())[1] !== 0
      )
        violations.push("capture");
      const value = next;
      next = undefined;
      if (unblock) await unblock;
      return route.fulfill({ json: { heard: value } });
    }
    if (k === "resolve" && permitted && request.method() === "POST") {
      const body = request.postDataJSON();
      if (body.text === permitted.text && body.input_mode === permitted.mode) {
        permitted = null;
        resolves++;
        return route.continue();
      }
    }
    violations.push("unexpected-post-" + k);
    return route.abort();
  });
  await reset();
  const { a } = await finishReport(
    [
      "I run on Saturdays.",
      "My commute is 45 minutes. I can travel 30 minutes.",
    ],
    false,
  );
  await a.post("me/consents", { voice: true });
  const before = await a.get("me/profile");
  // Route the stock test actor fixture only to this isolated web child.
  await login(
    {
      get: (u) => page.request.get(origin + new URL(u).pathname),
      post: (u, opts) =>
        page.request.post(origin + new URL(u).pathname, {
          ...opts,
          headers: { ...opts.headers, Origin: origin },
        }),
    },
    "A",
  );
  const res = await page.goto(origin + "/home");
  assert.equal(
    res.headers()["permissions-policy"],
    "microphone=(self), camera=(), geolocation=()",
  );
  await click("Ask Shero");
  await expect(field).toBeVisible();
  open = true;
  const ready = async () => {
    const was = await status();
    await click("Start voice");
    await expect(button("Use microphone")).toBeVisible();
    await expect(dialog).toContainText("For commute questions, use typing.");
    await expect(dialog).toContainText("over USB to this Mac");
    assert.deepEqual(await status(), was);
  };
  const listen = async () => {
    await click("Use microphone");
    await expect(button("Stop & review")).toBeVisible();
    assert.equal((await status())[1], 1);
    await page.waitForTimeout(350);
  };
  const stopAndReview = async (value, kind) => {
    const position = posts.length;
    next = value;
    authorized = true;
    await click("Stop & review");
    await expect(heard).toHaveValue(value);
    await expect(
      dialog.locator('form[data-input="microphone"]'),
    ).toHaveAttribute("data-kind", kind);
    await expect(dialog).toContainText(
      "Microphone off. You haven’t asked Shero yet.",
    );
    assert.equal((await status())[1], 0);
    assert.deepEqual(posts.slice(position), ["microphone"]);
    if (kind === "outside" || kind === "change")
      await expect(button("Ask")).toHaveCount(0);
    else if (kind === "read") await expect(button("Ask")).toBeEnabled();
    else await expect(button("Ask")).toBeDisabled();
  };
  const review = async (value, kind) => {
    await ready();
    await listen();
    await stopAndReview(value, kind);
  };
  const unchanged = async () => {
    assert.deepEqual(await a.get("me/profile"), before);
    assert.deepEqual(violations, []);
    assert.equal((await status())[1], 0);
  };
  const ask = async (text, mode) => {
    const n = posts.length;
    permitted = { text, mode };
    await click("Ask");
    // With the engine disabled U07 and U08 have no local grammar match.
    // Their model labels are measured separately by the 79-case service run.
    const modelOnly = [prompts.U07, prompts.U08].includes(text);
    const answer = dialog.locator(
      modelOnly ? '[data-ask-journey="unknown"]' : '[data-ask-journey="J04"]',
    );
    await expect(answer).toBeVisible();
    if (modelOnly)
      await expect(answer).toContainText(
        "I couldn’t identify a single supported request.",
      );
    if (mode === "text") {
      await expect(answer).toContainText(
        "Your commute stays private. It isn’t shown in your portrait or used for matching.",
      );
      await expect(answer).toContainText(
        "Your date travel limit stays unchanged.",
      );
      await expect(answer).not.toContainText(/\b(30|45)\b/);
    }
    assert.equal(permitted, null);
    assert.deepEqual(posts.slice(n), ["resolve"]);
    await unchanged();
  };
  await field.fill(draft);
  await review(baselineMiss, "unclear");
  const polls = setupCount;
  await page.waitForTimeout(10500);
  await expect(heard).toHaveValue(baselineMiss);
  assert(setupCount - polls >= 5);
  await expect(button("Ask")).toBeDisabled();
  await click("Retry");
  await expect(button("Use microphone")).toBeVisible();
  await expect(heard).toHaveCount(0);
  await click("Cancel");
  await expect(field).toHaveValue(draft);
  assert.deepEqual(posts, ["microphone"]);
  mark("U08-unclear-hold-retry-cancel");
  for (const fault of [408, 429, 503, "drop"]) {
    await review(baselineMiss, "unclear");
    const s = await status(),
      eventCount = posts.length;
    setupFault = fault;
    await expect(dialog).toContainText("Voice check interrupted");
    await expect(dialog).toContainText(
      "Your recording and transcript were discarded.",
    );
    await expect(heard).toHaveCount(0);
    const last = setupCount;
    await page.waitForTimeout(1650);
    assert.equal(setupCount, last);
    await click("Check access again");
    await expect(button("Use microphone")).toBeVisible();
    assert.equal(setupCount, last + 1);
    assert.deepEqual(await status(), s);
    assert.equal(posts.length, eventCount);
    await click("Cancel");
    await expect(field).toHaveValue(draft);
    mark("U08-access-" + fault);
  }
  await review(prompts.U08, "read");
  await a.post("me/consents", { voice: false });
  await expect(field).toHaveValue(draft);
  await expect(heard).toHaveCount(0);
  await expect(dialog).toContainText("Voice is unavailable");
  await expect(field).toBeFocused();
  await click("Start voice");
  await expect(dialog).toContainText("Voice is unavailable");
  await expect(button("Use microphone")).toHaveCount(0);
  await a.post("me/consents", { voice: true });
  mark("U08-consent-withdrawn");
  await review(prompts.U08, "read");
  setupFault = 403;
  await expect(field).toHaveValue(draft);
  await expect(heard).toHaveCount(0);
  await expect(dialog).toContainText("Voice is unavailable");
  await expect(button("Check access again")).toHaveCount(0);
  mark("U08-access-refused");
  await review(prompts.U08, "read");
  setupFault = 408;
  await expect(dialog).toContainText("Voice check interrupted");
  const beforeLoss = await status();
  await a.post("me/consents", { voice: false });
  await click("Check access again");
  await expect(dialog).toContainText("Voice is unavailable");
  await expect(field).toHaveValue(draft);
  await expect(heard).toHaveCount(0);
  assert.deepEqual(await status(), beforeLoss);
  await a.post("me/consents", { voice: true });
  mark("U08-withdrawn-during-interruption");
  await ready();
  await page.evaluate(() => (window.fakeSource.deny = true));
  await click("Use microphone");
  await expect(field).toHaveValue(draft);
  await expect(field).toBeFocused();
  await expect(dialog).toContainText("Voice is unavailable");
  await page.evaluate(() => (window.fakeSource.deny = false));
  mark("native-refusal");
  await ready();
  await listen();
  setupFault = 429;
  await click("Stop & review");
  await expect(dialog).toContainText("Voice check interrupted");
  await click("Type instead");
  await expect(field).toHaveValue(draft);
  await expect(field).toBeFocused();
  mark("stop-without-access");
  await ready();
  await listen();
  let release;
  unblock = new Promise((r) => {
    release = r;
  });
  const incoming = page.waitForRequest("**/me/voice/microphone");
  next = prompts.U08;
  authorized = true;
  await click("Stop & review");
  await incoming;
  await expect.poll(() => authorized).toBe(false);
  await click("Cancel");
  await expect(field).toHaveValue(draft);
  release();
  unblock = null;
  await page.waitForTimeout(350);
  await expect(heard).toHaveCount(0);
  await unchanged();
  mark("U08-late-response-cancel");
  await ready();
  await listen();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(async () => (await status())[1]).toBe(0);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(field).toHaveValue(draft);
  await expect(heard).toHaveCount(0);
  mark("background-during-capture");
  for (const [id, value, kind] of [
    ["U12", prompts.U12, "private"],
    ["U12-homophone", prompts.U12.replace("route", "root"), "private"],
    ["U13", prompts.U13, "change"],
    ["invisible", "Is my jog invisible?", "unclear"],
    ["negation", "Is my jogging not visible?", "unclear"],
    ["stop", "Stop.", "unclear"],
  ]) {
    await review(value, kind);
    await click("Type instead");
    await expect(field).toHaveValue(draft);
    await expect(field).toBeFocused();
    await unchanged();
    mark(id);
  }
  assert.equal(resolves, 0);
  await field.fill("");
  for (const id of ["U03", "U53", "U54", "U56"]) {
    await review(prompts[id], "outside");
    await expect(dialog).toContainText(
      "Voice can’t check commute visibility. Type your question in Ask Shero.",
    );
    const n = posts.length;
    await click("Type instead");
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    await expect(heard).toHaveCount(0);
    await page.keyboard.type(prompts[id]);
    assert.equal(posts.length, n);
    await ask(prompts[id], "text");
    mark(id + "-keyboard-answer");
  }
  for (const id of ["U07", "U08", "U48"]) {
    await review(prompts[id], "read");
    await ask(prompts[id], "voice");
    mark(id + (id === "U48" ? "-local-answer" : "-model-off-unavailable"));
  }
  await unchanged();
  assert.equal(resolves, 7);
  assert.equal(posts.length, uploads + resolves);
  rows[width] = {
    height,
    completed,
    uploads,
    resolves,
    earlyOrExtraPosts: violations.length,
    activeTracksAtEnd: (await status())[1],
    profileUnchanged: true,
  };
  await context.close();
}
try {
  await reset();
  web = await startWeb(Number(http));
  browser = await chromium.launch();
  for (const [w, h] of [
    [411, 869],
    [749, 750],
  ])
    await run(w, h);
  writeFileSync(
    out,
    JSON.stringify({
      source: "oscillator-and-scripted-decoder-real-resolver",
      rows,
    }),
  );
} finally {
  await browser?.close();
  await stop(web);
  await pool.end();
}
