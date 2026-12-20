import { verificationReceipt, verificationVersion } from "../contracts/setup";
import { syntheticProviders } from "./local";

export { verificationVersion };
export function simulatedChecks(
  receipt_id: string,
  actor: string,
  attempt: number,
  media_version = 1,
) {
  // A's first fixture exercises failure. The member cannot choose a result,
  // supply an identity, override the decision or submit verification media.
  const check = syntheticProviders().verify(
    actor === "A" && attempt === 1 ? "retry" : "match",
  );
  return verificationReceipt.parse({
    receipt_id,
    provider: verificationVersion,
    attempt,
    media_version,
    simulated: check.simulated,
    account: "pass",
    adult: "pass",
    photo: check.scenario === "retry" ? "failed_capture" : "pass",
  });
}
