import type { Fact, Field } from "../contracts/interview";

export const runningDifference =
  "You enjoy running at different points in the week. Would you rather run together or each keep your own routine?";

// The permission preview and the pair writer have one vocabulary. The latter
// still requires both people to approve the same wording independently.
export function sharedReason(field: Field, wording: string) {
  const caption = wording.replace(/\.$/, "");
  if (
    field === "relationship_intent" &&
    caption === "I’m looking for a committed relationship"
  )
    return "You both want a committed relationship.";
  if (field === "planning" && caption === "I like to plan ahead")
    return "You both like to plan ahead.";
  if (field === "running_day") {
    if (caption === "I enjoy weekend runs")
      return "You both enjoy weekend runs.";
    if (caption === "I enjoy weekday runs")
      return "You both enjoy weekday runs.";
  }
  return null;
}

export function reasonChoice(f: Fact) {
  if (
    !f.confirmed ||
    !f.can_match ||
    !f.use_for_matching ||
    f.private_only ||
    f.uncertain ||
    !f.suggested_wording
  )
    return null;
  const reason = sharedReason(f.field, f.suggested_wording);
  return reason ? { wording: f.suggested_wording, reason } : null;
}
