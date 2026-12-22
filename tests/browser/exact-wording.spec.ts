import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";
import { advance, reset } from "../helpers";
import { finishReport } from "../report-fixtures";
import { login, startWeb, stop, url } from "../services";
import { runningDifference } from "../../packages/domain/reasons";

let web: Awaited<ReturnType<typeof startWeb>>;
test.beforeAll(async () => {
  await reset();
  web = await startWeb();
  await mkdir(".local/inspection", { recursive: true });
});
test.afterAll(() => stop(web));
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
const preview = "Preview exact wording";
const allow = "Allow this wording";
const line = "I enjoy weekend runs";
const reason = "You both enjoy weekend runs.";
const running = (page: Page) =>
  page.getByRole("region", { name: "Running", exact: true });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `.local/inspection/s04-${name}.png` });
async function start(page: Page, answers = ["I run on Saturdays."]) {
  await reset();
  const { a, review } = await finishReport(answers);
  expect(review.report?.state).toBe("queued");
  await login(page.request, "A");
  await page.goto(`${url}/review`);
  await expect(
    page.getByRole("heading", { name: "What I heard", exact: true }),
  ).toBeVisible();
  const writes: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST")
      writes.push(new URL(req.url()).pathname.split("/").pop() ?? "");
  });
  async function state(matching: boolean, sharing: boolean, report = "queued") {
    const owner = await a.get("me/profile");
    expect(owner.review.facts[0]).toMatchObject({
      use_for_matching: matching,
      share_allowed: sharing,
      approved_wording: sharing ? line : null,
    });
    expect(await a.get("me/profile/portrait")).toEqual({
      photos: [],
      wording: sharing ? [line] : [],
    });
    expect((await a.get("me/report"))?.state).toBe(report);
    return owner.review.facts[0];
  }
  return { a, writes, state, review };
}
test("S04 portrait-only permission starts with a read-only exact preview", async ({
  page,
}) => {
  const { writes, state } = await start(page);
  await state(false, false);
  await expect(running(page)).toContainText("Suggested wording · Not shared");
  await expect(running(page).getByLabel("Use for matching")).not.toBeChecked();
  const dialog = page.getByRole("dialog");
  for (const exit of ["Cancel", "Close", "Escape", "Back"]) {
    await click(page, preview);
    await expect(dialog).toHaveAccessibleName("Before you share");
    await expect(dialog).toContainText(line);
    await expect(dialog).toContainText("Matching stays off");
    await expect(dialog).not.toContainText(/You both enjoy|Saturday/);
    await dialog
      .locator(".wording-scroll")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    if (exit === "Back") await page.goBack();
    else if (exit === "Escape") await page.keyboard.press("Escape");
    else await click(page, exit);
    await expect(dialog).toHaveCount(0);
    await expect(button(page, preview)).toBeFocused();
    expect(writes).toEqual([]);
    await state(false, false);
  }
});
for (const first of ["portrait", "matching"]) {
  test(`S04 grants and withdraws each use independently, ${first} first`, async ({
    page,
  }) => {
    const { writes, state } = await start(page);
    const dialog = page.getByRole("dialog");
    const match = running(page).getByLabel("Use for matching");
    const submit = running(page).getByTestId("confirm-fact");
    const both = async () => {
      await expect(dialog).toContainText(reason);
      await expect(dialog).toContainText(runningDifference);
      await expect(dialog).toContainText("pending introduction may close");
      await expect(dialog).not.toContainText("Saturday");
      await shot(page, `${first}-conditional`);
    };
    const inspectPortrait = async () => {
      await click(page, "View portrait");
      await expect(dialog.getByTestId("portrait-content")).toContainText(line);
      await expect(dialog).not.toContainText(/Saturday|You both enjoy/);
      await click(page, "Close");
    };
    if (first === "portrait") {
      await click(page, "Running end dates");
      await page
        .getByLabel("Sharing end date", { exact: true })
        .fill("2027-02-12");
      await click(page, preview);
      await expect(dialog).toContainText("Feb 12, 2027");
      await click(page, allow);
      await expect(running(page).locator(".fact-meta h2")).toBeFocused();
      await expect(
        page.getByText("Wording approved. Matching is still off."),
      ).toBeVisible();
      const saved = await state(false, true);
      expect(saved.sharing_until).toBe("2027-02-13T05:00:00.000Z");
      await inspectPortrait();
      await click(page, "Running end dates");
      await page.getByLabel("Sharing end date", { exact: true }).fill("");
      await match.check();
      await submit.click();
      await expect(dialog).toHaveAccessibleName("Before you match");
      await both();
      await click(page, "Cancel");
      expect(writes).toEqual(["confirm"]);
      await state(false, true);
      await submit.click();
      await click(page, "Confirm for matching");
      await expect(button(page, "Stop using for matching")).toBeVisible();
      expect((await state(true, true)).sharing_until).toBe(saved.sharing_until);
      await click(page, "Stop sharing");
      await expect(button(page, preview)).toBeVisible();
      await state(true, false);
      await click(page, "Stop using for matching");
    } else {
      await match.check();
      await click(page, "Running end dates");
      await click(page, "7 days");
      await submit.click();
      await expect(button(page, "Stop using for matching")).toBeVisible();
      const before = await state(true, false);
      await advance(60);
      await click(page, preview);
      await both();
      await click(page, allow);
      await expect(running(page).locator(".fact-meta h2")).toBeFocused();
      await expect(button(page, "Stop sharing")).toBeVisible();
      const after = await state(true, true);
      expect(after.confirmed_at).toEqual(before.confirmed_at);
      expect(after.matching_until).toEqual(before.matching_until);
      await inspectPortrait();
      await click(page, "Stop using for matching");
      await expect(match).not.toBeChecked();
      await state(false, true);
      await click(page, "Stop sharing");
    }
    await expect(page.locator(".review-result")).toContainText("stopped");
    await expect(button(page, preview)).toBeVisible();
    await expect(button(page, "Stop using for matching")).toHaveCount(0);
    await state(false, false);
    expect(writes).toEqual([
      "confirm",
      first === "portrait" ? "confirm" : "sharing",
      "revoke",
      "revoke",
    ]);
  });
}
test("S04 a changed source selection dismisses the preview without granting either purpose", async ({
  page,
}) => {
  const { review, writes } = await start(page, [
    "I run on Saturdays.",
    "I can travel 30 minutes.",
  ]);
  const travel = review.review.facts.find((f) => f.field === "travel_limit");
  const startId = review.review.facts.find((f) => f.field === "running_day");
  const lead = page.locator(".fact").first();
  await expect(lead).toHaveAccessibleName("Travel limit");
  await page.getByRole("link", { name: /See source for Running/ }).click();
  await expect(lead).toHaveAccessibleName("Running");
  await expect(running(page)).toBeFocused();
  await click(page, preview);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate((id) => (location.hash = `fact-${id}`), travel?.fact_id);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(lead).toHaveAccessibleName("Travel limit");
  await expect(lead).toBeFocused();
  expect(writes).toEqual([]);
  await page.goto(`${url}/review#fact-${startId?.fact_id}`);
  await expect(running(page)).toBeFocused();
});
for (const saved of [true, false])
  test(`S04 a doubled tap and lost reply reconcile once, server committed ${saved}`, async ({
    page,
  }) => {
    const { state, writes } = await start(page);
    let reads = 0;
    await page.route("**/api/v1/me/profile/confirm", async (route) => {
      if (saved) expect((await route.fetch()).ok()).toBe(true);
      await route.abort();
    });
    await click(page, preview);
    page.on("request", (req) => {
      if (req.url().endsWith("/me/profile")) reads++;
    });
    await button(page, allow).evaluate((el) => {
      (el as HTMLButtonElement).click();
      (el as HTMLButtonElement).click();
    });
    await expect(page.locator(".review-result")).toContainText(
      `We couldn’t confirm that save. Sharing is ${saved ? "on" : "off"}`,
    );
    await expect(page.locator("main")).not.toContainText("Wording approved.");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await state(false, saved);
    await shot(page, saved ? "uncertain-on" : "uncertain-off");
    expect(writes).toEqual(["confirm"]);
    expect(reads).toBe(1);
  });
test("S04 returning to a suspended preview after another tab withdraws matching masks the obsolete detail", async ({
  page,
  context,
}) => {
  const { state, writes } = await start(page);
  await running(page).getByLabel("Use for matching").check();
  await click(page, "Confirm for matching");
  await expect(button(page, "Stop using for matching")).toBeVisible();
  const other = await context.newPage();
  await other.goto(`${url}/review`);
  await expect(button(other, "Stop using for matching")).toBeVisible();
  await click(page, preview);
  await expect(page.getByRole("dialog")).toContainText(reason);
  await context.setOffline(true);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Try again", { exact: true })).toBeVisible();
  await context.setOffline(false);
  await expect(button(page, preview)).toBeVisible();
  await click(page, preview);
  await click(other, "Stop using for matching");
  await expect(other.locator(".review-result")).toContainText(
    "Matching stopped",
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByRole("link", { name: "Refresh review" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(line);
  expect(writes).toEqual(["confirm"]);
  await shot(page, "second-tab");
  await state(false, false);
  await other.close();
});
test("S04 matching expires inside an open preview without advancing the profile revision", async ({
  page,
}) => {
  const { a, writes, state } = await start(page);
  await running(page).getByLabel("Use for matching").check();
  await click(page, "Running end dates");
  await page
    .getByLabel("Matching end date", { exact: true })
    .fill("2027-02-08");
  await click(page, "Confirm for matching");
  await expect(button(page, "Stop using for matching")).toBeVisible();
  const before = await a.get("me/profile");
  await click(page, preview);
  await expect(page.getByRole("dialog")).toContainText(reason);
  await advance(14 * 3600);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByRole("link", { name: "Refresh review" }),
  ).toBeVisible();
  await expect(button(page, allow)).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(line);
  expect((await a.get("me/profile")).profile_revision).toEqual(
    before.profile_revision,
  );
  await state(false, false, "timed_out");
  await shot(page, "expired");
  expect(writes).toEqual(["confirm"]);
});
for (const joint of [false, true]) {
  test(`S04 readable disclosure and paired decisions, ${joint ? "with a joint reason" : "portrait only"}`, async ({
    page,
  }) => {
    const { writes, state } = await start(page);
    const dialog = page.getByRole("dialog");
    const scroll = dialog.locator(".wording-scroll");
    const launch = joint
      ? running(page).getByTestId("confirm-fact")
      : button(page, preview);
    const permission = joint ? "Confirm for matching" : allow;
    await page.addScriptTag({ content: axe.source });
    await page.evaluate(() => document.fonts.ready);
    if (joint) {
      await click(page, preview);
      await click(page, allow);
      await expect(button(page, "Stop sharing")).toBeVisible();
      await running(page).getByLabel("Use for matching").check();
    } else await shot(page, "review");
    const before = joint ? ["confirm"] : [];
    for (const [width, height, scale] of [
      [390, 844, 1],
      [320, 568, 1],
      [320, 667, 1],
      [412, 915, 1],
      [844, 390, 1],
      [768, 850, 1],
      [411, 869, 1],
      [749, 750, 1],
      [320, 568, 2],
      [320, 667, 2],
      [390, 844, 2],
      [844, 390, 2],
      [411, 869, 2],
      [749, 750, 2],
    ]) {
      const name = `${width}x${height}-${scale}x${joint ? "-joint" : ""}`;
      await page.setViewportSize({ width, height });
      await page.evaluate((factor) => {
        const root = document.documentElement;
        root.style.removeProperty("font-size");
        root.style.fontSize = `${factor * parseFloat(getComputedStyle(root).fontSize)}px`;
      }, scale);
      await launch.press("Enter");
      const close = button(page, "Close");
      await expect(close).toBeFocused();
      await page.evaluate(() => document.fonts.ready);
      const overflows = await scroll.evaluate(
        (el) => el.scrollHeight > el.clientHeight + 1,
      );
      if (overflows) await expect(dialog).toContainText("More below");
      await shot(page, name);
      if (width === 411 || width === 749) {
        // A modal makes the underlying page inert even when the opener is
        // still painted. Inspect its CSS directly, outside the dialog.
        const opener = joint
          ? page.locator(".fact [data-testid=confirm-fact]")
          : page.locator(".review-use > button").filter({ hasText: preview });
        await expect(opener).toHaveCount(1);
        await expect(opener, name).toHaveCSS("visibility", "hidden");
        if (width === 749) {
          const offset = await dialog.evaluate((el) => {
            const box = el.getBoundingClientRect();
            return Math.abs(box.top - (innerHeight - box.bottom));
          });
          expect(offset, name).toBeLessThan(2);
        }
        const lines = await scroll
          .getByText(/11:00\s+AM\s+DC/)
          .evaluate((p) => {
            const text = p.firstChild as Text;
            const start = text.data.indexOf("11:00");
            const range = document.createRange();
            range.setStart(text, start);
            range.setEnd(text, start + "11:00 AM DC".length);
            return new Set(Array.from(range.getClientRects(), (r) => r.top))
              .size;
          });
        expect(lines, name).toBe(1);
      }
      // The sentence must be visible before a decision, even at double text.
      await expect(
        scroll.getByText(`“${line}”`, { exact: true }),
      ).toBeInViewport({
        ratio: 1,
      });
      await expect(scroll).toContainText(
        /reviewer.*person you’re introduced to/i,
      );
      await expect(scroll).toContainText("pending introduction may close");
      if (joint) {
        await expect(scroll).toContainText(reason);
        await expect(scroll).toContainText(runningDifference);
      } else await expect(scroll).not.toContainText(reason);
      if (width === 390) {
        const violations = await page.evaluate(async () =>
          (
            await (window as unknown as { axe: typeof axe }).axe.run(document)
          ).violations.map((v) => v.id),
        );
        expect(violations, name).toEqual([]);
      }
      await page.keyboard.press("Tab");
      await expect(scroll).toBeFocused();
      // Check every paragraph, including all lines of the possible difference.
      // An element inside a clipped scrollport can still pass toBeVisible().
      const obscured = await scroll.evaluate((el) => {
        const actions = el.querySelector(".wording-actions");
        const failures: string[] = [];
        for (const p of el.querySelectorAll("p")) {
          p.scrollIntoView({ block: "center", behavior: "instant" });
          const box = el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(p);
          for (const rect of range.getClientRects()) {
            if (!rect.width) continue;
            const hit = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2,
            );
            if (
              rect.top < box.top - 1 ||
              rect.bottom > box.bottom + 1 ||
              rect.left < box.left - 1 ||
              rect.right > box.right + 1 ||
              !p.contains(hit) ||
              !actions ||
              actions.getBoundingClientRect().top < rect.bottom
            )
              failures.push(p.textContent);
          }
        }
        el.scrollTop = 0;
        return [...new Set(failures)];
      });
      expect(obscured, name).toEqual([]);
      if (joint) {
        const explanation = scroll.getByText(reason);
        await explanation.evaluate((p) =>
          p.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        await expect(explanation).toBeInViewport({ ratio: 1 });
        if (width === 320 && height === 568 && scale === 2) {
          const condition = scroll.locator(".joint-wording");
          await condition.evaluate((group) =>
            group.scrollIntoView({ block: "start", behavior: "instant" }),
          );
          await expect(condition.locator("strong")).toBeInViewport({
            ratio: 1,
          });
          await expect(explanation).toBeInViewport({ ratio: 1 });
          await shot(page, `${name}-reason`);
        }
        await scroll
          .getByText(runningDifference, { exact: false })
          .evaluate((p) =>
            p.scrollIntoView({ block: "center", behavior: "instant" }),
          );
        await shot(page, `${name}-difference`);
      }
      await page.keyboard.press("End");
      if (overflows) await expect(dialog).toContainText("See above");
      await expect(button(page, permission)).toBeInViewport({ ratio: 1 });
      await expect(
        scroll.getByText(/pending introduction may close/),
      ).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await shot(page, `${name}-decision`);
      const geometry = await scroll.evaluate((el) => {
        const dialog = el.closest("dialog") as HTMLDialogElement;
        const controls = [...el.querySelectorAll(".wording-actions button")];
        const boxes = controls.map((b) => b.getBoundingClientRect());
        const [c, a] = boxes;
        return {
          overflow: Math.max(
            0,
            document.documentElement.scrollWidth - innerWidth,
            dialog.scrollWidth - dialog.clientWidth,
            el.scrollWidth - el.clientWidth,
          ),
          separated: Math.max(a.left - c.right, a.top - c.bottom) >= 12,
          targets: controls.map((control, i) => {
            const r = boxes[i];
            return (
              r.width >= 52 &&
              r.height >= 52 &&
              r.top >= 0 &&
              r.bottom <= (visualViewport?.height ?? innerHeight) - 63 &&
              control.scrollWidth <= control.clientWidth + 1 &&
              document
                .elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
                ?.closest("button") === control
            );
          }),
        };
      });
      expect(geometry, name).toEqual({
        overflow: 0,
        separated: true,
        targets: [true, true],
      });
      expect(writes).toEqual(before);
      if (scale === 2) await page.goBack();
      else {
        await page.keyboard.press("Tab");
        await expect(button(page, "Cancel")).toBeFocused();
        await page.keyboard.press("Enter");
      }
      await expect(dialog).toHaveCount(0);
      await expect(launch).toBeFocused();
      expect(writes).toEqual(before);
    }
    await state(false, joint);
  });
}
