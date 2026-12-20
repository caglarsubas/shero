import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { sweepProposals } from "../packages/db/proposals";
import { offered } from "./connect";
import { advance } from "./helpers";

export const deadlineSteps = [
  [
    "offer-deadline",
    "In the fresh fixture, start as A and open View introduction. Check the date and time, member D’s card, the supported reasons and how to reach the decision.",
  ],
  [
    "offer-actions",
    "Follow Review my decision. Check that you can say yes, pass, block or report. Do not answer yet.",
  ],
  [
    "offer-pass",
    "Open Pass. Verify the private reason is optional and Cancel is available. Leave the dialog open without confirming.",
  ],
  [
    "offer-return",
    "Background the app, then return. Check that the dialog closed, no answer was sent and you can review the same decision with the original deadline.",
  ],
  [
    "offer-yes",
    "Follow Review my decision again. Choose I’d like to meet once. Check that the answer is saved privately, the deadline remains visible, withdrawal is possible and no chat opened.",
  ],
  [
    "offer-expired",
    "Return to the app at the exact deadline. Verify neutral closure, no card or previous answer, no chat and a link to Safety Center. Reload and check again.",
  ],
] as const;
export type DeadlineStep = (typeof deadlineSteps)[number][0];

// Advance only after the operator has put the app in the background.
// No screenshots while another app or the launcher might be visible.
export async function expireWhileAway(
  ask: (question: string) => Promise<string>,
  expire: () => Promise<void>,
) {
  const input = await ask(
    "Background the app now. Keep it there and type away to reach the deadline. ",
  );
  if (input.trim() !== "away") throw Error("Expiry cancelled");
  await expire();
}

// Start from a freshly reset fixed-clock test database. The same controlled
// minute is exercised with Safari, the Android WebView and desktop WebKit.
export async function deadlineJourney() {
  const { a, d, proposal } = await offered();
  await advance(48 * 3600 - 60);
  const path = `proposals/${proposal.id}` as const;
  const before = await d.get(path);
  expect(Date.parse(before.expires_at) - Date.parse(before.server_time)).toBe(
    60000,
  );
  expect(before.card?.actor).toBe("A");
  expect(before.accepted).toBe(false);
  return {
    deadline: before.expires_at,
    async expire() {
      await advance(60);
      await sweepProposals();
      await sweepProposals();
    },
    async check(step: DeadlineStep) {
      const closed = step === "offer-expired";
      const [self, other] = await Promise.all([a.get(path), d.get(path)]);
      if (closed) {
        expect(self.server_time).toBe(before.expires_at);
        expect(self).toMatchObject({
          state: "closed",
          card: null,
          own_card: null,
          accepted: false,
          connection_id: null,
          change_checks: [],
          used_changes: [],
        });
        expect(other).toEqual(self);
      } else {
        expect(self).toMatchObject({
          state: "open",
          card: { actor: "D" },
          connection_id: null,
          accepted: step === "offer-yes",
          expires_at: before.expires_at,
        });
        // A's private decision must not change D's view in any way.
        expect(other).toEqual(before);
      }
      const { rows } = await pool.query(`SELECT close_reason,
        (SELECT count(*)::int FROM member_slots) slots,
        (SELECT count(*)::int FROM decisions) decisions,
        (SELECT count(*)::int FROM connections) connections
        FROM proposals`);
      expect(rows).toEqual([
        {
          close_reason: closed ? "expired" : null,
          slots: closed ? 0 : 2,
          decisions: closed || step === "offer-yes" ? 1 : 0,
          connections: 0,
        },
      ]);
    },
  };
}
