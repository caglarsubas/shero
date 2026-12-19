import { mkdir } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { member, reset } from "../helpers";
import { input, login, startWeb, stop, url } from "../services";

test("M6 SH-11 support settles a commitment, a budget hold blocks voice, and typed answers survive reload", async ({
  page,
}) => {
  await reset();
  const web = await startWeb();
  try {
    const a = await member("A", false);
    await a.post("interviews", {});
    await login(page.request, "support");
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto(`${url}/home`);
    const panel = page.getByRole("region", { name: "Provider allowance" });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await panel.getByText("Reserve allowance", { exact: true }).click();
    await panel.getByLabel("Reserve cents").fill("16000");
    await button("Save reservation").click();
    await expect(panel).toContainText("$20.00 left");
    await panel.getByText("Settle reservations (1)").click();
    await panel.getByLabel("Final cost in cents").fill("15800");
    await button("Settle reservation").click();
    await expect(panel).toContainText("$22.00 left");
    await panel.getByLabel("Reserve for").selectOption("qa");
    await panel.getByLabel("Reserve cents").fill("400");
    await button("Save reservation").click();
    await expect(panel).toContainText("$18.00 left");
    await page.reload();
    await expect(panel).toContainText(
      "Thresholds reached · $90.00 · $135.00 · $162.00",
    );
    await expect(panel).toContainText(
      "Further work needs a new local owner allocation.",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await mkdir(".local/inspection", { recursive: true });
    await panel.screenshot({ path: ".local/inspection/m6-allowance.png" });
    await login(page.request, "A");
    await page.goto(`${url}/interview`);
    await button("Talk").click();
    await button("Allow simulated voice").click();
    await expect(
      page.getByRole("alert").filter({ hasText: "BUDGET_LIMIT" }),
    ).toContainText("type instead");
    await page.getByLabel("Your answer").fill(input);
    await button("Send answer").click();
    await expect(page.getByText(/Saved answer/)).toBeVisible();
    await button("Finish").click();
    await expect(button("Change a detail")).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "20 minutes", exact: true }),
    ).toBeVisible();
  } finally {
    await stop(web);
  }
});
