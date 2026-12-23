import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { decoderIdentity } from "./fold/mic-decoder";

test("Microphone receipts require the running recognizer before and after a test", async () => {
  const root = await mkdtemp(join(tmpdir(), "shero-pin-"));
  const pin = "9".repeat(64);
  const messages: string[] = [];
  let answer = pin;
  const server = createServer({ allowHalfOpen: true }, (stream) => {
    let request = "";
    stream.on("data", (data) => {
      request += data.toString("utf8");
    });
    stream.on("end", () => {
      messages.push(request);
      stream.end(answer);
    });
  });
  try {
    await expect(decoderIdentity(root, pin)).rejects.toThrow("DECODER_OFFLINE");
    server.listen(join(root, "decoder.sock"));
    await once(server, "listening");
    await expect(decoderIdentity(root, pin)).resolves.toBe(pin);
    for (answer of ["", "a".repeat(64), pin.slice(0, 63)]) {
      await expect(decoderIdentity(root, pin)).rejects.toThrow(
        "UNEXPECTED_DECODER",
      );
    }
    await expect(decoderIdentity(root, "oops")).rejects.toThrow(
      "INVALID_DECODER_PIN",
    );
    expect(messages).toEqual(Array(4).fill("SHERO_DECODER_ID_V1"));
  } finally {
    server.close();
    await rm(root, { recursive: true, force: true });
  }
});
