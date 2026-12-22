"use strict";

const gallery = "../../../validation/ask-shero/";
const rows = [
  [
    "J01",
    "Joining",
    "Public guidance",
    "Can I join in DC?",
    "Shero explains the invitation and waitlist without starting enrollment. Lead with the eligibility answer. Keep the invitation link available and let the member close the reply.",
  ],
  [
    "J02",
    "Setup",
    "Protected step",
    "What check is left?",
    "This member still needs the interview. Make “Finish your interview” the headline and action. Keep verification details inside the protected form.",
  ],
  [
    "J03",
    "Interview",
    "Resume",
    "Where did I stop?",
    "The saved question is present on every screen. Give the question the visual emphasis of the prototype and take the member straight back to the unfinished answer. Keep voice optional.",
    [["Interrupted interview", gallery + "browser/interrupted.png"]],
  ],
  [
    "J04",
    "Sharing",
    "Current permissions",
    "What would someone see about my running?",
    "The quotation and both deadlines are clear. The study and app use different dates. Put each deadline beside its permission and preserve the audience. On iPhone the secondary links fall behind the composer in this view. Compare the approval step separately.",
    [
      ["Approval preview", "#preview"],
      ["Voice sample", "#J04-voice"],
    ],
  ],
  [
    "J05",
    "Search",
    "Active search",
    "When will I hear back?",
    "The study has a scheduled review. This member has none. Lead with “Your search is active” and explain that the review date is still open. Avoid a second search lookup when the answer is already visible.",
  ],
  [
    "J06",
    "Introduction",
    "Delivered card",
    "Why this introduction?",
    "The answer stays within the current card. Use the shared relationship goal as the headline and separate the suggested conversation question from the reasons. The link should change when the introduction closes.",
    [["After closure", "#J06-closed"]],
  ],
  [
    "J07",
    "Conversation",
    "Draft handoff",
    "Help me start a conversation.",
    "The neutral question is appropriate because the card has closed. From Home, “Open conversation” leaves edits behind. Offer one explicit action to carry the edited opener into the same empty chat. Only the member can send.",
  ],
  [
    "J08",
    "Planning",
    "Draft handoff",
    "Could we do Thursday after six?",
    "The app has one person’s availability. Ask about any ambiguous date, then carry the chosen window and area into the unsaved plan. The iPhone crops the area field and the Fold7 inner screen cuts through the next action. Keep both confirmations.",
    [["Selected time and area", gallery + "browser/plan.png"]],
  ],
  [
    "J09",
    "Plan access",
    "Unavailable",
    "Who can still see my plan?",
    "The study illustrates a trusted contact. The app cannot verify a recipient or revoke a link. Keep that limit clear and offer only actions the current plan supports.",
  ],
  [
    "J10",
    "Venue preference",
    "Prior check-in needed",
    "Could we try quieter places?",
    "The member has no saved preference here. Label the next step “Open private check-in” when that is its destination. Keep venue preferences separate from partner criteria.",
  ],
  [
    "J11",
    "Pause",
    "Return to task",
    "Can I pause?",
    "The answer explains what happens to search, chat and plans. “Review pause options” returns to Home. Focus the actual pause controls with the consequences still visible and let the member confirm.",
  ],
  [
    "J12",
    "Friend invitation",
    "Unavailable",
    "What would my friend see?",
    "The app correctly says friend invitations are unavailable. Keep community membership separate. Only preview a recipient and wording once a real invitation is supported.",
  ],
  [
    "J13",
    "Safety",
    "Protected action",
    "I need to report someone.",
    "Put “Report a concern” first for this request. Keep Block and Help immediately reachable. Open the protected report form directly and keep evidence out of the assistant.",
    [["After closure", "#J13-closed"]],
  ],
  [
    "J14",
    "Disclosure history",
    "Reading order",
    "What have I already shared?",
    "Three disclosures appear as similar paragraphs. Show the date once, then the member introduction and two distinct reviewer deliveries. Lead with “Review or withdraw access.” The Fold7 inner view clips the footer links. Delivery alone cannot prove anyone read it.",
  ],
  [
    "J15",
    "Pilot costs",
    "Free pilot",
    "Will this cost me anything?",
    "“The pilot is free” answers this immediately. Make that the headline and retain Help. No billing or payment controls are needed.",
  ],
  [
    "preview",
    "J04 · Approval",
    "Browser evidence",
    "Before you share",
    "At 390 pixels, the composer cuts across the action labels. At 200% text the scrolled decision shows “No” without its label. Keep “Matching is off” together, show the effective expiry once and keep the consequences beside the decision.",
    [
      ["Current sharing", "#J04"],
      ["Large text opening", gallery + "browser/large-320-opening.png"],
    ],
  ],
  [
    "J04-voice",
    "J04 · Voice",
    "Simulated voice",
    "What would someone see about my running?",
    "The explicitly started sample reaches the same authorized quotation and the same two deadlines as typing. Keep the text route available if voice is declined. These images show a sample response. No microphone was used.",
    [["Typed request", "#J04"]],
  ],
  [
    "J06-closed",
    "J06 · Closed",
    "Unavailable",
    "Why this introduction?",
    "The study shows an open card for contrast. All four closed results correctly withhold the card but still say “View introduction”. The link returns to Home. Name that destination or omit the redundant link. Keep safety accessible.",
    [["Open introduction", "#J06"]],
  ],
  [
    "J13-closed",
    "J13 · Closed",
    "Protected action",
    "I need to report someone.",
    "Reporting remains available after closure on all four screens. Preserve that path. Put the requested Report action above Block and keep the explanation of the local rehearsal visible.",
    [["Before closure", "#J13"]],
  ],
];

const devices = [
  ["ios", "iPhone 17 Pro", "Simulator · Safari", 402],
  ["pixel", "Pixel 7", "Emulator · WebView", 412],
  ["cover", "Fold7 cover", "Physical · Closed", 411],
  ["inner", "Fold7 inner", "Physical · Open", 749],
];
const approvals = [
  ["browser/exact", "Before approval", "390 px · Opening", 390],
  [
    "browser/large-320-decision",
    "Enlarged text",
    "320 px · 200% · Scrolled",
    320,
  ],
  ["browser/approved", "After approval", "390 px · Matching off", 390],
];
const one = (sel) => document.querySelector(sel);
const journey = one("#journey"),
  view = one("#view"),
  board = one("#board");
for (const [id, name] of rows) {
  journey.add(new Option(/^J\d\d$/.test(id) ? id + " · " + name : name, id));
}
function figure(src, title, caption, width, question) {
  const item = document.createElement("figure");
  const label = document.createElement("figcaption");
  const detail = document.createElement("small");
  const link = document.createElement("a");
  const img = new Image();
  label.textContent = title;
  detail.textContent = caption;
  label.append(detail);
  link.href = img.src = src;
  img.alt = title + " · " + caption + " · " + question;
  link.append(img);
  item.append(label, link);
  if (width === 749) item.className = "inner";
  board.append(item);
}
function render() {
  const [id, , status, title, note, links = []] =
    rows.find((r) => r[0] === location.hash.slice(1)) || rows[3];
  const preview = id === "preview";
  const key = preview ? "J04" : id.slice(0, 3);
  journey.value = id;
  document.title = "Ask Shero · " + key + " · " + status;
  one("#status").textContent = key + " / " + status;
  one("h1").textContent = preview ? title : "“" + title + "”";
  one("#note").textContent = note;
  one("#extras").replaceChildren(
    ...links.map(([label, href]) => {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      return link;
    }),
  );
  const sources = preview ? approvals : devices;
  const selected = sources.find((s) => s[0] === view.value);
  view.replaceChildren(
    new Option(preview ? "All browser captures" : "All four screens", "all"),
  );
  for (const [dir, label] of sources) view.add(new Option(label, dir));
  if (selected) view.value = selected[0];
  board.className = selected ? "pair" : preview ? "preview" : "";
  if (selected) {
    board.style.setProperty("--width", selected[3] + "fr");
    board.style.setProperty("--max", selected[3] + 420 + "px");
  }
  board.replaceChildren();
  figure(
    "reference/" + (preview ? "preview" : key) + ".png",
    "Prototype",
    id === "J06-closed" ? "Open card · Study" : "Study · Full view",
    390,
    title,
  );
  for (const [dir, label, detail, width] of selected ? [selected] : sources) {
    const file = preview ? dir : dir + "/" + id;
    figure(gallery + file + ".png", label, detail, width, title);
  }
}
function move(step) {
  location.hash =
    rows[(journey.selectedIndex + step + rows.length) % rows.length][0];
}
journey.onchange = () => {
  location.hash = journey.value;
};
one("#prev").onclick = () => move(-1);
one("#next").onclick = () => move(1);
view.onchange = render;
window.addEventListener("hashchange", render);
render();
