import { mkdir, readFile, writeFile } from "node:fs/promises";
import { expect, type Page, type Locator, test } from "@playwright/test";
import type { AskCase, AskStage } from "../ask-journey";
import { runAsk, type AskMetrics } from "../fold/ask";
import { apiFor, reset } from "../helpers";
import { startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(async () => stop(web));

// Compare against the direct experience starting on the same home screen.
// Login, fixture setup and leaving the result aren't part of either count.
// A tap or a full text entry counts once. Disabled or missing controls are
// recorded separately, never counted as a zero-action completed task.
async function directPath(page: Page, stage: AskStage, { id }: AskCase) {
  await page.goto(url + (stage === "visitor" ? "/join" : "/home"));
  const main = page.locator("main");
  await expect(main.locator("h1")).toBeVisible();
  let actions = 0;
  const tap = async (target: Locator) => {
    await target.tap();
    actions++;
  };
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const a = apiFor("A");
  switch (id) {
    case "J01":
      await expect(main).toContainText("Washington, DC · By invitation");
      await expect(button("Start as member A")).toBeVisible();
      break;
    case "J02":
      await expect(main).toContainText("Finish setup");
      await expect(link("Start interview")).toBeVisible();
      break;
    case "J03": {
      const original = await a.get("interviews");
      await tap(link("Resume interview"));
      await expect(main.locator("h1")).toHaveText(original.prompt);
      await expect(page.getByLabel("Your answer")).toBeEditable();
      break;
    }
    case "J04":
      await tap(link("About me"));
      await tap(link("Review my details"));
      await page
        .getByRole("combobox", { name: "All details" })
        .selectOption({ label: "Running · Confirmed" });
      actions++;
      await expect(
        page.getByText("Sharing through Mar 14, 2027", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("Matching through Feb 12, 2027", { exact: true }),
      ).toBeVisible();
      await tap(button("View portrait"));
      await expect(page.getByTestId("portrait-content")).toContainText(
        "I enjoy weekend runs",
      );
      await expect(page.getByTestId("portrait-content")).not.toContainText(
        /ROUTE-X|Saturday/,
      );
      break;
    case "J05":
      await expect(main.locator("h1")).toHaveText("Still looking");
      await expect(
        page.getByRole("region", { name: "Search review" }),
      ).toBeVisible();
      break;
    case "J06":
      if (stage === "closed") {
        await expect(main).toContainText("This introduction has closed.");
        await expect(link("View introduction")).toHaveCount(0);
        return { actions, outcome: "closed" };
      }
      await tap(link("View introduction"));
      await tap(
        page.locator("summary").filter({ hasText: "Why this introduction?" }),
      );
      for (const { detail } of (await a.get("me/introductions")).proposal
        ?.explanation ?? []) {
        await expect(
          page.getByRole("region", {
            name: "Why this introduction",
            exact: true,
          }),
        ).toContainText(detail);
      }
      break;
    case "J07": {
      await tap(link("Open connection"));
      const message = page.getByLabel("Message", { exact: true });
      await expect(message).toHaveValue("");
      // D's private message is still awaiting simulated delivery. The opener
      // must be editable without sending anything or importing that message.
      await tap(button("Use as a draft"));
      await expect(message).toBeEditable();
      await expect(message).not.toHaveValue("");
      await expect(message).not.toHaveValue(/PRIVATE-CHAT-X/);
      await expect(button("Send")).toBeEnabled();
      await expect(page.locator(".thread-log li")).toHaveCount(0);
      const [{ id }] = (await a.get("me/connections")).connections;
      const peer = await apiFor("D").get(`connections/${id}/messages`);
      expect(peer.messages).toHaveLength(1);
      expect(peer.messages[0].pending).toBe(true);
      break;
    }
    case "J08": {
      await tap(link("Open connection"));
      await tap(link("Plan together"));
      await expect(main).toContainText("Your availability is saved.");
      await tap(button("Edit availability"));
      const next = page.getByRole("checkbox", { name: /Thu, Feb 11/ });
      await tap(next);
      await tap(
        page.getByRole("checkbox", { name: "Central DC", exact: true }),
      );
      await expect(next).toBeChecked();
      await expect(button("Save availability")).toBeEnabled();
      break;
    }
    case "J09":
      await tap(link("Open connection"));
      await tap(link("Plan together"));
      await expect(button("Edit availability")).toBeVisible();
      await expect(
        page.getByRole("button", { name: /share.*plan/i }),
      ).toHaveCount(0);
      return { actions, outcome: "unavailable" };
    case "J10":
      await tap(link("Open connection"));
      await tap(link("Private check-in"));
      await expect(main.locator("h1")).toHaveText(
        "Did you get a chance to meet?",
      );
      await expect(button("Confirm venue change")).toHaveCount(0);
      expect((await a.get("me/venue-preference")).quiet).toBeNull();
      return { actions, outcome: "no prior preference" };
    case "J11":
      await expect(main).toContainText("An open chat stays available.");
      await expect(button("Pause search")).toBeEnabled();
      break;
    case "J12":
      await tap(link("About me"));
      await tap(link("Communities"));
      await expect(main).toContainText("Optional community");
      await expect(
        page.getByRole("button", { name: /invite.*friend/i }),
      ).toHaveCount(0);
      return { actions, outcome: "unavailable" };
    case "J13":
      if (stage !== "closed") await tap(link("Help"));
      await tap(link("Safety Center"));
      await expect(link("Report a concern")).toBeVisible();
      await expect(link("Block a member")).toBeVisible();
      await expect(button("Report")).toBeVisible();
      break;
    case "J14": {
      await tap(link("About me"));
      await tap(button("Privacy controls"));
      await tap(button("Disclosure history"));
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("Review team");
      await expect(dialog).toContainText("One member · Introduction");
      await expect(dialog).toContainText(
        "A permission alone doesn’t count as delivery.",
      );
      break;
    }
    case "J15":
      await expect(
        page.getByRole("button", { name: /pay|purchase|subscribe/i }),
      ).toHaveCount(0);
      return { actions, outcome: "billing disabled" };
  }
  return { actions, outcome: "available" };
}

test("EXT-18 · all 15 journey examples, private voice, closure and direct controls", async ({
  page,
  browserName,
}) => {
  test.setTimeout(150_000);
  const dir = `.local/inspection/ask-${browserName}`;
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const assisted: AskMetrics[] = [];
  const comparisons = [];
  const captures: { shot: string; width: number; height: number }[] = [];
  const compared = new Map<string, Awaited<ReturnType<typeof directPath>>>();
  let sawVoice = false;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/me/requests/resolve")
    ) {
      if (request.postDataJSON()?.input_mode === "voice") sawVoice = true;
    }
  });
  const checks = await runAsk(
    page,
    {
      touch: (target) => target.tap(),
      async capture(p, shot) {
        const { width, height } = await p.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
        }));
        captures.push({ shot, width, height });
        await p.screenshot({ path: `${dir}/${shot}.png` });
      },
    },
    assisted,
    async (stage, cases) => {
      for (const item of cases) {
        const result = await test.step(`${item.shot} direct`, () =>
          directPath(page, stage, item));
        compared.set(item.shot, result);
      }
      await page.goto("about:blank");
    },
  );
  expect(sawVoice).toBe(true);
  expect(checks).toHaveLength(18);
  expect(assisted).toHaveLength(18);
  expect(compared.size).toBe(18);
  for (const metrics of assisted) {
    const direct = compared.get(metrics.shot);
    expect(direct).toBeDefined();
    comparisons.push({ ...metrics, direct });
  }
  const receipt = {
    build: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
    synthetic: true,
    browserName,
    finished: new Date().toISOString(),
    scope:
      "Mobile browser emulation. One input counts as one action. Includes open and submit, excludes exit and fixture login. Disabled or closed paths test the gate only.",
    comparisons,
    captures,
  };
  await writeFile(`${dir}/run.json`, `${JSON.stringify(receipt, null, 2)}\n`);
});
