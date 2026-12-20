import { expect, type Locator, type Page } from "@playwright/test";
import { deadlineJourney, type DeadlineStep } from "./deadline-journey";
import { reset } from "./helpers";

interface OfferDriver {
  signIn: (page: Page, actor: "A") => Promise<void>;
  touch: (item: Locator) => Promise<void>;
  interruptOffer: (
    page: Page,
    whileAway?: () => Promise<void>,
  ) => Promise<Page>;
  capture: (
    page: Page,
    step: DeadlineStep,
    controls: string[],
    target?: Locator,
  ) => Promise<void>;
  pass: (page: Page, message: string) => void;
}

// Both the paired rehearsal and the USB host must prove the same private
// decision and server-side expiry even when the browser handle changes.
export async function expiringOffer(p: Page, driver: OfferDriver) {
  const { signIn, touch, interruptOffer } = driver;
  const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
  const link = (page: Page, name: string) =>
    page.getByRole("link", { name, exact: true });
  await reset();
  const journey = await deadlineJourney();
  function controls() {
    const main = p.locator("main");
    const heading = main.locator("h1");
    const decision = link(p, "Review my decision");
    const accept = button(p, "I’d like to meet");
    const deadline = main.locator("time").first();
    return { main, heading, decision, accept, deadline };
  }
  let { main, heading, decision, accept, deadline } = controls();
  async function checkpoint(
    step: DeadlineStep,
    names: string[],
    target?: Locator,
  ) {
    await journey.check(step);
    await driver.capture(p, step, names, target);
  }
  await signIn(p, "A");
  await touch(link(p, "View introduction"));
  await expect(heading).toHaveText("Would you like to meet?");
  await expect(deadline).toHaveAttribute("datetime", journey.deadline);
  await expect(main.getByRole("article", { name: /Member D/ })).toBeVisible();
  await checkpoint("offer-deadline", ["Review my decision"], heading);
  await touch(decision);
  await expect(accept).toBeInViewport();
  await expect(button(p, "Pass")).toBeVisible();
  await checkpoint("offer-actions", [
    "I’d like to meet",
    "Pass",
    "Report",
    "Block",
  ]);
  driver.pass(
    p,
    "opens the reviewed card and reaches the private decision without recording an answer",
  );
  await touch(button(p, "Pass"));
  const dialog = p.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("Pass on this introduction?");
  await expect(dialog.getByRole("combobox")).toHaveValue("");
  await checkpoint("offer-pass", ["Pass", "Cancel"]);
  p = await interruptOffer(p);
  ({ main, heading, decision, accept, deadline } = controls());
  await expect(heading).toHaveText("Would you like to meet?");
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription(/No answer was sent/);
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(deadline).toHaveAttribute("datetime", journey.deadline);
  // Check the real return position before any capture can move the page.
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(deadline).toBeInViewport({ ratio: 1 });
  await expect(main.getByText(/No answer was sent/)).toBeInViewport({
    ratio: 1,
  });
  await checkpoint("offer-return", ["Review my decision", "Pass"]);
  driver.pass(
    p,
    "dismisses an unconfirmed pass, rechecks the card and restores focus without sending a decision",
  );
  await touch(decision);
  await touch(accept);
  await expect(heading).toHaveText("Your answer is saved");
  await expect(deadline).toHaveAttribute("datetime", journey.deadline);
  await expect(main.getByLabel("Message", { exact: true })).toHaveCount(0);
  await checkpoint("offer-yes", ["Withdraw"], heading);
  p = await interruptOffer(p, journey.expire);
  ({ main, heading } = controls());
  await expect(heading).toHaveText("This introduction has closed.");
  await expect(heading).toBeFocused();
  driver.pass(
    p,
    "returns from an interruption at the deadline with focus on neutral closure",
  );
  for (const reload of [false, true]) {
    if (reload) await p.reload();
    await expect(heading).toHaveText("This introduction has closed.", {
      timeout: 10000,
    });
    await expect(main.getByRole("article")).toHaveCount(0);
    await expect(main).not.toContainText(
      /Member D|Your answer is saved|private yes|30 minutes|declined|expired/i,
    );
    await expect(button(p, "Withdraw")).toHaveCount(0);
    await expect(main.getByLabel("Message", { exact: true })).toHaveCount(0);
    await expect(link(p, "Safety Center")).toBeVisible();
  }
  await checkpoint(
    "offer-expired",
    ["Safety Center", "Check my readiness"],
    heading,
  );
  driver.pass(
    p,
    "one private yes stays hidden from D and neutral closure survives reload at exactly 48 hours",
  );
  return p;
}
