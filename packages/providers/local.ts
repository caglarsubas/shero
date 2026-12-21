import { createHash } from "node:crypto";

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

// A closed set of in-process fixtures. No provider receives an address,
// credential, URL, socket or external client.
export function syntheticProviders() {
  const inbox = new Map<string, string>();
  const photos = new Map<string, string>();
  return {
    // The rehearsal uses a fixed identity directory. Never trust a role
    // asserted by the browser, or upgrade a known member into a staff role.
    auth: (actor: string) => {
      if (/^[A-J]$/.test(actor)) return "member";
      if (actor === "reviewer2") return "reviewer";
      if (actor === "backup") return "safety";
      return ["reviewer", "support", "safety", "organizer"].includes(actor)
        ? actor
        : null;
    },
    transcribe: (sample: "yes" | "no" | "noise") =>
      sample === "noise" ? null : sample,
    speak: (phrase: string) => ({
      simulated: true,
      characters: Array.from(phrase).length,
    }),
    verify: (scenario: "match" | "retry") => ({ simulated: true, scenario }),
    photo: (id: string) => {
      photos.set(id, "synthetic-silhouette");
      return photos.get(id);
    },
    payment: () => ({ charged_cents: 0, enabled: false }),
    notify: (eventId: string, permission: boolean) => {
      if (permission) inbox.set(eventId, "You have an update from Shero.");
    },
    inbox,
    outbound: () => {
      throw new Error("OUTBOUND_DISABLED");
    },
  };
}
