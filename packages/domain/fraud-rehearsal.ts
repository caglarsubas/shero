import { z } from "zod";

// Market guide §11 fixture only. The alphabet, timestamps and review codes
// cannot represent an address, free-form evidence or a delivery instruction.
// No runtime service imports this module. All state lasts for one exercise.
const person = z.enum(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]);
type Person = z.infer<typeof person>;
const instant = z.iso.datetime();
const exchange = z
  .strictObject({
    from: person,
    to: person,
    at: instant,
    state: z.enum(["received", "queued", "suppressed"]),
  })
  .refine((row) => row.from !== row.to);
const channel = z.enum(["email", "text", "other"]);
const decision = z
  .strictObject({
    case_id: z.string().regex(/^case-[1-9][0-9]{0,4}$/),
    kind: z.enum(["fraud_ban", "other_ban", "block", "unconfirmed_report"]),
    subject: person,
    initiated_at: instant,
    reviewed_at: instant,
    approved: z.boolean(),
    permissions: z
      .array(z.strictObject({ member: person, channel, consent: z.boolean() }))
      .refine(
        (rows) => new Set(rows.map((r) => r.member)).size === rows.length,
      ),
    delays: z
      .array(
        z.strictObject({
          member: person,
          reference: z.string().regex(/^delay-[1-9][0-9]{0,4}$/),
          until: instant,
        }),
      )
      .refine(
        (rows) => new Set(rows.map((r) => r.member)).size === rows.length,
      ),
  })
  .refine((row) => Date.parse(row.reviewed_at) >= Date.parse(row.initiated_at));
const rehearsal = z.strictObject({
  synthetic: z.literal(true),
  exchanges: z.array(exchange),
  reviews: z.array(decision),
});

type AuditEntry = {
  case_id: string;
  reviewed_at: string;
  member: Person | null;
  result:
    | "excluded"
    | "no_recipient"
    | "duplicate"
    | "needs_approval"
    | "no_permission"
    | "delayed"
    | "recorded";
  delay_reference: string | null;
  delay_until: string | null;
  deadline: "open" | "due" | "past_due";
};

const checklist = [
  "fraud_warning",
  "money_and_financial_details_warning",
  "support_contact",
  "prevention_information",
] as const;
type MockReceipt = {
  case_id: string;
  recipient: Person;
  profile: Person;
  last_exchange_at: string;
  review_due_at: string;
  channel: z.infer<typeof channel>;
  checklist: typeof checklist;
};

// The receipt condition is directional. Once it is met, use the latest
// completed exchange in either direction, independent of input order.
function recipients(
  history: z.infer<typeof exchange>[],
  subject: Person,
  cutoff: number,
) {
  const received = new Set<Person>();
  const latest = new Map<Person, number>();
  for (const entry of history) {
    const at = Date.parse(entry.at);
    if (entry.state !== "received" || at >= cutoff) continue;
    if (entry.from !== subject && entry.to !== subject) continue;
    const other = entry.from === subject ? entry.to : entry.from;
    if (entry.from === subject) received.add(other);
    latest.set(other, Math.max(at, latest.get(other) ?? -Infinity));
  }
  return [...received].sort().map((member) => ({
    member,
    last: new Date(latest.get(member) as number).toISOString(),
  }));
}

export function rehearseFraudNotices(input: unknown) {
  const parsed = rehearsal.safeParse(input);
  if (!parsed.success) throw new Error("INVALID_SYNTHETIC_METADATA");
  const { exchanges, reviews } = parsed.data;
  const receipts: MockReceipt[] = [];
  const audit: AuditEntry[] = [];
  const known = new Map<string, string>();
  const recorded = new Set<string>();
  for (const review of reviews) {
    const { case_id, subject, kind, initiated_at, reviewed_at } = review;
    const identity = JSON.stringify([kind, subject, initiated_at]);
    if (known.has(case_id) && known.get(case_id) !== identity)
      throw new Error("CONFLICTING_CASE");
    known.set(case_id, identity);
    const start = Date.parse(initiated_at);
    const now = Date.parse(reviewed_at);
    // The 24-hour clock is a scenario parameter, independent of proposal
    // windows. A supplied hold is logged separately and never rewrites it.
    const due = start + 24 * 3600000;
    function log(result: AuditEntry["result"], member: Person | null = null) {
      const delay = review.delays.find((item) => item.member === member);
      audit.push({
        case_id,
        member,
        result,
        reviewed_at,
        deadline: now < due ? "open" : now === due ? "due" : "past_due",
        delay_reference: delay?.reference ?? null,
        delay_until: delay?.until ?? null,
      });
    }
    if (kind !== "fraud_ban") {
      log("excluded");
      continue;
    }
    const affected = recipients(exchanges, subject, start);
    if (!affected.length) log("no_recipient");
    for (const { member, last } of affected) {
      const key = `${case_id}/${member}`;
      const permission = review.permissions.find(
        (item) => item.member === member,
      );
      const hold = review.delays.find((item) => item.member === member);
      if (recorded.has(key)) log("duplicate", member);
      else if (!review.approved) log("needs_approval", member);
      else if (hold && Date.parse(hold.until) > now) log("delayed", member);
      else if (!permission?.consent) log("no_permission", member);
      else {
        recorded.add(key);
        receipts.push({
          case_id,
          recipient: member,
          profile: subject,
          last_exchange_at: last,
          review_due_at: new Date(due).toISOString(),
          channel: permission.channel,
          checklist,
        });
        log("recorded", member);
      }
    }
  }
  return { simulation: true, deliveries: 0, receipts, audit } as const;
}
