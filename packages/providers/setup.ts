import { verificationReceipt } from "../contracts/setup";
import { syntheticProviders } from "./local";

export const verificationVersion = "synthetic-checks-v1";
export function simulatedChecks(
  receipt_id: string,
  actor: string,
  attempt: number,
) {
  // A's first fixture exercises failure. The member cannot choose a result,
  // supply an identity, override the decision or submit verification media.
  const check = syntheticProviders().verify(
    actor === "A" && attempt === 1 ? "retry" : "match",
  );
  return verificationReceipt.parse({
    receipt_id,
    simulated: check.simulated,
    account: "pass",
    adult: "pass",
    photo: check.scenario === "retry" ? "failed_capture" : "pass",
  });
}
