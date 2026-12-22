import { z } from "zod";

// The rehearsal accepts opaque request coordinates only. No media content,
// URLs, member details or external delivery channel are supported.
const request = z.strictObject({
  revision: z.uuid(),
  attempt: z.uuid(),
  surface: z.enum(["profile", "chat", "coaching"]),
});
export type ImageRequest = z.infer<typeof request>;
export type ImageMode = "clean" | "pending" | "timeout" | "match" | "reject";

export const imageReceipt = request.extend({
  provider: z.literal("synthetic-image-v1"),
  simulated: z.literal(true),
  moderation: z.enum(["approved", "rejected"]),
  comparison: z.enum(["clear", "match"]),
});

export function simulateImageCheck(input: ImageRequest, mode: ImageMode) {
  const coordinate = request.parse(input);
  if (mode === "timeout" || mode === "pending") return null;
  if (mode !== "clean" && mode !== "match" && mode !== "reject")
    throw Error("INVALID_IMAGE_SCENARIO");
  return imageReceipt.parse({
    ...coordinate,
    simulated: true,
    provider: "synthetic-image-v1",
    moderation: mode === "reject" ? "rejected" : "approved",
    comparison: mode === "match" ? "match" : "clear",
  });
}

// A fake destination acknowledges the same opaque ticket on a retry.
// The database records the simulated delivery atomically with its receipt.
export function simulatedDesk(id: string) {
  return { id: z.uuid().parse(id), destination: "synthetic-desk" as const };
}
