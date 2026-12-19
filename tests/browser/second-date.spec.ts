import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { connect } from "../connect";
import { advance, reset } from "../helpers";
import { login, startWeb, stop, url } from "../services";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function inspect(page: Page, name: string) {
  for (const width of [320, 768, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      const normal = root.scrollWidth - innerWidth;
      root.style.fontSize = "200%";
      const large = root.scrollWidth - innerWidth;
      root.style.removeProperty("font-size");
      return { normal, large };
    });
    expect(overflow).toEqual({ normal: 0, large: 0 });
  }
  await page.screenshot({
    path: `.local/inspection/m7-second-${name}.png`,
    fullPage: true,
  });
}

test("M7 an optional second date stays private and can be corrected and forgotten independently", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await mkdir(".local/inspection", { recursive: true });
    const { a, d, id } = await connect();
    const path = `connections/${id}/outcomes` as const;
    await login(page.request, "A");
    await page.goto(`${url}/connection`);
    await page
      .getByRole("link", { name: "Private check-in", exact: true })
      .first()
      .click();
    await page.getByLabel("Yes, we met", { exact: true }).check();
    await page.getByLabel("When did you meet?").fill("2027-02-08");
    await button(page, "Save attendance").click();
    const area = page.getByRole("region", { name: "Second date" });
    await expect(page.getByLabel("What stood out?")).toBeVisible();
    await expect(area).toHaveCount(0);
    await advance(2 * 86400);
    await page.reload();
    const draft = page.getByLabel("What stood out?");
    await draft.fill("I enjoyed our walk.");
    await button(page, "Add second date check-in").click();
    await page.getByLabel("Not yet", { exact: true }).check();
    await button(page, "Save second date answer").click();
    await expect(button(page, "Edit second date")).toBeVisible();
    await expect(area.getByText("Not yet", { exact: true })).toBeVisible();
    await expect(draft).toHaveValue("I enjoyed our walk.");
    expect(await a.get(path)).toMatchObject({
      again: null,
      impression: null,
      second_attendance: "not_yet",
      second_met_on: null,
    });
    await page.getByLabel("Unsure", { exact: true }).check();
    await button(page, "Save private feedback").click();
    await expect(button(page, "Edit feedback")).toBeVisible();
    await page.reload();
    await button(page, "Edit second date").click();
    await page.getByLabel("Yes, we met again", { exact: true }).check();
    const date = page.getByLabel("Second date (DC date)");
    await expect(date).toHaveAttribute("min", "2027-02-09");
    await expect(date).toHaveAttribute("max", "2027-02-10");
    await date.fill("2027-02-09");
    await date.blur();
    await inspect(page, "form");
    await button(page, "Save second date answer").click();
    await expect(area.getByText("2027-02-09", { exact: true })).toBeVisible();
    await page.reload();
    await expect(area).toContainText("Yes, we met again");
    await expect(page.getByText("Unsure", { exact: true })).toBeVisible();
    await inspect(page, "saved");
    expect((await d.get(path)).second_attendance).toBeNull();
    await button(page, "Edit second date").click();
    await page.getByLabel("Not yet", { exact: true }).check();
    await button(page, "Cancel").click();
    await expect(area).toContainText("2027-02-09");
    await button(page, "Forget second date").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Forget second date" })
      .click();
    await expect(button(page, "Add second date check-in")).toBeVisible();
    await page.reload();
    await expect(button(page, "Add second date check-in")).toBeVisible();
    await expect(area).not.toContainText("2027-02-09");
    expect(await a.get(path)).toMatchObject({
      again: "unsure",
      met_on: "2027-02-08",
      second_attendance: null,
      second_met_on: null,
    });
    // A different tab moves the first date to today. The stale form must
    // disappear without hiding the member's corrected first meeting.
    await button(page, "Add second date check-in").click();
    await page.getByLabel("Not yet", { exact: true }).check();
    await a.post(path, {
      expected_revision: (await a.get(path)).revision,
      action: "attendance",
      attendance: "yes",
      met_on: "2027-02-10",
    });
    await button(page, "Save second date answer").click();
    await expect(page.getByText("(STALE)", { exact: true })).toBeVisible();
    await expect(area).toHaveCount(0);
    await expect(page.getByText("2027-02-10", { exact: true })).toBeVisible();
    await expect(button(page, "Edit attendance")).toBeVisible();
  } finally {
    await stop(web);
  }
});
