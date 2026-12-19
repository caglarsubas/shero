import { mkdir } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";
import { pool } from "../../packages/db/core";
import { advance, apiFor, member, reset } from "../helpers";
import { login, startWeb, startWorker, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(async () => {
  await stop(web);
});
test.beforeEach(async ({ page }) => {
  await reset();
  await page.addInitScript(() => {
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = () => {
        localStorage.setItem("mic-requested", "true");
        throw new Error("denied");
      };
  });
});
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function begin(page: Page) {
  const api = await member("A", false);
  const interview = await api.post("interviews", {});
  await login(page.request, "A");
  await page.goto(`${url}/interview`);
  await button(page, "Talk").click();
  await expect(page.getByRole("dialog")).toContainText(/no microphone/i);
  await button(page, "Allow simulated voice").click();
  await expect(page.getByLabel("Voice sample")).toBeVisible();
  return { api, interview };
}
async function play(page: Page, sample: string) {
  await page.getByLabel("Voice sample").selectOption(sample);
  await button(page, "Play answer").click();
}
async function countTurns(owner: string) {
  return (
    await pool.query(
      "SELECT 1 FROM turns WHERE member_id=$1 AND origin='answer'",
      [owner],
    )
  ).rowCount;
}

test("M2-01 talk at setup asks first, and deferring starts no interview", async ({
  page,
}) => {
  for (const actor of ["A", "B"]) {
    const api = apiFor(actor);
    await api.post("invitations/redeem", { code: "DC-LOCAL" });
    await login(page.request, actor);
    await page.goto(`${url}/setup`);
    for (const label of [
      "I control this local account",
      "Washington, DC",
      "18 or older",
      "I agree to service processing",
    ])
      await page.getByLabel(label).check();
    if (actor === "B") {
      await button(page, "Come back later").click();
      const start = page.getByRole("link", { name: "Start interview" });
      await expect(start).toBeVisible();
      expect(await api.get("interviews")).toBeNull();
      await start.click();
      await expect(button(page, "Start typing")).toBeVisible();
    }
    await button(page, "Talk").click();
    await expect(page.getByRole("dialog")).toContainText(/no microphone/i);
    expect((await api.get("me/setup")).voice).toBe(false);
    expect((await api.get("interviews")).capture_id).toBeNull();
    if (actor === "A") {
      await button(page, "Keep typing").click();
      await expect(page.getByLabel("Your answer")).toBeVisible();
      await button(page, "Pause").click();
      await expect(button(page, "Resume")).toBeVisible();
      await page.reload();
      await button(page, "Resume").click();
      await expect(page.getByLabel("Your answer")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } else {
      await button(page, "Allow simulated voice").click();
      await expect(page.getByLabel("Voice sample")).toBeVisible();
      expect((await api.get("interviews")).capture_id).toBeTruthy();
    }
  }
});

test("M2-01 CR-03 short no, noisy misses and denied capture return to the keyboard", async ({
  page,
}) => {
  const { api } = await begin(page);
  await play(page, "no");
  await expect(
    page.locator("p.last").filter({ hasText: /Saved answer/ }),
  ).toHaveText(/Saved answer.*no/i);
  await button(page, "Start listening").click();
  const heading = await page.locator("main h1").innerText();
  await play(page, "noise");
  await expect(button(page, "Type instead")).toBeVisible();
  await button(page, "Try again").click();
  await play(page, "noise");
  await expect(page.getByLabel("Your answer")).toBeFocused();
  await expect(page.locator("main h1")).toHaveText(heading);
  expect(await countTurns(api.owner)).toBe(1);
  for (const sample of ["denied", "disconnect", "failure"]) {
    await button(page, "Talk").click();
    await play(page, sample);
    await expect(page.getByLabel("Your answer")).toBeFocused();
    await expect(page.locator("main h1")).toHaveText(heading);
  }
  await page.getByLabel("Your answer").fill("I run on Saturdays.");
  await button(page, "Send answer").click();
  await expect(
    page.locator("p.last").filter({ hasText: /Saved answer/ }),
  ).toHaveText(/Saved answer.*Saturdays/);
  expect(await countTurns(api.owner)).toBe(2);
  expect(
    await page.evaluate(() => localStorage.getItem("mic-requested")),
  ).toBeNull();
});

test("M2-01 CR-04 MK-05 interruption, missed turn and late callbacks preserve one editable answer", async ({
  page,
}) => {
  const { api, interview } = await begin(page);
  await mkdir(".local/inspection", { recursive: true });
  await page.screenshot({
    path: ".local/inspection/voice.png",
    fullPage: true,
  });
  await button(page, "Play question").click();
  await button(page, "Interrupt").click();
  await expect(page.locator("main h1")).toHaveText(interview.prompt);
  await button(page, "Start listening").click();
  await play(page, "silence");
  await button(page, "Try again").click();
  await page.getByLabel("Voice sample").selectOption("weekend");
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toBeVisible();
  const capture = (await api.get("interviews")).capture_id;
  expect(capture).toBeTruthy();
  await button(page, "Type instead").click();
  const draft = page.getByLabel("Your answer");
  await expect(draft).toBeFocused();
  await expect(draft).not.toHaveValue("");
  await draft.fill("I run on Saturdays.");
  for (const action of ["partial", "final"]) {
    await expect(
      api.post(`interviews/${interview.id}/voice`, {
        action,
        capture_id: capture,
        sample: "weekend",
      }),
    ).rejects.toMatchObject({ status: 409, code: "STALE_CAPTURE" });
  }
  await expect(draft).toHaveValue("I run on Saturdays.");
  await button(page, "Send answer").click();
  await expect(
    page.locator("p.last").filter({ hasText: /Saved answer/ }),
  ).toHaveText(/Saved answer.*Saturdays/);
  expect(await countTurns(api.owner)).toBe(1);
  await button(page, "Talk").click();
  await page.getByLabel("Voice sample").selectOption("travel");
  await button(page, "Show partial").click();
  await button(page, "I’m done").click();
  await expect(
    page.locator("p.last").filter({ hasText: /Saved answer/ }),
  ).toHaveText(/Saved answer.*20 minutes/);
  expect(await countTurns(api.owner)).toBe(2);
});

test("M2-03 CR-11 spoken correction clarifies route scope, cancels, then forgets only that route", async ({
  page,
}) => {
  const api = await member("A", false);
  const interview = await api.post("interviews", {});
  const path = `interviews/${interview.id}`;
  const turn = await api.post(`${path}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I run on Saturdays. Keep ROUTE-X private.",
  });
  await api.post(`${path}/finish`, {
    expected_interview_revision: turn.revision,
    request_private_report: false,
  });
  const original = await api.get("me/profile");
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  await button(page, "Change a detail").click();
  await page.getByLabel("Voice correction").selectOption("route");
  await button(page, "Play correction").click();
  await button(page, "Allow simulated voice").click();
  await page.getByLabel("Forget the route").check();
  await button(page, "Preview changes").click();
  await expect(
    page.getByRole("heading", { name: "Check your changes" }),
  ).toBeVisible();
  await button(page, "Cancel").click();
  expect(await api.get("me/profile")).toEqual(original);
  await button(page, "Change a detail").click();
  await page.getByLabel("Voice correction").selectOption("route");
  await button(page, "Play correction").click();
  await page.getByLabel("Forget the route").check();
  await button(page, "Preview changes").click();
  await button(page, "Confirm selected changes").click();
  await expect(page.getByText("ROUTE-X", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Saturday" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("ROUTE-X");
  expect(
    (await api.get("me/profile")).review.facts.map((f) => f.field),
  ).toEqual(["running_day"]);
});

test("M2-03 spoken private reflection edit uses preview and leaves profile untouched", async ({
  page,
}) => {
  const api = await member("A", true);
  const interview = await api.post("interviews", {});
  const path = `interviews/${interview.id}`;
  const answer = await api.post(`${path}/turns`, {
    client_turn_id: crypto.randomUUID(),
    mode: "text",
    text: "I run on Saturdays.",
  });
  await api.post(`${path}/finish`, {
    expected_interview_revision: answer.revision,
    request_private_report: true,
  });
  const profile = await api.get("me/profile");
  const worker = startWorker();
  try {
    await login(page.request, "A");
    await page.goto(`${url}/report`);
    await expect(button(page, "Edit reflection")).toBeVisible({
      timeout: 15000,
    });
  } finally {
    await stop(worker);
  }
  await button(page, "Edit reflection").click();
  const before = await page.getByLabel("Private observation").inputValue();
  // Let the provider finish while the user cancels. A late response must not
  // reopen the editor or replace text they entered after starting playback.
  await page.route(
    "**/me/edits/voice",
    async (route) => {
      const response = await route.fetch();
      await button(page, "Cancel").click();
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const canceled = page.waitForResponse("**/me/edits/voice");
  await button(page, "Play correction").click();
  await button(page, "Allow simulated voice").click();
  await canceled;
  await expect(button(page, "Edit reflection")).toBeVisible();
  await button(page, "Edit reflection").click();
  const editor = page.getByLabel("Private observation");
  const typed = "I like a quiet start to the weekend.";
  await page.route(
    "**/me/edits/voice",
    async (route) => {
      const response = await route.fetch();
      await editor.fill(typed);
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const superseded = page.waitForResponse("**/me/edits/voice");
  await button(page, "Play correction").click();
  await superseded;
  await expect(button(page, "Play correction")).toBeEnabled();
  await expect(editor).toHaveValue(typed);
  await button(page, "Play correction").click();
  await expect(editor).not.toHaveValue(typed, { timeout: 10000 });
  await expect(page.getByLabel("Private observation")).not.toHaveValue(before, {
    timeout: 10000,
  });
  await button(page, "Preview edit").click();
  await button(page, "Confirm reflection edit").click();
  await expect(page.getByText("Your edit")).toBeVisible();
  expect(await api.get("me/profile")).toEqual(profile);
});

test("M2-02 CR-02 voice closes at eight active minutes and depth requires an explicit choice", async ({
  page,
}) => {
  const { api } = await begin(page);
  await advance(479);
  expect((await api.get("interviews")).core_complete).toBe(false);
  await advance(1);
  await expect(button(page, "Review now")).toBeVisible();
  await expect(page.getByLabel("Voice sample")).toHaveCount(0);
  await expect(page.getByText(/You can skip this/)).toHaveCount(0);
  await button(page, "Go deeper · up to 5 more minutes").click();
  await expect(page.locator("main h1")).toContainText("You can skip this");
  await button(page, "Talk").click();
  await expect(page.getByLabel("Voice sample")).toBeVisible();
  await advance(300);
  await expect(button(page, "Review now")).toBeVisible();
  await expect(button(page, "Go deeper · up to 5 more minutes")).toHaveCount(0);
  await button(page, "Review now").click();
  await expect(page.getByText("Still needed")).toBeVisible();
  expect(await countTurns(api.owner)).toBe(0);
});

test("M2-01 mute, pause and a network outage leave each partial unsent", async ({
  page,
  context,
}) => {
  const { api } = await begin(page);
  await button(page, "Mute").click();
  await expect(button(page, "Start listening")).toBeVisible();
  expect((await api.get("interviews")).capture_id).toBeNull();
  await button(page, "Start listening").click();
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toBeVisible();
  await button(page, "Pause").click();
  await button(page, "Resume").click();
  await expect(page.getByLabel("Your answer")).not.toHaveValue("");
  await button(page, "Discard draft").click();
  await button(page, "Talk").click();
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toBeVisible();
  const active = await api.get("interviews");
  expect(active.capture_id).toBeTruthy();
  try {
    await context.setOffline(true);
    await expect(page.getByLabel("Your answer")).toBeFocused();
    await page
      .getByLabel("Your answer")
      .fill("I want a committed relationship.");
    await expect(button(page, "Send answer")).toBeDisabled();
    expect(await countTurns(api.owner)).toBe(0);
  } finally {
    await context.setOffline(false);
  }
  await expect(button(page, "Send answer")).toBeEnabled();
  expect(await api.get("interviews")).toMatchObject({
    mode: "text",
    capture_id: null,
  });
  await expect(
    api.post(`interviews/${active.id}/voice`, {
      action: "final",
      capture_id: active.capture_id,
      sample: "weekend",
    }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE", status: 409 });
  await expect(page.getByLabel("Your answer")).toHaveValue(
    "I want a committed relationship.",
  );
  await button(page, "Send answer").click();
  await expect(
    page.locator("p.last").filter({ hasText: /Saved answer/ }),
  ).toHaveText(/Saved answer.*committed/);
  expect(await countTurns(api.owner)).toBe(1);
});

test("M2-01 another session withdrawing voice returns a partial to typing without submission", async ({
  page,
}) => {
  const { api } = await begin(page);
  await button(page, "Show partial").click();
  await expect(page.getByTestId("partial")).toBeVisible();
  await api.post("me/consents", { voice: false });
  await expect(page.getByLabel("Your answer")).toBeFocused();
  await expect(page.getByLabel("Your answer")).not.toHaveValue("");
  expect(await countTurns(api.owner)).toBe(0);
  expect((await api.get("interviews")).capture_id).toBeNull();
  await button(page, "Discard draft").click();
  await button(page, "Talk").click();
  await expect(page.getByRole("dialog")).toContainText(/no microphone/i);
});

test("M2-01 backgrounding while voice starts pauses the acknowledged capture", async ({
  page,
}) => {
  const { api, interview } = await begin(page);
  await button(page, "Type instead").click();
  await expect(page.getByLabel("Your answer")).toBeVisible();
  await page.route(
    "**/interviews/*/voice",
    async (route) => {
      const response = await route.fetch();
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await button(page, "Talk").click();
  await expect(button(page, "Resume")).toBeVisible();
  await advance(600);
  expect(await api.get("interviews")).toMatchObject({
    status: "paused",
    mode: "text",
    capture_id: null,
    active_seconds: 0,
    voice_seconds: 0,
    elapsed_seconds: 600,
  });
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await button(page, "Resume").click();
  await expect(page.getByLabel("Your answer")).toBeVisible();
  await expect(page.locator("main h1")).toHaveText(interview.prompt);
});

test("M2-02 at either voice limit keep a partial editable until sent or discarded", async ({
  page,
}) => {
  const { api } = await begin(page);
  for (const seconds of [480, 300]) {
    const prompt = await page.locator("main h1").innerText();
    await button(page, "Show partial").click();
    await expect(page.getByTestId("partial")).toBeVisible();
    await advance(seconds);
    await button(page, "Type instead").click();
    const draft = page.getByLabel("Your answer");
    await expect(draft).toBeFocused();
    await expect(draft).not.toHaveValue("");
    await expect(page.locator("main h1")).toHaveText(prompt);
    await expect(button(page, "Finish")).toBeDisabled();
    if (seconds === 480) {
      await draft.fill("I want a committed relationship.");
      await button(page, "Send answer").click();
      await expect(button(page, "Review now")).toBeEnabled();
      await button(page, "Go deeper · up to 5 more minutes").click();
      await button(page, "Talk").click();
    } else {
      await button(page, "Discard draft").click();
      await expect(button(page, "Review now")).toBeEnabled();
      await expect(
        button(page, "Go deeper · up to 5 more minutes"),
      ).toHaveCount(0);
      await button(page, "Review now").click();
      await expect(page.getByText("Still needed")).toBeVisible();
    }
  }
  expect(await countTurns(api.owner)).toBe(1);
});
