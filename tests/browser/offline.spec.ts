import { expect, test } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { runOffline } from "../fold/offline";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
for (const viewport of [
  { width: 411, height: 869 },
  { width: 749, height: 750 },
])
  test.describe("Fold-width " + viewport.width, () => {
    test.use({ viewport });
    test("Lost permission permits typing immediately, respects a delayed move", async ({
      page,
      browserName,
    }) => {
      await reset();
      await finishReport(["I run on Saturdays."], false);
      await login(page.request, "A");
      await page.goto(url + "/home");
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await click("Ask Shero");
      const dlg = page.getByRole("dialog"),
        typed = dlg.getByRole("textbox", { name: "Ask Shero", exact: true });
      const requests: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "POST") requests.push(new URL(r.url()).pathname);
      });
      await click("Start voice");
      await expect(dlg.locator(".ask-voice [role=status]")).not.toHaveText(
        /Checking/,
      );
      await expect(typed).toBeFocused();
      await page.keyboard.type("Q");
      await expect(typed).toHaveValue("Q");
      const folder =
        ".local/route-marker/" + browserName + "-" + viewport.width;
      await mkdir(folder, { recursive: true });
      await page.screenshot({ path: folder + "/type.png" });
      await typed.fill("");
      let release = () => {};
      const pause = new Promise<void>((r) => {
        release = r;
      });
      await page.route(
        "**/me/setup",
        async (r) => {
          await pause;
          await r.continue();
        },
        { times: 1 },
      );
      const pending = page.waitForRequest("**/me/setup");
      await click("Start voice");
      await pending;
      const close = dlg.getByRole("button", { name: "Close", exact: true });
      await close.focus();
      release();
      await expect(dlg.locator(".ask-voice [role=status]")).not.toHaveText(
        /Checking/,
      );
      await expect(close).toBeFocused();
      expect(requests).toHaveLength(0);
    });
  });
for (const viewport of [
  { width: 411, height: 869 },
  { width: 749, height: 750 },
])
  test.describe("Offline " + viewport.width, () => {
    test.use({ viewport });
    test("Offline recognition, review and deliberate lookup, no writes", async ({
      page,
      browserName,
    }) => {
      test.skip(
        !process.env.SHERO_EVALUATION_DIRECTORY ||
          process.env.SHERO_ASK_ENGINE !== "1",
        "Requires the explicit offline clip harness and its private classifier",
      );
      test.setTimeout(160000);
      const folder = `.local/route-marker/${browserName}-${viewport.width}`;
      await mkdir(folder, { recursive: true });
      const observations: object[] = [];
      const checks = await runOffline(
        page,
        {
          touch: async (t) => {
            await t.click();
          },
          capture: async (p, n) => {
            await p.screenshot({ path: folder + "/" + n + ".png" });
          },
        },
        observations,
      );
      expect(checks).toHaveLength(19);
      await writeFile(
        folder + "/receipt.json",
        JSON.stringify({ observations, checks }, null, 2),
      );
    });
  });
// Exercise injected outcomes without a speech model in the regular browser suite.
// The offline run above always uses the actual server flag and local decoder.
async function enableMockChoices(page: import("@playwright/test").Page) {
  await page.route("**/me/setup", async (route) => {
    const response = await route.fetch();
    const setup = await response.json();
    expect(setup.voice).toBe(true);
    await route.fulfill({ response, json: { ...setup, offline_clips: true } });
  });
}

test("Stop and Cancel do not depend on recognition of the command", async ({
  page,
}) => {
  await reset();
  const { a } = await finishReport(["I run on Saturdays."], false);
  await a.post("me/consents", { voice: true });
  const original = await a.get("me/profile");
  await login(page.request, "A");
  await enableMockChoices(page);
  await page.goto(url + "/home");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Ask Shero");
  const dlg = page.getByRole("dialog");
  let asks = 0;
  page.on("request", (r) => {
    if (r.url().includes("/requests/resolve")) asks++;
  });
  await page.route("**/me/voice/fixture", async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await r.fulfill({ json: { heard: "stock" } });
  });
  for (const interrupt of [true, false]) {
    await click("Start voice");
    await dlg.getByRole("combobox").selectOption("gb/U07");
    await click("Transcribe clip");
    if (interrupt) {
      await click("Stop");
      await page.waitForTimeout(850);
      await expect(dlg.getByLabel("What I heard")).toHaveCount(0);
    } else {
      await expect(dlg.getByLabel("What I heard")).toHaveValue("stock");
      await expect(
        dlg.getByRole("button", { name: "Ask", exact: true }),
      ).toBeDisabled();
      await click("Cancel");
    }
    await expect(
      dlg.getByRole("textbox", { name: "Ask Shero", exact: true }),
    ).toHaveValue("");
  }
  expect(asks).toBe(0);
  expect(await a.get("me/profile")).toEqual(original);
});

test("Unchanged homophones, negation and stale decoded consent stay local", async ({
  page,
  browserName,
}) => {
  await reset();
  const { a } = await finishReport(
    ["I run on Saturdays. My route is ROUTE-X."],
    false,
  );
  await a.post("me/consents", { voice: true });
  const before = await a.get("me/profile");
  await login(page.request, "A");
  await enableMockChoices(page);
  await page.goto(url + "/home");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Ask Shero");
  const panel = page.getByRole("dialog"),
    heard = panel.getByLabel("What I heard");
  const requested: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && !r.url().endsWith("/me/voice/fixture"))
      requested.push(new URL(r.url()).pathname);
  });
  const dir = `.local/route-marker/${browserName}-controls`;
  await mkdir(dir, { recursive: true });
  for (const [name, text] of [
    ["genuine-root", "Would someone see the root of my concern?"],
    ["negative", "Is my jog invisible?"],
    ["unsupported", "Change my commute to 20 minutes."],
  ]) {
    await page.route(
      "**/me/voice/fixture",
      (r) => r.fulfill({ json: { heard: text } }),
      { times: 1 },
    );
    await click("Start voice");
    await panel.getByRole("combobox").selectOption("gb/U07");
    await click("Transcribe clip");
    await expect(heard).toHaveValue(text);
    const ask = panel.getByRole("button", { name: "Ask", exact: true });
    if (name === "unsupported") {
      await expect(panel).toContainText("Type this change instead");
      await expect(panel.getByRole("button", { name: "Retry" })).toHaveCount(0);
      await expect(ask).toHaveCount(0);
    } else await expect(ask).toBeDisabled();
    await page.screenshot({ path: `${dir}/${name}.png` });
    await heard.fill(text.toUpperCase() + "!");
    if (name !== "unsupported") await expect(ask).toBeDisabled();
    await heard.fill("Is my running visible?");
    await expect(ask).toBeEnabled();
    await heard.fill("Is my running visible on ROUTE-X?");
    await expect(ask).toBeDisabled();
    await heard.evaluate((el) => el.closest("form")?.requestSubmit());
    await expect(panel).toContainText("Remove private details");
    await click("Cancel");
  }
  let release = () => {};
  const delayed = new Promise<void>((r) => {
    release = r;
  });
  await page.route(
    "**/me/voice/fixture",
    async (r) => {
      await delayed;
      await r.fulfill({ json: { heard: "Is my jogging visible?" } });
    },
    { times: 1 },
  );
  await click("Start voice");
  await panel.getByRole("combobox").selectOption("gb/U48");
  const req = page.waitForRequest("**/me/voice/fixture");
  await click("Transcribe clip");
  await req;
  await page.evaluate(() =>
    window.dispatchEvent(new Event("shero-voice-withdrawn")),
  );
  release();
  await expect(panel).toContainText("Voice is unavailable");
  await page.waitForTimeout(450);
  await expect(heard).toHaveCount(0);
  await expect(
    panel.getByRole("textbox", { name: "Ask Shero", exact: true }),
  ).toHaveValue("");
  expect(requested).toHaveLength(0);
  expect(await a.get("me/profile")).toEqual(before);
});
