import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

const cases = [
  [
    "D02",
    "Travel",
    "Good folks tell how far I travel.",
    "Could folks tell how far I travel?",
  ],
  ["G3-09", "Visibility", "Is my jog invisible?", "Is my jogging visible?"],
  ...["R01", "R07", "R08", "R09"].map((id) => [
    id,
    "Jogging",
    "Good folks tell that I jog.",
    "Could folks tell that I jog?",
  ]),
];
const wording = "I enjoy weekend runs";
const prompt = (page: Page) => page.getByRole("dialog", { name: "Ask Shero" });
async function open(page: Page) {
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
  const panel = prompt(page);
  const button = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  await button("Start voice").click();
  return {
    panel,
    button,
    select: panel.getByLabel("Simulated question"),
    field: panel.getByLabel("What I heard"),
  };
}
async function setup() {
  await reset();
  const { a, review } = await finishReport(
    [
      "I run on Saturdays. My route is ROUTE-X.",
      "My commute is 45 minutes. I can travel 30 minutes.",
    ],
    false,
  );
  const running = review.review.facts.find((f) => f.field === "running_day");
  const date = review.review.facts.find((f) => f.field === "travel_limit");
  if (!running || !date) throw Error("Missing review");
  const before = await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: running.fact_id,
        strength: "preference",
        use_for_matching: true,
        share_allowed: true,
        approved_wording: wording,
      },
      {
        fact_id: date.fact_id,
        strength: "preference",
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  await a.post("me/consents", { voice: true });
  return { a, running, before };
}
async function start(port: number) {
  const previous = process.env;
  try {
    process.env = {
      ...previous,
      SHERO_ASK_ENGINE: "1",
      LLM_PROVIDER_BASE_URL: `http://127.0.0.1:${port}/v1`,
      LLM_PROVIDER_API_KEY: "fictional-test-key",
      LLM_PROVIDER_MODEL: "test-engine",
    };
    return await startWeb();
  } finally {
    process.env = previous;
  }
}

for (const [id, sample, heard, corrected] of cases) {
  test(`${id} uncertain speech stays on this phone until an explicit correction`, async ({
    page,
    browserName,
  }) => {
    const { a, running, before } = await setup();
    const requests: string[] = [];
    const model: string[] = [];
    let withdrawn = false;
    let expected = before;
    const server = createServer(async (req, res) => {
      try {
        let data = "";
        for await (const chunk of req) data += chunk;
        model.push(JSON.parse(data).messages[1].content);
        // Simulate withdrawal by the account owner while classification is in flight.
        if (id === "R09") {
          expected = await a.post("me/permissions/revoke", {
            fact_id: running.fact_id,
            expected_profile_revision: before.profile_revision,
            expected_uses: { matching: true, sharing: true },
            purpose: "sharing",
          });
          withdrawn = true;
        }
        if (id === "R07") {
          res.writeHead(503).end();
          return;
        }
        const intent =
          id === "D02" || id === "R08"
            ? "travel_visibility"
            : "running_visibility";
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            choices: [
              {
                finish_reason: "stop",
                message: { content: JSON.stringify({ intent }) },
              },
            ],
          }),
        );
      } catch {
        res.writeHead(500).end();
      }
    });
    let web: Awaited<ReturnType<typeof startWeb>> | undefined;
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const bound = server.address();
      if (!bound || typeof bound === "string")
        throw Error("Missing loopback fixture");
      web = await start(bound.port);
      const { panel, button, select, field } = await open(page);
      page.on("request", (request) => {
        if (request.method() === "POST")
          requests.push(request.postData() ?? "");
      });
      await select.selectOption({ label: `${sample} · unclear speech` });
      await button("Show transcript").click();
      await expect(field).toHaveValue(heard);
      await expect(button("Ask")).toBeDisabled();
      await expect(panel).not.toContainText(
        /I enjoy weekend runs|30 minutes|45 minutes|Save travel limit|Matching ends/,
      );
      await field.fill(`${heard.toUpperCase()} !`);
      await expect(button("Ask")).toBeDisabled();
      await field.fill(corrected);
      expect(requests).toEqual([]);
      expect(model).toEqual([]);
      expect(await a.get("me/profile")).toEqual(before);
      await button("Ask").press("Enter");
      await expect(panel).toContainText(
        ["R07", "R08"].includes(id) ? "Local rules" : "Local LLM",
      );
      expect(model).toEqual([corrected.toLowerCase()]);
      expect(requests.filter((r) => !JSON.parse(r).refresh)).toHaveLength(1);
      expect(JSON.parse(requests[0])).toMatchObject({
        text: corrected,
        input_mode: "voice",
      });
      if (id === "D02") {
        const input = panel.getByRole("textbox", { name: "Ask Shero" });
        await input.fill("Make that 20 minutes.");
        await button("Ask").click();
        await expect(panel).toContainText("30 minutes to 20 minutes");
        await expect(button("Save travel limit")).toBeVisible();
      } else if (id === "R07" || id === "R08") {
        await expect(button("Show examples")).toBeVisible();
        await expect(panel).not.toContainText(wording);
      } else if (id === "R09") {
        expect(withdrawn).toBe(true);
        await expect(panel).not.toContainText(wording);
        expect(expected.profile_revision).toBe(before.profile_revision + 1);
        expect(
          expected.review.facts.find((f) => f.fact_id === running.fact_id),
        ).toMatchObject({ use_for_matching: true, share_allowed: false });
      } else {
        await expect(panel).toContainText(wording);
        await button("Review my uses").click();
        await expect(panel).toContainText(
          "Do you want to change sharing or matching?",
        );
        await button(id === "R01" ? "Matching" : "Sharing").click();
        await expect(panel).toContainText(
          id === "R01" ? "approved line stays" : "Matching stays on",
        );
      }
      await expect(panel).not.toContainText(/ROUTE-X|Saturday|45 minutes/);
      expect(model).toHaveLength(1);
      expect(requests.some((data) => data.includes(heard))).toBe(false);
      expect(await a.get("me/profile")).toEqual(expected);
      await page.screenshot({
        path: `.local/trip-tests/${browserName}/${id}.png`,
      });
    } finally {
      if (web) await stop(web);
      server.closeAllConnections();
      server.close();
    }
  });
}

test("Short screens, permission changes and late playback cannot submit an uncertain draft", async ({
  page,
  browserName,
}) => {
  const { a, before } = await setup();
  const web = await startWeb();
  try {
    await page.setViewportSize({ width: 320, height: 568 });
    const { panel, button, select, field } = await open(page);
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST") writes.push(new URL(r.url()).pathname);
    });
    await expect(select).toBeFocused({ timeout: 1800 });
    await select.selectOption({ label: "Visibility · unclear speech" });
    await button("Show transcript").press("Enter");
    await button("Stop").press("Enter");
    await page.waitForTimeout(720);
    await expect(field).toHaveCount(0);
    const input = panel.getByRole("textbox", { name: "Ask Shero" });
    await expect(input).toBeFocused();
    await button("Start voice").click();
    await select.selectOption({ label: "Visibility · unclear speech" });
    await button("Show transcript").press("Enter");
    await expect(
      panel.getByRole("heading", { name: "Did I hear you right?" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Is my jog invisible?");
    await button("Retry").press("Enter");
    await expect(select).toBeFocused();
    await expect(select).toHaveValue("Visibility · unclear speech");
    await page.keyboard.press("Tab");
    await expect(button("Show transcript")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("Is my jog invisible?");
    await page.screenshot({
      path: `.local/trip-tests/${browserName}/negative-320.png`,
    });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await field.fill("Is my jogging visible?");
    for (const name of ["Retry", "Type instead", "Cancel", "Ask"]) {
      await page.keyboard.press("Tab");
      await expect(button(name)).toBeFocused();
      await button(name).scrollIntoViewIfNeeded();
      await expect(button(name)).toBeInViewport();
    }
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: `.local/trip-tests/${browserName}/edited-large.png`,
    });
    await page.evaluate(() =>
      window.dispatchEvent(new Event("shero-voice-withdrawn")),
    );
    await expect(field).toHaveCount(0);
    await expect(input).toHaveValue("");
    await expect(panel).toContainText("Voice is unavailable");
    await button("Type instead").click();
    await expect(input).toBeFocused();
    expect(writes).toEqual([]);
    expect(await a.get("me/profile")).toEqual(before);
  } finally {
    await stop(web);
  }
});

test("A delayed voice permission response respects a member who moved to typing", async ({
  page,
}) => {
  await setup();
  const web = await startWeb();
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await login(page.request, "A");
    await page.goto(`${url}/home`);
    await page.getByRole("button", { name: "Ask Shero", exact: true }).click();
    const panel = prompt(page);
    const input = panel.getByRole("textbox", { name: "Ask Shero" });
    await page.route("**/api/v1/me/setup", async (route) => {
      await gate;
      await route.continue();
    });
    await panel.getByRole("button", { name: "Start voice" }).press("Enter");
    await expect(panel).toContainText("Checking permission");
    await input.focus();
    release();
    await expect(panel.getByLabel("Simulated question")).toBeVisible();
    await expect(input).toBeFocused();
    await input.fill("My own question");
    await expect(panel.getByLabel("Simulated question")).toHaveCount(0);
    await expect(input).toHaveValue("My own question");
  } finally {
    release();
    await stop(web);
  }
});

test("The compact transcript keeps the focus ring and both rows above an opening keyboard", async ({
  page,
}) => {
  await setup();
  const web = await startWeb();
  try {
    await page.setViewportSize({ width: 749, height: 750 });
    const { button, select, field } = await open(page);
    await select.selectOption({ label: "Travel · unclear speech" });
    await button("Show transcript").click();
    await expect(field).toHaveValue("Good folks tell how far I travel.");
    await field.click();
    await page.setViewportSize({ width: 749, height: 428 });
    await field.fill("Is my travel limit visible?");
    await expect(field).toBeFocused();
    await page.waitForTimeout(550);
    const { editingBounds } = await import("../fold/trips");
    await editingBounds(page, "19-edited");
  } finally {
    await stop(web);
  }
});
