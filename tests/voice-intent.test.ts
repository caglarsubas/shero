import { expect, test } from "vitest";
import { reviewKind } from "../packages/providers/ask-scope";

test.each([
  ["Could folks tell that I jog?", "read"],
  ["Could folks tell how far I travel?", "read"],
  ["Is my jogging visible?", "read"],
  ["Is my travel limit visible?", "read"],
  ["What would someone see about my running on Route X?", "private"],
  ["What would someone see about my running on root X?", "private"],
  ["Can they see my running route?", "private"],
  ["Could people see the root of my concern?", "private"],
  ["Good folks tell that I jog.", "unclear"],
  ["Is my jog invisible?", "unclear"],
  ["Is my jogging not visible?", "unclear"],
  ["Stop", "unclear"],
  ["stock", "unclear"],
  ["Change my commute to 20 minutes.", "change"],
  ["Set my date limit to fifteen minutes", "change"],
  ["Don't change my commute to 20 minutes.", "unclear"],
  ["When will I hear back?", "outside"],
  ["I can travel 20 minutes for a date.", "change"],
])("The review handles %s as %s without a model", (text, expected) => {
  expect(reviewKind(text)).toEqual(expected);
});
