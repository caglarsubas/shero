// A one-way handoff to an already open conversation. No chat text is ever
// returned to the assistant or persisted while switching tasks.
type Recipient = (id: string, opener: string) => boolean;
let recipient: Recipient | undefined;
export function receiveDraft(accept: Recipient) {
  recipient = accept;
  return () => {
    if (recipient === accept) recipient = undefined;
  };
}
export function offerDraft(id: string, opener: string) {
  return recipient?.(id, opener) ?? false;
}
