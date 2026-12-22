"use strict";

const landing = document.body.hasAttribute("data-landing");
const followUp = landing || document.body.hasAttribute("data-follow-up");
const gallery = landing
  ? "../../../validation/ask-landing/"
  : followUp
    ? "../../../validation/ask-engine/"
    : "../../../validation/ask-shero/";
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

// Keep the original review available against its own gallery. Cases below
// replace only the notes, actions and states affected by the new build.
if (followUp) {
  const update = (id, note, links, title) => {
    const row = rows.find((item) => item[0] === id);
    if (title) row[3] = title;
    row[4] = note;
    if (links) row[5] = links;
  };
  update(
    "J04",
    "The approved line, audience and separate deadlines are readable on all four screens. The smaller composer also leaves room for the iPhone’s secondary links. The prototype uses different dates.",
    [
      ["Before approval", "#J04-preview"],
      ["Voice sample", "#J04-voice"],
      ["Model lookup", gallery + "browser/engine.png"],
    ],
  );
  update(
    "J06",
    "The open card explains the match and keeps exact choices private. Once the introduction closes, the result withholds the reasons and offers a return to Home. Separate the conversation prompt from the reasons to make this easier to scan.",
  );
  update(
    "J06-closed",
    "The prototype shows an open card for context. All four app views now offer “Back to Home” instead of a link to a closed introduction. The old reasons remain hidden. Reporting remains available after closure.",
    [
      ["Open card", "#J06"],
      ["Report after closure", "#J13-closed"],
    ],
  );
  update(
    "J07",
    "Use as a draft now carries the member’s edited words into the active conversation. The original interest is unavailable here, so the neutral prompt is appropriate. The member still chooses whether to send.",
    [["See the unsent message", "#J07-unsent"]],
  );
  update(
    "J08",
    "The shorter answer leaves room for both fields. After the choices are made, “Review availability” carries them into the unsaved form. In both browser runs that took six actions through Ask and five directly.",
    [
      ["With selections", gallery + "browser/plan.png"],
      ["See the unsaved plan", "#J08-unsaved"],
    ],
  );
  update(
    "J11",
    "The explanation covers search, chat and plans. The browser checks show “Review pause options” now focuses the pause control without changing the member’s status. The device images show the preceding answer.",
    [["Pause destination in browser", gallery + "browser/pause.png"]],
  );
  update(
    "J14",
    "The inner screen now has room for the footer. The two separate reviewer deliveries still look identical. Group the three deliveries under one date and distinguish the two reviewer events. Keep current permissions separate.",
  );
  update(
    "preview",
    "The 390 px decision fits above the composer. At 320 px with double text, the isolated “No” has become “Matching is off.” At 844 × 390 the header still crops that line when the buttons are centered.",
    [
      ["Device approval", "#J04-preview"],
      ["Landscape at 200%", gallery + "browser/large-844-decision.png"],
      ["Travel correction", gallery + "browser/travel.png"],
    ],
  );
  rows.push(
    [
      "J04-preview",
      "J04 · Device approval",
      "Exact preview",
      "Before you share",
      "All four screens show the exact sentence, audience, cutoff, matching state and both choices above the composer. The prototype and this example start with matching off. The local model routes lookups. Sharing requires a separate decision.",
      [
        ["Current permissions", "#J04"],
        ["Large text and approval", "#preview"],
        ["Pixel after approval", gallery + "keyboard/approved.png"],
      ],
    ],
    [
      "J07-unsent",
      "J07 · Unsent message",
      "After transfer",
      "The edited message arrives unsent",
      "All four composers contain the edited question about books. A different, disabled opener still takes priority above it. On Fold7 inner the lower edge of Send is cropped. Hide the suggestion while text is present and keep the recipient and Send in view.",
      [
        ["Before transfer", "#J07"],
        ["Original inner image", gallery + "inner/J07-unsent.png"],
      ],
    ],
    [
      "J08-unsaved",
      "J08 · Unsaved plan",
      "After transfer",
      "The date arrives, but chat still leads",
      "February 11, 6–8 pm and Central DC arrive without saving. On Pixel and both Fold7 screens, chat fills most of the view and the first selected area sits below it. Start at the plan heading and show the complete pending selection before Save.",
      [
        ["Before transfer", "#J08"],
        ["Browser form", gallery + "browser/availability.png"],
      ],
    ],
  );
  if (landing) {
    update(
      "J06-closed",
      "The prototype shows an open card for context. After closure Shero withholds the old reasons and offers Back to Home. Reporting is still available.",
    );
    update(
      "J04-preview",
      "The exact line, audience, expiry, matching state and both choices fit above the composer. On the S22 Ultra the secondary link nearly touches the divider. Leave a little more room there while keeping both decisions visible.",
    );
    update(
      "J04",
      "The approved quotation has two independent limits. Sharing runs through March 14 and matching through February 12 in this example. The preview uses a separate case with matching off.",
      [
        ["Before approval", "#J04-preview"],
        ["Voice sample", "#J04-voice"],
        ["Model lookup", gallery + "browser/engine.png"],
      ],
    );
    update(
      "preview",
      "With double text, scroll from the quotation to the decision. “Matching is off” now fits with Cancel and Share this wording, including in 844 × 390 landscape. The approved example includes the member’s punctuation edit.",
      [
        ["Device preview", "#J04-preview"],
        ["Landscape at 200%", gallery + "browser/large-844-decision.png"],
        ["Travel with matching off", gallery + "browser/travel.png"],
        ["Travel with matching on", gallery + "browser/travel-active.png"],
      ],
    );
    update(
      "J07",
      "The private opener can be edited before it moves to chat. Compare the first draft with the same conversation after a longer edit.",
      [
        ["Unsent message", "#J07-unsent"],
        ["Multiline edit", "#J07-multiline"],
      ],
    );
    update(
      "J07-unsent",
      "The recipient, edited question and full Send button stay together. With the keyboard open, the Galaxy S22 Ultra leaves 127.9 CSS pixels below Send. Android captures end above the keyboard. Safari shows the short draft with the keyboard dismissed.",
      [
        ["Before transfer", "#J07"],
        ["Multiline edit", "#J07-multiline"],
        ["Galaxy measurements", gallery + "s22/run.json"],
      ],
    );
    update(
      "J08",
      "Thursday after six leaves a choice of dates and areas. Naming February 11 at 6 pm in Central DC lets Shero fill both fields. Review availability opens the same unsaved form in either case.",
      [
        ["Fully specified request", gallery + "browser/prefilled.png"],
        ["Unsaved plan", "#J08-unsaved"],
        ["Rejected transfer", gallery + "browser/rejected.png"],
      ],
    );
    update(
      "J08-unsaved",
      "The summary lists Thursday and Monday, both 6–8 pm, plus West DC and Central DC. The plan heading and checked areas now lead the view. Saving availability and mutual agreement remain separate decisions.",
      [
        ["Before transfer", "#J08"],
        ["Browser form", gallery + "browser/availability.png"],
        ["Rejected transfer", gallery + "browser/rejected.png"],
      ],
      "All four choices arrive unsaved",
    );
    update(
      "J13",
      "Report appears first. The protected Safety Center offers a connection report with evidence when history exists. The category form is available without a connection. Blocking is a separate choice.",
      [
        ["Protected destination", gallery + "browser/report-open.png"],
        ["After closure", "#J13-closed"],
      ],
    );
    update(
      "J13-closed",
      "Closing the conversation leaves the reporting route available. The browser capture shows the closed connection in the Safety Center. The member still decides whether to include evidence or submit a report.",
      [
        ["Before closure", "#J13"],
        ["Closed connection", gallery + "browser/report-closed.png"],
      ],
    );
    update(
      "J14",
      "One date groups three deliveries. The numbered reviewer entries preserve both events without implying different people. The explanation separates delivery from reading and current access.",
    );
    rows.push([
      "J07-multiline",
      "J07 · Multiline edit",
      "Editing in chat",
      "A longer draft in the same conversation",
      "Both sentences, the recipient and Send remain visible after the member edits the message. Safari shows its keyboard below the draft. The Android measurements confirm the keyboard is open. Nothing has been sent.",
      [
        ["Short message", "#J07-unsent"],
        ["Before transfer", "#J07"],
      ],
    ]);
  }
}

const iphone = ["ios", "iPhone 17 Pro", "Simulator · Safari", 402];
const devices = landing
  ? [
      ["s22", "Galaxy S22 Ultra", "Physical · WebView", 384],
      iphone,
      ["pixel-ime", "Pixel 7", "Emulator · WebView", 412],
    ]
  : [
      iphone,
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
    rows.find((r) => r[0] === location.hash.slice(1)) ||
    rows.find(
      (r) =>
        r[0] === (landing ? "J07-unsent" : followUp ? "J04-preview" : "J04"),
    );
  const preview = id === "preview";
  const key = preview ? "J04" : id.slice(0, 3);
  journey.value = id;
  const approval = preview || id === "J04-preview";
  const transfer =
    id === "J07-unsent" || id === "J07-multiline" || id === "J08-unsaved";
  const counterpart = transfer ? key : approval ? "preview" : id;
  one("#edition").hash = landing
    ? id === "J07-multiline"
      ? "J07-unsent"
      : id
    : counterpart;
  if (one("#latest")) one("#latest").hash = id;

  document.title = "Ask Shero · " + key + " · " + status;
  one("#status").textContent = key + " / " + status;
  one("h1").textContent = approval || transfer ? title : "“" + title + "”";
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
    new Option(
      preview
        ? "All browser captures"
        : landing
          ? "All three phones"
          : "All four screens",
      "all",
    ),
  );
  for (const [dir, label] of sources) view.add(new Option(label, dir));
  if (selected) view.value = selected[0];
  board.className = selected
    ? "pair"
    : preview
      ? "preview"
      : landing
        ? "phones"
        : "";
  if (selected) {
    board.style.setProperty("--width", selected[3] + "fr");
    board.style.setProperty("--max", selected[3] + 420 + "px");
  }
  board.replaceChildren();
  figure(
    "reference/" + (approval ? "preview" : key) + ".png",
    "Prototype",
    transfer
      ? "Before transfer · Study"
      : id === "J06-closed"
        ? "Open card · Study"
        : "Study · Full view",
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
