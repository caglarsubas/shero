import { expect, type Page } from "@playwright/test";
import { poolJourney } from "../pool-journey";
import { url } from "../services";
import type { Fixture } from "./journey";

export async function runPool(
  page: Page,
  { touch, capture }: Pick<Fixture, "touch" | "capture">,
) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function choose(actor: "reviewer" | "D") {
    await touch(page.getByText("Try another local account", { exact: true }));
    const select = page.getByLabel("Fictional session");
    await select.selectOption(actor);
    await expect(select).toHaveValue(actor);
    await touch(button("Open session"));
    if (actor === "reviewer") await touch(button("Confirm staff access"));
    await expect(button(actor === "D" ? "Member D" : actor)).toBeVisible();
  }
  async function signOut(actor: "reviewer" | "Member A") {
    await touch(button(actor));
    await touch(button("Sign out"));
    await expect(button("Start as member A")).toBeVisible();
  }
  const main = page.locator("main");
  const panel = page.getByRole("region", { name: "DC pool", exact: true });
  return poolJourney(async (shot) => {
    switch (shot) {
      case "pool":
      case "capacity":
      case "one-sided": {
        if (shot === "pool") {
          // A reset invalidates the original test-host cookie.
          await page.goto(`${url}/join`);
          await choose("reviewer");
        } else await touch(button("Refresh"));
        const coverage = shot === "one-sided" ? "4/7" : "6/7";
        for (const [label, value] of [
          ["Eligible", coverage],
          ["Explainable", coverage],
          ["This batch", shot === "pool" ? "6/7" : "2/7"],
        ]) {
          await expect(
            panel.getByText(label, { exact: true }).locator(".."),
          ).toContainText(value);
        }
        const zero = panel.getByText(
          shot === "one-sided"
            ? /3 of 7 with no options/
            : /1 of 7 with no options/,
        );
        await expect(zero).toBeVisible();
        await expect(panel).not.toContainText(/ROUTE-X|30 minutes|weeknights/);
        await panel.evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        await expect(zero).toBeInViewport();
        await expect(
          panel.getByText("This batch", { exact: true }),
        ).toBeInViewport();
        break;
      }
      case "reviewed": {
        await signOut("reviewer");
        await touch(button("Start as member A"));
        await touch(
          page.getByRole("link", { name: "View introduction", exact: true }),
        );
        await expect(
          page.getByRole("heading", { name: "Would you like to meet?" }),
        ).toBeVisible();
        const card = page.getByRole("article", { name: "Member D’s card" });
        await expect(card).toContainText("What you share");
        await expect(card).not.toContainText(/ROUTE-X|30 minutes|DC pool/);
        await card.evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        await expect(card).toBeInViewport();
        break;
      }
      case "closed-a":
      case "closed-d": {
        if (shot === "closed-a") await page.reload();
        else {
          await signOut("Member A");
          await choose("D");
        }
        const title = page.getByRole("heading", {
          name: "This introduction has closed.",
          exact: true,
        });
        await expect(title).toBeVisible();
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        await expect(title).toBeInViewport();
        await expect(
          button(shot === "closed-a" ? "Member A" : "Member D"),
        ).toBeVisible();
        await expect(main).not.toContainText(
          /Member [AD]\b|30 minutes|ROUTE-X|DC pool|Why this introduction\?|I’d like to meet/,
        );
        await expect(
          page
            .getByRole("link", { name: "Safety Center", exact: true })
            .first(),
        ).toBeVisible();
        break;
      }
    }
    await capture(page, shot);
  });
}
