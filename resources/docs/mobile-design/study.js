// Static design examples. No session, network requests, permissions or persistent data.
"use strict";
const $ = (id) => document.getElementById(id);
const icons = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  chev: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  check: "m4 12 5 5L20 6",
  lock: "M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v2",
  shield: "M12 2 4 5v6q0 6 8 11 8-5 8-11V5L12 2Zm-3 9 2 2 4-4",
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  me: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 1 1 16 0",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.3Q12 12.5 12 14m0 3v.2",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
  cal: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2",
  wave: "M3 11v2m4-6v10m5-14v18m5-13v8m4-6v4",
  eye: "M2 12Q12-3 22 12 12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  book: "M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4Q17 2 12 5Zm0 0v15",
  coffee:
    "M3 10h14v3c0 5-2 7-7 7s-7-2-7-7zm14 1h2a3 3 0 0 1 0 6h-3M6 7c2-2-2-2 0-4m4 4c2-2-2-2 0-4m4 4c2-2-2-2 0-4",
};
const icon = (id) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[id]}"/></svg>`;
const go = (task, label, cls = "") =>
  `<button type="button" class="${cls}" data-task="${task}">${label}</button>`;
const primary = (task, label) => go(task, label + icon("arrow"), "primary");
const link = (task, label) => go(task, label + icon("chev"), "rowlink");
const plain = (task, label) => go(task, label, "plain");
const fold = (label, content) =>
  `<details><summary>${label}${icon("down")}</summary><div class="peek">${content}</div></details>`;
const tag = (t, i) => `<div class="label">${i ? icon(i) : ""}${t}</div>`;
const head = (t) => `<h1 tabindex="-1">${t}</h1>`;
const info = (t) => `<p class="info">${t}</p>`;
const status = (t) =>
  `<p class="result" role="status">${icon("check")}${t}</p>`;
const quote = (t) => `<p class="quote">“${t}”</p>`;
const art = '<img class="vignette" src="assets/river.png" alt="">';
const wordmark =
  '<span class="wordmark" role="img" aria-label="Shero">s<b>he</b>r<i></i></span>';
const scenes = {
  welcome: [
    "Welcome",
    "S01",
    "Tell me what I get.",
    "Keep the illustrated encounter. Put the time, human review and fictional-data boundary ahead of the first tap.",
    "Open the privacy note. Start the example to jump past admission into a sample interview.",
    "android-welcome",
    "Overtone",
    "https://overto.ne/",
  ],
  interview: [
    "Interview",
    "S03",
    "Keep the question close.",
    "A stable question and one composer do more than a transcript of past turns. Give typed and simulated answers the same way back.",
    "Try a voice sample, edit the draft, pause and resume. No audio is captured. Your text never leaves this page.",
    "android-keyboard",
    "Hinge voice notes",
    "https://help.hinge.co/hc/en-us/articles/4412997923475-What-are-Voice-Notes",
  ],
  review: [
    "Private review",
    "S04",
    "Who gets to see this?",
    "Keep the source, private matching choice and exact wording together. Show the status of each before asking what to change.",
    "Open View portrait. Come back, approve just the wording, then check the portrait again. Turn on matching separately to see when a joint reason can appear.",
    "android-review",
    "Overtone §3.2",
    "https://overto.ne/terms",
  ],
  report: [
    "Reflection",
    "S05",
    "A question worth keeping.",
    "The private report should read like a short letter. Lead with a supported example, a tentative thought and one open question.",
    "Open the source, then hide the observation. A private reflection never changes matching or a portrait.",
    "../m20/cover/opening",
    "Meta memory",
    "https://about.fb.com/news/2026/12/build-your-facebook-dating-profile-with-instagram/",
  ],
  home: [
    "Home",
    "S07",
    "A wait deserves an answer.",
    "Show a real next review when there is one. A private search with introductions on hold needs its own headline and an easy way to stay private.",
    "Switch between an upcoming review, a sharing hold and an overdue review. Each is a separate scenario.",
    "android-wait",
    "Coffee Meets Bagel",
    "https://coffeemeetsbagel.zendesk.com/hc/en-us/articles/31212045572371-How-does-Suggested-work",
  ],
  offer: [
    "Introduction",
    "S09",
    "Let the person come first.",
    "Pair one portrait with one reason. Keep the exact deadline nearby and give both answers room. Theo is a fictional alias for this sample.",
    "Open “What Theo sees” and compare it with the private explanation. Try a yes, then withdraw. A connection needs two yeses.",
    "iphone-webkit-proposal",
    "Known",
    "https://known.com/readme",
  ],
  plan: [
    "Date plan",
    "S10",
    "Make the commitment clear.",
    "A suggested date, an agreement and a booking mean different things. Only the shared window and public venue belong here.",
    "In this separate mutual connection, agree to the plan and try rescheduling. See which details stop applying.",
    "android-suggested-plan",
    "Breeze",
    "https://breeze.social/faq",
  ],
  check: [
    "Private check-in",
    "S11",
    "Ask what happened first.",
    "Attendance, interest in another date and meeting again are three different facts. A private answer cannot send an invitation.",
    "Try “Still planning” and then “Yes, we met”. Notice when the second question appears. Reporting stays independent.",
    "android-check-in",
    "Hinge We Met",
    "https://help.hinge.co/hc/en-us/articles/360010692913-What-is-We-Met",
  ],
};
const ids = Object.keys(scenes);
const number = (k) => String(ids.indexOf(k) + 1).padStart(2, "0");
const initial = () => ({
  draft: "",
  match: false,
  shared: false,
  travel: 30,
  changed: false,
  home: "wait",
  removed: false,
  offer: "open",
  plan: "proposed",
  attendance: "",
  date: "",
  again: "",
});
let state = initial(),
  scene = "review",
  mode = "",
  message = "",
  prior = "",
  origin = "",
  scroll = 0;
const escapeHTML = (t) =>
  String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const choices = (name, items, current = "") =>
  items
    .map(
      (item) =>
        `<label class="option"><input type="radio" name="${name}" value="${item}" ${current === item ? "checked" : ""}>${item}</label>`,
    )
    .join("");
const group = (label, body) =>
  `<section class="group"><h2>${label}</h2>${body}</section>`;
const safety = () =>
  `<div class="safety">${go("block", "Block")}${go("reportConcern", "Report")}${scene === "offer" && state.offer === "open" ? go("flag", "Flag an error") : ""}</div>`;
const pair = (a, b) => `<div class="actions">${a}${b}</div>`;
const example = (name, txt) =>
  `<button type="button" data-task="example-${name}" aria-pressed="${state.home === name}">${txt}</button>`;

function welcome() {
  return `<img class="bigart" src="assets/encounter.svg" alt="">
 ${tag("Washington, DC · By invitation")}
 ${head("One introduction<br><em>at a time.</em>")}
 <p>I’m Shero, your AI matchmaker. Type or try voice samples for about eight minutes. You choose what to share. A person reviews each introduction.</p>
 <div class="stack">${primary("interview", "Try the interview")}</div>
 ${fold("What stays private?", "Your answers stay out of your portrait. You approve the words someone else can see. This example skips setup and uses fictional people only.")}`;
}

const draftHelp = () =>
  state.draft
    ? "Send or discard your draft before finishing. Reloading clears it."
    : "Drafts clear on reload. This study sends nothing outside the page.";
function interview() {
  if (mode === "pause")
    return (
      tag("Interview · Paused") +
      head("Take your time.") +
      info(
        state.draft
          ? "Your unsent draft is here while this page stays open. Closing or reloading clears it."
          : "Return to the same question when you’re ready.",
      ) +
      primary("return", "Resume typing")
    );
  if (mode === "sent" || mode === "skip")
    return (
      tag("Interview · Example") +
      head(mode === "sent" ? "Answer received." : "Question skipped.") +
      info(
        "This study doesn’t interpret or save your answer. The review uses a separate, fictional interview.",
      ) +
      primary("review", "Open sample review") +
      plain("return", "Back to interview")
    );
  const voice = mode === "voice";
  return `<div class="meta"><span>2 of 5 topics answered</span><span>3 open</span></div>
 <div class="progress" aria-hidden="true"><i class="filled"></i><i class="filled"></i><i></i><i></i><i></i></div>
 ${tag("Your week")}${head("What would a good ordinary weekend look like?")}
 ${
   voice
     ? `<div class="note">${tag("Simulated voice · No microphone", "wave")}${quote("I run on Saturdays. On Sundays I work.")}</div>
 ${primary("sample", "Use as an unsent draft")}${plain("return", "Type instead")}`
     : `<div class="inline"><label for="answer" class="eyebrow">Your answer</label><span id="draftStatus" class="tiny">${state.draft ? "Unsent draft" : "Fictional only"}</span></div>
 <textarea rows="3" id="answer" maxlength="500" placeholder="On Saturday mornings…">${escapeHTML(state.draft)}</textarea>
 <div class="stack"><button type="button" class="primary" data-task="sent" id="send" ${state.draft.trim() ? "" : "disabled"}>Send sample answer ${icon("arrow")}</button>
 <button class="ghost" type="button" data-task="voice" id="voice" ${state.draft ? "disabled" : ""}>${icon("wave")} Try a voice sample</button></div>
 <div class="pair"><button type="button" id="discard" class="tight" data-task="${state.draft ? "discard" : "skip"}">${state.draft ? "Discard draft" : "Skip"}</button>${go("pause", "Pause", "tight")}<button type="button" class="tight" id="finish" data-task="finish" ${state.draft ? "disabled" : ""}>Finish</button></div>
 <p class="info" id="draftHelp">${draftHelp()}</p>`
 }`;
}

function review() {
  const s = state;
  if (mode === "outdated")
    return (
      tag("Review needed", "lock") +
      head("Your choices changed.") +
      info(
        "The preview was out of date. No new permission was saved. Check the latest wording before deciding.",
      ) +
      primary("return", "Review current choices")
    );
  if (mode === "preview")
    return (
      tag("Preview · No changes yet", "eye") +
      head("Before you share") +
      info(
        "A reviewer and the person you’re introduced to may see this wording. Your original answer stays private.",
      ) +
      group(
        "In your portrait",
        quote("I enjoy weekend runs") + info("The exact day stays private."),
      ) +
      (s.match
        ? group(
            "If you both approve it",
            quote("You both enjoy weekend runs."),
          ) +
          info(
            "If your schedules differ, Shero may say “You enjoy running at different points in the week. Would you rather run together or each keep your own routine?”",
          )
        : info(
            "Matching is off. This line can appear in your portrait but can’t be used as a reason for an introduction.",
          )) +
      info(
        "Matching and photos stay as they are. A pending introduction may close for review.",
      ) +
      pair(
        go("return", "Cancel", "ghost"),
        go("allow", "Allow this wording", "primary"),
      )
    );
  if (mode === "travel")
    return (
      tag("Correction · Only you", "lock") +
      head("Travel time") +
      quote("I can travel 30 minutes.") +
      info(
        "Change your limit from 30 to 20 minutes? The old limit will stop applying. Your portrait won’t change.",
      ) +
      group(
        "New limit",
        "<p>20 minutes · Matching off until you confirm again</p>",
      ) +
      info(
        "Changing a limit can pause your search or close a pending introduction.",
      ) +
      primary("change", "Save 20 minutes privately") +
      plain("return", "Cancel")
    );
  if (mode === "portrait")
    return (
      tag("Preview · No one is notified", "eye") +
      head("What someone could see") +
      '<div class="print">' +
      (s.shared ? quote("I enjoy weekend runs") : info("No words approved.")) +
      info("No photos approved.") +
      "</div>" +
      info(
        s.shared && s.match
          ? "A shared reason may appear if you both allow it. The actual introduction has its own preview."
          : "Only approved words and photos can appear here. No shared reason is available for this sample.",
      ) +
      primary("return", "Back to my choices")
    );
  if (mode === "stop")
    return (
      tag("Your portrait") +
      head("Stop sharing this line?") +
      quote("I enjoy weekend runs") +
      info(
        (s.match ? "Running stays on for matching." : "Matching stays off.") +
          " A pending introduction may close.",
      ) +
      primary("revoke", "Stop sharing") +
      plain("return", "Keep sharing")
    );
  if (mode === "unmatch")
    return (
      tag("Matching") +
      head("Stop using running?") +
      info(
        s.shared
          ? "The approved line will stay in your portrait. It can no longer support a joint reason. A pending introduction may close."
          : "This detail will stay private. A pending introduction may close.",
      ) +
      primary("matchOff", "Stop using for matching") +
      plain("return", "Cancel")
    );
  if (mode === "confirm20")
    return (
      tag("Private matching", "lock") +
      head("Use the new limit?") +
      quote("I can travel 20 minutes.") +
      info(
        "This replaces the previous preference for matching. Travel time is never shown in your portrait.",
      ) +
      primary("travelConfirm", "Confirm 20 minutes") +
      plain("return", "Cancel")
    );
  if (mode === "match")
    return (
      tag("Private matching", "lock") +
      head("Use this for matching?") +
      quote("I run on Saturdays.") +
      info(
        "Shero can consider this as a preference until the source expires. Your portrait will stay the same.",
      ) +
      (s.shared
        ? group(
            "If you both approve it",
            quote("You both enjoy weekend runs.") +
              info(
                "If your schedules differ, Shero may say “You enjoy running at different points in the week. Would you rather run together or each keep your own routine?”",
              ),
          )
        : "") +
      primary("matchOn", "Confirm for matching") +
      plain("return", "Cancel")
    );
  return `<div class="pair firstline">${tag("Only you", "lock")}${go("portrait", icon("eye") + "View portrait", "tight")}</div>${head("What I heard")}
 ${message ? status(message) : ""}
 <div class="note private"><div class="pair"><strong>Your words</strong><svg aria-hidden="true" viewBox="0 0 98 32" fill="none"><path d="M1 25C30 28 36 2 50 5S38 31 32 24 65 6 96 14" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="76" cy="12" r="9" fill="#ed553b"/><path d="M68 9q-9 12 12 6 9-4 6-8" stroke="currentColor" stroke-linecap="round"/></svg></div>${quote("I run on Saturdays.")}</div>
 <section class="group"><div class="pair"><h2>Matching</h2><strong class="eyebrow">${s.match ? "On · Preference" : "Off"}</strong></div>
 ${info(s.match ? "Shero can use this as a preference." : "Shero won’t use this to find someone.")}
 ${go(s.match ? "unmatch" : "match", s.match ? "Stop using for matching" : "Use for matching", s.match ? "tight" : "ghost")}</section>
 <section class="group"><div class="pair"><h2>In my portrait</h2><strong class="eyebrow">${s.shared ? "Approved" : "Off"}</strong></div>
 ${s.shared ? quote("I enjoy weekend runs") + go("stop", "Stop sharing", "tight") : info("Suggested wording · Not shared") + quote("I enjoy weekend runs") + primary("preview", "Preview exact wording")}</section>
 <section class="group"><div class="pair"><h2>Travel limit</h2><strong>${s.travel} minutes</strong></div>
 ${info((s.changed ? "Matching off · Review before use" : "Matching on") + " · Never in your portrait")}
 ${s.travel === 30 ? go("travel", "Correct travel time", "tight") : s.changed ? go("confirm20", "Use 20 minutes for matching", "tight") : status("Updated from 30 minutes.")}</section>
 `;
}
function report() {
  return (
    tag("Private reflection · Optional", "book") +
    head("Saturday runs") +
    info("Only you can see this. Reading it won’t change your search.") +
    fold("Read my original words", quote("I run on Saturdays.")) +
    (state.removed
      ? status("Observation hidden in this example.")
      : '<section class="group">' +
        tag("A possibility") +
        quote(
          "A run might be one part of the week you like to keep for yourself.",
        ) +
        info(
          "One answer is a small clue. You’ll know whether that feels true.",
        ) +
        go("hide", "Hide observation", "tight") +
        "</section>") +
    group(
      "A question for you",
      "<p>Would you enjoy someone joining you, or would you rather meet afterward?</p>",
    ) +
    primary("review", "Review my details")
  );
}

function home() {
  const hold = state.home === "hold",
    pending = state.home === "pending";
  const topic = hold
    ? "Introductions are on hold."
    : pending
      ? "Your review is pending."
      : "We’re still looking.";
  return (
    art +
    tag("Washington, DC · Search") +
    head(topic) +
    (hold
      ? "<p>We can look privately. To introduce you, we need a reason both of you have agreed to share.</p>" +
        info(
          "It’s fine to keep your choices as they are. There’s no review date yet.",
        ) +
        go("review", "Review sharing choices", "ghost") +
        plain("stayed", "Keep my choices")
      : pending
        ? "<p>The Tuesday, February 23 review hasn’t happened yet. We’ll update this page when a reviewer checks your search.</p>" +
          info("There’s no new date to show.")
        : '<p>No introduction is ready. You don’t need to change a thing.</p><section class="group">' +
          tag("Your next review", "cal") +
          "<h2>Tuesday, February 23</h2>" +
          info(
            "A reviewer will check again. An introduction isn’t guaranteed.",
          ) +
          "</section>") +
    (message ? status(message) : "") +
    fold(
      "What was checked?",
      hold
        ? "Private search can continue. There’s no approved wording for an introduction yet."
        : "A reviewer checked your search on Monday, February 22. No introduction was ready then.",
    ) +
    link("review", "Review my preferences") +
    fold(
      "How does pausing work?",
      "New introductions and routine alerts stop. A pending offer closes. An existing connection stays open. This example doesn’t change your search.",
    )
  );
}
function offer() {
  const s = state.offer;
  if (s === "closed")
    return (
      tag("Introduction") +
      head("This introduction has closed.") +
      info("Your decision stays private. You can still report a concern.") +
      primary("home", "Go to Home") +
      plain("help", "Safety Center")
    );
  if (mode === "accept" || mode === "pass" || mode === "withdraw") {
    const action =
      mode === "accept"
        ? [
            "Say yes to Theo?",
            "Your yes stays private until both of you agree. You can withdraw before then. Two yeses open chat. No date is set.",
            "Confirm yes",
          ]
        : mode === "pass"
          ? [
              "Pass on this introduction?",
              "This closes the introduction. We won’t pair you again. Theo won’t see your choice. No reason is needed.",
              "Confirm pass",
            ]
          : [
              "Withdraw your yes?",
              "This closes the introduction. Theo won’t see your private answer.",
              "Withdraw my yes",
            ];
    return (
      tag("Review your decision", "lock") +
      head(action[0]) +
      info(action[1]) +
      primary("decide", action[2]) +
      plain("return", "Go back") +
      safety()
    );
  }
  if (mode === "stale")
    return (
      tag("Status changed") +
      head("Please check again.") +
      info(
        "The introduction changed. No answer was sent. The previous details stay hidden until we can confirm the current version.",
      ) +
      primary("expire", "Check status") +
      plain("help", "Safety Center")
    );
  return `${tag("Private introduction · DC", "lock")}
 <img class="portrait" src="assets/portrait.png" alt="Fictional portrait of Theo by the river">
 ${head("Meet <em>Theo.</em>")}
 <p class="quote small">“I like to plan ahead”</p>
 ${
   s === "yes"
     ? status("Your yes is private. You can withdraw until a connection opens.")
     : "<p><strong>You both enjoy weekend runs.</strong> A reviewer checked both profiles.</p>"
 }
 <div class="tiny lineup">${icon("clock")}${s === "yes" ? "Decision window ends" : "Reply by"} Feb 10, 2027 · 10:00 AM EST</div>
 ${
   s === "yes"
     ? go("withdraw", "Withdraw my yes", "ghost")
     : info("Only two yeses open a chat.") +
       pair(
         go("pass", "Pass", "ghost"),
         go("accept", "I’d like to meet", "primary"),
       )
 }
 ${fold("What Theo sees", tag("Your approved words") + quote("I enjoy weekend runs") + info("Shared reason · You both enjoy weekend runs.") + info("Only the approved lines and pictures for this introduction are shown here."))}
 ${fold("Why this introduction?", "<p>A meeting area and a time work for both of you. Your exact choices stay private.</p><p>You both said you have time to meet in the next 14 days.</p>")}
 ${fold("My private matching checks", tag("Only you", "lock") + "<p>We checked your updated 20-minute limit. At least one meeting area fits using the demo travel times. Theo can’t see your limit.</p>")}
 ${safety()}`;
}
function plan() {
  const agreed = state.plan === "agreed";
  if (mode === "reschedule")
    return (
      tag("Private availability", "lock") +
      head("Find another time?") +
      info(
        "Your current plan stays in place until you save. Saving removes that plan and its reminders for both of you. A new plan needs two fresh approvals.",
      ) +
      group(
        "New availability",
        '<p>Central DC · Wednesday, Feb 10</p><label class="option"><input type="checkbox" id="newTime" ' +
          (state.newTime ? "checked" : "") +
          ">6–8 pm · Washington, DC</label>",
      ) +
      '<button type="button" class="primary" data-task="replaceTime" id="replaceTime" ' +
      (state.newTime ? "" : "disabled") +
      ">Save new availability</button>" +
      plain("return", "Keep this plan") +
      safety()
    );
  if (mode === "cancelPlan")
    return (
      tag("Shared plan") +
      head("Cancel this plan?") +
      info(
        "This clears your times and areas, the shared plan and its reminders. Your chat stays open.",
      ) +
      primary("clearPlan", "Cancel plan") +
      plain("return", "Keep this plan") +
      safety()
    );
  if (state.plan === "empty")
    return (
      tag("Plan together", "cal") +
      head("No current plan.") +
      info(state.planNotice) +
      fold(
        "What can Theo see?",
        "Only shared options. Your full calendar and any times you ruled out stay private.",
      ) +
      safety()
    );
  return `<div class="byline"><img alt="" src="assets/portrait.png">You and Theo · Connected</div>
 <div class="lead-mini">${icon("coffee")}</div>
 ${tag(agreed ? "Agreed plan" : "Suggested by Theo", agreed ? "check" : "cal")}
 ${head("Linden Reading Café")}
 <div class="when"><time datetime="2027-02-08"><span>Feb</span>08</time><div><strong>Monday evening</strong><br>6–8 pm · Washington, DC</div></div>
 <div class="group"><p>Central DC · Quiet indoor seating, with room to talk.</p>
 ${info("Fictional public venue. No booking has been made.")}</div>
 ${
   agreed
     ? status("You both agreed to this plan.") +
       go("reschedule", "Reschedule", "ghost") +
       plain("cancelPlan", "Cancel plan")
     : info("If you agree, this plan will appear for both of you.") +
       primary("agree", "Agree to this plan") +
       plain("decline", "Decline suggestion")
 }
 ${fold("My private availability", "Only times and areas that work for both of you are offered. Your other choices stay private.")}
 ${safety()}`;
}
function check() {
  const s = state;
  const yes = s.attendance === "Yes, we met";
  const top = tag("Private check-in · Optional", "lock");
  if (mode === "editAttendance")
    return (
      top +
      head("Change your answer?") +
      info(
        "Changing attendance or the date clears the follow-up answers and any venue choice saved from this check-in.",
      ) +
      primary("clearAttendance", "Clear and answer again") +
      plain("return", "Keep my answer")
    );
  if (s.attendance && (!yes || s.again))
    return (
      top +
      head("Thank you.") +
      status("Private answer saved in this example.") +
      info("Theo can’t see your answer. Your search hasn’t changed.") +
      link("editAttendance", "Change attendance") +
      plain("reportConcern", "Report a concern")
    );
  const items = yes
    ? ["Yes", "No", "Unsure", "Prefer not to answer"]
    : [
        "Yes, we met",
        "Still planning",
        "Rescheduled",
        "No, we didn’t meet",
        "Prefer not to answer",
      ];
  return (
    top +
    head(yes ? "Would you like to meet again?" : "Did you get to meet Theo?") +
    (yes
      ? status("You met on " + s.date + ".")
      : info("Your answers stay private. You can leave at any time.")) +
    `<fieldset class="fields"><legend class="eyebrow">${yes ? "This won’t send an invitation." : "Choose one answer"}</legend>${choices("response", items, s.pendingAnswer)}</fieldset>
 <div id="datepicker" hidden><label for="met" class="eyebrow">When did you meet? (DC date)</label><p class="tiny" id="range">Use a sample date from February 1–10, 2027.</p><input aria-describedby="range invalid" id="met" value="${s.pendingDate || ""}" type="date" min="2027-02-01" max="2027-02-10"><p id="invalid" role="status"></p></div>
 <button type="button" id="saveCheck" data-task="saveCheck" disabled class="primary">Save private answer</button>` +
    (yes ? plain("editAttendance", "Change attendance") : "") +
    plain("reportConcern", "Report a concern")
  );
}

function support() {
  if (mode === "help")
    return (
      tag("Help", "shield") +
      head("Safety Center") +
      info(
        "You can report a concern even after an introduction closes. This is a design example. It cannot file a real report or contact a responder.",
      ) +
      link("reportConcern", "Report a concern") +
      link("past", "Past connections") +
      plain("backSupport", "Go back")
    );
  if (mode === "past")
    return (
      tag("Safety Center") +
      head("Past connections") +
      info("Member B · Closed on February 8. No current profile is shown.") +
      link("reportConcern", "Report this connection") +
      plain("help", "Safety Center")
    );
  const copy = {
    block: [
      "Block this person?",
      "A block stops contact and closes the introduction or connection. Reporting is a separate choice.",
    ],
    reportConcern: [
      "Report a concern",
      "Reporting an open introduction closes it. A report is separate from blocking and private feedback. Nobody monitors this study. This example stops before collecting any information.",
    ],
    flag: [
      "Question this introduction",
      "Flagging closes this introduction and holds the pair for review. It doesn’t count as a pass. Use Report for a safety concern.",
    ],
  }[mode];
  if (!copy) return "";
  return (
    tag("Safety · Preview only", "shield") +
    head(copy[0]) +
    info(copy[1]) +
    info("No real action is available in this study.") +
    go("backSupport", "Back to the example", "ghost") +
    (mode === "reportConcern" ? "" : plain("reportConcern", "Report a concern"))
  );
}
const views = { welcome, interview, review, report, home, offer, plan, check };
function show(focus = true) {
  const [name, code, title, reason, tryIt, , source, url] = scenes[scene];
  const help = support();
  const mast = `<header class="mast">${wordmark}${scene === "welcome" ? "<span>Invitation preview</span>" : go("help", icon("shield") + "Safety")}</header>`;
  $("page").innerHTML = mast + (help || views[scene]());
  $("choice").replaceChildren();
  if (scene === "review" && mode === "preview")
    $("choice").append($("page").querySelector(".actions"));
  $("page").classList.remove("arrive");
  void $("page").offsetWidth;
  $("page").classList.add("arrive");
  $("paper").scrollTop = 0;
  $("member").innerHTML =
    scene === "welcome" && !help
      ? ""
      : [
          ["home", "Home", "home"],
          ["review", "About me", "me"],
          ["help", "Help", "help"],
        ]
          .map(
            ([key, label, i]) =>
              `<button type="button" data-task="${key}" ${(help ? key === "help" : scene === key || (["offer", "plan", "check"].includes(scene) && key === "home") || (["report", "interview"].includes(scene) && key === "review")) ? 'aria-current="page"' : ""}>${icon(i)}${label}</button>`,
          )
          .join("");
  $("mobile").value = scene;
  for (const b of $("scenes").children) {
    if (b.dataset.task === scene) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  }
  $("notes").innerHTML =
    `${tag(code + "   /   " + name)}<h2>${title}</h2><p>${reason}</p><h3>Try it</h3><p>${tryIt}</p>
 ${scene === "home" ? '<div class="tools">' + example("wait", "Scheduled") + example("hold", "On hold") + example("pending", "Pending") + "</div>" : ""}
 ${scene === "offer" && state.offer === "open" ? go("stale", "Simulate a change", "tight") : ""}
 ${scene === "review" && mode === "preview" ? go("outdated", "Simulate an outdated preview", "tight") : ""}
 <div>${go("earlier", icon("eye") + "Show earlier screen", "earlier")}</div>
 <div class="refs"><a href="${url}" target="_blank" rel="noreferrer">${source} ↗</a></div>
 <div class="smallLinks">${go("reset", "Reset examples", "tight")} <a href="brief.html">Build brief</a> <a href="rivals.html">Rivals</a></div>`;
  document.title = "Shero · " + name + " · Mobile study";
  if ($("saveCheck")) syncResponse();
  if (focus) {
    const title = $("page").querySelector("h1");
    title.focus({ preventScroll: true });
    const box = title.getBoundingClientRect(),
      viewport = $("paper").getBoundingClientRect();
    if (
      box.top >= viewport.bottom ||
      (box.bottom > viewport.bottom && box.height < viewport.height)
    )
      $("paper").scrollTop += box.top - viewport.top - 12;
  }
}
function navigate(to, focus = true) {
  scene = to;
  mode = message = prior = origin = "";
  scroll = 0;
  history.replaceState(null, "", "#" + scene);
  show(focus);
  window.scrollTo(0, 0);
}
function syncResponse() {
  const chosen = document.querySelector(
    'input[name="response"]:checked',
  )?.value;
  const needsDate = chosen === "Yes, we met";
  state.pendingAnswer = chosen || "";
  state.pendingDate = $("met").value;
  $("datepicker").hidden = !needsDate;
  $("invalid").textContent =
    needsDate && state.pendingDate && !$("met").validity.valid
      ? "Choose February 1–10, 2027 to save."
      : "";
  $("saveCheck").disabled =
    !chosen || (needsDate && (!$("met").value || !$("met").validity.valid));
}
document.addEventListener("input", (e) => {
  if (e.target.id === "newTime") {
    state.newTime = e.target.checked;
    $("replaceTime").disabled = !state.newTime;
  }
  if (e.target.id === "answer") {
    state.draft = e.target.value;
    $("draftStatus").textContent = state.draft
      ? "Unsent draft"
      : "Fictional only";
    $("draftHelp").textContent = draftHelp();
    $("finish").disabled = !!state.draft;
    $("send").disabled = !state.draft.trim();
    $("voice").disabled = !!state.draft;
    $("discard").dataset.task = state.draft ? "discard" : "skip";
    $("discard").textContent = state.draft ? "Discard draft" : "Skip";
  }
  if (e.target.name === "response" || e.target.id === "met") syncResponse();
});
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-task]");
  if (!btn) return;
  const t = btn.dataset.task;
  const s = state;
  if (t === "earlier") {
    const old =
      scene === "home" && s.home === "hold"
        ? "android-looking"
        : scenes[scene][5];
    const path = old.startsWith("../") ? old.slice(3) : "m21/mobile/" + old;
    $("capture").src = "../validation/" + path + ".png";
    $("capture").alt = "Archived Shero capture for " + scenes[scene][0];
    $("credit").textContent =
      path +
      " · Archived rehearsal. State and device may differ from the sample.";
    $("baseline").showModal();
    $("baseline").scrollTop = 0;
    return;
  }
  if (t === "close") {
    $("baseline").close();
    return;
  }
  if (t === "reset") {
    state = initial();
    navigate(scene);
    return;
  }
  if (ids.includes(t)) {
    navigate(t, !btn.closest("#scenes"));
    return;
  }
  message = "";
  if (["help", "flag", "block", "past", "reportConcern"].includes(t)) {
    if (!support()) {
      prior = mode;
      origin =
        (btn.closest("#member")
          ? "#member "
          : btn.closest(".mast")
            ? ".mast "
            : "#page ") +
        '[data-task="' +
        t +
        '"]';
      scroll = $("paper").scrollTop;
    }
    mode = t;
  } else if (t === "backSupport") {
    mode = prior;
    show(false);
    $("paper").scrollTop = scroll;
    document.querySelector(origin)?.focus({ preventScroll: true });
    return;
  } else if (t.startsWith("example-")) {
    s.home = t.slice(8);
    mode = "";
  } else
    switch (t) {
      case "return":
        if (mode === "reschedule") s.newTime = false;
        mode = "";
        break;
      case "finish":
        navigate("review");
        return;
      case "sample":
        s.draft = "I run on Saturdays. On Sundays I work.";
        mode = "";
        break;
      case "discard":
        s.draft = "";
        mode = "";
        break;
      case "sent":
        s.draft = "";
        mode = "sent";
        break;
      case "allow":
        s.shared = true;
        message =
          "Wording approved. Matching is still " + (s.match ? "on." : "off.");
        mode = "";
        break;
      case "revoke":
        s.shared = false;
        message = "Sharing stopped. Matching is unchanged.";
        mode = "";
        break;
      case "matchOn":
      case "matchOff":
        s.match = t === "matchOn";
        message =
          "Running for matching " +
          (s.match ? "on" : "off") +
          ". Your portrait hasn’t changed.";
        mode = "";
        break;
      case "change":
        s.travel = 20;
        s.changed = true;
        message =
          "Travel limit updated from 30 to 20 minutes. Travel matching is off. Your portrait hasn’t changed.";
        mode = "";
        break;
      case "travelConfirm":
        s.changed = false;
        message = "20 minutes for matching only.";
        mode = "";
        break;
      case "stayed":
        message = "Your choices are unchanged.";
        break;
      case "hide":
        s.removed = true;
        break;
      case "decide":
        s.offer = mode === "accept" ? "yes" : "closed";
        mode = "";
        break;
      case "expire":
        s.offer = "closed";
        mode = "";
        break;
      case "agree":
        s.plan = "agreed";
        mode = "";
        break;
      case "replaceTime":
      case "clearPlan":
      case "decline":
        s.planNotice =
          t === "replaceTime"
            ? "Your new availability is saved. The old plan and reminders are gone. There’s no shared time yet."
            : t === "decline"
              ? "Suggestion removed. No date was agreed."
              : "Availability, plan and reminders cleared. Your chat stays open.";
        s.plan = "empty";
        mode = "";
        break;
      case "clearAttendance":
        s.pendingDate =
          s.pendingAnswer =
          s.attendance =
          s.again =
          s.date =
          mode =
            "";
        break;
      case "saveCheck": {
        const value = document.querySelector(
          'input[name="response"]:checked',
        ).value;
        if (s.attendance) s.again = value;
        else {
          s.attendance = value;
          s.date = $("met").value;
        }
        mode = "";
        break;
      }
      default:
        mode = t;
    }
  show();
  if (t === "sample") $("answer").focus();
  if (t.startsWith("example-") || t === "stale" || t === "outdated")
    window.scrollTo(0, 0);
});
if (new URLSearchParams(location.search).has("phone"))
  document.body.classList.add("solo");
$("scenes").innerHTML = ids
  .map((k) => go(k, "<span>" + number(k) + "</span>" + scenes[k][0]))
  .join("");
$("mobile").innerHTML = ids
  .map(
    (k) =>
      '<option value="' +
      k +
      '">' +
      number(k) +
      " · " +
      scenes[k][0] +
      "</option>",
  )
  .join("");
$("mobile").onchange = (e) => navigate(e.target.value, false);
const readHash = () =>
  ids.includes(location.hash.slice(1)) ? location.hash.slice(1) : "review";
window.addEventListener("hashchange", () => {
  scene = readHash();
  mode = message = "";
  show();
});
scene = readHash();
show(false);
