import type { Community, Checks, Photo } from "../contracts/setup";

export const groupName = "District Walks";
export const approvedWording = "I’m part of District Walks.";

// One explicitly nonsensitive fictional group. Never derive identity, intent
// or compatibility from an invitation or an unapproved self-claim.
export function communityUses(a: Community, b: Community) {
  const members =
    a.status === "joined" &&
    b.status === "joined" &&
    a.name === groupName &&
    b.name === groupName;
  return {
    matching: members && a.matching && b.matching,
    disclosure: members && a.sharing && b.sharing ? approvedWording : null,
  };
}

export function checksFor(photos: Photo[], kinds: string[]): Checks {
  const account = kinds.includes("account"),
    adult = kinds.includes("adult");
  const has_photo = photos.length > 0;
  const photo = has_photo && kinds.includes("photo");
  const shared_photo = photos.some((p) => p.lead && p.share_allowed);
  return {
    account,
    adult,
    photo,
    has_photo,
    shared_photo,
    complete: account && adult && photo && shared_photo,
  };
}
