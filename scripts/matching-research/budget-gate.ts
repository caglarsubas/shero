import type { prepare } from "./benchmark-adaptive";
import type { staffingWorld } from "./adaptive-fixtures";
import type { predictor } from "./downstream-model";
import { scoreOpening } from "./downstream-sample";
import type { Opening } from "./review-budget";
import type { ShiftGate } from "./review-safeguards";
import { shiftExposure } from "./shift-protection";

// Only stable IDs and current evidence cross this boundary. The staffing
// controller has already verified the saved slot, local claims and roster.
export function budgetGate(
  pool: ReturnType<typeof staffingWorld>,
  study: ReturnType<typeof prepare>,
  predict: ReturnType<typeof predictor>,
  decide: (o: Opening) => boolean,
): ShiftGate {
  return (s, ordinary, extra, offered) => {
    const recipient = (i: number) => {
      const id = s.ids[i];
      return {
        id,
        arrival: pool.w.tape.arrival[id],
        oneWindow: pool.w.context[id].constrained,
        offered: offered[i],
      };
    };
    return scoreOpening(pool, study, (features, week) =>
      decide({
        week,
        risk: predict(features),
        recipients: [recipient(extra.a), recipient(extra.b)],
        affected: shiftExposure(s, ordinary, extra).affected.map(
          (i) => s.ids[i],
        ),
      }),
    )(s, ordinary, extra, offered);
  };
}
