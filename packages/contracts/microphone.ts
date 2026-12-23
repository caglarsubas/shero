// One deliberate, uncompressed utterance. No file, history or speaker metadata.
export const rate = 16_000;
export const limitSeconds = 15;
export const maxBytes = rate * 2 * limitSeconds;
export const minBytes = 3_200;
export const micMime = "application/octet-stream";
