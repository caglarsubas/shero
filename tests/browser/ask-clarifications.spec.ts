import { test, expect, type Page } from "@playwright/test";
import { reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
});
test.afterAll(() => stop(web));
test.beforeEach(async () => reset());
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const panel = (p: Page) => p.getByRole("dialog", { name: "Ask Shero" });
const field = (p: Page) => panel(p).getByRole("textbox", { name: "Ask Shero" });
async function open(p: Page, screen = "/home") {
  await login(p.request, "A");
  await p.goto(url + screen);
  if (screen === "/home") await button(p, "Ask Shero").click();
}
async function enter(p: Page, text: string) {
  await field(p).fill(text);
  await field(p).press("Enter");
}
async function shot(p: Page, name: string) {
  const engine = p.context().browser()?.browserType().name();
  await p.screenshot({ path: `.local/conversation/${engine}/${name}.png` });
}

test("G2 Review keeps the time qualifier beside the source and no matching option", async ({
  page,
}) => {
  const { review } = await finishReport(
    ["I don’t want kids right now."],
    false,
  );
  const f = review.review.facts.find((f) => f.field === "children");
  await open(page, `/review#fact-${f?.fact_id}`);
  const heading = page.getByRole("heading", {
    name: "Not now · Longer term open",
  });
  await expect(heading).toBeVisible();
  await expect(
    page.getByText(/I don’t want kids right now/).first(),
  ).toBeVisible();
  await expect(
    page.getByText(/Shero won’t use this as a requirement/),
  ).toBeVisible();
  await expect(page.getByLabel("Make this a requirement")).toHaveCount(0);
  await shot(page, "time");
});

test("G1 an ambiguous number needs a trip in Ask and direct Review", async ({
  page,
}) => {
  const { a } = await finishReport(
    ["My commute is 45 minutes. I can travel 30 minutes."],
    false,
  );
  const p = await a.get("me/profile");
  await open(page);
  await enter(page, "Make that 20 minutes");
  await expect(panel(page)).toContainText("commute or travel to a date?");
  await expect(button(page, "Save travel limit")).toHaveCount(0);
  await shot(page, "trip");
  await enter(page, "My commute");
  await expect(panel(page)).toContainText("stays unchanged");
  await expect(button(page, "Save travel limit")).toHaveCount(0);
  await enter(page, "Set that to 20 mins.");
  await button(page, "Travel for dates").click();
  await expect(panel(page)).toContainText("30 minutes to 20 minutes");
  await shot(page, "date");
  await button(page, "Cancel").click();
  await expect(field(page)).toBeFocused();
  await page.goto(`${url}/review#correct`);
  await page.getByLabel("What should I change?").fill("Make that 20 minutes");
  await button(page, "Preview changes").click();
  await expect(
    page.getByText(/date travel limit is still 30 minutes/),
  ).toBeVisible();
  const question = page.getByText(
    "Is 20 minutes for your commute or travel to a date?",
    { exact: true },
  );
  await expect(question).toBeFocused();
  for (const item of [
    question,
    button(page, "My commute"),
    button(page, "Travel for dates"),
  ]) {
    await expect(item).toBeInViewport({ ratio: 1 });
  }
  await shot(page, "direct");
  await page.keyboard.press("Tab");
  await expect(button(page, "My commute")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/can’t edit your commute/)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Edit my answer")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("What should I change?")).toBeFocused();
  await button(page, "Preview changes").focus();
  await page.keyboard.press("Enter");
  await expect(question).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(button(page, "Travel for dates")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Check your changes" }),
  ).toBeVisible();
  expect(await a.get("me/profile")).toEqual(p);
});

test("G1 switching from a date lookup to a commute drops the date context until explicitly chosen", async ({
  page,
}) => {
  const { a, review } = await finishReport(
    ["My commute is 45 minutes. I can travel 30 minutes."],
    false,
  );
  const limit = review.review.facts.find((f) => f.field === "travel_limit");
  if (!limit) throw Error("Missing date limit");
  const before = await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: limit.fact_id,
        strength: limit.strength,
        use_for_matching: true,
        share_allowed: false,
      },
    ],
  });
  const save = button(page, "Save travel limit");
  const amount = "Make that 20 minutes.";
  await open(page);
  await enter(page, "Is my travel limit visible?");
  await expect(panel(page)).toContainText("Matching ends");
  await enter(page, "Who can see my commute?");
  await expect(panel(page)).toContainText("Your commute stays private");
  await expect(panel(page)).not.toContainText(
    /Matching ends|30 minutes|45 minutes/,
  );
  await expect(
    panel(page).getByRole("link", { name: "Review my choices" }),
  ).toHaveAttribute("href", "/review#memory");
  await expect(save).toHaveCount(0);
  await shot(page, "commute");
  await enter(page, amount);
  await expect(panel(page)).toContainText("commute or travel to a date?");
  await expect(save).toHaveCount(0);
  await button(page, "My commute").press("Enter");
  await expect(panel(page)).toContainText("stays unchanged");
  await expect(save).toHaveCount(0);
  for (const explicit of [true, false]) {
    if (explicit) await enter(page, "Make my travel limit 20 minutes.");
    else {
      await enter(page, "Is my travel limit visible?");
      await expect(panel(page)).toContainText("Matching ends");
      await enter(page, amount);
    }
    await expect(panel(page)).toContainText("30 minutes to 20 minutes");
    await expect(panel(page)).toContainText("Saving will withdraw matching");
    await expect(save).toBeVisible();
    if (!explicit) await shot(page, "date-lookup");
    await button(page, "Cancel").press("Enter");
    await expect(field(page)).toBeFocused();
    expect(await a.get("me/profile")).toEqual(before);
  }
});

for (const purpose of ["Matching", "Sharing"])
  test(`G3 keyboard selects ${purpose}, Cancel writes nothing and only explicit confirmation revokes`, async ({
    page,
  }) => {
    const { a, review } = await finishReport(
      ["I run on Saturdays. My route is ROUTE-X.", "I can travel 30 minutes."],
      false,
    );
    const f = review.review.facts.find((f) => f.field === "running_day");
    const wording = "I enjoy weekend runs";
    const before = await a.post("me/profile/confirm", {
      expected_profile_revision: review.profile_revision,
      facts: [
        {
          fact_id: f?.fact_id,
          strength: "preference",
          use_for_matching: true,
          share_allowed: true,
          approved_wording: wording,
          matching_end: "2027-02-12",
          sharing_end: "2027-03-14",
        },
      ],
    });
    await open(page);
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && !r.url().endsWith("/me/requests/resolve"))
        writes.push(new URL(r.url()).pathname);
    });
    const read = "Who can see my running?";
    await enter(page, read);
    await expect(panel(page).locator("blockquote")).toContainText(wording);
    await expect(button(page, "Review withdrawal")).toHaveCount(0);
    await enter(page, "Change that.");
    await expect(panel(page)).toContainText("sharing or matching?");
    await expect(button(page, "Review withdrawal")).toHaveCount(0);
    await expect(button(page, "Matching")).toBeVisible();
    await shot(page, "uses");
    await enter(page, `${purpose}, please.`);
    const stopUse = button(page, `Stop ${purpose.toLowerCase()}`);
    await expect(stopUse).toBeVisible();
    await expect(panel(page).locator("blockquote")).toContainText(wording);
    await expect(panel(page)).not.toContainText(/Saturday|ROUTE-X/);
    await expect(panel(page)).toContainText(/March 14/);
    await expect(panel(page)).toContainText(/February 12/);
    await shot(page, purpose.toLowerCase());
    await button(page, "Cancel").click();
    await expect(field(page)).toBeFocused();
    expect(await a.get("me/profile")).toEqual(before);
    await enter(page, read);
    await button(page, "Review my uses").click();
    await button(page, purpose).click();
    await expect(stopUse).toBeVisible();
    await panel(page).getByRole("link", { name: "Review my choices" }).click();
    if (purpose === "Matching") {
      const group = page.getByRole("region", {
        name: `Matching · ${f?.label}`,
        exact: true,
      });
      await expect(group).toHaveId(`matching-${f?.fact_id}`);
      await expect(group).toBeFocused();
      const stop = group.getByRole("button", {
        name: "Stop using for matching",
      });
      await expect(stop).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
    } else {
      await expect(page).toHaveURL(/\/review#sharing$/);
      await expect(
        page.getByRole("button", { name: /Stop sharing running/i }),
      ).toBeVisible();
    }
    await shot(page, `${purpose.toLowerCase()}-direct`);
    expect(await a.get("me/profile")).toEqual(before);
    await page.goto(`${url}/home`);
    await button(page, "Ask Shero").click();
    await enter(page, read);
    await button(page, "Review my uses").click();
    await button(page, purpose).click();
    await expect(stopUse).toBeVisible();
    expect(writes).toEqual([]);
    await stopUse.click();
    await expect(panel(page)).toContainText(`${purpose} stopped.`);
    expect(writes).toEqual(["/api/v1/me/permissions/revoke"]);
    const after = (await a.get("me/profile")).review.facts.find(
      (v) => v.fact_id === f?.fact_id,
    );
    expect(after).toMatchObject({
      use_for_matching: purpose === "Sharing",
      share_allowed: purpose === "Matching",
      approved_wording: purpose === "Matching" ? wording : null,
    });
  });
