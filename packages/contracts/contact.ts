import { z } from "zod";

export const sendMessage = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine(
      (value) =>
        !Array.from(value).some(
          (ch) =>
            ch.charCodeAt(0) < 32 && ch !== "\n" && ch !== "\r" && ch !== "\t",
        ) && !/[\uD800-\uDFFF]/u.test(value),
    ),
});

export type Chat = {
  id: string;
  partner: string;
  messages: {
    id: string;
    mine: boolean;
    text: string;
    sent_at: string;
    pending: boolean;
  }[];
};

export type History = {
  connections: {
    id: string;
    partner: string;
    opened_at: string;
    closed: boolean;
  }[];
};
