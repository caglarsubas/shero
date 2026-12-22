// Pixel 7 only. Serialize with tests/ios.ts because both use the ios DB slot.
// Reuse the installed Android test host, whose fixed loopback port is 33214.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { chromium, expect, type Browser, type Locator } from "@playwright/test";
import { config } from "../../packages/db/config";
import { pool } from "../../packages/db/core";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { startWeb, stop, url } from "../services";

if (
  !config.test ||
  config.slot !== "ios" ||
  (process.env.ANDROID_SERIAL ?? "emulator-5584") !== "emulator-5584"
)
  throw Error("PIXEL_5584_AND_TEST_IOS_SLOT_REQUIRED");
// Import after validating the serial. This helper verifies the AVD name and boot.
const { adb, checkForeground } = await import("./device");
const pkg = "local.shero.uat";
const port = "tcp:33214";
const host = `tcp:${new URL(url).port}`;
const shell = (...args: string[]) =>
  adb("shell", ...args)
    .toString()
    .trim();
const ime = () => shell("dumpsys", "input_method").includes("mInputShown=true");
const build = async () =>
  (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim();

async function target(item: Locator, min = 44) {
  const box = await item.evaluate((el) => {
    const { x, y, width, height, right, bottom } = el.getBoundingClientRect();
    const v = window.visualViewport;
    if (!v) throw Error("MISSING_VISUAL_VIEWPORT");
    return {
      x,
      y,
      width,
      height,
      right,
      bottom,
      visible:
        x >= v.offsetLeft &&
        y >= v.offsetTop &&
        right <= v.offsetLeft + v.width &&
        bottom <= v.offsetTop + v.height,
      hit: el.contains(
        document.elementFromPoint(x + width / 2, y + height / 2),
      ),
    };
  });
  expect(box).toMatchObject({ visible: true, hit: true });
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(min);
  return box;
}

// Native screen taps. Never scroll or blur the input before submission.
async function tap(item: Locator) {
  const box = await target(item);
  const { scale, top, left } = await item.evaluate(() => ({
    scale: devicePixelRatio * (visualViewport?.scale ?? 1),
    top: visualViewport?.offsetTop ?? 0,
    left: visualViewport?.offsetLeft ?? 0,
  }));
  const inset = Number(
    shell("dumpsys", "window").match(
      /type=statusBars frame=\[0,0\]\[\d+,(\d+)\] visible=true/,
    )?.[1],
  );
  if (!inset) throw Error("EXPECTED_STATUS_BAR");
  checkForeground();
  shell(
    "input",
    "tap",
    String(Math.round((box.x + box.width / 2 - left) * scale)),
    String(Math.round((box.y + box.height / 2 - top) * scale) + inset),
  );
}

async function exercise(browser: Browser, dir: string) {
  const pages = browser.contexts().flatMap((c) => c.pages());
  expect(pages).toHaveLength(1);
  const [page] = pages;
  page.setDefaultTimeout(10000);
  await page.waitForURL("http://127.0.0.1:33214/join**");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Start as member A").click();
  await expect(page.getByRole("navigation", { name: "Member" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  const field = dialog.getByRole("textbox", { name: "Ask Shero" });
  const submit = button("Ask");
  const cancel = button("Cancel");
  const allow = button("Share this wording");
  const height = () =>
    page.evaluate(() => window.visualViewport?.height ?? innerHeight);
  const before = await height();
  const captures: string[] = [];
  const measurements = [];
  const writes: string[] = [];
  page.on("request", (req) => {
    const route = new URL(req.url()).pathname;
    if (
      req.method() === "POST" &&
      route.startsWith("/api/v1/me/") &&
      route !== "/api/v1/me/requests/resolve"
    )
      writes.push(route);
  });
  async function keyboard(open: boolean) {
    await expect.poll(ime).toBe(open);
    if (open) {
      await expect(field).toBeFocused();
      await expect.poll(height).toBeLessThan(before - 100);
    } else await expect.poll(height).toBeCloseTo(before, 0);
    await wait(350);
  }
  async function capture(name: string, shown: boolean) {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const metrics = await dialog.evaluate((el) => ({
      cssHeight: window.visualViewport?.height ?? innerHeight,
      cssWidth: window.visualViewport?.width ?? innerWidth,
      overflow: Math.max(
        el.scrollWidth - el.clientWidth,
        document.documentElement.scrollWidth - innerWidth,
      ),
    }));
    expect(metrics.overflow).toBeLessThanOrEqual(0);
    expect(ime()).toBe(shown);
    checkForeground();
    const file = `${name}.png`;
    await writeFile(`${dir}/${file}`, adb("exec-out", "screencap", "-p"));
    captures.push(file);
    return { file, ime: shown, ...metrics };
  }
  async function compose(name: string) {
    await expect(field).toBeFocused();
    const input = await target(field);
    const send = await target(submit);
    measurements.push({
      ...(await capture(name, true)),
      inputBottom: input.bottom,
      askBottom: send.bottom,
    });
  }
  async function confirm(name: string) {
    await expect(dialog.locator("blockquote")).toHaveText(
      "“I enjoy weekend runs”",
    );
    await expect(dialog).not.toContainText(/Saturday|ROUTE-X|shared reason/);
    for (const line of [
      /A reviewer and the person/,
      /this detail expires/i,
      /A pending introduction may close/,
      /Matching is off\./,
    ])
      await expect(dialog.getByText(line)).toBeInViewport({ ratio: 1 });
    await target(dialog.locator("blockquote"), 0);
    const no = await target(cancel, 52);
    const yes = await target(allow, 52);
    const gap = Math.max(yes.x - no.right, yes.y - no.bottom);
    expect(gap).toBeGreaterThanOrEqual(12);
    measurements.push({
      ...(await capture(name, false)),
      gap,
      cancel: no,
      approve: yes,
    });
  }

  await tap(button("Ask Shero"));
  await keyboard(true);
  checkForeground();
  shell("input", "text", "Share%smy%srunning");
  await expect(field).toHaveValue("Share my running");
  await expect(submit).toBeEnabled();
  await compose("keyboard");
  await tap(submit);
  await expect(allow).toBeVisible();
  await keyboard(false);
  await confirm("preview");
  await tap(field);
  await keyboard(true);
  await compose("keyboard-reopened");
  checkForeground();
  shell("input", "keyevent", "KEYCODE_BACK");
  await keyboard(false);
  await confirm("preview-restored");
  expect(writes).toEqual([]);
  await tap(allow);
  await expect(dialog.getByRole("status")).toHaveText(
    "Wording approved. Matching is still off.",
  );
  await expect(dialog.locator("blockquote")).toHaveText(
    "“I enjoy weekend runs”",
  );
  await wait(300);
  measurements.push(await capture("approved", false));
  expect(writes).toEqual(["/api/v1/me/profile/confirm"]);
  await tap(button("Close"));
  await expect(dialog).toBeHidden();
  return { captures, measurements, writes };
}

async function run() {
  const dir = `.local/ask-keyboard/${Date.now()}`;
  await mkdir(dir, { recursive: true });
  console.log("Pixel keyboard evidence", dir);
  const id = await build();
  const web = await startWeb();
  let mapped = false;
  let forward: string | undefined;
  let browser: Browser | undefined;
  let launched = false;
  let receipt: Awaited<ReturnType<typeof exercise>>;
  try {
    expect(await build()).toBe(id);
    adb("reverse", "--no-rebind", port, host);
    mapped = true;
    await reset();
    const { a } = await finishReport(["I run on Saturdays. ROUTE-X"], false);
    const running = async () =>
      (await a.get("me/profile")).review.facts.find(
        (f) => f.field === "running_day",
      );
    expect(await running()).toMatchObject({
      use_for_matching: false,
      share_allowed: false,
    });
    expect((await a.get("me/profile/portrait")).wording).toEqual([]);
    shell("am", "start", "-S", "-W", "-n", `${pkg}/.Rehearsal`);
    launched = true;
    await expect(checkForeground).toPass({ timeout: 5000 });
    const pid = shell("pidof", pkg);
    if (!/^\d+$/.test(pid)) throw Error("MISSING_HOST");
    forward = adb(
      "forward",
      "--no-rebind",
      "tcp:0",
      `localabstract:webview_devtools_remote_${pid}`,
    )
      .toString()
      .trim();
    if (!/^\d+$/.test(forward)) throw Error("MISSING_HOST_PORT");
    browser = await chromium.connectOverCDP(
      `ws://127.0.0.1:${forward}/devtools/browser`,
      { timeout: 10000, noDefaults: true },
    );
    receipt = await exercise(browser, dir);
    expect(await running()).toMatchObject({
      use_for_matching: false,
      share_allowed: true,
      approved_wording: "I enjoy weekend runs",
    });
    expect((await a.get("me/profile/portrait")).wording).toEqual([
      "I enjoy weekend runs",
    ]);
    expect(await build()).toBe(id);
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        if (forward && /^\d+$/.test(forward))
          adb("forward", "--remove", `tcp:${forward}`);
        if (launched) shell("am", "force-stop", pkg);
        if (mapped) adb("reverse", "--remove", port);
      } finally {
        await stop(web);
      }
    }
  }
  await writeFile(
    `${dir}/run.json`,
    `${JSON.stringify(
      {
        build: id,
        finished: new Date().toISOString(),
        synthetic: true,
        environment: "Shero_UAT_API36 · Pixel 7 emulator · system WebView",
        input:
          "Docked Android IME, synthetic Android input text, native taps and Back",
        checks: [
          "Focused composer and Ask visible above the keyboard.",
          "Exact sentence, audience, deadline, pending introduction and both decisions visible on opening.",
          "Reopened keyboard and dismissed with Back. Both actions remained visible with no writes.",
          "One explicit approval. Only the displayed wording entered the portrait. Matching stayed off.",
        ],
        ...receipt,
      },
      null,
      2,
    )}\n`,
  );
  console.log("PASS", id, dir);
}
run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
