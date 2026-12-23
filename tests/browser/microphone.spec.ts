import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { finishReport } from "../report-fixtures";
import { reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
const enabled =
  process.env.SHERO_MICROPHONE === "1" &&
  !!process.env.SHERO_EVALUATION_DIRECTORY;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(async () => stop(web));

// No browser run can open a human microphone. Feed only an in-memory
// oscillator or the named synthetic fixture to the real Web Audio pipeline.
async function open(
  page: Page,
  mode: "tone" | "meter" | "refuse" | "delay" | "fixture" = "tone",
) {
  const synthetic = process.env.SHERO_SYNTHETIC_CHECK;
  if (mode === "fixture" && !synthetic)
    throw Error("A synthetic audio fixture is required");
  const audio =
    mode === "fixture"
      ? (await readFile(join(synthetic ?? "", "gb/U07.pcm"))).toString("base64")
      : "";
  await page.addInitScript(
    ({ mode, audio }) => {
      const state = {
        requests: 0,
        tracks: [] as MediaStreamTrack[],
        allow: () => {},
      };
      Object.assign(window, { testSource: state });
      const delay = new Promise<void>((resolve) => {
        state.allow = resolve;
      });
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          getUserMedia: async () => {
            state.requests++;
            if (mode === "refuse")
              throw new DOMException("refusal", "NotAllowedError");
            if (mode === "delay") await delay;
            const context = new AudioContext({ sampleRate: 16000 });
            const output = context.createMediaStreamDestination();
            await context.resume();
            if (audio) {
              const input = new Int16Array(
                Uint8Array.from(atob(audio), (ch) => ch.charCodeAt(0)).buffer,
              );
              const source = context.createBufferSource();
              const buffer = context.createBuffer(1, input.length, 16000);
              buffer.copyToChannel(
                Float32Array.from(input, (value) => value / 32768),
                0,
              );
              source.buffer = buffer;
              source.connect(output);
              source.start(context.currentTime + 0.35);
            } else {
              const oscillator = context.createOscillator();
              if (mode === "meter") {
                const meter = context.createGain();
                // Use a quiet signal. Firefox may suspend a silent Web Audio node.
                meter.gain.value = 0.0001;
                Object.assign(window, { meter });
                oscillator.connect(meter).connect(output);
              } else oscillator.connect(output);
              oscillator.start();
            }
            state.tracks.push(...output.stream.getTracks());
            return output.stream;
          },
        },
      });
    },
    { mode, audio },
  );
  await reset();
  const { a } = await finishReport(
    [
      "I run on Saturdays.",
      "My commute is 45 minutes. I can travel 30 minutes.",
    ],
    false,
  );
  await a.post("me/consents", { voice: true });
  await login(page.request, "A");
  const resp = await page.goto(url + "/home");
  expect(resp?.headers()["permissions-policy"]).toBe(
    "microphone=" + (enabled ? "(self)" : "()") + ", camera=(), geolocation=()",
  );
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Ask Shero" });
  const field = dialog.getByRole("textbox", { name: "Ask Shero", exact: true });
  const events: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST")
      events.push(new URL(r.url()).pathname.split("/").at(-1) ?? "");
  });
  await click("Ask Shero");
  const status = () =>
    page.evaluate(() => {
      const s = (
        window as unknown as {
          testSource: { tracks: MediaStreamTrack[]; requests: number };
        }
      ).testSource;
      return [
        s.requests,
        s.tracks.length,
        s.tracks.filter((t) => t.readyState === "live").length,
      ];
    });
  return { click, dialog, field, a, events, status };
}

test("The ordinary rehearsal retains the disabled permission policy", async ({
  page,
}) => {
  test.skip(enabled);
  const { click, dialog, status } = await open(page);
  await click("Start voice");
  await expect(dialog.getByRole("combobox")).toBeVisible();
  await expect(dialog.getByText("Use microphone", { exact: true })).toHaveCount(
    0,
  );
  expect(await status()).toEqual([0, 0, 0]);
});

test.describe("Local microphone harness", () => {
  test.skip(!enabled, "Requires the explicit local microphone harness");
  for (const viewport of [
    { width: 384, height: 748 },
    { width: 320, height: 568 },
  ])
    test.describe("Input level at " + viewport.width, () => {
      test.use({ viewport });
      test("Sound feedback helps without guessing the words or transmitting before Stop", async ({
        page,
        browserName,
      }) => {
        const { click, dialog, status, events } = await open(page, "meter");
        await click("Start voice");
        await click("Use microphone");
        const mic = dialog.locator('[data-mic="listening"]');
        await expect(mic).toBeVisible();
        const stop = mic.getByRole("button", { name: "Stop & review" });
        const changeGain = async (gain: number) => {
          await page.evaluate((n) => {
            (window as unknown as { meter: GainNode }).meter.gain.value = n;
          }, gain);
        };
        const controls = () =>
          mic.getByRole("button").evaluateAll((items) =>
            items.map((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return [x, y, width, height];
            }),
          );
        const capture = (name: string) =>
          page.screenshot({
            path: join(
              ".local/mic",
              browserName + "-" + viewport.width,
              name + ".png",
            ),
          });
        const atStart = await controls();
        expect(atStart).toHaveLength(2);
        await expect(mic).toContainText("Very quiet", { timeout: 3200 });
        expect(await controls()).toEqual(atStart);
        await expect(stop).toBeInViewport({ ratio: 1 });
        await capture("quiet");
        await changeGain(0.15);
        await expect(mic).toContainText("Sound detected");
        expect(await controls()).toEqual(atStart);
        await capture("sound");
        await changeGain(0);
        await page.waitForTimeout(1450);
        await expect(mic).toContainText("Sound detected");
        await changeGain(1.45);
        await expect(mic).toContainText("Very loud");
        await capture("loud");
        expect(await controls()).toEqual(atStart);
        await changeGain(0.15);
        await expect(mic).toContainText("Sound detected");
        expect(await controls()).toEqual(atStart);
        await expect(stop).toBeInViewport({ ratio: 1 });
        expect(await status()).toEqual([1, 1, 1]);
        expect(events).toEqual([]);
        await click("Cancel");
        expect(await status()).toEqual([1, 1, 0]);
        await expect(mic).toHaveCount(0);
        expect(events).toEqual([]);
      });
    });
  for (const viewport of [
    { width: 411, height: 869 },
    { width: 749, height: 750 },
  ])
    test.describe("width " + viewport.width, () => {
      test.use({ viewport });
      test("Commute limit is explicit and Type instead restores the draft without sending", async ({
        page,
      }) => {
        const { click, field, dialog, status, events } = await open(page);
        await page.route("**/me/voice/microphone", (r) =>
          r.fulfill({ json: { heard: "Is my commute visible?" } }),
        );
        await field.fill("Draft");
        await click("Start voice");
        await expect(dialog).toContainText("commute");
        await click("Use microphone");
        await expect(dialog.locator('[data-mic="listening"]')).toBeVisible();
        await page.waitForTimeout(400);
        await click("Stop & review");
        const review = dialog.locator(".ask-transcript");
        await expect(review).toContainText(
          "Voice can’t check commute visibility",
        );
        await expect(
          review.getByRole("button", { name: "Ask", exact: true }),
        ).toHaveCount(0);
        const cancel = review.getByRole("button", {
          name: "Cancel",
          exact: true,
        });
        const position = await cancel.boundingBox();
        await review.getByLabel("What I heard").fill("Is my jog invisible?");
        await expect(
          review.getByRole("button", { name: "Ask", exact: true }),
        ).toBeDisabled();
        const changed = await cancel.boundingBox();
        if (!position) throw Error("Missing Cancel");
        expect(changed?.x).toBeCloseTo(position.x, 0);
        await review.getByLabel("What I heard").fill("Is my commute visible?");
        await click("Type instead");
        await expect(field).toBeFocused();
        await expect(field).toHaveValue("Draft");
        await page.keyboard.type("Q");
        await expect(field).toHaveValue(/^(QDraft|DraftQ)$/);
        expect(events).toEqual(["microphone"]);
        expect(await status()).toEqual([1, 1, 0]);
      });
      test("An interrupted permission check discards review safely without closing or rerecording", async ({
        page,
      }) => {
        const { click, dialog, field, events, status } = await open(page);
        await page.route("**/me/voice/microphone", (r) =>
          r.fulfill({ json: { heard: "Good folks tell that I jog." } }),
        );
        await click("Start voice");
        await click("Use microphone");
        await expect(dialog.locator('[data-mic="listening"]')).toBeVisible();
        await page.waitForTimeout(400);
        await click("Stop & review");
        await expect(dialog.locator('[data-kind="unclear"]')).toBeVisible();
        await page.route("**/me/setup", (r) => r.abort(), { times: 1 });
        await expect(
          dialog.getByRole("heading", { name: "Voice check interrupted" }),
        ).toBeVisible();
        await expect(dialog.getByLabel("What I heard")).toHaveCount(0);
        expect(await status()).toEqual([1, 1, 0]);
        await click("Check access again");
        await expect(
          dialog.getByRole("button", { name: "Use microphone" }),
        ).toBeVisible();
        expect(await status()).toEqual([1, 1, 0]);
        await click("Type instead");
        await expect(field).toBeFocused();
        await expect(field).toHaveValue("");
        expect(events).toEqual(["microphone"]);
      });

      for (const code of [408, 429, 403, 401]) {
        test(
          "Permission check " +
            code +
            " stops the track and respects the access decision",
          async ({ page }) => {
            const { click, dialog, field, status, events } = await open(page);
            await click("Start voice");
            await click("Use microphone");
            await expect(dialog.locator("[data-mic=listening]")).toBeVisible();
            await page.route(
              "**/me/setup",
              (r) => r.fulfill({ status: code, json: { code: "UNAVAILABLE" } }),
              { times: 1 },
            );
            if (code === 401) {
              await expect(page).toHaveURL(/join#session-ended/);
              await expect(page.locator(".ask-mic")).toHaveCount(0);
            } else if (code === 403) {
              await expect(
                dialog.getByText(/Voice is unavailable/),
              ).toBeVisible();
              await expect(field).toBeFocused();
              await expect(dialog.getByText("Check access again")).toHaveCount(
                0,
              );
            } else {
              await expect(dialog.locator("[data-mic=offline]")).toBeVisible();
              expect(await status()).toEqual([1, 1, 0]);
              await click("Check access again");
              await expect(dialog.locator("[data-mic=ready]")).toBeVisible();
            }
            if (code !== 401) expect(await status()).toEqual([1, 1, 0]);
            expect(events).toEqual([]);
          },
        );
      }
      for (const when of ["listening", "review", "moved on"]) {
        test(`Remote withdrawal during ${when} returns to typing without stealing focus`, async ({
          page,
        }) => {
          const { click, field, dialog, status, events, a } = await open(page);
          await page.route("**/me/voice/microphone", (r) =>
            r.fulfill({ json: { heard: "Is my jogging visible?" } }),
          );
          await field.fill("Draft");
          await click("Start voice");
          await click("Use microphone");
          await expect(
            dialog.getByRole("heading", { name: "Listening" }),
          ).toBeFocused();
          if (when === "review") {
            await page.waitForTimeout(350);
            await click("Stop & review");
            await expect(dialog.getByLabel("What I heard")).toHaveValue(
              "Is my jogging visible?",
            );
          }
          const close = dialog.getByRole("button", { name: "Close" });
          if (when === "moved on") await close.focus();
          await a.post("me/consents", { voice: false });
          await expect(field).toHaveValue("Draft");
          await expect.poll(status).toEqual([1, 1, 0]);
          if (when === "moved on") await expect(close).toBeFocused();
          else {
            await expect(field).toBeFocused({ timeout: 1200 });
            await page.keyboard.type("Q");
            await expect(field).toHaveValue(/^(QDraft|DraftQ)$/);
          }
          expect(events).toEqual(when === "review" ? ["microphone"] : []);
          await expect(dialog.getByLabel("What I heard")).toHaveCount(0);
          // The notice is dismissed on the first keystroke.
          if (when === "moved on")
            await expect(dialog).toContainText("Voice is unavailable");
        });
      }
      test("Capture, explicit stop, read-only review, manual Ask and draft preservation", async ({
        page,
        browserName,
      }) => {
        const { click, field, dialog, events, status, a } = await open(page);
        const before = await a.get("me/profile");
        const dir = ".local/mic/" + browserName + "-" + viewport.width;
        await mkdir(dir, { recursive: true });
        const capture = async (label: string) => {
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth - innerWidth,
              ),
            )
            .toBe(0);
          await page.screenshot({ path: dir + "/" + label + ".png" });
        };
        await page.route("**/me/voice/microphone", async (r) => {
          expect(await status()).toEqual([1, 1, 0]);
          const data = r.request().postDataBuffer();
          expect(data?.length).toBeGreaterThan(3200);
          expect(data?.some((value) => value !== 0)).toBe(true);
          await r.fulfill({ json: { heard: "Is my jog invisible?" } });
        });
        await field.fill("My unsent note");
        await click("Start voice");
        await expect(dialog).toContainText("before you review");
        expect(await status()).toEqual([0, 0, 0]);
        await capture("consent");
        await click("Use microphone");
        await expect(
          dialog.getByRole("heading", { name: "Listening" }),
        ).toBeFocused();
        expect(await status()).toEqual([1, 1, 1]);
        await capture("recording");
        await page.waitForTimeout(400);
        expect(events).toEqual([]);
        await click("Stop & review");
        await expect(dialog.getByLabel("What I heard")).toHaveValue(
          "Is my jog invisible?",
        );
        await expect(
          dialog.getByRole("button", { name: "Ask", exact: true }),
        ).toBeDisabled();
        await expect(dialog).toContainText("You haven’t asked Shero yet.");
        await capture("uncertain");
        await dialog.getByLabel("What I heard").fill("Is my jogging visible?");
        expect(events).toEqual(["microphone"]);
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.width === 749 ? 428 : 520,
        });
        const submit = dialog.getByRole("button", { name: "Ask", exact: true });
        await expect(submit).toBeEnabled();
        await expect(submit).toBeInViewport({ ratio: 1 });
        await capture("edited");
        await click("Ask");
        await expect(dialog.locator('[data-ask-journey="J04"]')).toBeVisible();
        expect(events).toEqual(["microphone", "resolve"]);
        await expect(field).toHaveValue("My unsent note");
        expect(await a.get("me/profile")).toEqual(before);
      });
    });
  test("Refusal leaves focus and the first keystroke in the composer", async ({
    page,
  }) => {
    const { click, field, status, events } = await open(page, "refuse");
    await click("Start voice");
    await click("Use microphone");
    await expect(field).toBeFocused();
    await page.keyboard.type("Q");
    await expect(field).toHaveValue("Q");
    expect(await status()).toEqual([1, 0, 0]);
    expect(events).toEqual([]);
  });
  test("Late approval after Cancel closes its track immediately", async ({
    page,
  }) => {
    const { click, field, status, events } = await open(page, "delay");
    await click("Start voice");
    await click("Use microphone");
    await expect.poll(status).toEqual([1, 0, 0]);
    await click("Cancel");
    await page.evaluate(() =>
      (
        window as unknown as { testSource: { allow: () => void } }
      ).testSource.allow(),
    );
    await expect.poll(status).toEqual([1, 1, 0]);
    await expect(field).toBeFocused();
    expect(events).toEqual([]);
  });
  for (const reason of ["cancel", "hide", "withdraw", "revoke", "close"])
    test("Discard on " + reason, async ({ page }) => {
      const { click, field, status, events, a } = await open(page);
      await field.fill("Keep my question");
      await click("Start voice");
      await click("Use microphone");
      await expect(page.locator('[data-mic="listening"]')).toBeVisible();
      if (reason === "revoke") await a.post("me/consents", { voice: false });
      else if (reason === "hide" || reason === "withdraw")
        await page.evaluate(
          (name) => window.dispatchEvent(new Event(name)),
          reason === "hide" ? "pagehide" : "shero-voice-withdrawn",
        );
      else await click(reason === "cancel" ? "Cancel" : "Close");
      await expect.poll(status).toEqual([1, 1, 0]);
      if (reason !== "close")
        await expect(field).toHaveValue("Keep my question");
      expect(events).toEqual([]);
    });
  test("Synthetic input through the real PCM transport and local recognizer", async ({
    page,
    browserName,
  }) => {
    test.skip(!process.env.SHERO_SYNTHETIC_CHECK);
    const { click, dialog, status, events } = await open(page, "fixture");
    await click("Start voice");
    await click("Use microphone");
    await expect(page.locator('[data-mic="listening"]')).toBeVisible();
    await page.waitForTimeout(2900);
    const result = page.waitForResponse("**/me/voice/microphone");
    await click("Stop & review");
    await expect(page.locator('[data-mic="transcribing"]')).toBeVisible();
    await page.screenshot({
      path: ".local/mic/" + browserName + "-411/transcribing.png",
    });
    expect((await result).status()).toBe(200);
    expect(await status()).toEqual([1, 1, 0]);
    await expect(dialog.getByLabel("What I heard")).toHaveValue(
      /could folks tell how far i travel/i,
    );
    expect(events).toEqual(["microphone"]);
    await click("Retry");
    await expect(
      dialog.getByText("Use microphone", { exact: true }),
    ).toBeVisible();
    expect(await status()).toEqual([1, 1, 0]);
    await click("Cancel");
    await click("Close");
    await page.goto(url + "/privacy");
    await expect(page.getByText(/It transcribes offline/)).toBeVisible();
  });
});

test("Privacy and Help describe the actual mode before and after voice withdrawal", async ({
  page,
  browserName,
}) => {
  test.skip(!enabled);
  const { click, status } = await open(page);
  await click("Close");
  const dir = ".local/mic/" + browserName + "-411";
  await mkdir(dir, { recursive: true });
  for (const active of [true, false]) {
    await page.goto(url + "/privacy");
    await expect(page.getByText(/It transcribes offline/)).toBeVisible();
    await expect(
      page.getByText(
        active
          ? /The microphone option is available/
          : /The microphone option is off/,
      ),
    ).toBeVisible();
    await page.screenshot({ path: dir + "/privacy-" + active + ".png" });
    await page.goto(url + "/help");
    await expect(
      page.getByText(active ? /Voice permission on/ : /Voice permission off/),
    ).toBeVisible();
    await expect(
      page.getByText(
        active
          ? /The microphone option is available/
          : /The microphone option is off/,
      ),
    ).toBeVisible();
    await page.screenshot({ path: dir + "/permission-" + active + ".png" });
    if (active) {
      await click("Withdraw voice permission");
      await expect(page.getByText(/Voice permission off/)).toBeVisible();
    }
  }
  await click("Ask Shero");
  await click("Start voice");
  await expect(page.getByText(/Voice is unavailable/)).toBeVisible();
  expect(await status()).toEqual([0, 0, 0]);
});

test("Do not display an interrupted decode, or recognize an overlong capture", async ({
  page,
}) => {
  test.skip(!enabled);
  const { click, dialog, status, events } = await open(page);
  let release = () => {};
  const hold = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/me/voice/microphone", async (r) => {
    await hold;
    await r
      .fulfill({ json: { heard: "Is my jogging visible?" } })
      .catch(() => {});
  });
  await click("Start voice");
  await click("Use microphone");
  await expect(page.locator('[data-mic="listening"]')).toBeVisible();
  await page.waitForTimeout(500);
  const pending = page.waitForRequest("**/me/voice/microphone");
  await click("Stop & review");
  await pending;
  await expect(page.locator('[data-mic="transcribing"]')).toBeVisible();
  await click("Cancel");
  release();
  await expect(
    dialog.getByRole("textbox", { name: "Ask Shero" }),
  ).toBeFocused();
  expect(await status()).toEqual([1, 1, 0]);
  await click("Start voice");
  await click("Use microphone");
  await expect(page.locator('[data-mic="listening"]')).toBeVisible();
  await expect(page.locator('[data-mic="discarded"]')).toBeVisible({
    timeout: 20000,
  });
  await expect(dialog.getByLabel("What I heard")).toHaveCount(0);
  await click("Retry");
  await expect(
    dialog.getByRole("button", { name: "Use microphone" }),
  ).toBeVisible();
  expect(await status()).toEqual([2, 2, 0]);
  expect(events).toEqual(["microphone"]);
});

test.describe("Recheck privacy with synthetic recognition", () => {
  test.skip(!enabled, "Requires the isolated microphone harness");
  for (const viewport of [
    { width: 411, height: 869 },
    { width: 749, height: 750 },
  ]) {
    test.describe("Speech recovery at width " + viewport.width, () => {
      test.use({ viewport });
      test("Ambiguous route or negation stays editable. Explicit Cancel clears it without a request", async ({
        page,
      }) => {
        const { click, dialog, field, events, status } = await open(page);
        const inputs = [
          "What would someone see about my running on route X?",
          "What would someone see about my running on root X?",
          "Is my jog invisible?",
        ];
        for (const heard of inputs) {
          await page.route(
            "**/me/voice/microphone",
            (r) => r.fulfill({ json: { heard } }),
            { times: 1 },
          );
          await click("Start voice");
          await click("Use microphone");
          await expect(dialog.locator("[data-mic=listening]")).toBeVisible();
          await page.waitForTimeout(410);
          await click("Stop & review");
          await expect(dialog.getByLabel("What I heard")).toHaveValue(heard);
          await expect(
            dialog.getByRole("button", { name: "Ask", exact: true }),
          ).toBeDisabled();
          await click("Cancel");
          await expect(field).toHaveValue("");
        }
        expect(await status()).toEqual([3, 3, 0]);
        expect(events).toEqual(inputs.map(() => "microphone"));
      });
      test("Each commute question needs typing and a deliberate Ask, then reports the policy without either limit", async ({
        page,
      }) => {
        const { click, dialog, field, events, status, a } = await open(page);
        const before = await a.get("me/profile");
        for (const heard of [
          "Who can see my commute?",
          "Is my commute visible?",
          "What would someone see about my commute?",
          "Would someone know about my commute?",
        ]) {
          await page.route(
            "**/me/voice/microphone",
            (r) => r.fulfill({ json: { heard } }),
            { times: 1 },
          );
          const count = events.length;
          await click("Start voice");
          await click("Use microphone");
          await expect(dialog.locator("[data-mic=listening]")).toBeVisible();
          await page.waitForTimeout(410);
          await click("Stop & review");
          await expect(
            dialog.getByText(/Voice can’t check commute visibility/),
          ).toBeVisible();
          await click("Type instead");
          await expect(field).toBeFocused();
          await expect(field).toHaveValue("");
          await field.pressSequentially(heard);
          expect(events.slice(count)).toEqual(["microphone"]);
          await click("Ask");
          const result = dialog.locator("[data-ask-journey=J04]");
          await expect(result).toContainText("Your commute stays private");
          await expect(result).not.toContainText(/\b(30|45)\b/);
          expect(events.slice(count)).toEqual(["microphone", "resolve"]);
        }
        expect(await status()).toEqual([4, 4, 0]);
        expect(await a.get("me/profile")).toEqual(before);
      });
    });
  }
});
