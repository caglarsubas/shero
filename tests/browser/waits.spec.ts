import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { advance, apiFor, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

async function inspect(page: Page, suffix: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `.local/inspection/m7-wait-${suffix}.png` });
  await page.setViewportSize({ width: 320, height: 680 });
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    const size = root.style.fontSize;
    root.style.fontSize = "200%";
    const extra = Math.max(
      0,
      root.scrollWidth - innerWidth,
      ...[...document.querySelectorAll("dialog[open]")].map(
        (node) => node.scrollWidth - node.clientWidth,
      ),
    );
    root.style.fontSize = size;
    return extra;
  });
  expect(overflow).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
}

test("M7 extended waits require a personal review and show only the date a reviewer committed to", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await mkdir(".local/inspection", { recursive: true });
    await advance(14 * 86400);
    await apiFor("J").post("me/readiness", {
      intent_current: true,
      can_meet: true,
    });
    await login(page.request, "reviewer");
    await page.goto(`${url}/home`);
    const open = page.getByRole("button", { name: "Check member J" });
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Member J · 14 days");
    await expect(dialog).not.toContainText(
      /Saturday|committed|minutes|member_id/i,
    );
    const record = dialog.getByRole("button", { name: "Record review" });
    await record.click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Next DC review").selectOption("2027-02-23");
    await dialog.getByRole("checkbox").check();
    await inspect(page, "review");
    await record.click();
    await expect(
      page.getByText("No extended waits due for review."),
    ).toBeVisible();
    await login(page.request, "J");
    await page.reload();
    const receipt = page.getByRole("region", { name: "Search review" });
    await expect(receipt).toContainText("Your wait was reviewed");
    await expect(receipt).toContainText(
      "Next DC review on Tuesday, February 23",
    );
    await expect(receipt).not.toContainText(
      /actor|queue|member [a-i]\b|other people|reviewer_id/i,
    );
    await expect(page.getByText("Ready until", { exact: true })).toBeVisible();
    await inspect(page, "home");
    await advance(86400);
    await page.reload();
    await expect(receipt).toContainText(
      "DC review for Tuesday, February 23 still pending",
    );
    await login(page.request, "reviewer");
    await page.reload();
    await open.click();
    await expect(dialog).toContainText("Last reviewed");
    await dialog.getByLabel("Next DC review").selectOption("unknown");
    await dialog.getByRole("checkbox").check();
    await record.click();
    await expect(
      page.getByText("No extended waits due for review."),
    ).toBeVisible();
    await login(page.request, "J");
    await page.reload();
    await expect(receipt).toContainText("There’s no review date yet.");
    await expect(receipt).not.toContainText("Next DC review");
    await advance(6 * 86400);
    await page.reload();
    await expect(
      page.getByText(/readiness needs a fresh confirmation/),
    ).toBeVisible();
    await expect(page.getByText("Ready until", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /My intent/ })).toBeVisible();
    await inspect(page, "renew");
  } finally {
    await stop(web);
  }
});
