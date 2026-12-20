import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { tick } from "../../apps/worker/jobs";
import { advance, member, reset } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

let server: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  server = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(server));

const changed = "I like a quiet start to the weekend.";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function openReport(page: Page, ready = true) {
  await reset();
  const owner = await member("A", true);
  const interview = await owner.post("interviews", {});
  const answer = await owner.post(`interviews/${interview.id}/turns`, {
    text: input,
    mode: "text",
    client_turn_id: crypto.randomUUID(),
  });
  await owner.post(`interviews/${interview.id}/finish`, {
    expected_interview_revision: answer.revision,
    request_private_report: true,
  });
  if (ready) expect(await tick()).toBe(true);
  await login(page.request, "A");
  await page.goto(`${url}/report`);
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    ready ? "ready" : "queued",
  );
  return owner;
}

async function preview(page: Page) {
  await button(page, "Edit reflection").press("Enter");
  const editor = page.getByLabel("Private observation");
  await editor.fill(changed);
  await button(page, "Preview edit").press("Enter");
  await expect(button(page, "Confirm reflection edit")).toBeVisible();
  return editor;
}

test("M10 private reflection editing follows keyboard focus without changing the profile or audience", async ({
  page,
}) => {
  const owner = await openReport(page);
  const profile = await owner.get("me/profile");
  const audience = await owner.get("me/profile/audience");
  const report = await owner.get("me/report");
  const edit = button(page, "Edit reflection");
  await edit.press("Enter");
  const editor = page.getByLabel("Private observation");
  await expect(editor).toBeFocused();
  await editor.fill(changed);
  await page.keyboard.press("Tab");
  await expect(button(page, "Preview edit")).toBeFocused();
  await page.keyboard.press("Enter");
  const heading = page.getByRole("heading", { name: "Check your edit" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(heading).toHaveCSS("outline-style", "solid");
  await expect(page.getByText(changed, { exact: true })).toBeVisible();
  expect(await owner.get("me/report")).toEqual(report);
  await page.screenshot({
    path: ".local/inspection/m10-reflection-preview.png",
  });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ["200%", "100%"]) {
      expect(
        await page.evaluate(async (size) => {
          document.documentElement.style.fontSize = size;
          await document.fonts.ready;
          return [
            document.documentElement.scrollWidth - innerWidth,
            ...Array.from(document.querySelectorAll("main button, main a"))
              .filter(
                (el) =>
                  el.getClientRects().length &&
                  el.getBoundingClientRect().height < 44,
              )
              .map((el) => el.textContent),
          ];
        }, size),
      ).toEqual([0]);
    }
  }
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run(document)
      ).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(button(page, "Confirm reflection edit")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Revise")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue(changed);
  await button(page, "Cancel").press("Enter");
  await expect(edit).toBeFocused();
  expect(await owner.get("me/report")).toEqual(report);
  await preview(page);
  await button(page, "Confirm reflection edit").press("Enter");
  await expect(page.getByRole("heading", { name: "Your edit" })).toBeFocused();
  await page.reload();
  await expect(page.getByText(changed, { exact: true })).toBeVisible();
  expect((await owner.get("me/report"))?.content).toEqual({
    ...report?.content,
    observation: changed,
    edited: true,
  });
  expect(await owner.get("me/profile")).toEqual(profile);
  expect(await owner.get("me/profile/audience")).toEqual(audience);
});

test("M10 an expired preview needs a fresh preview, and expired evidence hides the edit", async ({
  page,
}) => {
  const owner = await openReport(page);
  const report = await owner.get("me/report");
  const editor = await preview(page);
  await advance(600);
  await button(page, "Confirm reflection edit").click();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue(changed);
  await expect(page.getByText(/preview expired/i)).toBeVisible();
  await page.screenshot({
    path: ".local/inspection/m10-reflection-expired.png",
  });
  expect(await owner.get("me/report")).toEqual(report);
  await button(page, "Preview edit").click();
  await expect(button(page, "Confirm reflection edit")).toBeVisible();
  await advance(90 * 86400 - 600);
  await button(page, "Confirm reflection edit").click();
  await expect(page.getByText("No private reflection on file.")).toBeVisible();
  await expect(button(page, "Confirm reflection edit")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/Saturdays|quiet start/);
  expect(await owner.get("me/report")).toBeNull();
});

test("M10 offline reflection rechecks the owner revision before recovering text or discarding a superseded edit", async ({
  page,
  context,
}) => {
  const owner = await openReport(page);
  const editor = await preview(page);
  const confirm = button(page, "Confirm reflection edit");
  await context.setOffline(true);
  await expect(confirm).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/Saturdays|quiet start/);
  await context.setOffline(false);
  await expect(editor).toHaveValue(changed);
  await expect(confirm).toHaveCount(0);
  await button(page, "Preview edit").click();
  await expect(confirm).toBeVisible();
  await context.setOffline(true);
  await expect(confirm).toHaveCount(0);
  const replacement = await owner.post("me/report/edits/preview", {
    expected_report_revision: 1,
    text: "I prefer simple plans.",
  });
  await owner.post(`me/report/edits/${replacement.edit_id}/confirm`, {
    expected_report_revision: 1,
  });
  await context.setOffline(false);
  await expect(
    page.getByText("I prefer simple plans.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText(changed);
  await expect(confirm).toHaveCount(0);
  await expect(editor).toHaveCount(0);
  await owner.delete("me/report", { expected_report_revision: 2 });
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.getByText("No private reflection on file.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    /Saturdays|simple plans/,
  );
});

test("M10 delayed reflection offers setup independently and an explicit retry after timeout", async ({
  page,
}) => {
  const owner = await openReport(page, false);
  await advance(90);
  await expect(page.getByText(/taking longer/)).toBeVisible();
  await expect(page.getByText(/separate from your search/i)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Photos and verification" }),
  ).toHaveAttribute("href", "/setup/photos");
  await expect(button(page, "Retry")).toHaveCount(0);
  await page.screenshot({
    path: ".local/inspection/m10-reflection-delay.png",
    fullPage: true,
  });
  await advance(90);
  await expect(button(page, "Retry")).toBeVisible();
  expect(await owner.countRuns()).toBe(1);
  await button(page, "Retry").press("Enter");
  await expect(page.getByRole("heading", { name: "My report" })).toBeFocused();
  await expect(page.getByTestId("report-state")).toHaveAttribute(
    "data-state",
    "queued",
  );
  expect(await owner.countRuns()).toBe(2);
  expect(await tick()).toBe(true);
  await expect(button(page, "Edit reflection")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Photos and verification" }),
  ).toHaveCount(0);
});

test("M21 saving a private correction focuses the new observation before another control can take focus", async ({
  page,
}) => {
  await openReport(page);
  await preview(page);
  // Observe the first committed screen with a usable Edit button. Waiting
  // for a later frame could hide a focus change that steals the next key.
  await page.evaluate(() => {
    const watcher = new MutationObserver(() => {
      const title = document.getElementById("reflection-observation");
      if (title?.textContent !== "Your edit") return;
      const edit = title.parentElement?.querySelector("button");
      if (!edit || edit.disabled) return;
      watcher.disconnect();
      document.body.dataset.savedFocus = String(
        document.activeElement === title,
      );
      edit.focus();
    });
    watcher.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
    });
  });
  await button(page, "Confirm reflection edit").press("Enter");
  await expect(page.locator("body")).toHaveAttribute(
    "data-saved-focus",
    "true",
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  await expect(button(page, "Edit reflection")).toBeFocused();
});
