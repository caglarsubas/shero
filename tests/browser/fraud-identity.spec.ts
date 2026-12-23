import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { reset, apiFor } from "../helpers";
import { connect } from "../connect";
import { dispatchContact } from "../../packages/db/contact";
import { startWeb, stop, login, url } from "../services";
import { pool } from "../../packages/db/core";

test("CAP-171 review an authorized fixture, cancel and refuse stale identity evidence", async ({
  page,
  browserName,
}) => {
  await reset();
  const web = await startWeb();
  try {
    await mkdir(".local/m26", { recursive: true });
    const { a, d, id } = await connect();
    const [selected] = (
      await d.post(`connections/${id}/messages`, {
        text: "I use my friend’s profile.",
      })
    ).messages;
    await dispatchContact();
    const report = await a.post("safety/reports", {
      category: "impersonation",
      connection_id: id,
      message_ids: [selected.id],
    });
    await apiFor("safety").post(`operations/cases/${report.id}`, {
      action: "acknowledge",
      expected_revision: 0,
    });
    await login(page.request, "safety");
    await page.goto(`${url}/home`);
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Open case");
    const review = page.getByRole("region", { name: "Evidence review" });
    await expect(review).toContainText("No images or identity details");
    expect(
      (await pool.query("SELECT FROM safety_identity_checks")).rowCount,
    ).toBe(0);
    await click("Run simulated recheck");
    await expect(review).toContainText("Simulated verification is current");
    await review.getByLabel("Supporting evidence").selectOption("1");
    await review.getByLabel("Reviewed finding").selectOption("impersonation");
    await review.getByLabel("Proportionate action").selectOption("suspend");
    await click("Review decision");
    await expect(review).toContainText("All sessions end");
    await page.screenshot({
      path: `.local/m26/${browserName}-impersonation.png`,
    });
    await click("Edit");
    expect((await d.get("me/safety")).actions).toEqual([]);
    await click("Review decision");
    await pool.query(
      "UPDATE permissions SET allowed=false WHERE member_id=$1 AND purpose='verification'",
      [d.owner],
    );
    await click("Apply decision");
    await expect(review.getByRole("alert")).toContainText(
      "Decision unavailable",
    );
    expect((await d.get("me/safety")).actions).toEqual([]);
    expect((await a.get("me/connections")).connections[0].closed).toBe(false);
    await page.screenshot({ path: `.local/m26/${browserName}-stale.png` });
  } finally {
    await stop(web);
  }
});
