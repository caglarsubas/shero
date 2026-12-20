import { expect, test, type Page } from "@playwright/test";
import { samples } from "../../packages/contracts/voice";
import { member, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));

async function complete(page: Page, mode: "typed" | "voice") {
  const a = await member(mode === "typed" ? "A" : "B", false);
  await a.post("interviews", {});
  await login(page.request, mode === "typed" ? "A" : "B");
  await page.goto(`${url}/interview`);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const prompts: string[] = [];
  await expect(page.getByLabel("Your answer")).toBeVisible();
  for (const sample of [
    "commitment",
    "coffee",
    "picnic",
    "boundary",
    "travel",
  ] as const) {
    const text = samples[sample].text;
    prompts.push(await page.locator("main h1").innerText());
    if (mode === "typed") {
      await page.getByLabel("Your answer").fill(text);
      await button("Send answer").click();
    } else {
      if (sample === "commitment") {
        await button("Talk").click();
        await button("Allow simulated voice").click();
      } else await button("Start listening").click();
      await page.getByLabel("Voice sample").selectOption(sample);
      // Exercise natural endings, including both long MP3s. No synthetic DOM events.
      await button("Play answer").click();
    }
    await expect(
      page.locator("p.last").filter({ hasText: "Saved answer" }),
    ).toContainText(text, {
      timeout: 20000,
    });
  }
  await button("Review now").click();
  await expect(page.locator("main h1")).toHaveText("What I heard");
  await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
  expect(await a.get("interviews")).toMatchObject({
    turn_count: 5,
    status: "finished",
    capture_id: null,
  });
  expect((await a.get("me/setup")).voice).toBe(mode === "voice");
  const facts = page.locator('main [id^="fact-"]');
  expect(await facts.count()).toBeGreaterThan(5);
  return {
    prompts,
    review: await facts.allInnerTexts(),
    actions: await page.locator("main button").allInnerTexts(),
  };
}

test("P0-01 typed and naturally ended samples reach identical questions, review and controls", async ({
  browser,
}) => {
  test.setTimeout(90000);
  async function run(mode: "typed" | "voice") {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    try {
      return await complete(page, mode);
    } finally {
      await page.close();
    }
  }
  const typed = await run("typed");
  expect(await run("voice")).toEqual(typed);
});
