import { mkdir } from "node:fs/promises";
import { expect, type Page, type Locator, test } from "@playwright/test";
import axe from "axe-core";
import { connect } from "../connect";
import { advance, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(async () => stop(web));
test.beforeEach(async () => reset());

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const panel = (page: Page) => page.getByRole("region", { name: "Make a plan" });
const checkIn = (page: Page) =>
  page.getByRole("link", { name: "Private check-in", exact: true }).first();
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });

async function open(page: Page, actor: string) {
  await login(page.request, actor);
  await page.goto(`${url}/connection`);
  await expect(panel(page)).toBeVisible();
}
async function inspect(page: Page, name: string) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `.local/inspection/${name}.png`,
    fullPage: true,
  });
}
async function offer(page: Page, labels: string[], areas = ["Central DC"]) {
  const plan = panel(page);
  await button(plan, "Choose times and places").click();
  for (const area of areas)
    await plan.getByLabel(area, { exact: true }).check();
  for (const label of labels)
    await plan.getByLabel(label, { exact: true }).check();
  await button(plan, "Save availability").click();
  await expect(plan.getByText("My private availability")).toBeVisible();
}
async function agreeAttendance(page: Page, date: string) {
  await page.getByLabel("Yes, we met").check();
  await page.getByLabel("When did you meet?").fill(date);
  await button(page, "Save attendance").click();
  await expect(
    heading(page, "Would you like to see them again?"),
  ).toBeVisible();
}

async function draftFixture(page: Page) {
  const { id, a, d } = await connect();
  const path = `connections/${id}/plans` as const;
  const { revision, windows } = await a.get(path);
  const [first, second, privateTime] = windows;
  const offered = await a.post(path, {
    action: "offer",
    expected_revision: revision,
    zones: ["central", "east"],
    windows: [first.id, second.id, privateTime.id],
  });
  await d.post(path, {
    action: "offer",
    expected_revision: offered.revision,
    zones: ["central"],
    windows: [first.id, second.id],
  });
  await open(page, "D");
  return { id, a, d, path, first, second, privateTime };
}

test("M9 a draft shows only the exact shared time and place, with keyboard review before sending", async ({
  page,
}) => {
  const { id, a, path, first, second, privateTime } = await draftFixture(page);
  const chat = page.getByLabel("Message", { exact: true });
  await chat.fill("My unsent message");
  const jump = page.getByRole("link", { name: "Plan together", exact: true });
  await jump.focus();
  await jump.press("Enter");
  await expect(heading(page, "Make a plan")).toBeFocused();
  await expect(heading(page, "Make a plan")).toBeInViewport();
  await expect(heading(page, "Make a plan")).toHaveCSS(
    "outline-style",
    "solid",
  );
  const plan = panel(page);
  const draft = plan.getByRole("region", { name: "Your draft plan" });
  const suggest = button(plan, "Suggest this plan");
  await expect(plan.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(suggest).toBeDisabled();
  await page.keyboard.press("Tab");
  await expect(plan.getByLabel(first.label, { exact: true })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(draft).toContainText(first.label);
  await expect(suggest).toBeDisabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(draft).toContainText("Lantern Food Hall");
  await expect(suggest).toBeEnabled();
  await button(draft, "Change choices").click();
  await expect(plan.getByLabel(first.label, { exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowDown");
  await expect(draft).toContainText(second.label);
  await expect(draft).toContainText("Linden Reading Café");
  await expect(draft).not.toContainText(first.label);
  await expect(draft).not.toContainText("Lantern Food Hall");
  await expect(plan).not.toContainText(privateTime.label);
  await expect(plan).not.toContainText("East DC");
  await expect(chat).toHaveValue("My unsent message");
  expect((await a.get(path)).suggestion).toBeNull();
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of [2, 1]) {
      expect(
        await plan.evaluate((el, factor) => {
          const root = document.documentElement;
          root.style.removeProperty("font-size");
          if (factor > 1)
            root.style.fontSize = `${parseFloat(getComputedStyle(root).fontSize) * factor}px`;
          return [
            root.scrollWidth - innerWidth,
            ...Array.from(el.querySelectorAll("button, label, a"))
              .filter(
                (item) =>
                  item.getClientRects().length &&
                  item.getBoundingClientRect().height < 44,
              )
              .map((item) => item.textContent),
          ];
        }, size),
      ).toEqual([0]);
    }
  }
  await draft.screenshot({ path: ".local/inspection/m9-plan-draft.png" });
  await plan.screenshot({ path: ".local/inspection/m9-plan-options.png" });
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await suggest.press("Enter");
  await expect(plan.getByText("Your suggestion")).toBeVisible();
  await expect(draft).toHaveCount(0);
  expect(await a.get(path)).toMatchObject({
    suggestion: { window: second.id, venue: "central-quiet" },
    agreed: null,
  });
  expect((await a.get(`connections/${id}/messages`)).messages).toHaveLength(0);
  expect((await a.get(`connections/${id}/outcomes`)).attendance).toBeNull();
});

test("M9 changes to overlapping availability and elapsed windows invalidate an unsent draft", async ({
  page,
}) => {
  const { a, d, path, first, second } = await draftFixture(page);
  const plan = panel(page);
  const choose = async () => {
    await plan.getByLabel(first.label, { exact: true }).check();
    await plan.getByLabel(/Linden Reading Café/).check();
    await expect(button(plan, "Suggest this plan")).toBeEnabled();
  };
  await choose();
  const initial = await a.get(path);
  await a.post(path, {
    action: "offer",
    expected_revision: initial.revision,
    zones: ["central"],
    windows: [first.id, second.id],
  });
  const stale = async () => {
    await expect(plan.getByText(/Your draft was cleared/)).toBeVisible({
      timeout: 9000,
    });
    await expect(button(plan, "Suggest this plan")).toBeDisabled();
    await expect(plan.getByRole("radio", { checked: true })).toHaveCount(0);
    expect((await d.get(path)).suggestion).toBeNull();
  };
  await stale();
  await choose();
  await advance(8 * 3600);
  await stale();
  await expect(plan).not.toContainText(first.label);
  await expect(plan.getByLabel(second.label, { exact: true })).toBeVisible();
  await button(plan, "Edit availability").click();
  await expect(plan.getByLabel(second.label, { exact: true })).toBeChecked();
  await advance(24 * 3600);
  await expect(button(plan, "Review current plan")).toBeVisible({
    timeout: 9000,
  });
  await expect(button(plan, "Save availability")).toHaveCount(0);
  await button(plan, "Review current plan").click();
  await expect(button(plan, "Choose times and places")).toBeVisible();
  expect((await a.get(path)).agreed).toBeNull();
});

test("M4-01 M4-03 MK-09 two people offer times, decline, agree, reschedule and cancel without recording attendance", async ({
  page: a,
  browser,
}) => {
  const { id, a: owner, d: peer } = await connect();
  const path = `connections/${id}/plans` as const;
  const outcomes = `connections/${id}/outcomes` as const;
  const { windows } = await owner.get(path);
  const [first, second, third] = windows;
  await owner.post("me/consents", { alerts: true });
  const d = await browser.newPage({ viewport: { width: 320, height: 760 } });
  try {
    await open(a, "A");
    await offer(a, [first.label, second.label], ["Central DC", "East DC"]);
    await open(d, "D");
    await offer(d, [second.label, third.label]);
    await expect(panel(d).getByText("Suggested public places")).toBeVisible();
    await expect(panel(d)).not.toContainText(first.label);
    await expect(panel(d)).not.toContainText("East DC");
    await expect(panel(d).locator(".venues label")).toHaveCount(2);
    expect((await peer.get(path)).shared_windows).toEqual([second.id]);
    expect((await peer.get(path)).shared_zones).toEqual(["central"]);
    await inspect(d, "planning-320");
    await panel(d).getByLabel(second.label, { exact: true }).check();
    await panel(d)
      .getByLabel(/Lantern Food Hall/)
      .check();
    await button(panel(d), "Suggest this plan").click();
    await expect(panel(d).getByText("Your suggestion")).toBeVisible();
    await a.reload();
    await button(panel(a), "Decline suggestion").click();
    await expect(panel(a).getByText("Suggested public places")).toBeVisible();
    await panel(a).getByLabel(second.label, { exact: true }).check();
    await panel(a)
      .getByLabel(/Linden Reading Café/)
      .check();
    await button(panel(a), "Suggest this plan").click();
    await expect(panel(a).getByText("Your suggestion")).toBeVisible();
    await d.reload();
    await button(panel(d), "Agree to this plan").click();
    await expect(
      panel(d).getByText("Agreed plan", { exact: true }),
    ).toBeVisible();
    await a.reload();
    await panel(a)
      .getByLabel(/discreet local reminder/)
      .click();
    await expect(panel(a).getByLabel(/discreet local reminder/)).toBeChecked();
    expect((await peer.get(path)).reminder).toBe(false);
    await inspect(a, "agreed-plan");
    await button(panel(a), "Reschedule").click();
    await panel(a).getByLabel(third.label, { exact: true }).check();
    await button(panel(a), "Replace with new availability").click();
    await expect(button(panel(a), "Suggest this plan")).toBeVisible();
    expect(await peer.get(path)).toMatchObject({
      suggestion: null,
      agreed: null,
    });
    expect((await owner.get(path)).reminder).toBe(false);
    await panel(a).getByLabel(third.label, { exact: true }).check();
    await panel(a)
      .getByLabel(/Linden Reading Café/)
      .check();
    await button(panel(a), "Suggest this plan").click();
    await expect(button(panel(a), "Withdraw suggestion")).toBeVisible();
    await d.reload();
    await button(panel(d), "Agree to this plan").click();
    await button(panel(d), "Cancel plan").click();
    await button(d.getByRole("dialog"), "Cancel plan").click();
    await expect(button(panel(d), "Choose times and places")).toBeVisible();
    for (const member of [owner, peer]) {
      expect((await member.get(path)).agreed).toBeNull();
      expect(await member.get(outcomes)).toMatchObject({
        attendance: null,
        met_on: null,
        again: null,
      });
    }
    await checkIn(d).click();
    await expect(heading(d, "Did you get a chance to meet?")).toBeVisible();
    await expect(heading(d, "Would you like to see them again?")).toHaveCount(
      0,
    );
  } finally {
    await d.close();
  }
});

test("M4-01 no overlap offers another week without exposing individual windows", async ({
  page,
}) => {
  const { id, a, d } = await connect();
  const path = `connections/${id}/plans` as const;
  const { revision, windows } = await a.get(path);
  await a.post(path, {
    action: "offer",
    windows: [windows[8].id],
    zones: ["central"],
    expected_revision: revision,
  });
  await open(page, "D");
  await offer(page, [windows[0].label]);
  await expect(panel(page)).toContainText("No overlap yet");
  await expect(panel(page)).not.toContainText(windows[8].label);
  expect((await d.get(path)).shared_windows).toEqual([]);
  await button(panel(page), "Try another week").click();
  await panel(page).getByLabel(windows[8].label, { exact: true }).check();
  await button(panel(page), "Save availability").click();
  await expect(button(panel(page), "Suggest this plan")).toBeVisible();
  expect((await d.get(path)).shared_windows).toEqual([windows[8].id]);
});

test("M4-03 M4-04 MK-09 private answers stay separate. Dismiss, keep, edit and forget only a venue preference", async ({
  page,
  browser,
}) => {
  const { id, a, d } = await connect();
  const outcomes = `connections/${id}/outcomes` as const;
  const plans = `connections/${id}/plans` as const;
  const { today } = await a.get(outcomes);
  const before = await a.get("me/candidates");
  const profile = await a.get("me/profile");
  const other = await browser.newPage();
  try {
    await open(page, "A");
    await checkIn(page).click();
    await agreeAttendance(page, today);
    await page.getByLabel("Yes", { exact: true }).check();
    await page.getByLabel("What stood out?").fill("The place was loud.");
    await button(page, "Save private feedback").click();
    await expect(button(page, "Dismiss")).toBeVisible();
    await inspect(page, "quiet-preview");
    expect(await d.get(outcomes)).toMatchObject({
      attendance: null,
      again: null,
      impression: null,
      quiet: null,
    });
    expect((await a.get(plans)).quiet_first).toBe(false);
    await button(page, "Dismiss").click();
    await expect(page.getByText(/Suggestion dismissed/)).toBeVisible();
    expect((await a.get(plans)).quiet_first).toBe(false);
    await button(page, "Edit feedback").click();
    await page.getByLabel("What stood out?").fill("The room was too loud.");
    await button(page, "Save private feedback").click();
    await button(page, "Keep").click();
    await expect(heading(page, "Your venue preference")).toBeVisible();
    expect((await a.get(outcomes)).quiet).toBe("prefer");
    await button(page, "Edit").click();
    await page.getByLabel("Suggest quiet places only").check();
    expect((await a.get(outcomes)).quiet).toBe("prefer");
    await button(page, "Confirm venue change").click();
    await expect(button(page, "Forget")).toBeVisible();
    expect((await a.get(outcomes)).quiet).toBe("require");
    expect((await a.get(plans)).quiet_first).toBe(true);
    expect((await d.get(plans)).quiet_first).toBe(false);
    await open(other, "D");
    await checkIn(other).click();
    await expect(other.locator("main")).not.toContainText(
      /loud|quiet places|would you like to see/i,
    );
    await other.getByLabel("No, we didn’t meet").check();
    await button(other, "Save attendance").click();
    await expect(button(other, "Edit attendance")).toBeVisible();
    const own = await a.get(outcomes);
    expect(own).toMatchObject({
      attendance: "yes",
      again: "yes",
      quiet: "require",
    });
    await other.reload();
    await button(other, "Edit attendance").click();
    await agreeAttendance(other, today);
    await other.getByLabel("Yes", { exact: true }).check();
    await button(other, "Save private feedback").click();
    await expect(button(other, "Edit feedback")).toBeVisible();
    expect(await a.get(outcomes)).toEqual(own);
    expect((await d.get(outcomes)).again).toBe("yes");
    await page.reload();
    await button(page, "Forget").click();
    await button(page.getByRole("dialog"), "Forget").click();
    await expect(button(page, "Forget")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(
      "The room was too loud.",
    );
    expect(await a.get(outcomes)).toMatchObject({
      attendance: "yes",
      again: "yes",
      quiet: null,
      impression: null,
    });
    expect((await a.get(plans)).quiet_first).toBe(false);
    expect(await a.get("me/candidates")).toEqual(before);
    expect(await a.get("me/profile")).toEqual(profile);
  } finally {
    await other.close();
  }
});

test("M4-03 skip, reschedule and unsure stay private after closure", async ({
  page,
}) => {
  const { id, a, d } = await connect();
  const path = `connections/${id}/outcomes` as const;
  await open(page, "A");
  await checkIn(page).click();
  const link = page.url();
  await expect(heading(page, "Did you get a chance to meet?")).toBeVisible();
  for (const option of [
    "Still planning",
    "Rescheduled",
    "Prefer not to answer",
  ]) {
    await page.getByLabel(option, { exact: true }).check();
    await button(page, "Save attendance").click();
    await expect(
      heading(page, "Would you like to see them again?"),
    ).toHaveCount(0);
    await button(page, "Edit attendance").click();
  }
  await d.post(`connections/${id}/close`, {});
  await page.goto(link);
  await button(page, "Edit attendance").click();
  await agreeAttendance(page, (await a.get(path)).today);
  await page.getByLabel("Unsure", { exact: true }).check();
  await button(page, "Save private feedback").click();
  await expect(button(page, "Edit feedback")).toBeVisible();
  expect(await a.get(path)).toMatchObject({
    again: "unsure",
    attendance: "yes",
  });
  expect(await d.get(path)).toMatchObject({ again: null, attendance: null });
});

test("M4-01 a partner edit during planning cannot overwrite a newer offer", async ({
  page,
}) => {
  const { a, d, id } = await connect();
  const path = `connections/${id}/plans` as const;
  await open(page, "A");
  await button(panel(page), "Choose times and places").click();
  await panel(page).getByLabel("Central DC", { exact: true }).check();
  const { revision, windows } = await d.get(path);
  await panel(page).getByLabel(windows[0].label, { exact: true }).check();
  await d.post(path, {
    action: "offer",
    expected_revision: revision,
    zones: ["east"],
    windows: [windows[1].id],
  });
  await expect(button(panel(page), "Review current plan")).toBeVisible({
    timeout: 9000,
  });
  await expect(button(panel(page), "Save availability")).toHaveCount(0);
  await button(panel(page), "Review current plan").click();
  expect((await a.get(path)).offered).toBeNull();
  expect((await d.get(path)).offered).toMatchObject({
    zones: ["east"],
    windows: [windows[1].id],
  });
});

test("M4-03 optional simulated feedback remains a private draft until explicitly saved", async ({
  page,
}) => {
  const { a, d, id } = await connect();
  const outcomes = `connections/${id}/outcomes` as const;
  const profile = await a.get("me/profile");
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/v1/"))
      writes.push(request.url().split("/api/v1/")[1]);
  });
  await open(page, "A");
  await checkIn(page).click();
  await agreeAttendance(page, (await a.get(outcomes)).today);
  await page.getByLabel("Prefer not to answer", { exact: true }).check();
  await page.getByText("Try a fictional voice sample").click();
  await button(page, "Play correction").click();
  await button(page, "Allow simulated voice").click();
  const sample = "I feel more comfortable when we agree on a time in advance.";
  await expect(page.getByLabel("What stood out?")).toHaveValue(sample, {
    timeout: 15000,
  });
  expect((await a.get(outcomes)).impression).toBeNull();
  await button(page, "Save private feedback").click();
  await expect(button(page, "Edit feedback")).toBeVisible();
  expect(await a.get(outcomes)).toMatchObject({
    again: "skip",
    impression: sample,
  });
  expect((await d.get(outcomes)).impression).toBeNull();
  expect(await a.get("me/profile")).toEqual(profile);
  expect(
    writes.filter(
      (path) => path.startsWith("me/") || path.startsWith("interviews"),
    ),
  ).toEqual(["me/consents", "me/edits/voice"]);
});
