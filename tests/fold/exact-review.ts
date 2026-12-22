import { expect, type Locator, type Page } from "@playwright/test";
import { exactReviewJourney } from "../exact-review-journey";
import type { Fixture } from "./journey";
import { url } from "../services";

export async function runExactReview(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
  before: boolean,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const heading = page.getByRole("heading", {
    name: "What I heard",
    exact: true,
  });
  const preview = button("Preview exact wording");
  const stop = button("Stop sharing");
  async function reach(action: Locator) {
    await action.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await action.focus();
    await expect(action).toBeFocused();
    await expect(action).toBeInViewport({ ratio: 1 });
    expect(
      await action.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [r.top + 2, r.top + r.height / 2, r.bottom - 2].every(
          (y) =>
            document
              .elementFromPoint(r.left + r.width / 2, y)
              ?.closest("button") === el,
        );
      }),
    ).toBe(true);
  }
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && /^\/api\/v1\/me\//.test(path))
      writes.push(path);
  });
  const checks = await exactReviewJourney(before, async (stage) => {
    if (stage === "withdraw") {
      await expect(stop).toBeFocused();
      await touch(stop);
      await expect(page.locator(".review-result")).toHaveText(
        "Sharing stopped. Matching is still off.",
      );
      await expect(button("View portrait")).toBeInViewport({ ratio: 1 });
      await expect(page.locator(".fact-meta h2")).toBeFocused();
      await capture(page, "withdrawn");
      const use = page.getByLabel("Use for matching");
      await touch(use);
      const save = button("Save matching");
      await expect(save).toBeInViewport({ ratio: 1 });
      await expect(save).toHaveClass(/\bsolid\b/);
      await expect(preview).toHaveClass(/\bsecondary\b/);
      await expect(preview).not.toHaveClass(/\bsolid\b/);
      await expect(page.locator(".review-result")).toBeEmpty();
      const matching = page.locator(".review-use").filter({ has: use });
      await expect(matching).toContainText("Currently off");
      await expect(matching).toContainText("Unsaved");
      await expect(matching).toContainText("Save to use this as a preference.");
      await expect(page.getByLabel("Make this a requirement")).toBeVisible();
      await capture(page, "matching-draft");
      await reach(preview);
      await capture(page, "preview-clear");
      await touch(preview);
      await expect(dialog).toContainText("Matching stays off.");
      await touch(dialog.getByRole("button", { name: "Cancel", exact: true }));
      await expect(preview).toBeFocused();
      await expect(preview).toBeInViewport({ ratio: 1 });
      await expect(use).toBeChecked();
      await expect(save).toBeVisible();
      await expect(page.locator(".review-result")).toBeEmpty();
      await touch(use);
      await expect(save).toHaveCount(0);
      await expect(preview).toHaveClass(/\bsolid\b/);
      expect(writes).toEqual([
        "/api/v1/me/profile/confirm",
        "/api/v1/me/permissions/revoke",
      ]);
      return;
    }
    if (stage !== "approve") {
      await page.goto(`${url}/join`);
      await touch(button("Start as member A"));
      await touch(
        page.getByRole("link", { name: "About me", exact: true }).first(),
      );
      await touch(
        page.getByRole("link", { name: "Review my details", exact: true }),
      );
      await page.waitForURL(`${url}/review`);
      await expect(heading).toBeVisible();
      if (stage === "before") {
        await expect(
          page.getByText("You run on Saturdays.", { exact: false }).first(),
        ).toBeVisible();
        await capture(page, "before");
        return;
      }
      await expect(preview).toBeVisible();
      await expect(preview).toBeInViewport({ ratio: 1 });
      await capture(page, "after");
    }
    await touch(preview);
    await expect(dialog).toContainText("Before you share");
    await expect(dialog).toContainText("I enjoy weekend runs");
    const deadline = dialog.getByText(
      "If you approve, sharing ends May 9, 2027 at 11:00 AM DC.",
      { exact: true },
    );
    await expect(deadline).toBeInViewport({ ratio: 1 });
    expect(
      await deadline.evaluate((el) => {
        const text = el.firstChild;
        const time = text?.textContent?.match(/11:00\sAM\sDC/);
        if (!text || time?.index === undefined) return 0;
        const range = new Range();
        range.setStart(text, time.index);
        range.setEnd(text, time.index + time[0].length);
        return range.getClientRects().length;
      }),
      "The time, meridiem and DC must stay on one line.",
    ).toBe(1);
    // A role lookup could miss a painted button in the inert background.
    await expect(
      page.locator("button").filter({ hasText: "Preview exact wording" }),
    ).toBeHidden();
    await expect(
      dialog.getByText("I enjoy weekend runs", { exact: false }),
    ).toBeInViewport({ ratio: 1 });
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    const allow = dialog.getByRole("button", {
      name: "Allow this wording",
      exact: true,
    });
    for (const action of [cancel, allow]) {
      await expect(action).toBeInViewport({ ratio: 1 });
      expect(
        await action.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.height >= 52 &&
            r.width >= 52 &&
            document
              .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
              ?.closest("button") === el
          );
        }),
      ).toBe(true);
    }
    const c = await cancel.boundingBox();
    const a = await allow.boundingBox();
    if (!c || !a) throw Error("MISSING_DECISION");
    expect(
      Math.max(
        a.x - c.x - c.width,
        c.x - a.x - a.width,
        a.y - c.y - c.height,
        c.y - a.y - a.height,
      ),
    ).toBeGreaterThanOrEqual(12);
    expect(writes).toEqual([]);
    if (stage === "cancel") {
      await capture(page, "preview");
      await touch(cancel);
      await expect(dialog).toHaveCount(0);
      await expect(preview).toBeFocused();
      await capture(page, "cancel");
      expect(writes).toEqual([]);
    } else {
      await touch(allow);
      await expect(
        page
          .getByText("Wording approved. Matching is still off.", {
            exact: true,
          })
          .first(),
      ).toBeVisible();
      // Record the app's focus position before reframing for comparison.
      await expect(page.locator(".fact-meta h2")).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(page.locator(".review-result")).toBeInViewport({ ratio: 1 });
      await expect(button("View portrait")).toBeInViewport({ ratio: 1 });
      await expect(
        page.getByText("Sharing ends May 9, 2027 at 11:00 AM DC"),
      ).toBeVisible();
      await capture(page, "approved-focus");
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(button("View portrait")).toBeInViewport({ ratio: 1 });
      await capture(page, "approved");
      expect(writes).toEqual(["/api/v1/me/profile/confirm"]);
      const response = page.waitForResponse(
        `${url}/api/v1/me/profile/portrait`,
      );
      await touch(button("View portrait"));
      expect(await (await response).json()).toEqual({
        photos: [],
        wording: ["I enjoy weekend runs"],
      });
      await expect(dialog).toContainText("I enjoy weekend runs");
      await expect(dialog).not.toContainText("Saturday");
      await capture(page, "portrait");
      await touch(button("Back to my choices"));
      await expect(dialog).toHaveCount(0);
      await expect(button("View portrait")).toBeFocused();
      await reach(stop);
      await capture(page, "stop-clear");
    }
  });
  if (!before) {
    checks.push(
      "The preview displayed 11:00 AM DC together on one visible line.",
      "The original preview button was hidden while the sharing dialog was open.",
    );
  }
  return checks;
}
