import type { Candidate } from "../contracts/interview";
import { supportedClaims, type Topic } from "../domain/interview";

export interface Extractor {
  readonly version: string;
  extract(source: string, turnId: string, topic?: Topic): Candidate[];
}

export const scriptedExtractor: Extractor = {
  version: "local-text-v1",
  extract: supportedClaims,
};
