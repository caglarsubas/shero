// Device recovery control. The APK must lack microphone permission. The page
// gets an oscillator and two fixed fictional replies, never a live stream.
// Keep the exercise and its evidence separate from the volunteer's scores.
import { expect, type Page } from "@playwright/test";
import type { Fixture } from "./journey";
import { runMicrophone } from "./microphone";

export async function runInteraction(
  page: Page,
  fixture: Pick<Fixture, "touch" | "capture">,
  obs: object[],
  dir: string,
) {
  if (
    process.env.SHERO_MIC_DIAGNOSTIC !== "1" ||
    process.env.SHERO_SPEAKER_PRESENT ||
    process.env.SHERO_USB_MIC ||
    process.env.SHERO_MIC_RESUME_AFTER
  )
    throw Error("CONTROL_ONLY");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        synthetic: true,
        async getUserMedia() {
          const ctx = new AudioContext({ sampleRate: 16000 });
          const output = ctx.createMediaStreamDestination();
          const tone = ctx.createOscillator();
          tone.connect(output);
          await ctx.resume();
          tone.start();
          tone.stop(ctx.currentTime + 2);
          return output.stream;
        },
      },
    });
  });
  const replies = ["Good folks tell that I jog.", "Is my commute visible?"];
  await page.route("**/me/voice/microphone", async (r) => {
    const heard = replies.shift();
    if (!heard) return r.abort();
    await page.waitForTimeout(250);
    await r.fulfill({ json: { heard } });
  });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const tap = (name: string) => fixture.touch(btn(name));
  const stage = (s: string) => page.locator('[data-mic="' + s + '"]');
  async function speak(n: number) {
    await expect(stage("ready").locator("aside")).toContainText(
      "Test " + n + " of 2",
      { timeout: 15000 },
    );
    if (
      !(await page.evaluate(
        () => Reflect.get(navigator.mediaDevices, "synthetic") === true,
      ))
    )
      throw Error("NO_DUMMY");
    await page.waitForTimeout(250);
    await tap("Use microphone");
    await expect(stage("listening")).toBeVisible();
    await page.waitForTimeout(800);
    await tap("Stop & review");
    await expect(page.locator(".ask-transcript")).toBeVisible();
  }
  const idle = () =>
    page.evaluate(() => {
      const s = window.micProbe;
      return {
        requests: s.requested,
        active: s.tracks.filter((t) => t.readyState === "live").length,
        asks: s.asks,
        advances: s.advances,
        exit: s.exit,
      };
    });
  const checks: string[] = [];
  const act = async () => {
    await speak(1);
    await expect(page.locator('[data-kind="unclear"]')).toBeVisible();
    const began = performance.now();
    await page.waitForTimeout(12000);
    await expect(page.locator('[data-kind="unclear"]')).toBeVisible();
    await expect(page.getByLabel("What I heard")).toHaveValue(
      "Good folks tell that I jog.",
    );
    await expect(btn("Ask")).toBeDisabled();
    expect(await idle()).toEqual({
      requests: 1,
      active: 0,
      asks: 0,
      advances: 0,
      exit: null,
    });
    await fixture.capture(page, "08-held");
    const held = Math.round(performance.now() - began);
    expect(held).toBeGreaterThan(10000);
    checks.push(
      "Unclear review remained open for " +
        held +
        " ms with no active track or request to Ask",
    );
    await page.route(
      "**/me/setup",
      (r) => r.fulfill({ status: 429, json: { code: "UNAVAILABLE" } }),
      { times: 1 },
    );
    await expect(stage("offline")).toBeVisible();
    await expect(page.getByLabel("What I heard")).toHaveCount(0);
    await page.waitForTimeout(1100);
    await tap("Check access again");
    await expect(stage("ready")).toBeVisible();
    await page.waitForTimeout(750);
    expect(await idle()).toEqual({
      requests: 1,
      active: 0,
      asks: 0,
      advances: 0,
      exit: null,
    });
    await fixture.capture(page, "09-access-restored");
    checks.push(
      "429 discarded review. Explicit access check returned to consent without a new recording",
    );
    await tap("Next prompt");
    await speak(2);
    await expect(page.locator(".ask-transcript")).toContainText(
      "Voice can’t check commute visibility",
    );
    await expect(btn("Ask")).toHaveCount(0);
    await expect(btn("Finish test")).toBeEnabled();
    await expect(btn("Exit test")).toBeVisible();
    await expect(btn("Cancel")).toBeInViewport({ ratio: 1 });
    await expect(btn("Type instead")).toBeInViewport({ ratio: 1 });
    // Only this injected control can include visible text.
    await page.waitForFunction(
      () => !document.documentElement.hasAttribute("data-masked"),
    );
    await fixture.capture(page, "10-commute");
    await tap("Type instead");
    const field = page.locator(".ask-compose input");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("");
    await field.pressSequentially("Q");
    await expect(field).toHaveValue("Q");
    await page.waitForTimeout(1250);
    await expect(btn("Finish test")).toBeInViewport({ ratio: 1 });
    await expect(field).toBeInViewport({ ratio: 1 });
    await fixture.capture(page, "11-typed");
    checks.push(
      "Commute limit and Type instead visible. First typed character kept, no send",
    );
    expect(await idle()).toEqual({
      requests: 2,
      active: 0,
      asks: 0,
      advances: 1,
      exit: null,
    });
    await tap("Finish test");
  };
  const [completed] = await Promise.all([
    runMicrophone(page, fixture, obs, "synthetic", dir, true),
    act(),
  ]);
  expect(completed).toHaveLength(2);
  expect(obs.at(-1)).toMatchObject({
    lookups: 0,
    writes: 0,
    uploads: 2,
    unchanged: true,
    planned: ["U08", "U53"],
  });
  expect((await idle()).advances).toBe(2);
  checks.push(
    "Next prompt and Finish test were explicit. No early exit or profile change",
  );
  return checks;
}
