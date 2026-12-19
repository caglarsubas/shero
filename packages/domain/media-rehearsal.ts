import { z } from "zod";

// Market guide §11. One in-memory exercise with harmless tokens only.
// No production call path, uploaded bytes, external storage or network.
const location = z.enum(["origin", "mirror", "preview", "archive"]);
const placeholder = z.enum(["circle", "square", "triangle"]);
const at = z.iso.datetime();
const drill = z.strictObject({
  synthetic: z.literal(true),
  request: z.strictObject({
    id: z.string().regex(/^request-[1-9][0-9]{0,4}$/),
    received_at: at,
    target: location,
  }),
  inventory: z
    .array(z.strictObject({ location, placeholder }))
    .min(1)
    .max(4)
    .refine(
      (rows) => new Set(rows.map((row) => row.location)).size === rows.length,
    ),
  steps: z.array(
    z.discriminatedUnion("action", [
      z.strictObject({ action: z.literal("escalate"), at }),
      z.strictObject({ action: z.literal("review"), at, valid: z.boolean() }),
      z.strictObject({ action: z.literal("remove"), at, location }),
    ]),
  ),
  checked_at: at,
});

type Location = z.infer<typeof location>;
type Result =
  | "received"
  | "escalated"
  | "accepted"
  | "declined"
  | "removed"
  | "unrelated"
  | "duplicate"
  | "needs_review";
type Entry = { result: Result; at: string; location: Location | null };
const hours48 = 48 * 60 * 60 * 1000;

export function rehearseMediaRemoval(input: unknown) {
  const parsed = drill.safeParse(input);
  if (!parsed.success) throw new Error("INVALID_SYNTHETIC_METADATA");
  const { request, inventory, steps, checked_at } = parsed.data;
  const target = inventory.find((row) => row.location === request.target);
  if (!target) throw new Error("UNKNOWN_PLACEHOLDER");
  const copies = inventory
    .filter((row) => row.placeholder === target.placeholder)
    .map((row) => row.location);
  const pending = new Set(copies);
  const audit: Entry[] = [
    { result: "received", at: request.received_at, location: target.location },
  ];
  let last = Date.parse(request.received_at);
  const now = Date.parse(checked_at);
  const due = last + hours48;
  let escalated = false;
  let accepted: boolean | undefined;
  let completed: string | null = null;
  for (const event of steps) {
    const instant = Date.parse(event.at);
    if (instant < last || instant > now) throw new Error("INVALID_TIMELINE");
    last = instant;
    let result: Result;
    switch (event.action) {
      case "escalate":
        result = escalated ? "duplicate" : "escalated";
        escalated = true;
        break;
      case "review":
        if (!escalated) throw new Error("ESCALATION_REQUIRED");
        if (accepted !== undefined && accepted !== event.valid)
          throw new Error("CONFLICTING_REVIEW");
        result =
          accepted !== undefined
            ? "duplicate"
            : event.valid
              ? "accepted"
              : "declined";
        accepted = event.valid;
        break;
      case "remove":
        if (!accepted) result = "needs_review";
        else if (!copies.includes(event.location)) result = "unrelated";
        else if (!pending.delete(event.location)) result = "duplicate";
        else {
          result = "removed";
          if (!pending.size) completed = event.at;
        }
        break;
    }
    audit.push({
      result,
      at: event.at,
      location: "location" in event ? event.location : null,
    });
  }
  if (now < last) throw new Error("INVALID_TIMELINE");
  // Start the rehearsal clock at intake. Delayed review and retries cannot
  // move the due time. Emit one proof only after every known copy is gone.
  const due_at = new Date(due).toISOString();
  const receipt = completed
    ? {
        request_id: request.id,
        locations: copies,
        completed_at: completed,
        due_at,
        within_window: Date.parse(completed) <= due,
      }
    : null;
  return {
    simulation: true,
    state: receipt
      ? "complete"
      : accepted === false
        ? "declined"
        : accepted
          ? "removing"
          : escalated
            ? "review"
            : "intake",
    pending: accepted ? [...pending] : [],
    deadline: removalDeadline(receipt, accepted, now, due),
    due_at,
    receipt,
    audit,
  } as const;
}

function removalDeadline(
  receipt: { within_window: boolean } | null,
  accepted: boolean | undefined,
  now: number,
  due: number,
) {
  if (accepted === false) return "excluded";
  if (receipt) return receipt.within_window ? "met" : "missed";
  return now > due ? "past_due" : now === due ? "due" : "open";
}
