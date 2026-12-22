import { test, expect, type Page } from "@playwright/test";
import { reset, member } from "../helpers";
import axe from "axe-core";
import { connect, offered } from "../connect";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";
let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
const panel = (page: Page) =>
  page.getByRole("dialog", { name: "Ask Shero", exact: true });
const launch = (page: Page) =>
  page.getByRole("button", { name: "Ask Shero", exact: true });
const question = "What would someone see about my running?";
const quote = "I enjoy weekend runs";
async function send(page: Page, text = question) {
  const dialog = panel(page);
  await dialog
    .getByRole("textbox", { name: "Ask Shero", exact: true })
    .fill(text);
  await dialog.getByRole("button", { name: "Ask", exact: true }).click();
}
async function start(page: Page) {
  await reset();
  const { a } = await finishReport([
    "I run on Saturdays. ROUTE-X",
    "I can travel 30 minutes.",
  ]);
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  await launch(page).click({ timeout: 3000 });
  return a;
}
test("J04 · user gets current private state from Home in one request without disclosing the source", async ({
  page,
}) => {
  const a = await start(page);
  const before = await a.get("me/profile");
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") requests.push(new URL(r.url()).pathname);
  });
  await send(page);
  const dialog = panel(page);
  await expect(
    dialog.getByRole("heading", { name: "My sharing" }),
  ).toBeVisible();
  await expect(dialog).toContainText("Nothing about running is shared");
  await expect(dialog).toContainText("Matching is off.");
  await expect(dialog).not.toContainText(/ROUTE-X|Saturday/);
  expect(requests).toEqual(["/api/v1/me/requests/resolve"]);
  expect(await a.get("me/profile")).toEqual(before);
  await page.keyboard.press("Escape");
  await expect(launch(page)).toBeFocused();
});

const action = (p: Page, name: string) =>
  panel(p).getByRole("button", { name, exact: true });
const capture = async (p: Page, name: string) => {
  if (p.context().browser()?.browserType().name() !== "chromium") return;
  await p.screenshot({ path: `.local/ask-inspection/${name}.png` });
};
test("J04 · no general yes, edit the exact line, approve only the displayed words and withdraw", async ({
  page,
}) => {
  const a = await start(page);
  await send(page);
  await action(page, "Preview exact wording").click();
  await expect(action(page, "Share this wording")).toBeVisible();
  await capture(page, "exact");
  await send(page, "yes");
  await expect(panel(page).locator("[data-ask-journey]")).toBeVisible();
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
  await send(page, "Share my running");
  await action(page, "Add a final period").click();
  await expect(action(page, "Remove final period")).toBeVisible();
  await expect(panel(page).locator("blockquote")).toContainText(`${quote}.`);
  await action(page, "Share this wording").click();
  await expect(panel(page)).toContainText(
    "Wording approved. Matching is still off.",
  );
  expect((await a.get("me/profile/portrait")).wording).toEqual([`${quote}.`]);
  await capture(page, "approved");
  await action(page, "Review withdrawal").click();
  await action(page, "Stop sharing").click();
  await expect(panel(page)).toContainText("Sharing stopped.");
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("J04 · a lost response reconciles once and leaves matching alone", async ({
  page,
}) => {
  const a = await start(page);
  const lookups: boolean[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/me/requests/resolve"))
      lookups.push(r.postDataJSON().refresh === true);
  });
  let writes = 0;
  await page.route("**/me/profile/confirm", async (route) => {
    writes++;
    await route.fetch();
    await route.abort("failed");
  });
  await send(page, "Share my running");
  await action(page, "Share this wording").click();
  await expect(panel(page)).toContainText("I checked what’s current");
  await expect(panel(page).locator("blockquote")).toContainText(quote);
  expect(writes).toBe(1);
  expect(lookups).toEqual([false, true]);
  const state = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "running_day",
  );
  expect(state).toMatchObject({
    use_for_matching: false,
    share_allowed: true,
    approved_wording: quote,
  });
});
test("J04 · ambiguous target, correction, cancellation and private travel", async ({
  page,
}) => {
  const a = await start(page);
  await send(page, "Change that");
  await expect(panel(page)).toContainText("Which detail");
  await capture(page, "clarify");
  await action(page, "Running").click();
  await expect(panel(page)).toContainText("Nothing about running");
  await send(page, "Make my travel limit 20 minutes.");
  await expect(panel(page)).toContainText("30 minutes to 20 minutes");
  await action(page, "Cancel").click();
  await expect(
    panel(page).getByRole("textbox", { name: "Ask Shero" }),
  ).toBeFocused();
  const current = async () =>
    (await a.get("me/profile")).review.facts.find(
      (f) => f.field === "travel_limit",
    );
  expect((await current())?.value).toBe("30 minutes");
  await send(page, "Make my travel limit 20 minutes.");
  await expect(panel(page)).toContainText("Matching will stay off");
  await expect(panel(page)).not.toContainText(/withdraw matching/i);
  await captureAfter(page, "Save travel limit", "travel");
  await action(page, "Save travel limit").click();
  await expect(panel(page)).toContainText("Travel updated.");
  expect(await current()).toMatchObject({
    value: "20 minutes",
    use_for_matching: false,
    share_allowed: false,
  });
});
test("J04 · changing a travel limit currently used for matching explains withdrawal", async ({
  page,
}) => {
  const a = await start(page);
  const profile = await a.get("me/profile");
  const travel = profile.review.facts.find((f) => f.field === "travel_limit");
  if (!travel) throw Error("missing travel limit");
  await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: travel.fact_id,
        strength: travel.strength,
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  await send(page, "Make my travel limit 20 minutes.");
  await expect(panel(page)).toContainText("Saving will withdraw matching");
  await expect(panel(page)).not.toContainText("Matching is off.");
  await captureAfter(page, "Save travel limit", "travel-active");
  await action(page, "Save travel limit").click();
  await expect(panel(page)).toContainText("Travel updated.");
  expect(
    (await a.get("me/profile")).review.facts.find(
      (f) => f.field === "travel_limit",
    ),
  ).toMatchObject({
    value: "20 minutes",
    use_for_matching: false,
    share_allowed: false,
  });
});
async function captureAfter(p: Page, button: string, name: string) {
  await expect(action(p, button)).toBeVisible();
  await capture(p, name);
}
test("J04 · changing tasks in flight and canceling never resurrect a delayed proposal", async ({
  page,
}) => {
  const a = await start(page);
  let release!: () => void;
  const hold = new Promise<void>((done) => {
    release = done;
  });
  let ready!: () => void;
  const pending = new Promise<void>((done) => {
    ready = done;
  });
  await page.route("**/me/requests/resolve", async (r) => {
    if (r.request().postDataJSON().text !== "Share my running")
      return r.continue();
    const response = await r.fetch();
    ready();
    await hold;
    await r.fulfill({ response }).catch(() => {});
  });
  await send(page, "Share my running");
  await pending;
  await send(page, "Will this cost me anything?");
  await expect(panel(page)).toContainText("pilot is free");
  release();
  await expect(panel(page)).not.toContainText(quote);
  await action(page, "Cancel").click();
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});
test("J04 · stale choice is denied and offline clears the previous result", async ({
  page,
}) => {
  const a = await start(page);
  await send(page, "Share my running");
  await expect(action(page, "Share this wording")).toBeVisible();
  const profile = await a.get("me/profile");
  const fact = profile.review.facts.find((f) => f.field === "running_day");
  if (!fact) throw Error("missing fact");
  await a.post("me/profile/confirm", {
    expected_profile_revision: profile.profile_revision,
    facts: [
      {
        fact_id: fact.fact_id,
        strength: fact.strength,
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  await action(page, "Share this wording").click();
  await expect(panel(page)).toContainText("I checked what’s current");
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
  await page.context().setOffline(true);
  await expect(panel(page)).toContainText("I can’t check");
  await expect(panel(page)).not.toContainText(quote);
  await capture(page, "unknown");
  await page.context().setOffline(false);
  await action(page, "Check again").click();
  await expect(panel(page)).toContainText("Nothing about running is shared");
});
test("J03 · denied voice, keyboard, interrupted question and assistant off", async ({
  page,
}) => {
  await reset();
  await member("A", false);
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  await page.getByRole("button", { name: "Start typing", exact: true }).click();
  const draft = page.getByLabel("Your answer");
  await draft.fill("My unfinished PRIVATE-DRAFT.");
  await launch(page).press("Enter");
  await action(page, "Start voice").click();
  await expect(panel(page)).toContainText("Voice is unavailable");
  await action(page, "Type instead").click();
  await send(page, "Where did I stop?");
  await expect(panel(page)).toContainText("My interview");
  await expect(panel(page)).not.toContainText("PRIVATE-DRAFT");
  await capture(page, "interrupted");
  await page.keyboard.press("Escape");
  await expect(launch(page)).toBeFocused();
  await expect(draft).toHaveValue("My unfinished PRIVATE-DRAFT.");
  await page.getByRole("button", { name: "Member A" }).click();
  await page.getByRole("button", { name: "Turn off Ask Shero" }).click();
  await page.keyboard.press("Escape");
  await expect(launch(page)).toHaveCount(0);
  await expect(draft).toHaveValue("My unfinished PRIVATE-DRAFT.");
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Help" }),
  ).toBeVisible();
});

test("J04 · browser Back is an exit, and rapid switching between tabs hides an outdated approval", async ({
  page,
}) => {
  const a = await start(page);
  await send(page, "Share my running");
  await expect(action(page, "Share this wording")).toBeVisible();
  const channel = await page.context().newPage();
  await channel.goto(`${url}/review`);
  await channel
    .getByRole("button", { name: "Preview exact wording", exact: true })
    .first()
    .click();
  await channel
    .getByRole("button", { name: "Allow this wording", exact: true })
    .click();
  await expect(channel.getByText(/Wording approved/).first()).toBeVisible();
  await page.bringToFront();
  await expect(action(page, "Share this wording")).toHaveCount(0);
  expect((await a.get("me/profile/portrait")).wording).toEqual([quote]);
  await channel.close();
  await page.goBack();
  await expect(panel(page)).not.toBeVisible();
  expect((await a.get("me/profile/portrait")).wording).toEqual([quote]);
});
test("J07 · a private opener never overwrites a chat draft or sends anything", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  await login(page.request, "A");
  await page.goto(`${url}/connection`);
  const chat = page.getByLabel("Message", { exact: true });
  await chat.fill("PRIVATE-UNSENT");
  await launch(page).click();
  await send(page, "Help me start a conversation.");
  await expect(panel(page)).not.toContainText("PRIVATE-UNSENT");
  await action(page, "Use as a draft").click();
  await expect(panel(page)).toContainText("kept your existing chat draft");
  await action(page, "Close").click();
  await expect(chat).toHaveValue("PRIVATE-UNSENT");
  await chat.fill("");
  await launch(page).click();
  await send(page, "Help me start a conversation.");
  await panel(page).getByLabel("Private draft").fill("How was your weekend?");
  await action(page, "Use as a draft").click();
  await expect(chat).toHaveValue("How was your weekend?");
  expect((await a.get(`connections/${id}/messages`)).messages).toHaveLength(0);
});
test("J08 · choosing a DC window and area keeps a private draft", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  const route = `connections/${id}/plans` as const;
  const before = await a.get(route);
  await launch(page).click();
  await send(page, "Could we do Thursday after six?");
  const dialog = panel(page);
  await dialog.getByLabel("When in DC?").selectOption({ index: 1 });
  await dialog.getByLabel("Where?").selectOption({ index: 1 });
  await expect(dialog).toContainText("6–8 pm DC");
  await capture(page, "plan");
  await action(page, "Cancel").click();
  expect(await a.get(route)).toEqual(before);
});

test("EXT-18e · keyboard, assistive names and 200% reflow keep decisions reachable", async ({
  page,
}) => {
  const a = await start(page);
  await page.addScriptTag({ content: axe.source });
  await send(page, "Share my running");
  const button = action(page, "Share this wording");
  await expect(button).toBeVisible();
  const violations = await page.evaluate(async () =>
    (
      await (window as unknown as { axe: typeof axe }).axe.run(document)
    ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  );
  expect(violations).toEqual([]);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [749, 750],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "225%";
    });
    await panel(page).evaluate((el) => {
      el.scrollTop = 0;
      const body = el.querySelector(".ask-page");
      if (body) body.scrollTop = 0;
    });
    await expect
      .poll(() =>
        panel(page).evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      )
      .toBe(true);
    await capture(page, `large-${width}-opening`);
    for (const target of [
      panel(page).locator("blockquote"),
      action(page, "Cancel"),
      button,
    ]) {
      await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await expect(target).toBeInViewport({ ratio: 0.98 });
      await expect
        .poll(() =>
          target.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            );
          }),
        )
        .toBe(true);
    }
    const group = panel(page).getByRole("group", { name: "Sharing decision" });
    await group.evaluate((el) => el.scrollIntoView({ block: "center" }));
    for (const control of [action(page, "Cancel"), button]) {
      const r = await control.boundingBox();
      expect(r?.height).toBeGreaterThanOrEqual(52);
      expect(r?.height).toBeLessThan(165);
      await expect(control).toBeInViewport({ ratio: 0.99 });
    }
    const status = group.getByText("Matching is off.", { exact: true });
    await expect(status).toHaveText("Matching is off.");
    const header = await panel(page).locator(".ask-top").boundingBox();
    if (!header) throw Error("Missing header");
    for (const target of [status, action(page, "Cancel"), button]) {
      await expect(target).toBeInViewport({ ratio: 1 });
      const rect = await target.boundingBox();
      if (!rect) throw Error("Missing decision");
      expect(rect.y).toBeGreaterThanOrEqual(header.y + header.height);
      expect(rect.y + rect.height).toBeLessThanOrEqual(height);
      expect(
        await target.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return el.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          );
        }),
      ).toBe(true);
    }
    await capture(page, `large-${width}-decision`);
    const review = panel(page).getByRole("link", { name: "Review my choices" });
    await review.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(review).toBeInViewport({ ratio: 1 });
    await review.click({ trial: true });
    await capture(page, `large-${width}-review`);
  }
  await page.keyboard.press("Escape");
  await expect(launch(page)).toBeFocused();
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("EXT-18d · a preview that expires in transit is never displayed", async ({
  page,
}) => {
  await start(page);
  await page.route("**/me/requests/resolve", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.expires_at = new Date(
      Date.parse(json.server_time) + 100,
    ).toISOString();
    await new Promise((resolve) => setTimeout(resolve, 180));
    await route.fulfill({ response, json });
  });
  await send(page, "Share my running");
  await expect(panel(page)).toContainText("I can’t check that right now", {
    timeout: 1500,
  });
  await expect(action(page, "Share this wording")).toHaveCount(0);
  await expect(panel(page)).not.toContainText(quote);
});

test("J04 · both decisions clear the composer at opening, with matching and the source cutoff explained", async ({
  page,
}) => {
  const a = await start(page);
  await send(page, "Share my running");
  const decision = action(page, "Share this wording");
  await expect(decision).toBeVisible();
  for (const [width, height] of [
    [384, 748], // Galaxy S22 Ultra
    [390, 844],
    [402, 702], // Safari after its top and bottom controls
    [412, 839],
    [411, 869],
    [749, 750],
  ]) {
    await page.setViewportSize({ width, height });
    const review = panel(page).getByRole("link", { name: "Review my choices" });
    await expect
      .poll(() => panel(page).evaluate((el) => el.clientHeight))
      .toBe(Math.min(height, 840));
    await expect(review).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        review.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const top = el
            .closest("dialog")
            ?.querySelector(".ask-bottom")
            ?.getBoundingClientRect().top;
          const hit = [rect.top + 1, rect.bottom - 1].every((y) =>
            el.contains(
              document.elementFromPoint(rect.left + rect.width / 2, y),
            ),
          );
          return top !== undefined && hit && rect.height >= 44
            ? top - rect.bottom
            : -1;
        }),
      )
      .toBeGreaterThanOrEqual(8);
    await capture(page, `preview-${width}`);
    for (const item of [action(page, "Cancel"), decision]) {
      await expect(item).toBeInViewport({ ratio: 1 });
      await expect
        .poll(() =>
          item.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const composer = el.closest("dialog")?.querySelector(".ask-bottom");
            return (
              composer && r.bottom + 8 <= composer.getBoundingClientRect().top
            );
          }),
        )
        .toBe(true);
    }
  }
  await expect(panel(page)).toContainText("Matching is off.");
  await expect(panel(page)).toContainText("this detail expires");
  await expect(panel(page)).not.toContainText("No separate end date");
  await expect(action(page, "Add a final period")).toBeVisible();
  await action(page, "Cancel").click();
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("J06, J07, J08 · closed paths never offer a card, conversation or plan", async ({
  page,
}) => {
  await reset();
  const { a, id } = await connect();
  await a.post(`connections/${id}/close`, {});
  await login(page.request, "A");
  await page.goto(`${url}/home`);
  await launch(page).click();
  for (const [request, journey] of [
    ["Why this introduction?", "J06"],
    ["Help me start a conversation.", "J07"],
    ["Could we do Thursday after six?", "J08"],
  ]) {
    await send(page, request);
    const reply = panel(page).locator(`[data-ask-journey="${journey}"]`);
    await expect(reply).toContainText(/can’t check|can’t confirm/);
    await expect(
      reply.getByRole("link", {
        name: /View introduction|Open conversation|Plan together/,
      }),
    ).toHaveCount(0, { timeout: 1000 });
    await expect(
      reply.getByRole("link", { name: "Back to Home" }),
    ).toHaveAttribute("href", "/home");
  }
});

test("J04 · focused composer survives a shorter visual viewport and dismissing the keyboard", async ({
  page,
}) => {
  const a = await start(page);
  const field = panel(page).getByRole("textbox", {
    name: "Ask Shero",
    exact: true,
  });
  await field.fill(question);
  for (const [width, height] of [
    [390, 362],
    [412, 401],
    [411, 395],
    [749, 356],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(field).toBeFocused();
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(action(page, "Ask")).toBeInViewport({ ratio: 1 });
    await expect(field).toHaveValue(question);
  }
  await action(page, "Ask").click();
  await expect(panel(page)).toContainText("Matching is off.");
  await page.setViewportSize({ width: 402, height: 657 });
  await expect(action(page, "Preview exact wording")).toBeInViewport({
    ratio: 1,
  });
  expect((await a.get("me/profile/portrait")).wording).toEqual([]);
});

test("J08 and J14 · plan controls and disclosure links clear the composer", async ({
  page,
}) => {
  await reset();
  const { a, d, proposal } = await offered();
  await d.get("me/introductions");
  await login(page.request, "A");
  await page.setViewportSize({ width: 749, height: 750 });
  await page.goto(`${url}/home`);
  await launch(page).click();
  await send(page, "What have I already shared?");
  const dialog = panel(page);
  await expect(dialog).toContainText("Member introduction");
  await expect(
    dialog.getByRole("link", { name: "Review or withdraw access" }),
  ).toBeInViewport({ ratio: 1 });
  for (const link of await dialog.locator(".ask-direct a").all())
    await expect(link).toBeInViewport({ ratio: 1 });
  await action(page, "Close").click();
  const decide = `proposals/${proposal.id}/decisions` as const;
  await a.post(decide, { decision: "accept" });
  const { connection_id } = await d.post(decide, { decision: "accept" });
  if (!connection_id) throw Error("Missing connection");
  const plans = `connections/${connection_id}/plans` as const;
  const { revision, windows } = await a.get(plans);
  await a.post(plans, {
    action: "offer",
    expected_revision: revision,
    zones: ["central"],
    windows: [windows[0].id],
  });
  await page.goto(`${url}/home`);
  await launch(page).click();
  await send(page, "Could we do Thursday after six?");
  await expect(dialog).toContainText("Thursday");
  for (const [width, height] of [
    [749, 750],
    [402, 657],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(dialog.getByLabel("Where?")).toBeInViewport({ ratio: 1 });
    await expect(action(page, "Cancel")).toBeInViewport({ ratio: 1 });
  }
});
