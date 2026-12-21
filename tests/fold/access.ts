import { expect, type Page } from "@playwright/test";
import { accessJourney } from "../access-journey";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runAccess(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const dialog = page.getByRole("dialog");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const tap = (name: string) => touch(button(name));
  const record = async (name: string, label: string) => {
    await expect(dialog).toContainText(label);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await capture(page, name);
  };
  return accessJourney(async (stage) => {
    if (stage === "recover") {
      await page.goto(`${url}/join`);
      await tap("Recover account");
      await expect(dialog.getByLabel("Fictional member")).toHaveValue("A");
      await record("request", "Recover your account");
      await tap("Request recovery link");
      await record("inbox", "Check your simulated inbox");
      await tap("Open simulated link");
      await record("recover", "Sign in on this device?");
      await tap("Recover and sign in");
      await record("account", "Active devices");
    } else if (stage === "revoke") {
      await page.reload();
      await expect(button("Sign out device")).toBeVisible();
      await button("Sign out device").scrollIntoViewIfNeeded();
      await record("devices", "Active devices");
      await tap("Sign out device");
      await record("signout", "Sign out this device?");
      await tap("Confirm sign-out");
      await record("revoked", "Device signed out");
      await touch(dialog.getByRole("button", { name: "Done", exact: true }));
      await expect(button("Sign out device")).toHaveCount(0);
    } else {
      await tap("Change phone");
      await record("current", "Check your current phone");
      await tap("Confirm current phone");
      await record("replacement", "Verify your new phone");
      await tap("Verify new phone");
      await record("changed", "Phone changed");
      await touch(dialog.getByRole("button", { name: "Done", exact: true }));
      const report = button("Report unfamiliar activity");
      await report.evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      await record("history", "Sign-in history");
      await tap("Report unfamiliar activity");
      await tap("Report sign-in");
      await dialog.getByText(/Report saved/).scrollIntoViewIfNeeded();
      await record("reported", "Report saved");
    }
  });
}
