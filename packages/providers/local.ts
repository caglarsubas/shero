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
    auth: (actor: string) =>
      /^(?:[A-J]|reviewer|support|safety|organizer)$/.test(actor),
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
