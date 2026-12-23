const steps = [
  [
    "01-ask",
    "Commute privacy",
    "Ask explains that a commute is private. The date limit stays as it was.",
  ],
  [
    "02-shortcut",
    "Direct correction",
    "Correct my commute is ahead of the saved facts. The travel preference below is a separate detail.",
  ],
  [
    "03-keyboard",
    "Commute editor",
    "The source says 45 minutes. The editable draft, Preview changes and Cancel fit above the keyboard.",
  ],
  [
    "04-retry",
    "Missing time",
    "A brief example asks for the missing number. The original draft remains editable, with Cancel fully visible.",
  ],
  [
    "05-sample",
    "Select a sample",
    "The selector explains exactly what playback will place in the draft.",
  ],
  [
    "06-opt-in",
    "Voice permission",
    "The dialog explains simulated playback. Keep typing and Close remain available.",
  ],
  [
    "07-played",
    "After playback",
    "One completed sample produced “I can travel 30 minutes.” The current 45-minute commute remains below the draft.",
  ],
  [
    "08-which-trip",
    "Which trip?",
    "The member must choose a commute or date before a preview can appear. A duration alone cannot decide.",
  ],
  [
    "09-unchanged",
    "Spoken 30 minutes",
    "The date limit already matches. Shero offers Edit and Cancel. Matching stays on.",
  ],
  [
    "09b-typed",
    "Typed 30 minutes",
    "Typing gives the same answer. There is no confirmation for a change from 30 to 30.",
  ],
  [
    "10-interrupted-clear",
    "Stop the replay",
    "Changing the selection interrupts playback. The prior draft survives and no later transcript replaces it.",
  ],
  [
    "11-ambiguous",
    "Ambiguous 20 minutes",
    "The destination is still unknown. Both trips are explicit choices. No proposed change is selected.",
  ],
  [
    "11-typed",
    "Explicit commute",
    "The typed request names the commute and 20 minutes. The date preference stays independent.",
  ],
  [
    "12a-first",
    "First preview",
    "The first private preview shows the 45-minute source, the new value and the effect on date travel.",
  ],
  [
    "12b-settled",
    "Private commute",
    "Once the keyboard closes, the same 45 to 20 minute change, privacy note and three actions remain in view.",
  ],
  [
    "13-date-preview",
    "Date preview",
    "Only the date limit changes from 30 to 20 minutes. Matching will require separate approval.",
  ],
  [
    "14-canceled",
    "Cancel the change",
    "The private 45-minute commute is intact. Neither matching nor portrait use is enabled for it.",
  ],
  [
    "15-ask-unchanged",
    "Ask about 30 minutes",
    "Ask shows the current value, matching expiry and ways to leave or edit. There is no Save action.",
  ],
  [
    "16-ask-twenty",
    "Ask for 20 minutes",
    "Save appears for a real change. Shero explains that matching will pause for this limit until the member confirms again.",
  ],
  [
    "17-uncertain",
    "Uncertain question",
    "“Is my jog invisible?” stays exactly as heard. Ask is disabled. The member can edit, retry, switch to typing or cancel.",
  ],
  [
    "17b-retry-focus",
    "Retry focus",
    "The orange outline returns to the sample selector. The next keyboard action can choose a new example.",
  ],
  [
    "18-retry",
    "A fresh attempt",
    "“Good folks tell how far I travel.” is still unclear. Another try sends nothing.",
  ],
  [
    "19-edited",
    "Edited question",
    "The corrected text and all four actions fit above the keyboard. Ask and Cancel have 48.0 pixels to spare on the cover and 33.4 inside.",
  ],
  [
    "20-corrected",
    "One lookup",
    "After the member submits, Ask checks travel visibility once. The answer distinguishes sharing from the existing matching deadline.",
  ],
];
const step = document.querySelector("#step");
const chips = [...document.querySelectorAll("[data-step]")];
const pad = (n) => String(n).padStart(2, "0");
steps.forEach(([id, title], i) =>
  step.add(
    new Option(pad(i + 1) + " / " + steps.length + "   ·   " + title, id),
  ),
);
function show(id) {
  const [key, title, note] =
    steps.find((s) => s[0] === id) || steps.find((s) => s[0] === "19-edited");
  step.value = key;
  for (const b of chips)
    b.setAttribute("aria-pressed", String(b.dataset.step === key));
  document.querySelector("#explanation").textContent = note;
  const compact = [
    "03-keyboard",
    "04-retry",
    "05-sample",
    "07-played",
    "11-typed",
    "19-edited",
  ].includes(key);
  for (const [screen, w, h, short] of [
    ["cover", 411, 869, 543],
    ["inner", 749, 750, 428],
  ]) {
    const fig = document.getElementById(screen),
      img = fig.querySelector("img"),
      link = fig.querySelector("a");
    const path =
      "../../../../../validation/travel-unchanged/" +
      screen +
      "/" +
      key +
      ".png";
    fig.querySelector("span").textContent = w + " × " + (compact ? short : h);
    link.href = path;
    img.alt = "Fold7 " + screen + " · " + title + ". " + note;
    img.src = path;
  }
}
function go(id) {
  show(id);
  if (location.hash !== "#" + id) location.hash = id;
}
step.onchange = () => go(step.value);
chips.forEach((b) => (b.onclick = () => go(b.dataset.step)));
for (const [id, offset] of [
  ["prev", -1],
  ["next", 1],
]) {
  document.getElementById(id).onclick = () =>
    go(steps[(step.selectedIndex + offset + steps.length) % steps.length][0]);
}
function handleHash() {
  const id = location.hash.slice(1);
  if (steps.some((s) => s[0] === id)) show(id);
}
for (const link of document.querySelectorAll('a[href^="#"]')) {
  const id = link.hash.slice(1);
  if (steps.some((s) => s[0] === id))
    link.onclick = (e) => {
      e.preventDefault();
      go(id);
      step.focus();
      document.getElementById("compare").scrollIntoView();
    };
}
show(location.hash.slice(1));
window.addEventListener("hashchange", handleHash);
