// Run with node resources/docs/mobile-design/assistant/layouts.cjs
// Local, read-only browser checks. Results go to stdout/stderr only.
const { chromium, webkit } = require("@playwright/test");

const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");

const url = pathToFileURL(
  resolve(process.argv[2] || __dirname + "/index.html"),
).href;
// Fixed examples from the 22 December journey guide.
const expected = [
  "join",
  "verify",
  "interview",
  "visibility",
  "wait",
  "why",
  "opener",
  "plan",
  "viewplan",
  "quieter",
  "pause",
  "friend",
  "report",
  "history",
  "cost",
];
const rows = [
  "Can I join in DC?",
  "What check is left?",
  "Where did I stop?",
  "What would someone see about my running?",
  "When will I hear back?",
  "Why this introduction?",
  "Help me start a conversation.",
  "Could we do Thursday after six?",
  "Who can still see my plan?",
  "Could we try quieter places?",
  "Can I pause?",
  "What would my friend see?",
  "I need to report someone.",
  "What have I already shared?",
  "Will this cost me anything?",
].map((prompt, i) => ({
  id: "J" + String(i + 1).padStart(2, "0"),
  prompt,
  value: String(i + 1),
  expected: expected[i],
}));
const configurations = [
  [320, 568, 100],
  [390, 844, 100],
  [411, 869, 100],
  [749, 750, 100],
  [1360, 960, 100],
  [320, 667, 200],
];

async function inspect(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const images = [...document.images];
    await Promise.allSettled(images.map((img) => img.decode()));
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    const faults = [];
    const root = document.documentElement;
    const content = document.querySelector(".sh-content");
    const heading = content.querySelector("h1");
    const clean = (text) => (text || "").replace(/\s+/g, " ").trim();
    const name = (el) =>
      el.tagName.toLowerCase() +
      (el.classList.length
        ? "." + [...el.classList].join(".")
        : "[" + clean(el.innerText).slice(0, 24) + "]");
    if (!clean(heading?.innerText) || !heading?.getClientRects().length)
      faults.push("Missing visible .sh-content h1");
    if (root.scrollWidth > root.clientWidth + 1)
      faults.push(
        "Page wider by " + (root.scrollWidth - root.clientWidth) + "px",
      );
    for (const img of images) {
      if (!img.complete || !img.naturalWidth || !img.naturalHeight)
        faults.push(
          "Broken image " +
            (img.currentSrc || img.getAttribute("src") || "(no source)").slice(
              0,
              160,
            ),
        );
    }
    for (const el of document.querySelectorAll(
      "#sh-assistant, #sh-assistant *",
    )) {
      if (!(el instanceof HTMLElement) || !el.getClientRects().length) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "contents")
        continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.left < -1 || r.right > root.clientWidth + 1)
        faults.push(
          name(el) +
            " outside viewport (" +
            Math.round(r.left) +
            "…" +
            Math.round(r.right) +
            ")",
        );
      // Native select/input text can scroll internally. Vertical document
      // scrolling is intentional. Never excuse clipped headings or buttons.
      if (el.matches("input,select,option,textarea") || !el.clientWidth)
        continue;
      const dx = el.scrollWidth - el.clientWidth;
      const dy = el.scrollHeight - el.clientHeight;
      if (dx > 1) faults.push(name(el) + " horizontal overflow " + dx + "px");
      if (dy > 1 && /^(hidden|clip)$/.test(style.overflowY))
        faults.push(name(el) + " vertically clipped " + dy + "px");
    }
    return {
      heading: clean(heading?.innerText),
      text: clean(content.innerText),
      faults,
    };
  });
}

async function verify(engine) {
  const browser = await engine.launch();
  const engineName = engine.name();
  const errors = new Map();
  const results = [];
  let context = "startup",
    layouts = 0;
  function flag(message) {
    if (!errors.has(message)) errors.set(message, new Set());
    errors.get(message).add(context);
  }
  try {
    const page = await browser.newPage({
      reducedMotion: "reduce",
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(3500);
    page.on("pageerror", (error) => flag("JS " + error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") flag("Console " + msg.text());
    });
    page.on("requestfailed", (request) =>
      flag(
        "Request " +
          request.url().slice(0, 180) +
          " " +
          request.failure()?.errorText,
      ),
    );
    await page.route(/^https?:\/\//, (route) => {
      flag("External request " + route.request().url().slice(0, 160));
      return route.abort();
    });
    const scenes = page.locator(".sh-tools select");
    const input = page.locator(".sh-input input");
    async function open(width, height, scale) {
      await page.setViewportSize({ width, height });
      await page.goto(url);
      await page.evaluate(
        (scale) => (document.documentElement.style.fontSize = scale + "%"),
        scale,
      );
      await scenes.locator('option[value="15"]').waitFor({ state: "attached" });
    }
    async function select(row, wide = false) {
      // The selector remains in the DOM but is hidden by the desktop sidebar.
      await scenes.selectOption({ value: row.value }, { force: wide });
      assert.equal(
        await scenes.inputValue(),
        row.value,
        "Scene selection failed",
      );
    }
    context = "390×844 routes";
    await open(390, 844, 100);
    for (const row of rows) {
      context = row.id + " response";
      try {
        await select(row);
        const before = await page.locator(".sh-content").innerText();
        await input.fill(row.prompt);
        await input.press("Enter");
        const after = await inspect(page);
        assert.equal(
          await page.locator("#sh-assistant").getAttribute("data-view"),
          row.expected,
        );
        assert.match(
          await page.locator(".sh-count").innerText(),
          /1\s+request\s*0\s+decisions/,
        );
        assert.match(
          await page.locator(".sh-note-body").innerText(),
          /0 menu taps · 0 clarifications/,
        );
        after.faults.forEach(flag);
        if ((await input.inputValue()) === row.prompt)
          flag("Prompt still present after Enter");
        const same = before.replace(/\s+/g, " ").trim() === after.text;
        results.push(
          [
            row.id,
            row.prompt,
            after.heading,
            after.text.slice(0, 255),
            same ? "unchanged" : "",
          ]
            .filter(Boolean)
            .join(" | "),
        );
      } catch (e) {
        flag(row.id + " route failed " + e.message.slice(0, 320));
      }
    }
    for (const [width, height, scale] of configurations) {
      const label = width + "×" + height + " " + scale + "%";
      context = label;
      await open(width, height, scale);
      for (const row of rows) {
        context = label + " " + row.id;
        try {
          await select(row, width > 1040);
          const initial = await inspect(page);
          initial.faults.forEach(flag);
          layouts++;
        } catch (e) {
          flag("Layout check failed " + e.message.slice(0, 320));
        }
      }
    }
  } catch (error) {
    flag(error.stack || error.message);
  } finally {
    await browser.close();
  }
  console.log(
    engineName +
      " · " +
      results.length +
      "/15 responses · " +
      layouts +
      "/90 layouts · " +
      errors.size +
      " distinct errors",
  );
  for (const result of results) console.log(engineName + " " + result);
  for (const [message, contexts] of errors) {
    const list = [...contexts];
    console.error(
      engineName,
      message,
      list.slice(0, 6).join(", "),
      list.length > 6 ? "+" + (list.length - 6) + " more" : "",
    );
  }
  if (errors.size || results.length !== 15 || layouts !== 90)
    process.exitCode = 1;
}

Promise.allSettled([verify(chromium), verify(webkit)]).then((results) => {
  for (const outcome of results) {
    if (outcome.status === "rejected") {
      console.error(outcome.reason);
      process.exitCode = 1;
    }
  }
});
