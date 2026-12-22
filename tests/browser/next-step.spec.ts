import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { advance, apiFor, reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => reset());

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function inspect(page: Page, name: string) {
  const original = page.viewportSize();
  if (!original) throw new Error("A fixed viewport is required");
  for (const w of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width: w, height: 844 });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      const check = () =>
        Math.max(
          root.scrollWidth - window.innerWidth,
          0,
          ...[...document.querySelectorAll("dialog[open]")].map(
            (el) => el.scrollWidth - el.clientWidth,
          ),
        );
      const normal = check();
      root.style.fontSize = "200%";
      const large = check();
      root.style.removeProperty("font-size");
      return { normal, large };
    });
    expect(overflow, `${name} at ${w}px`).toEqual({ normal: 0, large: 0 });
  }
  await page.setViewportSize(original);
  await page.screenshot({
    path: `.local/inspection/m6-${name}.png`,
    fullPage: true,
  });
}

test("S04 portrait leads with the approved sentence and returns to the same choices", async ({
  page,
}) => {
  const { a, review } = await finishReport(["I run on Saturdays."]);
  await a.post("me/profile/confirm", {
    expected_profile_revision: review.profile_revision,
    facts: [
      {
        fact_id: review.review.facts[0].fact_id,
        strength: "preference",
        use_for_matching: false,
        share_allowed: true,
        approved_wording: "I enjoy weekend runs",
      },
    ],
  });
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  const open = button(page, "View portrait");
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "What someone could see" });
  await expect(dialog.getByTestId("portrait-content").locator("p")).toHaveText([
    "I enjoy weekend runs",
    "No photos approved.",
  ]);
  await expect(dialog).not.toContainText("Saturday");
  await expect(
    dialog.getByRole("link", { name: "Manage photos" }),
  ).toHaveAttribute("href", "/setup/photos");
  const back = button(page, "Back to my choices");
  await expect(back).toBeVisible();
  await page.screenshot({ path: ".local/inspection/s04-portrait-words.png" });
  await back.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await open.click();
  await button(page, "Close").click();
  await expect(open).toBeFocused();
});

test("S04 a photo-only portrait shows the approved image and no empty-portrait claim", async ({
  page,
}) => {
  const { a } = await finishReport(["I run on Saturdays."]);
  const added = await a.post("me/photos", {
    expected_revision: 0,
    action: "add",
    fixture: "park",
  });
  const shared = await a.post("me/photos", {
    expected_revision: added.revision,
    action: "share",
    photo_id: added.photos[0].id,
    allowed: true,
  });
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  await expect(page.getByText("No portrait wording approved.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("portrait is empty");
  const open = button(page, "Check wording and photos");
  const payload = page.waitForResponse(`${url}/api/v1/me/profile/portrait`);
  await open.click();
  expect(await (await payload).json()).toEqual({
    wording: [],
    photos: ["park"],
  });
  const dialog = page.getByRole("dialog");
  const image = dialog.getByRole("img", { name: "Shared park portrait" });
  await expect(image).toBeVisible();
  await expect(dialog).toContainText("No wording approved.");
  await expect(dialog).not.toContainText(
    /Saturday|weekend runs|No photos approved/,
  );
  await page.screenshot({ path: ".local/inspection/s04-portrait-photo.png" });
  await button(page, "Back to my choices").click();
  await expect(open).toBeFocused();
  await open.press("Enter");
  await expect(image).toBeVisible();
  await a.post("me/photos", {
    expected_revision: shared.revision,
    action: "share",
    photo_id: added.photos[0].id,
    allowed: false,
  });
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  // Withdrawing a photo increments the profile revision and retires the dialog.
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "Refresh review" }).click();
  await open.click();
  await expect(dialog).toContainText("No photos approved.");
  await expect(image).toHaveCount(0);
  await expect(dialog).toContainText("No wording approved.");
});

test("M6 short form, saved sources, exact approved portrait and separate verification and report waits", async ({
  page,
}) => {
  const a = apiFor("A");
  await login(page.request, "A");
  await page.goto(`${url}/join`);
  await button(page, "Redeem invitation").click();
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
    "I agree to service processing",
  ])
    await page.getByLabel(label).check();
  await button(page, "Try the short form").click();
  await expect(button(page, "Save and continue")).toBeDisabled();
  await page
    .getByLabel("What are you looking for?")
    .selectOption("I want a committed relationship.");
  await page
    .getByLabel("When could you meet?")
    .selectOption("I can meet on weeknights.");
  await page
    .getByLabel("How far would you travel?")
    .selectOption("I can travel 20 minutes.");
  await inspect(page, "form");
  await button(page, "Save and continue").click();
  await expect(page.locator(".interview-progress summary")).toContainText(
    "3 of 5 answered",
  );
  await page
    .getByLabel("Your answer")
    .fill("I run on Saturdays. On Sundays I work. Keep ROUTE-X private.");
  await button(page, "Send answer").click();
  await expect(page.locator(".interview-progress summary")).toContainText(
    "4 of 5 answered",
  );
  await page.getByLabel("Prepare a private reflection").check();
  await button(page, "Finish").click();
  const recap = page.getByRole("region", { name: "Your private summary" });
  await expect(recap).toContainText("travel 20 minutes");
  await expect(recap).not.toContainText(/ROUTE-X|Sundays|must/);
  await advance(91);
  await page.reload();
  await expect(page.getByText(/taking longer/)).toBeVisible();
  await inspect(page, "summary");
  await recap.getByRole("link", { name: /travel 20 minutes/ }).click();
  const fact = page.getByRole("region", { name: "Travel limit", exact: true });
  await expect(fact).toBeFocused();
  await expect(fact).toContainText("I can travel 20 minutes");
  await fact.getByLabel("Use for matching").check();
  await fact.getByTestId("confirm-fact").click();
  await expect(fact.getByText("Stop using for matching")).toBeVisible();
  const preview = button(page, "View portrait");
  await preview.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("No wording approved");
  await page.keyboard.press("Escape");
  await expect(preview).toBeFocused();
  const running = page.getByRole("region", { name: "Running", exact: true });
  await running.getByRole("button", { name: "Preview exact wording" }).click();
  await expect(dialog).toContainText("Matching stays off");
  await button(page, "Allow this wording").click();
  await expect(running.getByText("Stop sharing")).toBeVisible();
  await page.getByRole("link", { name: "Photos and verification" }).click();
  await expect(page.getByText(/work badges/)).toBeVisible();
  await button(page, "Add Park").click();
  await page.getByLabel("Share Park").click();
  await expect(page.getByLabel("Share Park")).toBeChecked();
  await expect(page.getByText(/The shared lead can/)).toBeVisible();
  await button(page, "Add Coast").click();
  await expect(page.getByLabel("Share Coast")).not.toBeChecked();
  await button(page, "Start simulated checks").click();
  await button(page, "Request an appeal").click();
  await expect(page.getByText("Appeal pending", { exact: true })).toBeVisible();
  await page.goto(`${url}/home`);
  await expect(page.getByText(/Your photo appeal is waiting/)).toBeVisible();
  await expect(page.getByText(/taking longer/)).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    /queue position|guarantee|match within/i,
  );
  await inspect(page, "holds");
  const appeal = page.getByRole("link", { name: "Photos and verification" });
  await expect(appeal).toHaveAttribute("href", "/setup/photos#check-results");
  await appeal.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#check-results")).toBeFocused();
  await page.goto(`${url}/home`);
  await page.getByRole("link", { name: "Review my details" }).click();
  await preview.click();
  await expect(
    dialog.getByRole("img", { name: "Shared park portrait" }),
  ).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveCount(1);
  await expect(dialog.getByTestId("portrait-content")).toHaveText(
    "I enjoy weekend runs",
  );
  await expect(dialog).not.toContainText(
    /ROUTE-X|Saturday|Sunday|travel|minutes|committed|weeknight|Coast/i,
  );
  await inspect(page, "portrait");
  await button(page, "Close").click();
  await running.getByText("Stop sharing").click();
  await expect(running.getByText("Stop sharing")).toHaveCount(0);
  await preview.click();
  await expect(dialog).toContainText("No wording approved");
  expect((await a.get("me/profile")).review.portrait).toEqual([]);
});

test("M6 no default form answers and no new session on a repeated form link", async ({
  page,
}) => {
  await login(page.request, "A");
  await page.goto(`${url}/interview?start=basics`);
  await expect(button(page, "Redeem invitation")).toBeVisible();
  await button(page, "Redeem invitation").click();
  for (const label of [
    "I control this local account",
    "Washington, DC",
    "18 or older",
    "I agree to service processing",
  ])
    await page.getByLabel(label).check();
  await button(page, "Try the short form").click();
  await page
    .getByLabel("How far would you travel?")
    .selectOption("I can travel 20 minutes.");
  await page
    .getByRole("link", { name: "Skip the form without saving" })
    .click();
  await button(page, "Start typing").click();
  await expect(page.getByLabel("Your answer")).toBeVisible();
  await page.goto(`${url}/interview?start=basics`);
  await expect(button(page, "Save and continue")).toHaveCount(0);
  expect((await apiFor("A").get("me/profile")).review.facts).toEqual([]);
});

test("M6 a lost response followed by offline recovery can retry the exact same turn", async ({
  page,
}) => {
  const a = apiFor("A");
  await login(page.request, "A");
  await a.post("invitations/redeem", { code: "DC-LOCAL" });
  await a.post("me/consents", {
    account_control: true,
    area: "dc",
    adult: true,
    processing: true,
  });
  const first = await a.post("interviews", {});
  await page.goto(`${url}/interview`);
  const field = page.getByLabel("Your answer");
  const text = "I run on Saturdays.";
  await field.fill(text);
  await page.route(
    "**/turns",
    async (route) => {
      const saved = await route.fetch();
      expect(saved.status()).toBe(201);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await button(page, "Send answer").click();
  await expect(
    page.getByRole("alert").filter({ hasText: /connection/ }),
  ).toContainText(/connection/);
  await page.context().setOffline(true);
  await expect(page.getByText(/Disconnected. You can type/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText(/Saved answer/)).toContainText(text);
  await expect(field).toHaveValue(text);
  await button(page, "Send answer").click();
  await expect(field).toHaveValue("");
  await expect(page.getByText(/Saved answer/)).toContainText(text);
  expect((await a.get("interviews")).revision).toBe(first.revision + 1);
});
