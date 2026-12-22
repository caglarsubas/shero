import { draws } from "./simulate";

export type Conditions = "standard" | "tight" | "open";
export type RosterWeek = {
  base: number;
  movable: boolean;
  // Standby is announced in advance. Attendance is observed on the day.
  standby: boolean;
  available: boolean;
};

// Illustrative percentages for the offline staffing experiment.
const rates = {
  standard: { movable: 70, blackout: 35, standby: 75, attendance: 85 },
  tight: { movable: 40, blackout: 60, standby: 50, attendance: 65 },
};

export function reviewRoster(
  index: number,
  weeks: number,
  conditions: Conditions,
): RosterWeek[] {
  if (!Number.isSafeInteger(index) || index < 0)
    throw new Error("INVALID_POOL_INDEX");
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 11)
    throw new Error("INVALID_WEEKS");
  if (conditions === "open")
    return Array.from({ length: weeks }, () => ({
      base: 3,
      movable: true,
      standby: true,
      available: true,
    }));
  if (conditions !== "standard" && conditions !== "tight")
    throw new Error("INVALID_CONDITIONS");

  const rate = rates[conditions];
  // Neither the policy nor the horizon is part of a draw key. The same
  // absences and latent weekly draws apply to both constrained calendars.
  const stream = (name: string) =>
    draws(`shero-review-roster-v1/${name}`, index);
  const absence = stream("absence");
  const mobility = stream("mobility");
  const approval = stream("approval");
  const attendance = stream("attendance");

  // A single two-week block can prevent extra staffing during intake.
  // Seven possible starts keep it inside weeks 1–8 even with a follow-up.
  const blackout = stream("blackout");
  const blocked = blackout(100) < rate.blackout;
  const start = blackout(7);
  return Array.from({ length: weeks }, (_, week) => {
    // Draw even for absent staff or blocked weeks to keep future shocks paired.
    const base = absence(100) < 15 ? 2 : 3;
    const transferable = mobility(100) < rate.movable;
    const approved = approval(100) < rate.standby;
    const present = attendance(100) < rate.attendance;
    const standby = approved && !(blocked && week >= start && week < start + 2);
    return {
      base,
      movable: base === 3 && transferable,
      standby,
      available: standby && present,
    };
  });
}
