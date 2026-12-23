import { createConnection } from "node:net";
import { join } from "node:path";

// The test service answers this short control frame before the PCM parser.
// This handshake never starts a recording or runs a transcription.
export async function decoderIdentity(directory: string, expected: string) {
  if (!/^[a-f0-9]{64}$/.test(expected)) throw Error("INVALID_DECODER_PIN");
  return new Promise<string>((resolve, reject) => {
    const socket = createConnection({
      path: join(directory, "decoder.sock"),
      allowHalfOpen: true,
      signal: AbortSignal.timeout(3000),
    });
    let response = "";
    socket.setEncoding("ascii");
    socket.once("connect", () => socket.end("SHERO_DECODER_ID_V1"));
    socket.on("data", (part) => {
      response += part;
      if (response.length > 64)
        socket.destroy(new Error("INVALID_DECODER_REPLY"));
    });
    socket.once("error", () => reject(new Error("DECODER_OFFLINE")));
    socket.once("end", () => {
      if (response === expected) resolve(expected);
      else reject(new Error("UNEXPECTED_DECODER"));
    });
    socket.once("close", () => reject(new Error("DECODER_CLOSED")));
  });
}
