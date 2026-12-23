"use strict";
const finalBuild = "GkrXkEMuhXShbNjhT4gEs";
const playbackBuild = "zuxhREazS8mcJrsRNtswe";
const root = "../../../../../validation/voice-route/";
const $ = (id) => document.getElementById(id);
const moments = [];
function add(file, label, heading, text, source, playback = false) {
  moments.push({ file, label, heading, text, source, playback });
}
for (const [code, name] of [
  ["gb", "Daniel"],
  ["us", "Samantha"],
]) {
  const clip = (id, label, title, note) =>
    add(code + "-" + id, label, title, note, name + " · Fictional audio");
  const outside = (id, label) =>
    clip(
      id + "-outside",
      label,
      "Why type this question?",
      "Shero heard the question. Voice cannot check a commute. The explanation now says how to continue and confirms nothing was sent. Type instead opens an empty field. Cancel discards the transcript.",
    );
  outside("U03", "Who sees my commute?");
  clip(
    "U12-private",
    "Private route",
    "Keep the route private",
    "The decoder preserved “route X” on the first attempt. Only the member sees it in this draft. Ask stays disabled until the private detail is removed and the question is supported.",
  );
  clip(
    "U13-change",
    "Change a commute",
    "A change needs typing",
    "The requested 20 minutes stays in the draft. Shero offers typing or Cancel. It never proposes changing the date limit.",
  );
  for (const [id, label] of [
    ["U07", "Travel visibility"],
    ["U08", "Jogging visibility"],
    ["U48", "Is my jogging visible?"],
  ]) {
    clip(
      id + "-review",
      label,
      "Check the transcript",
      "The original words remain editable. Retry, Type instead and Cancel sit next to a deliberate Ask. Recognition alone triggered no lookup.",
    );
    clip(
      id + "-reply",
      label + " · reply",
      "One deliberate lookup",
      "Only Ask triggered the lookup. The reply separates sharing and matching and keeps Review my choices within reach. The profile remained unchanged.",
    );
  }
  outside("U53", "Is my commute visible?");
  outside("U54", "What could someone see?");
  outside("U56", "Would someone know?");
}
add(
  "silent-choice",
  "Silent example",
  "Show transcript",
  "The prompt now says the example is silent. Showing a scripted example requires no sound, recording or lookup.",
  "Scripted example",
);
add(
  "negative",
  "Unclear wording",
  "Keep the negative",
  "“Invisible” stays unchanged. Small punctuation edits cannot turn this into a positive question. Only the member can supply a different, supported question.",
  "Scripted example",
);
for (const [file, label, title, text] of [
  [
    "19-edited",
    "Edit above the keyboard",
    "Everything in reach",
    "The focused field and all four actions fit above the keyboard. Cancel and Ask have 48 CSS px below them on the cover and 59 on the inner screen.",
  ],
  [
    "06-opt-in",
    "Playback permission",
    "The speaker is optional",
    "The sheet explains the generated audio before it plays. Keep typing and the close control remain visible.",
  ],
  [
    "07-played",
    "Full playback",
    "A complete phrase",
    "The listener heard “I can travel 30 minutes” on each screen. The clip ran to completion. The scripted draft remained editable.",
  ],
  [
    "10-interrupted-clear",
    "Interrupted replay",
    "Keep the earlier draft",
    "Both players recorded a stop before completion. The listener heard only “I” on the inner replay. The cover replay has no separate listening report.",
  ],
  [
    "09b-typed",
    "Typed 30 minutes",
    "No redundant confirmation",
    "Re-entering the same date limit leaves matching unchanged. Edit and Cancel are enough.",
  ],
  [
    "12b-settled",
    "Private commute preview",
    "Only the commute changes",
    "The preview shows 45 to 20 minutes. It keeps the date limit unchanged and the commute private. The test canceled here.",
  ],
  [
    "13-date-preview",
    "Date preview",
    "Explain the consequence",
    "The separate 30 to 20 minute date preview explains the need to confirm matching again. The test canceled here.",
  ],
])
  add(
    file,
    label,
    title,
    text,
    "Earlier build · Direct Review and recovery",
    true,
  );

const menu = $("state");
const groups = new Map();
moments.forEach((entry, i) => {
  if (!groups.has(entry.source)) {
    const group = document.createElement("optgroup");
    group.label = entry.source;
    groups.set(entry.source, group);
    menu.append(group);
  }
  groups.get(entry.source).append(new Option(entry.label, String(i)));
});
function show(index) {
  const i = (index + moments.length) % moments.length;
  const entry = moments[i];
  menu.value = String(i);
  $("count").textContent = i + 1 + " of " + moments.length;
  $("headline").textContent = entry.heading;
  $("finding").textContent = entry.text;
  const build = document.createElement("code");
  build.textContent = entry.playback ? playbackBuild : finalBuild;
  $("source").replaceChildren(entry.source, build);
  const short = ["19-edited", "07-played"].includes(entry.file);
  for (const panel of ["cover", "inner"]) {
    const folder = root + (entry.playback ? "playback/" : "") + panel + "/";
    const src = folder + entry.file + ".png";
    $(panel + "Link").href = src;
    $(panel + "Run").href = folder + "run.json";
    $(panel).alt = panel + " screen · " + entry.label + " · " + entry.source;
    $(panel).src = src;
    $(panel + "Size").textContent =
      panel === "cover"
        ? short
          ? "411 × 543"
          : "411 × 869"
        : short
          ? "749 × 428"
          : "749 × 750";
  }
}
menu.onchange = () => show(Number(menu.value));
$("prev").onclick = () => show(Number(menu.value) - 1);
$("next").onclick = () => show(Number(menu.value) + 1);
for (const b of document.querySelectorAll("[data-width]"))
  b.onclick = () => {
    for (const item of document.querySelectorAll("[data-width]"))
      item.setAttribute("aria-pressed", String(item === b));
    for (const phase of ["before", "after"]) {
      const img = $(phase);
      img.src = "browser/" + phase + "-" + b.dataset.width + ".png";
      img.parentElement.href = img.src;
    }
  };
show(0);
