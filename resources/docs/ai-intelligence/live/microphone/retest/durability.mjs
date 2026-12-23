// Run only through browser.py with an isolated, verified build. No phone or ASR.
import assert from "node:assert/strict";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { chromium, expect } from "@playwright/test";
import { startWeb, stop, url as origin } from "./tests/services.ts";
import { reset } from "./tests/helpers.ts";
import { pool } from "./packages/db/core.ts";
import { config } from "./packages/db/config.ts";
import { routes } from "./packages/providers/ask-scope.ts";
import { runMicrophone } from "./tests/fold/microphone.ts";

const [port, db, out] = process.argv.slice(2);
assert(
  config.test &&
    config.slot === "ai34" &&
    config.connection.database === "shero_test_ai34" &&
    config.connection.port === +db &&
    config.connection.host === "127.0.0.1" &&
    process.env.SHERO_ASK_ENGINE === "0",
);
const prompts = Object.fromEntries(
  JSON.parse(readFileSync("ai34-prompts.json")).map(({ id, text }) => [
    id,
    text,
  ]),
);
const rejected = [
  "before-ask",
  "changed-subject",
  "second-ask",
  "after-next",
  "text-mode",
  "reused-id",
];
let web, browser;

async function replay(id, kind, hold = 240) {
  const dir = out + "-" + id + "-" + kind;
  mkdirSync(dir);
  const read = (name) => JSON.parse(readFileSync(dir + "/" + name + ".json"));
  const page = await browser.newPage({
    viewport: { width: 384, height: 748 },
    permissions: [],
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          const ctx = new AudioContext({ sampleRate: 16000 });
          await ctx.resume();
          const dst = ctx.createMediaStreamDestination(),
            tone = ctx.createOscillator();
          tone.connect(dst);
          tone.start();
          tone.stop(ctx.currentTime + 2);
          return dst.stream;
        },
      },
    });
  });
  let primary = 0,
    refreshes = 0,
    uploads = 0,
    blocked = false,
    unexpected = 0,
    inject = false,
    requestId;
  const checkpoints = [];
  const miss = kind === "retry";
  const negative = rejected.includes(kind);
  await page.route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    const fail = () => {
      unexpected++;
      return r.abort();
    };
    if (url.origin !== origin) return fail();
    if (req.method() === "GET") return r.continue();
    if (req.method() !== "POST") return fail();
    if (url.pathname === "/api/v1/me/voice/microphone") {
      uploads++;
      const heard = miss && uploads === 1 ? prompts.U08 : prompts[id];
      await page.waitForTimeout(350);
      return r.fulfill({ json: { heard } });
    }
    if (url.pathname !== "/api/v1/me/requests/resolve")
      return uploads ? fail() : r.continue();
    if (inject) return fail();
    const q = req.postDataJSON();
    if (q.refresh) {
      if (q.text !== (id === "U07" ? routes.travel_visibility : prompts[id]))
        return fail();
      refreshes++;
    } else {
      primary++;
      requestId = q.request_id;
      if (q.text !== prompts[id]) return fail();
      if (kind === "delayed") await page.waitForTimeout(1450);
      // Simulate only the initial engine decision. All refreshes and the
      // entire U48 lookup go to the actual isolated local resolver.
      if (id === "U07")
        return r.fulfill({
          json: {
            request_id: q.request_id,
            journey: "J04",
            router: "engine",
            recheck_text: routes.travel_visibility,
            kind: "answer",
            title: "My sharing",
            lines: ["Fictional permission check."],
            scope: "Fictional check",
          },
        });
    }
    return r.continue();
  });
  const tap = (name) => page.getByRole("button", { name, exact: true }).click();
  const ready = page.locator('[data-mic="ready"] [data-script]');
  async function readLine(attempt) {
    await ready.waitFor();
    await page.waitForTimeout(250);
    await tap("Use microphone");
    await page.locator('[data-mic="listening"]').waitFor();
    await page.waitForTimeout(500);
    await tap("Stop & review");
    await page.locator(".ask-transcript").waitFor();
    const wrong = miss && attempt === 1;
    checkpoints.push({
      id,
      attempt,
      word_edits: wrong ? 3 : 0,
      empty: false,
      exact_script: !wrong,
      reference_words: id === "U07" ? 7 : 4,
    });
    assert.equal(statSync(dir + "/checkpoints.json").mode & 0o777, 0o600);
    assert.deepEqual(read("checkpoints"), checkpoints);
    assert.equal(primary + refreshes, 0);
    await page.waitForTimeout(300);
  }
  async function invalid() {
    // These probes must be refused inside the page. Abort at the browser
    // boundary if a regression would pass any through to the resolver.
    inject = true;
    blocked = await page.evaluate(
      async ([scenario, key, text]) => {
        const query = {
          input_mode: scenario === "text-mode" ? "text" : "voice",
          request_id: scenario === "reused-id" ? key : crypto.randomUUID(),
          text,
        };
        if (scenario !== "second-ask") query.refresh = true;
        try {
          await fetch("/api/v1/me/requests/resolve", {
            method: "POST",
            body: JSON.stringify(query),
            headers: { "Content-Type": "application/json" },
          });
          return false;
        } catch (e) {
          return e.message === "UNSCOPED_MIC_READ";
        }
      },
      [kind, requestId, kind === "changed-subject" ? prompts.U08 : prompts.U07],
    );
  }
  if (id === "U48") process.env.SHERO_MIC_RESUME_AFTER = "U08";
  else delete process.env.SHERO_MIC_RESUME_AFTER;
  const actor = async () => {
    await readLine(1);
    if (kind === "close") return page.close();
    if (kind === "before-ask") return invalid();
    if (miss) {
      await tap("Retry");
      await readLine(2);
    }
    await tap("Ask");
    await page.locator('[data-ask-journey="J04"]').waitFor();
    await expect(
      page.getByRole("button", { name: "Next prompt", exact: true }),
    ).toBeEnabled();
    if (negative && kind !== "after-next") return invalid();
    await page.waitForTimeout(hold);
    await tap("Next prompt");
    await ready.waitFor();
    await page.waitForTimeout(250);
    assert.equal(
      await page.evaluate(() =>
        window.micProbe.tracks.some((t) => t.readyState === "live"),
      ),
      false,
    );
    if (kind === "after-next") return invalid();
    await tap("Exit test");
  };
  const fixture = { touch: (btn) => btn.click(), capture: async () => {} };
  try {
    const obs = [];
    const [result] = await Promise.all([
      runMicrophone(page, fixture, obs, "synthetic", dir).then(
        () => ({ status: "fulfilled" }),
        (reason) => ({ status: "rejected", reason }),
      ),
      actor(),
    ]);
    assert.equal(unexpected, 0);
    assert.equal(uploads, miss ? 2 : 1);
    assert.equal(primary, Number(kind !== "close" && kind !== "before-ask"));
    assert.deepEqual(read("checkpoints"), checkpoints);
    if (negative) {
      assert(
        blocked &&
          result.status === "rejected" &&
          result.reason.message === "UNEXPECTED_MOTION",
      );
    } else if (kind === "close") {
      assert(page.isClosed() && result.status === "rejected");
      assert.deepEqual(readdirSync(dir), ["checkpoints.json"]);
    } else {
      assert.equal(result.status, "fulfilled");
      const summary = obs.at(-1);
      assert(
        summary.unchanged &&
          summary.writes === 0 &&
          summary.lookups === 1 &&
          summary.uploads === uploads,
      );
      const scored = read("scores").filter((s) => s.id === id);
      assert.equal(scored.length, checkpoints.length);
      for (const [i, expected] of checkpoints.entries()) {
        assert.deepEqual(scored[i], {
          panel: "synthetic",
          source: "browser-fixture",
          missing: false,
          review: "read",
          preAskLookups: 0,
          writes: 0,
          ...expected,
        });
        assert.equal(obs[i].retry, miss && i === 0);
      }
      assert.equal(
        read("navigation").filter((n) => n.advances === 1 && n.id === id)
          .length,
        1,
      );
      assert.equal(
        read("rechecks").reduce((n, r) => n + r.refreshes, 0),
        refreshes,
      );
      const minimum = kind === "delayed" ? 1 : Math.floor(hold / 3500);
      assert(refreshes >= minimum);
    }
    return {
      id,
      kind,
      checkpoints: checkpoints.length,
      primary,
      refreshes,
      blocked,
    };
  } finally {
    await page.close();
  }
}
try {
  await reset();
  web = await startWeb(+port);
  // Route the runner's expected origin to the private server. No shared port is bound.
  browser = await chromium.launch({
    args: [
      "--host-resolver-rules=MAP " +
        new URL(origin).host +
        " 127.0.0.1:" +
        port,
    ],
  });
  const rows = [];
  for (const args of [
    ["U07", "delayed"],
    ["U48", "delayed"],
    ["U07", "retry"],
    ["U07", "close"],
    ["U07", "hold", 8100],
    ["U48", "hold", 8100],
    ["U07", "long", 54000],
    ...rejected.map((k) => ["U07", k]),
  ]) {
    rows.push(await replay(...args));
  }
  writeFileSync(out, JSON.stringify({ source: "scripted-chromium", rows }));
} finally {
  await browser?.close();
  await stop(web);
  await pool.end();
}
