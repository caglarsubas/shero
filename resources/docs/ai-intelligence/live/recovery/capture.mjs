// Render the real Ask component. Only the server boundary is intercepted.
// The captured request is replayed in a disposable database by run.mjs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { hash, dir } from "../inputs.mjs";
import {
  inputs,
  misses,
  prompts,
  scratch,
  recognized,
  prepareScratch,
} from "./fixed.mjs";
const root = resolve(dir, "../../../..");
const version = () =>
  execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim();
prepareScratch();
const output = join(scratch, "capture.json");
rmSync(output, { force: true });
const head = version();
const raw = recognized("gb");
const bundle = await build({
  absWorkingDir: root,
  stdin: {
    loader: "tsx",
    resolveDir: join(root, "apps/web/app"),
    contents: `
    import "@fontsource-variable/dm-sans";
    import "@fontsource-variable/fraunces";
    import "@fontsource-variable/fraunces/wght-italic.css";
    import "./shero.css";
    import {createRoot} from "react-dom/client";
    import {AppRouterContext} from "next/dist/shared/lib/app-router-context.shared-runtime";
    import {AskShero} from "./ask";
    import {ServiceContext} from "./shared";
    const deny=()=>{throw Error("Unexpected action")};
    const service={busy:false,write:deny,run:deny,signOut:deny};
    createRoot(document.getElementById("root")).render(
      <AppRouterContext.Provider value={{replace:deny,push:deny}}><ServiceContext.Provider value={service}>
        <AskShero setup={{voice:true,can_interview:true}} csrf="fixture"
          close={deny} focusInput={false}>{null}</AskShero>
      </ServiceContext.Provider></AppRouterContext.Provider>);
  `,
  },
  platform: "browser",
  bundle: true,
  write: false,
  jsx: "automatic",
  metafile: true,
  banner: { js: "const process={env:{NODE_ENV:'production'}};" },
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: "fixture.js",
  loader: { ".woff2": "dataurl", ".woff": "dataurl" },
});
const sources = Object.keys(bundle.metafile.inputs)
  .filter((p) => !p.includes("node_modules") && !p.startsWith("<"))
  .sort();
const digest = hash(
  sources
    .map((p) => p + "\0" + hash(readFileSync(join(root, p))) + "\n")
    .join(""),
);
const result = {
  tested_revision: head,
  input_sha256: inputs.gb.sha256,
  component_sha256: digest,
  selector_focus: { start: 0, retry: 0 },
  bounds: [],
  edits: [],
  other: [],
};
const browser = await chromium.launch({ headless: true });
try {
  result.chromium = browser.version();
  for (const test of [
    ...misses,
    ...["Cancel", "Retry", "Type instead", "voice withdrawal"].map(
      (action) => ({ u: action === "Retry" ? "U07" : "U48", action }),
    ),
  ]) {
    const { id, u, action } = test;
    const small =
      ["R07", "R08"].includes(id) || ["Cancel", "Retry"].includes(action);
    const width = small ? 411 : 749;
    const context = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width, height: small ? 869 : 750 },
    });
    const page = await context.newPage();
    const sent = [],
      unexpected = [];
    page.setDefaultTimeout(12000);
    page.on("pageerror", () => unexpected.push("component error"));
    const origin = "https://shero.invalid";
    await context.route("**/*", async (route) => {
      const request = route.request(),
        url = request.url(),
        method = request.method();
      if (url === origin + "/" && method === "GET")
        return route.fulfill({
          contentType: "text/html",
          body: '<!DOCTYPE html><div id="root"></div>',
        });
      if (url === origin + "/api/v1/me/setup" && method === "GET")
        return route.fulfill({ json: { can_interview: true, voice: true } });
      if (url === origin + "/api/v1/me/requests/resolve" && method === "POST") {
        const message = request.postDataJSON();
        sent.push(message);
        return route.fulfill({
          json: {
            request_id: message.request_id,
            journey: null,
            router: "local",
            kind: "unavailable",
            lines: ["Fixture response."],
          },
        });
      }
      unexpected.push("unexpected network request");
      return route.abort();
    });
    await page.goto(origin);
    await page.addStyleTag({
      content: bundle.outputFiles.find((f) => f.path.endsWith(".css")).text,
    });
    await page.addScriptTag({
      content: bundle.outputFiles.find((f) => f.path.endsWith(".js")).text,
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const selector = page.getByLabel("Simulated question");
    async function openByKeyboard(name, key) {
      const opener = button(name);
      await opener.focus();
      await opener.press("Enter");
      await selector.waitFor();
      assert(
        await selector.evaluate((el) => document.activeElement === el),
        name + " did not focus the selector",
      );
      result.selector_focus[key]++;
    }
    await openByKeyboard("Start voice", "start");
    const label =
      { U07: "Travel", U08: "Jogging", U48: "Visibility" }[u] +
      " · unclear speech";
    await selector.selectOption({ label });
    await button("Play sample").click();
    const editor = page.getByLabel("What I heard");
    await editor.waitFor();
    const heard = await editor.inputValue();
    assert.equal(heard, raw[u]);
    const ask = button("Ask");
    assert(await ask.isDisabled());
    await editor.fill(" " + heard.toUpperCase().replace(/[?.]$/, "!") + " ");
    assert(await ask.isDisabled());
    await editor.fill(prompts[u]);
    assert(await ask.isEnabled());
    // Test the reduced viewport before Playwright can scroll any target
    // into view. This is a layout diagnostic, not a physical keyboard test.
    const height = small ? 543 : 428;
    await page.setViewportSize({ width, height });
    const box = await editor.evaluate(async (el) => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const controls = [...el.form.querySelectorAll("button")].filter((b) =>
        ["Ask", "Cancel"].includes(b.textContent.trim()),
      );
      return controls.map((b) => {
        const r = b.getBoundingClientRect();
        const hit = (y) =>
          b.contains(document.elementFromPoint(r.x + r.width / 2, y));
        return {
          label: b.textContent.trim(),
          top: Math.floor(r.top),
          bottom: Math.ceil(r.bottom),
          visible:
            r.left >= 0 &&
            r.right <= innerWidth &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            hit(r.top + 2) &&
            hit(r.bottom - 2),
        };
      });
    });
    assert.deepEqual(box.map((b) => b.label).sort(), ["Ask", "Cancel"]);
    assert(
      box.every((b) => b.visible),
      JSON.stringify({ width, height, u, box }),
    );
    result.bounds.push({
      width,
      height,
      u,
      bottom: Math.max(...box.map((b) => b.bottom)),
    });
    assert.equal(sent.length, 0);
    if (action) {
      if (action === "voice withdrawal")
        await page.evaluate(() =>
          window.dispatchEvent(new Event("shero-voice-withdrawn")),
        );
      else if (action === "Retry") await openByKeyboard("Retry", "retry");
      else await button(action).click();
      await editor.waitFor({ state: "detached" });
      assert.equal(
        await page
          .getByRole("textbox", { name: "Ask Shero", exact: true })
          .inputValue(),
        "",
      );
      assert.equal(sent.length, 0);
      result.other.push({ action, sends: sent.length, cleared: true });
    } else {
      const before = sent.length;
      await ask.click();
      await editor.waitFor({ state: "detached" });
      await page.getByText("Fixture response.", { exact: true }).waitFor();
      assert.equal(sent.length, 1);
      const [query] = sent;
      assert.deepEqual(Object.keys(query).sort(), [
        "input_mode",
        "request_id",
        "text",
      ]);
      assert.equal(query.text, prompts[u]);
      assert.equal(query.input_mode, "voice");
      result.edits.push({
        id,
        u,
        heard,
        submitted: query.text,
        mode: query.input_mode,
        reviewed: true,
        before,
        after: sent.length,
      });
    }
    assert.deepEqual(unexpected, []);
    await context.close();
  }
} finally {
  await browser.close();
}
assert.equal(version(), head);
writeFileSync(output, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
console.log(
  "Ask component",
  result.edits.length,
  "single explicit submissions and",
  result.other.length,
  "local exits without sending. Selector focus",
  result.selector_focus,
);
