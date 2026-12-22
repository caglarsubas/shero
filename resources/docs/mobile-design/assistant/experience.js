(() => {
  "use strict";
  const root = document.getElementById("sh-assistant");
  const $ = (q) => root.querySelector(q),
    $$ = (q) => Array.from(root.querySelectorAll(q));
  const box = $(".sh-content"),
    field = $(".sh-input input"),
    picker = $(".sh-tools select");
  const art = {
    river: "../assets/river.png",
    portrait: "../assets/portrait.png",
    pair: "../assets/encounter.svg",
  };
  const paths = {
    shield: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-5",
    mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3",
    up: "M12 20V4M5 11l7-7 7 7",
    next: "M4 12h16m-7-7 7 7-7 7",
    back: "M20 12H4m7-7-7 7 7 7",
    jump: "M20 5v7Q20 16 16 16H4m5-5-5 5 5 5",
    go: "M9 5l7 7-7 7",
    replay: "M4 4v6h6M4 10a8.3 8.3 0 1 1 .5 6",
    lock: "M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 15v2",
    time: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2",
    check: "M4 12l5 5L20 6",
    play: "M6 4l13 8-13 8z",
    stop: "M5 5h14v14H5z",
    eye: "M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  };
  const icon = (name) =>
    '<svg class="sh-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>';
  const esc = (x) =>
    String(x)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const pad = (n) => String(n).padStart(2, "0");
  const scenarios = [
    [
      "Join by invitation",
      "join",
      "An invitation, first.",
      "Shero checks local capacity before asking personal questions. Try the waitlist if the city is full.",
      "Can I join in DC?",
      "Is the pilot free?",
    ],
    [
      "Account & checks",
      "verify",
      "A protected start.",
      "An invitation gets Emma here. Verification and optional permissions stay separate.",
      "What check is left?",
      "I lost my phone",
    ],
    [
      "The interview",
      "interview",
      "One answer at a time.",
      "Type your own fictional answer or use the voice example. Pause before sending to test recovery.",
      "I run on Saturdays.",
      "Where did I stop?",
    ],
    [
      "Review & sharing",
      "review",
      "Private by default.",
      "Ask what is visible, approve only the proposed line, then ask again. Matching stays independent.",
      "What would someone see about my running?",
      "Make my travel limit 20 minutes.",
      "Prepare a private reflection",
    ],
    [
      "Search & waiting",
      "wait",
      "A reason to wait.",
      "Change one constraint without repeating the interview. Advance the demo when the reviewer has an introduction.",
      "When will I hear back?",
      "I’m free Thursday after six.",
      "Can I pause?",
    ],
    [
      "The introduction",
      "offer",
      "One introduction.",
      "Ask about Theo or check what he can see. Your decision stays private until you both say yes.",
      "Why this introduction?",
      "What can Theo see about me?",
      "What would someone see about my running?",
    ],
    [
      "Private chat",
      "chat",
      "Your words, your send.",
      "Shero can draft from an approved interest. Messages stay in a separate composer that only you can send from.",
      "Help me start a conversation.",
      "Could we do Thursday after six?",
      "Read our chat",
    ],
    [
      "Plan a date",
      "plan",
      "One plan for two.",
      "Start with shared availability. A proposal becomes a date only after both people agree to the same details.",
      "Could we do Thursday after six?",
      "What about Saturday instead?",
    ],
    [
      "Meeting day",
      "day",
      "Just the essentials.",
      "Share only the agreed place and time. Change the plan and check what happens to the old link.",
      "Who can still see my plan?",
      "Tell Maya where I’ll be.",
      "Move Thursday to Saturday.",
    ],
    [
      "Private feedback",
      "feedback",
      "After the date.",
      "Attendance, interest and a request for a quieter place are independent. Try changing just the venue preference.",
      "Could we try quieter places?",
      "We met. I’d see him again.",
    ],
    [
      "What’s next",
      "nextstep",
      "Go at your pace.",
      "Private interest starts nothing. Ask for help with a second date, take a break or end the connection.",
      "Help plan another date.",
      "Can I pause?",
      "Close this connection.",
    ],
    [
      "Friends & events",
      "event",
      "Your circle, your choice.",
      "An RSVP gives the host a name. A friend invitation, matching and profile visibility are separate choices.",
      "What would my friend see?",
      "Who else is attending?",
    ],
    [
      "Safety & support",
      "help",
      "Help without a detour.",
      "Try a block, then report the closed connection. Neither requires asking the assistant.",
      "I need to report someone.",
      "Block him",
      "How do I contact support?",
    ],
    [
      "Privacy & exit",
      "privacy",
      "What left your hands?",
      "Compare past delivery with current permissions. Stop sharing, inspect devices or take a break.",
      "What have I already shared?",
      "Hide my profile.",
      "Delete my account.",
    ],
    [
      "Costs & receipts",
      "cost",
      "The pilot is free.",
      "Explore a separate future trial to see terms, a sample receipt and the support path. No real transactions.",
      "Will this cost me anything?",
      "How do I dispute a charge?",
    ],
  ];
  const names = {
    join: 1,
    full: 1,
    waitlist: 1,
    verify: 2,
    photo: 2,
    recovery: 2,
    devices: 2,
    interview: 3,
    rest: 3,
    review: 4,
    visibility: 4,
    share: 4,
    matching: 4,
    edit: 4,
    reflection: 4,
    prepare: 4,
    eraseReport: 4,
    travel: 4,
    travelMatch: 4,
    ready: 5,
    wait: 5,
    availability: 5,
    hold: 5,
    offer: 6,
    why: 6,
    recipient: 6,
    yes: 6,
    pass: 6,
    withdraw: 6,
    chat: 7,
    opener: 7,
    plan: 8,
    proposed: 8,
    revise: 8,
    day: 9,
    sendplan: 9,
    viewplan: 9,
    homeSafe: 9,
    feedback: 10,
    interest: 10,
    quieter: 10,
    nextstep: 11,
    again: 11,
    pause: 11,
    paused: 11,
    close: 11,
    event: 12,
    friend: 12,
    club: 12,
    clubmatch: 12,
    clubshow: 12,
    help: 13,
    report: 13,
    block: 13,
    support: 13,
    case: 13,
    privacy: 14,
    history: 14,
    hide: 14,
    remove: 14,
    copy: 14,
    cost: 15,
    trial: 15,
    receipt: 15,
    dispute: 15,
  };
  const sample = "I run on Saturdays.";
  const standard = "I always save Sunday lunch for friends.";
  const line = "I enjoy weekend runs";
  const fmtTime = (a) =>
    a === "later"
      ? "Sunday, Feb 21 · 11 AM"
      : a === "sat"
        ? "Saturday, Feb 13 · 11 AM"
        : a === "second"
          ? "Saturday, Feb 20 · 11 AM"
          : "Thursday, Feb 11 · 6:30 PM";
  const spot = (a) =>
    a === "sat"
      ? "Maple Courtyard"
      : a === "second"
        ? "Willow Tea Room"
        : "Linden Café";
  const idea = "What’s your favorite place to find a secondhand book in DC?";
  let s,
    view,
    scene,
    trail = [],
    stats,
    flash = "",
    mode = "",
    lastRequest = "",
    prompts = [],
    origin = 6,
    reply = "",
    proposed = 20;
  const accepted = () => s.link === "open";
  const offered = () => ["offer", "yes"].includes(s.link);
  const live = () => accepted() || offered();
  const suggestion = () =>
    s.source &&
    /\brun(?:s|ning)?\b/i.test(s.source) &&
    !/\b(never|not|no|quit|stop|hate|avoid)\b|n.t |don.t/i.test(s.source) &&
    /saturday|sunday|weekend/i.test(s.source)
      ? line
      : "";
  function example(n) {
    origin = n;
    s = {
      admitted: n >= 2,
      finished: n >= 4,
      member: n >= 3,
      verified: n >= 3,
      source: n >= 4 ? sample : "",
      shared: [6, 7, 8, 9, 10, 11, 13, 14].includes(n),
      match: false,
      travel: 30,
      travelOn: n >= 5,
      active: [5, 6, 7, 8, 9, 10, 11, 13].includes(n),
      avail: "Thu after 6 · Sat morning",
      link:
        n === 6 ? "offer" : [7, 8, 9, 10, 11, 13].includes(n) ? "open" : "none",
      history: [6, 7, 8, 9, 10, 11, 13, 14].includes(n),
      plan: n === 9 ? "agreed" : [10, 11].includes(n) ? "past" : "none",
      when: "thu",
      met: n === 11 ? "Yes" : "",
      interest: n === 11 ? "Yes" : "",
      sent: [],
      draft: "",
      answer: "",
      planShare: n === 9,
      again: false,
      paused: false,
      blocked: false,
      offline: false,
      incognito: false,
      quiet: false,
      report: false,
    };
    stats = { asks: 0, choices: 0, menus: 0, clarify: 0, events: 0 };
    scene = n;
    view = scenarios[n - 1][1];
    trail = [];
    lastRequest = "";
    flash = "";
    reply = "";
    mode = "";
    proposed = 20;
    field.value = "";
    render();
  }
  function current() {
    if (s.deleted) return "deleted";
    if (!s.member)
      return s.waitlisted ? "waitlist" : s.admitted ? "verify" : "join";
    if (s.rest) return "rest";
    if (accepted())
      return s.again
        ? "again"
        : s.plan === "agreed"
          ? "day"
          : s.plan === "proposed"
            ? "proposed"
            : s.plan === "past"
              ? s.met
                ? s.interest
                  ? "nextstep"
                  : "interest"
                : "feedback"
              : "chat";
    if (offered()) return s.link;
    if (s.paused) return "paused";
    if (s.active) return s.held ? "hold" : "wait";
    if (!s.finished && !s.source) return "interview";
    return s.started ? "ready" : "review";
  }
  const b = (action, text, cls = "") =>
    '<button type="button" class="' +
    cls +
    '" data-act="' +
    action +
    '">' +
    text +
    "</button>";
  const h = (title, sub = "") =>
    "<div><h1>" +
    title +
    "</h1>" +
    (sub ? '<div class="sh-caption">' + sub + "</div>" : "") +
    "</div>";
  const label = (text, side = "") =>
    '<div class="sh-kicker">' +
    text +
    (side ? "<span>" + side + "</span>" : "") +
    "</div>";
  const p = (t) => "<p>" + t + "</p>",
    note = (t) => '<p class="sh-text">' + t + "</p>",
    quote = (t) => '<blockquote class="sh-quote">“' + esc(t) + "”</blockquote>";
  const priv = (label, body) =>
    '<div class="sh-private"><b>' +
    icon("lock") +
    label +
    "</b>" +
    body +
    "</div>";
  const facts = (...pairs) =>
    '<dl class="sh-record">' +
    pairs
      .filter(Boolean)
      .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + esc(v) + "</dd></div>")
      .join("") +
    "</dl>";
  const photo = (key = "river") =>
    '<img src="' +
    art[key] +
    '" alt="' +
    (key === "portrait" ? "Illustrated portrait of Theo by the Potomac" : "") +
    '" class="' +
    (key === "pair" ? "sh-art" : "sh-photo sh-" + key) +
    '">';
  const actions = (id, text, alt, minor) =>
    '<div class="sh-a">' +
    (alt ? b(alt, minor) : "") +
    b(
      id,
      text,
      "sh-primary" +
        (["erase", "ban", "confirmClose"].includes(id) ? " sh-danger" : ""),
    ) +
    "</div>";
  const pair = (act, text) => actions(act, text, "back", "Cancel");
  const links = (...items) =>
    '<div class="sh-links">' +
    items
      .filter(Boolean)
      .map((x) => b(...x))
      .join("") +
    "</div>";
  const rows = (...items) =>
    '<div class="sh-rows">' +
    items
      .filter(Boolean)
      .map(([a, t]) => b(a, t + icon("go")))
      .join("") +
    "</div>";
  const end = (...parts) => '<div class="sh-end">' + parts.join("") + "</div>";
  const demo = (...items) =>
    '<div class="sh-demo"><span>Simulate</span>' +
    items
      .filter(Boolean)
      .map(([a, t]) => b(a, icon("play") + t))
      .join("") +
    "</div>";
  const txt = (key, title, value, ph = "") =>
    '<label class="sh-label">' +
    title +
    '<textarea rows="2" maxlength="500" data-field="' +
    key +
    '" placeholder="' +
    esc(ph) +
    '">' +
    esc(value) +
    "</textarea></label>";
  const check = (key, text, on = false) =>
    '<label class="sh-confirm"><input type="checkbox" data-field="' +
    key +
    '" ' +
    (on ? "checked" : "") +
    ">" +
    text +
    "</label>";
  const result = () =>
    flash ? '<div class="sh-q">' + icon("check") + esc(flash) + "</div>" : "";
  const off = (a) => (a ? "On" : "Off");
  const dateDetails = (a) =>
    facts(
      ["When", fmtTime(a)],
      ["Place", spot(a) + " · DC"],
      ["Access", "Step-free · Public"],
      ["Cost", "$6–10 each · No booking"],
    );
  const travelDetails = () =>
    facts(
      ["Travel limit", s.travel + " minutes"],
      ["Used for matching", off(s.travelOn)],
      ["In my portrait", "Never"],
    );
  const consent = () =>
    facts(
      ["In my portrait", off(s.shared)],
      ["Used for matching", off(s.match)],
      s.match && ["Matching until", "May 2, 2027 · DC"],
    );
  const allowLine = () => suggestion() && s.shared;
  const planAudience = () =>
    facts(
      ["Shared with", s.planShare ? "Maya" : "No outside contact"],
      s.planShare && [
        "Access ends",
        s.when === "thu"
          ? "Feb 11 · 9:30 PM DC"
          : s.when === "sat"
            ? "Feb 13 · 2 PM DC"
            : s.when === "later"
              ? "Feb 21 · 2 PM DC"
              : "Feb 20 · 2 PM DC",
      ],
    );
  const card = () =>
    h("Emma, 32", "Capitol Hill, DC · Earlier approved profile") +
    quote(standard) +
    (allowLine()
      ? quote(suggestion())
      : note("No running detail appears here.")) +
    facts(
      ["Reason", "Making time for friends"],
      ["Card expires", "Feb 5 · 6 PM DC"],
    );
  const userActions = () =>
    rows(
      ["review", "My details & permissions"],
      ["privacy", "Privacy controls"],
      ["devices", "Devices & recovery"],
      ["event", "Friends & events"],
      ["cost", "Costs & receipts"],
      ["help", "Help & safety"],
    );
  const samplePhrase = () =>
    view === "interview"
      ? sample
      : prompts[0] || "What would someone see about my running?";
  function body() {
    switch (view) {
      case "quick":
        return (
          label("Ask Shero", icon("lock") + " Private") +
          h("What’s on your <i>mind?</i>") +
          note("Ask in your own words or try one of these suggestions.") +
          rows(...prompts.map((q, i) => ["ask" + i, q])) +
          end(
            links(
              ["voice", icon("mic") + " Try sample voice"],
              ["back", "Return to my task"],
            ),
          )
        );
      case "join":
        return (
          label("Washington, DC", "Free pilot") +
          photo("pair") +
          h("Let’s meet <i>one</i> person at a time.") +
          p(
            "Tell me what matters to you. I’ll look for a fit, and a person reviews every introduction.",
          ) +
          note(
            "For invited adults in DC. Type or choose simulated voice. Enrollment is closed outside this demo.",
          ) +
          end(
            actions("redeem", "Use sample invitation " + icon("next")),
            demo(["full", "City at capacity"]),
          )
        );
      case "full":
        return (
          label("DC · Admissions") +
          h("There’s a wait in DC.") +
          p(
            "There’s no review date yet. I only need your fictional email to hold a place. Your story can wait.",
          ) +
          facts(["Sample contact", "e•••@example.test"]) +
          end(pair("queue", "Join waitlist"))
        );
      case "waitlist":
        return (
          label("DC · Waitlist") +
          h("You’re on the list.") +
          p(
            "I’ll let you know when invitations reopen. No interview or matching has started.",
          ) +
          end(
            actions("leaveQueue", "Leave waitlist"),
            demo(["redeem", "Invitation available"]),
          )
        );
      case "verify":
        return (
          label("Your account", "Demo checks") +
          h("Let’s get you set up.") +
          p(
            "I’ll use your answers to prepare a private review. You decide what helps with matching and what gets shown.",
          ) +
          facts(
            ["Email", "e•••@example.test"],
            [
              "Account & age 18+",
              s.member ? "Confirmed" : "Sample check ready",
            ],
            ["Photo consistency", s.verified ? "Confirmed" : "Pending"],
          ) +
          note(
            "A check cannot guarantee safety. Voice, reflections, alerts and research are optional and off.",
          ) +
          end(
            actions("verifyAll", "Agree & verify demo account"),
            links(
              ["recovery", "Recover access"],
              ["photo", "Check separately"],
            ),
          )
        );
      case "photo":
        return (
          label("Account checks") +
          h("One check left.") +
          p(
            "The sample photo needs another look. Your interview is available while matching waits.",
          ) +
          note("This check shares no photo with other members.") +
          end(
            actions("verifyAll", "Retry demo checks"),
            links(
              ["deferPhoto", "Continue by text"],
              ["support", "Request review"],
            ),
          )
        );
      case "recovery":
        return (
          label("Private access") +
          h("Get back in safely.") +
          p(
            "Use a one-time link in the fictional inbox. Signing back in never restores a permission you withdrew.",
          ) +
          end(
            actions("recover", "Send sample link"),
            links(["support", "I can’t use this inbox"]),
          )
        );
      case "devices":
        return (
          label("Account security") +
          h("Your sign-ins") +
          facts(
            ["This device", "Active"],
            ["Other phone", s.signedOut ? "Signed out" : "Yesterday · DC"],
          ) +
          note("Only the other session will end. You’ll stay signed in here.") +
          end(
            !s.signedOut ? actions("logoutOther", "Sign out other phone") : "",
            rows(
              ["recovery", "Recover access"],
              ["report", "Report unfamiliar sign-in"],
            ),
          )
        );
      case "interview":
        return (
          label("Getting to know you", "Last topic") +
          h("What’s a good <i>ordinary</i> weekend?") +
          p(
            "Even a small ritual tells me something. What do you make time for?",
          ) +
          priv(
            "Only you",
            note(
              "Your answer starts private. Review it before deciding what anyone sees.",
            ),
          ) +
          txt("answer", "Your answer", s.answer, "I run on Saturdays…") +
          links(
            ["sample", "Use a sample answer"],
            !s.offline && ["voice", icon("mic") + " Try voice"],
          ) +
          end(
            actions("finish", "Review my answer", "rest", "Pause"),
            links(["skip", "Skip & finish"]),
          )
        );
      case "rest":
        return (
          label("Interview · Paused") +
          photo() +
          h("We can pick this up later.") +
          p(
            "Your unsent words are hidden on this page. When you return, I’ll open the same question in text.",
          ) +
          end(
            actions("resumeInterview", "Resume by text"),
            links(["discardDraft", "Discard draft"]),
          )
        );
      case "review":
        return (
          label("Private review", icon("lock") + " Only you") +
          h(s.source ? "What I heard" : "Nothing recorded yet") +
          (s.source
            ? priv("Your words", quote(s.source)) +
              consent() +
              (suggestion()
                ? note(
                    (s.shared
                      ? "Approved wording · "
                      : "Suggested wording · ") + esc(suggestion()),
                  )
                : note(
                    "This detail stays private. I have no wording to propose.",
                  ))
            : note("You can leave the question open or add an answer.")) +
          rows(
            ["edit", "Correct my answer"],
            s.source && ["matching", "Change matching use"],
            ["travel", "Travel · " + s.travel + " min"],
            [s.reflection ? "reflection" : "prepare", "Private reflection"],
          ) +
          end(
            suggestion()
              ? actions(
                  s.shared ? "visibility" : "share",
                  s.shared ? "See approved wording" : "Preview exact wording",
                )
              : actions("interview", "Return to interview"),
            links([
              accepted() || offered() || s.active ? "home" : "ready",
              live() || s.active ? "Return home" : "Continue to search",
            ]),
          )
        );
      case "visibility":
        return (
          label("My sharing", icon("eye") + " Portrait") +
          h(
            allowLine()
              ? "Here’s the exact line."
              : "Nothing about running is shared.",
          ) +
          (allowLine()
            ? quote(suggestion()) +
              facts(
                ["Who can see it", "Reviewer & introduction"],
                ["Sharing ends", "May 9, 2027 · 11 AM DC"],
                ["Used for matching", off(s.match)],
                s.match && ["Matching ends", "May 2, 2027 · DC"],
              )
            : facts(
                ["Used for matching", off(s.match)],
                s.match && ["Matching ends", "May 2, 2027 · DC"],
              )) +
          note(
            "Your original answer and route stay private." +
              (offered() && s.shared
                ? " Stopping sharing closes this introduction."
                : ""),
          ) +
          end(
            suggestion()
              ? actions(
                  s.shared ? "stopShare" : "share",
                  s.shared ? "Stop sharing" : "Review suggested wording",
                )
              : "",
            links(
              ["matching", "Matching use"],
              ["review", "Review my details"],
            ),
            s.active || live()
              ? links(["home", "Return home"])
              : links(["ready", "Continue to search"]),
          )
        );
      case "share":
        return (
          label("My sharing", "Preview only") +
          h("Before you share") +
          quote(suggestion()) +
          facts(
            ["Audience", "Reviewer & introduction"],
            ["Sharing ends", "May 9, 2027 · 11 AM DC"],
            ["Used for matching", off(s.match)],
          ) +
          note(
            "Only this line may appear in your portrait. Your precise day and route stay private. Matching stays " +
              (s.match ? "on." : "off.") +
              (offered()
                ? " This change closes the pending offer for review."
                : ""),
          ) +
          end(
            pair("approve", "Allow this wording"),
            demo(["expire", "Preview expires"]),
          )
        );
      case "matching":
        return (
          label("Private matching") +
          h(
            s.match ? "Stop using this detail?" : "Use this detail privately?",
          ) +
          priv("Your words", quote(s.source)) +
          note(
            (s.match
              ? "I’ll remove it from matching."
              : "I can consider this preference through May 2, 2027 in DC.") +
              " Portrait sharing stays " +
              (s.shared ? "on." : "off.") +
              (offered() ? " This closes the open introduction." : ""),
          ) +
          end(
            pair(
              "toggleMatch",
              s.match ? "Stop matching use" : "Use for matching",
            ),
          )
        );
      case "edit":
        return (
          label("Your words") +
          h("What should I remember?") +
          txt("edit", "Private source", s.edit ?? s.source) +
          note(
            "Replacing a detail clears its permissions and any reflection based on it. Review again before using it." +
              (offered() ? " The open introduction will close." : ""),
          ) +
          end(pair("saveEdit", "Save correction"))
        );
      case "travel":
        return (
          label("My travel limit", "Private") +
          h("A shorter trip?", "Currently " + s.travel + " minutes") +
          '<label class="sh-label">New limit in minutes<input type="number" min="1" max="180" data-field="minutes" value="' +
          esc(proposed) +
          '"></label>' +
          note(
            "Saving replaces the current limit and turns off its matching use until you approve it again. Your route stays private." +
              (offered() ? " The current offer will close." : ""),
          ) +
          end(pair("saveTravel", "Save new limit"))
        );
      case "travelMatch":
        return (
          label("Travel · Private") +
          h("Use " + s.travel + " minutes for matching?") +
          travelDetails() +
          note("This affects travel fit only. Your portrait stays the same.") +
          end(pair("permitTravel", "Confirm matching"))
        );
      case "prepare":
        return (
          label("Private reflection") +
          h("A thought for you alone.") +
          p(
            "I can reflect on your weekend answer. Only you can read it. It won’t change your search.",
          ) +
          end(pair("createReport", "Prepare reflection"))
        );
      case "reflection":
        return (
          label("Reflection", "Private") +
          h("Time for yourself") +
          priv("Your words", quote(s.source)) +
          p(
            suggestion()
              ? "A weekend run might be your way of making space for yourself."
              : "What part of this moment would you want to keep just for yourself?",
          ) +
          note(
            "A possibility, open to correction. Nothing here changes matching.",
          ) +
          end(
            actions("review", "Back to review"),
            links(
              ["edit", "Correct source"],
              ["eraseReport", "Delete reflection"],
            ),
          )
        );
      case "eraseReport":
        return (
          label("Private reflection") +
          h("Delete this reflection?") +
          p("Your original answer and choices will stay as they are.") +
          end(pair("purge", "Delete reflection"))
        );
      case "ready":
        return (
          label("Your search") +
          h("Ready to meet someone?") +
          (s.verified
            ? ""
            : note("Finish the photo check before starting your search.")) +
          facts(
            ["Looking for", "A lasting relationship"],
            ["Available", s.avail],
            ["Private travel limit", s.travel + " min"],
            ["Running line", s.shared ? "Approved" : "Private"],
          ) +
          note(
            "Your earlier Sunday lunch line stays approved. Confirm these search details for seven days. Travel will be used privately. Your other permissions stay as they are.",
          ) +
          end(
            actions(
              s.verified ? "start" : "photo",
              s.verified ? "Start my search" : "Finish photo check",
            ),
            links(
              ["availability", "Edit availability"],
              ["travel", "Edit travel"],
            ),
          )
        );
      case "wait":
        return (
          label("My search", "Washington, DC") +
          photo() +
          h("I’m still looking, <i>Emma.</i>") +
          p(
            "No introduction fits your current choices yet. Your next review is scheduled for Thursday, Feb 4.",
          ) +
          facts(
            ["Available", s.avail],
            [
              "Travel",
              s.travelOn ? s.travel + " minutes" : "Needs confirmation",
            ],
            ["Readiness through", "Feb 8 · DC"],
          ) +
          note(
            "A person reviews each introduction. Your search stays on your terms.",
          ) +
          end(
            links(
              ["availability", "Change my times"],
              ["pause", "Pause search"],
            ),
            s.excluded || s.blocked
              ? note("No further introductions are available in this example.")
              : demo(["release", "Reviewer approves a match"]),
          )
        );
      case "availability":
        return (
          label("Availability", "Private") +
          h("When works for you?") +
          facts(["Currently", s.avail]) +
          txt(
            "availability",
            "New availability · Washington, DC",
            s.availability || s.avail,
          ) +
          note(
            "Only overlapping times can appear after two yeses. This doesn’t send a message or book a date.",
          ) +
          end(pair("saveAvail", "Save availability"))
        );
      case "hold":
        return (
          label("Incognito · Preview for Theo") +
          card() +
          note(
            "Allow just Theo to see this exact card? This releases one introduction. You still decide whether to meet.",
          ) +
          end(
            actions(
              "releaseOne",
              "Allow this recipient",
              "declineHold",
              "Decline",
            ),
          )
        );
      case "offer":
        return (
          label("Your introduction", icon("time") + " Fri, Feb 5 · 6 PM DC") +
          photo("portrait") +
          h("Emma, meet <i>Theo.</i>", "33 · Mount Pleasant, DC") +
          quote(
            "I go in for one book and come out with a stack for my friends.",
          ) +
          note(
            "You both make time for the people you love. A human reviewer chose this introduction.",
          ) +
          links(
            ["why", "Why Theo?"],
            ["recipient", icon("eye") + " What can he see?"],
          ) +
          end(
            actions("accept", "I’d like to meet", "pass", "Pass"),
            note("Your answer is private until you both say yes."),
          )
        );
      case "why":
        return (
          label("This introduction") +
          h("You both show up.") +
          p(
            "You make a point of seeing friends every week. Theo’s approved card mentions picking out books for his friends.",
          ) +
          priv(
            "Your private check",
            note(
              "This introduction fits your confirmed travel limit. Your limit stays private.",
            ),
          ) +
          note(
            "I can explain the approved card. Theo’s interview and private preferences stay with him.",
          ) +
          end(
            actions("offer", "Back to Theo"),
            links(["recipient", "What can he see?"], ["help", "Flag an error"]),
          )
        );
      case "recipient":
        return (
          label("Theo’s view", "Approved card") +
          card() +
          note(
            "Your unedited answers, daily route and travel limit stay private.",
          ) +
          end(
            actions("offer", "Return to introduction"),
            links(["visibility", "Review my sharing"]),
          )
        );
      case "yes":
        return (
          label("Your decision", "Private") +
          h("I’ve saved your yes.") +
          p(
            "Theo can’t see your answer. If you both accept by Friday at 6 PM DC, you can start talking here.",
          ) +
          priv(
            "Only you",
            note(
              "Your times and private notes stay with you until there’s a mutual yes.",
            ),
          ) +
          end(
            links(["withdraw", "Withdraw my yes"], ["help", "Safety"]),
            demo(["mutual", "Theo accepts"], ["timeout", "Offer expires"]),
          )
        );
      case "pass":
      case "withdraw":
        return (
          label("Your decision") +
          h("Close this introduction?") +
          p(
            "Neither person will see who closed it. There’s no automatic replacement.",
          ) +
          end(
            pair(
              "endOffer",
              view === "pass" ? "Confirm pass" : "Withdraw my yes",
            ),
          )
        );
      case "chat":
        return (
          label("Private chat", icon("lock") + " Two yeses") +
          h("You & Theo") +
          note(
            "Messages stay between you. Shero cannot read this conversation.",
          ) +
          '<div class="sh-thread"><p>Hi Emma! What’s the last book you gave someone?</p>' +
          s.sent.map((m) => '<p class="mine">' + esc(m) + "</p>").join("") +
          "</div>" +
          txt("draft", "Message to Theo", s.draft, "Write your own reply…") +
          actions("sendChat", "Send to Theo") +
          links(["opener", "Draft an opener"], ["plan", "Plan a date"]) +
          end(links(["close", "End connection"], ["block", "Block Theo"]))
        );
      case "opener":
        return (
          label("Draft · From his card") +
          h("A question for Theo") +
          note(
            "I used Theo’s approved interest in books. Your private conversation stays outside Shero.",
          ) +
          txt("opener", "Edit before sending", s.opener || idea) +
          end(pair("sendChat", "Send to Theo"))
        );
      case "plan":
      case "revise":
        return (
          label(
            view === "revise" ? "Change of plan" : "A date for two",
            "Draft · DC",
          ) +
          h(spot(s.pick || "thu")) +
          dateDetails(s.pick || "thu") +
          note(
            view === "revise"
              ? "Proposing this change cancels the previous plan, reminder and any shared link. Both of you must agree again."
              : "This time works for both of you. Theo sees only this proposal. Nothing is booked.",
          ) +
          (["second", "later"].includes(s.pick)
            ? ""
            : links([
                s.pick === "sat" ? "thursday" : "saturday",
                s.pick === "sat" ? "Try Thursday" : "Try Saturday instead",
              ])) +
          end(
            pair(
              "propose",
              view === "revise" ? "Propose change" : "Propose to Theo",
            ),
          )
        );
      case "proposed":
        return (
          label("Date proposed") +
          h("Waiting for Theo.") +
          dateDetails(s.when) +
          note(
            "Your proposal is private to this connection. There’s no confirmed plan or active reminder yet.",
          ) +
          end(
            links(["cancelPlan", "Withdraw proposal"], ["chat", "Open chat"]),
            demo(["agree", "Theo agrees"]),
          )
        );
      case "day":
        return (
          label("Agreed date", "Washington, DC") +
          photo() +
          h(spot(s.when), fmtTime(s.when) + " · Both agreed") +
          note("A public spot with step-free access. No reservation needed.") +
          planAudience() +
          links(
            [
              s.planShare ? "viewplan" : "sendplan",
              s.planShare ? "Manage access" : "Share with Maya",
            ],
            ["revise", "Reschedule"],
          ) +
          end(
            actions("homeSafe", "I’m home"),
            links(["chat", "Message Theo"], ["help", "Get help"]),
            demo(["afterDate", "Later that evening"]),
          )
        );
      case "sendplan":
        return (
          label("Share plan", "Preview") +
          h("What Maya will see") +
          p(spot(s.when) + " · " + fmtTime(s.when) + " DC") +
          note(
            "This sample link lasts three hours after the planned start. No profile, chat or live location is included. You can revoke it at any time.",
          ) +
          end(pair("sharePlan", "Share with Maya"))
        );
      case "viewplan":
        return (
          label("Plan access") +
          h(
            s.planShare ? "Maya can see the plan." : "No one else has access.",
          ) +
          planAudience() +
          note(
            "The agreed place and time are visible to you and Theo. A change cancels any old link. No live location is shared.",
          ) +
          end(
            actions(
              s.planShare ? "revokeLink" : "sendplan",
              s.planShare ? "Revoke access" : "Share with Maya",
            ),
            links(["day", "Return to date"]),
          )
        );
      case "homeSafe":
        return (
          label("Private check-in") +
          h("Home for the night?") +
          p(
            "This closes the demo check-in. I won’t assume you met or send anyone your location.",
          ) +
          end(pair("afterDate", "Confirm I’m home"))
        );
      case "feedback":
        return (
          label("After the date", icon("lock") + " Only you") +
          h("Did you meet?") +
          p(spot(s.when) + " · " + fmtTime(s.when) + " DC") +
          note(
            "Your answer stays private. It won’t change your search or send Theo a message.",
          ) +
          end(
            actions("met", "Yes, we met", "missed", "We didn’t"),
            links(
              ["unknown", "I’m unsure"],
              ["skipFeedback", "Skip"],
              ["help", "Get help"],
            ),
          )
        );
      case "interest":
        return (
          label("Private reflection") +
          h("Would you like to meet again?") +
          p(
            "This answer is for you. I won’t share it or arrange another date.",
          ) +
          end(
            actions("positive", "I would", "negative", "No, thanks"),
            links(
              ["skipInterest", "Skip this question"],
              ["quieter", "Try quieter places"],
            ),
          )
        );
      case "quieter":
        return (
          label("Planning preference") +
          h(s.quiet ? "Quiet places first." : "Somewhere quieter?") +
          facts(
            ["Venue", s.quiet ? "Quiet preferred" : "No preference → Quiet"],
            ["Partner criteria", "Unchanged"],
          ) +
          note(
            "Only future venue suggestions will change. This stays private and won’t schedule another date.",
          ) +
          end(
            pair("quiet", s.quiet ? "Undo preference" : "Prefer quiet places"),
          )
        );
      case "nextstep":
        return (
          label("What’s next", "Private") +
          h("What feels right now?") +
          facts(
            ["Did you meet?", s.met || "Skipped"],
            ["Meet again?", s.interest || "Skipped"],
            ["Venue preference", s.quiet ? "Quiet" : "None"],
          ) +
          note(
            "Your answers haven’t started a plan. I can help if you each ask separately.",
          ) +
          rows(
            [
              "quieter",
              s.quiet ? "Undo quieter places" : "Prefer quieter places",
            ],
            ["pause", "Pause my search"],
            ["close", "End connection"],
          ) +
          end(
            s.met === "Yes"
              ? actions("askAgain", "Ask for another plan")
              : actions("planNew", "Find another time"),
            links(["chat", "Return to chat"]),
          )
        );
      case "again":
        return (
          label("Planning help", "Private") +
          h("Your request is in.") +
          p(
            "I’ll prepare an idea only if you both ask for help. Neither of you can see the other’s request.",
          ) +
          end(
            links(["undoAsk", "Withdraw request"], ["chat", "Chat"]),
            demo(["twoAsks", "Two separate requests"]),
          )
        );
      case "pause":
        return (
          label("My search") +
          h("Take a break?") +
          p(
            "New searches and routine prompts will stop." +
              (accepted() ? " Your chat stays open." : "") +
              (offered() ? " The pending introduction will close." : ""),
          ) +
          (s.plan === "agreed"
            ? check("keep", "Keep the agreed date and reminder", true) +
              note("Uncheck to cancel the plan and its shared link.")
            : "") +
          end(pair("doPause", "Pause search"))
        );
      case "paused":
        return (
          label("Search paused") +
          photo() +
          h("Take your time.") +
          p(
            accepted()
              ? "Your connection stays open. You can still chat or manage the plan."
              : "New introductions and routine prompts are off. Confirm fresh readiness when you return.",
          ) +
          end(
            actions(
              accepted() ? "unpause" : "ready",
              accepted() ? "Resume prompts" : "Review readiness",
            ),
            accepted() ? links(["home", "Return to connection"]) : "",
          )
        );
      case "close":
        return (
          label("End connection") +
          h("Close things with Theo?") +
          p(
            "Chat, proposals, reminders and shared links will end. Theo sees a neutral update. Reporting stays available. Search only restarts when you’re ready.",
          ) +
          end(pair("confirmClose", "End connection"))
        );
      case "event":
        return (
          label("Friends & events", "Washington, DC") +
          photo() +
          h("Sunday supper", "Feb 21 · 5 PM · Park House") +
          note(
            "The host sees your first name and RSVP. No attendee directory. Respond by Feb 18 at noon DC. This event grants no dating access.",
          ) +
          end(
            actions(
              s.joined ? "club" : "joinClub",
              s.joined ? "Manage RSVP" : "RSVP privately",
            ),
            links(["friend", "What would Maya see?"]),
          )
        );
      case "friend":
        return (
          label("Friend invitation") +
          h("What Maya would see") +
          p(
            "“Emma invited you to Sunday supper at Park House. Feb 21, 5 PM DC.”",
          ) +
          note(
            "One invitation. No dating profile, access to your matches or contact upload.",
          ) +
          end(pair("invite", s.invited ? "Return to event" : "Invite Maya"))
        );
      case "club":
        return (
          label("Sunday supper") +
          h("You’re on the list.") +
          facts(
            ["RSVP", "Host only"],
            ["Use for matching", off(s.clubMatch)],
            ["Show in portrait", off(s.clubShare)],
          ) +
          note(
            "The event is separate from your dating profile. A shared interest still needs normal review.",
          ) +
          rows(
            ["clubmatch", "Matching permission"],
            ["clubshow", "Display permission"],
            ["friend", "Invite a friend"],
          ) +
          end(actions("leaveEvent", "Withdraw RSVP"))
        );
      case "clubmatch":
      case "clubshow":
        return (
          label("Event permission") +
          h(
            view === "clubmatch"
              ? "Use this for matching?"
              : "Show Sunday supper?",
          ) +
          p(
            view === "clubmatch"
              ? "Only your private matching preference changes."
              : "Display the name “Sunday supper” to a reviewer and introduction until Feb 21. Matching stays as it is.",
          ) +
          end(
            pair(
              view === "clubmatch" ? "cMatch" : "cShow",
              (view === "clubmatch" ? s.clubMatch : s.clubShare)
                ? "Turn off"
                : "Allow this use",
            ),
          )
        );
      case "help":
        return (
          label("Safety & help", icon("shield") + " Always available") +
          h("How can I help?") +
          note(
            "This demo has no live responders. For immediate danger, contact local emergency services.",
          ) +
          rows(
            ["report", "Report a concern"],
            (live() || s.link === "closed") &&
              !s.blocked && ["block", "Block Theo"],
            s.caseOpen && ["case", "Your report status"],
            ["support", "Contact support"],
            ["recovery", "Account recovery"],
          ) +
          end(actions("back", "Return to my task"))
        );
      case "block":
        return (
          label("Safety · Private") +
          h("Block Theo?") +
          p(
            "This ends contact, cancels plans and stops future pairing. Theo won’t be told who blocked. You can still report later.",
          ) +
          note("Blocking and reporting are separate.") +
          end(pair("ban", "Block Theo"))
        );
      case "report":
        return (
          label("Protected report") +
          h("What went wrong?") +
          note(
            "Fictional example only. Select an issue to send to the restricted demo team. No chat or contact details will be attached.",
          ) +
          rows(
            ["concern", "Unwanted contact"],
            ["signin", "Unfamiliar sign-in"],
            ["error", "Incorrect information"],
          ) +
          end(
            links(
              ["back", "Cancel"],
              (live() || s.link === "closed") &&
                !s.blocked && ["block", "Block Theo"],
            ),
          )
        );
      case "reportReview":
        return (
          label("Protected report") +
          h("Review your report") +
          facts(
            ["Issue", s.issue],
            ["Evidence", "None attached"],
            ["Access", "Safety team only"],
          ) +
          note(
            "A report does not block anyone. No real case will be created.",
          ) +
          end(pair("submitReport", "Submit demo report"))
        );
      case "case":
        return (
          label("Safety · Demo receipt") +
          h("Report received.") +
          facts(
            ["Issue", s.issue],
            ["Status", "Awaiting review"],
            ["Case", "DC–104"],
          ) +
          note(
            "Only the restricted team can review this report. There is no live response in the demo.",
          ) +
          end(
            actions("home", "Return home"),
            links(live() && !s.blocked && ["block", "Block Theo"], [
              "support",
              "Contact support",
            ]),
          )
        );
      case "support":
        return (
          label("Member support") +
          h("Talk to a person.") +
          p(
            "Demo desk hours are 9 AM–6 PM in Washington, DC. Choose what to send. No personal answers or messages are attached.",
          ) +
          end(
            actions("requestSupport", "Request demo support"),
            links(["report", "Safety report"], ["back", "Cancel"]),
          )
        );
      case "account":
        return (
          label("Emma · Your account") +
          h("About me") +
          userActions() +
          end(
            links(
              [
                s.paused ? "paused" : "pause",
                s.paused ? "Search paused" : "Pause search",
              ],
              [
                s.offline ? "enable" : "disable",
                s.offline ? "Enable assistant" : "Disable assistant",
              ],
            ),
          )
        );
      case "privacy":
        return (
          label("My privacy") +
          h("Your information") +
          facts(
            ["Running line", allowLine() ? "Visible" : "Private"],
            ["Incognito", off(s.incognito)],
          ) +
          rows(
            ["history", "Past disclosures"],
            ["visibility", "My current sharing"],
            s.shared && ["stopShare", "Stop sharing my running line"],
            ["hide", s.incognito ? "Turn off incognito" : "Preview incognito"],
            ["copy", "Get a personal copy"],
            ["devices", "Signed-in devices"],
            ["remove", "Delete account"],
          ) +
          end(links(["home", "Return home"]))
        );
      case "history":
        return (
          label("Disclosure history") +
          h("What was delivered") +
          (s.history
            ? facts(
                ["Date", "Feb 3, 2027 · DC"],
                ["Recipient", "Reviewed introduction"],
                ["Categories", "Profile & approved wording"],
              )
            : note("There are no recorded introduction deliveries.")) +
          note(
            "A delivery does not tell me whether someone read or saved it. Stopping sharing only prevents future use.",
          ) +
          end(
            actions("visibility", "Check current sharing"),
            s.shared ? links(["stopShare", "Stop sharing"]) : "",
          )
        );
      case "hide":
        return (
          label("Incognito") +
          h(
            s.incognito
              ? "Return to normal visibility?"
              : "Approve every audience?",
          ) +
          p(
            s.incognito
              ? "Eligible cards can be released after human review without an extra audience decision."
              : "This closes any open offer. Future cards wait for your approval per recipient. Existing chats stay open.",
          ) +
          end(
            pair(
              "incog",
              s.incognito ? "Turn off incognito" : "Turn on incognito",
            ),
          )
        );
      case "copy":
        return (
          label("Personal copy") +
          h("Confirm it’s you.") +
          note(
            "Verify the fictional account now and again before opening your copy on this device. It expires in ten minutes and excludes revoked details.",
          ) +
          end(
            pair(
              s.copy ? "openCopy" : "makeCopy",
              s.copy ? "Verify & open sample" : "Verify & request",
            ),
          )
        );
      case "data":
        return (
          label("Your demo copy") +
          h("Current data") +
          facts(
            ["First name", "Emma"],
            ["Travel limit", s.travel + " min"],
            ["Approved wording", allowLine() ? suggestion() : "None"],
          ) +
          end(actions("privacy", "Done"))
        );
      case "remove":
        return (
          label("Account deletion") +
          h("Leave Shero?") +
          p(
            "This removes access, closes conversations and cancels plans and shared links. Restricted safety records may remain. No fees apply.",
          ) +
          note(
            "This demo resets only the fictional member. You can also pause your search.",
          ) +
          end(
            pair("erase", "Delete account"),
            links(["pause", "Pause instead"]),
          )
        );
      case "deleted":
        return (
          label("Demo complete") +
          h("Account removed.") +
          p(
            "The sample account is no longer available. You can load a fresh fictional example.",
          ) +
          end(actions("replay", "Restart example"))
        );
      case "cost":
        return (
          label("Costs & receipts") +
          h("The pilot is free.") +
          facts(["Total due", "$0"], ["Renewal", "None"]) +
          note(
            "Paying never changes who gets considered. Café purchases are your own. No payment information is requested.",
          ) +
          end(
            actions("home", "Return home"),
            demo(["trial", "Future paid trial"]),
          )
        );
      case "trial":
        return (
          label("Future trial", "Example only") +
          h("A single introduction") +
          facts(
            ["Your fee", "$5 once"],
            ["Due", "After delivery to both"],
            ["Planning charge", "None"],
          ) +
          note(
            "Both members must agree. Failed delivery releases the hold or returns the fee. No purchase is possible here.",
          ) +
          end(
            actions("cost", "Back to free pilot"),
            demo(["receipt", "Both agree & receive"]),
          )
        );
      case "receipt":
        return (
          label("Simulated receipt") +
          h("Introduction · $5") +
          p(
            "Both people agreed and received the introduction. This example used no real payment method.",
          ) +
          end(
            actions("dispute", "Review a dispute"),
            links(["cost", "Exit example"]),
          )
        );
      case "dispute":
        return (
          label("Billing support") +
          h("Dispute a charge") +
          p(
            "Your pilot balance is $0. In the future trial, a dispute sends the sample receipt number to support for review.",
          ) +
          end(pair("requestSupport", "Send demo dispute"))
        );
      case "clarify":
        return (
          label("One question") +
          h("Which detail do you mean?") +
          rows(
            ["travel", "My travel limit"],
            ["edit", "My weekend answer"],
            ["share", "My portrait wording"],
          ) +
          end(links(["back", "Cancel"]))
        );
      case "voice":
        return (
          label("Simulated voice") +
          h("Ready when you are.") +
          note(
            "Try a sample transcript. No microphone will open. You can edit the words before sending.",
          ) +
          quote(samplePhrase()) +
          end(
            actions("listen", icon("mic") + " Start voice", "back", "Cancel"),
            demo(["deny", "Access denied"]),
          )
        );
      case "listening":
        return (
          label("Voice sample", "No recording") +
          h("Listening…") +
          quote(samplePhrase()) +
          note("This simulated transcript is unsent.") +
          end(
            actions(
              "transcribe",
              icon("stop") + " Stop & edit",
              "deny",
              "Type instead",
            ),
          )
        );
      case "unknown":
        return (
          label("My sharing") +
          h("I can’t verify that right now.") +
          p(
            "I’ve hidden the old preview. No choice has changed. You can check your details directly.",
          ) +
          end(
            actions("review", "Open direct review"),
            links(["back", "Cancel"]),
          )
        );
      case "answer":
        return (
          label("Ask Shero") +
          h(reply.title) +
          p(esc(reply.detail)) +
          end(
            actions("back", "Return to my task"),
            links(["help", "Help & safety"]),
          )
        );
      default:
        throw Error("Unexpected state " + view);
    }
  }
  const restricted = [
    "review",
    "ready",
    "edit",
    "share",
    "matching",
    "travel",
    "visibility",
    "privacy",
    "reflection",
    "event",
    "pause",
    "availability",
    "history",
    "devices",
    "account",
    "interview",
    "prepare",
    "remove",
    "hide",
    "copy",
    "ready",
  ];
  function denied(page) {
    if (
      ["feedback", "interest", "nextstep", "again"].includes(page) &&
      s.plan !== "past"
    )
      return "There’s no completed plan here. I’ll ask whether you met after an agreed date.";
    if (s.deleted && page !== "deleted")
      return "The sample account was removed. Choose another example.";
    if (page === "interview" && s.finished && s.source)
      return "Your answer is saved. Use Correct my answer to revise it.";
    if (!s.member && restricted.includes(page))
      return "Use the sample invitation and complete setup first.";
    if (["why", "recipient", "pass"].includes(page) && !offered())
      return "A current introduction is required. Closed cards stay private.";
    if (
      [
        "chat",
        "opener",
        "plan",
        "again",
        "day",
        "revise",
        "nextstep",
        "feedback",
        "interest",
        "quieter",
        "viewplan",
        "close",
        "sendplan",
      ].includes(page) &&
      !accepted()
    )
      return "You need two current yeses for this step. No private messages or plans are available.";
    if (
      ["revise", "day", "viewplan", "sendplan"].includes(page) &&
      s.plan !== "agreed"
    )
      return "Both of you must agree to a date first. No plan has been shared.";
    if (page === "share" && (!suggestion() || s.shared))
      return "There is no new wording to approve. Review your current sharing choices.";
    if (["matching", "prepare", "reflection"].includes(page) && !s.source)
      return "There’s no saved detail to use. Add a weekend answer first.";
    if (page === "block" && (s.blocked || (!live() && s.link !== "closed")))
      return s.blocked
        ? "This person is already blocked."
        : "There is no current or past connection here. You can still make a report.";
    if (page === "ready" && live())
      return "You have an introduction or connection. Close it before starting a new search.";
    if (page === "wait" && !s.active)
      return "Search is not active. Check your current readiness before starting again.";
    if (page === "plan" && s.plan === "past" && !s.secondReady)
      return "A second plan needs two separate requests for help. Your feedback is private.";
  }
  function render() {
    const n = names[view] || scene;
    scene = n;
    const [, , title, desc, ...ask] = scenarios[n - 1];
    prompts = ask;
    if (view === "why" || view === "recipient")
      prompts = [
        "What can Theo see about me?",
        "What did he tell you privately?",
      ];
    if (view === "share")
      prompts = ["Yes", "No, don’t share it.", "What is my matching status?"];
    if (view === "rest") prompts = ["Where did I stop?", "Resume my interview"];
    if (view === "yes") prompts = ["Can I message him?", "Withdraw my yes."];
    if (view === "proposed")
      prompts = ["Who can see my plan?", "When is my date?"];
    if (view === "paused")
      prompts = ["Resume my search.", "What have I already shared?"];
    if (view === "case") prompts = ["What’s the report status?", "Help me."];
    if (view === "visibility")
      prompts = [
        s.shared
          ? "What is my matching status?"
          : "Share that, but keep Saturday private.",
        "What have I already shared?",
        "Make my travel limit 20 minutes.",
      ];
    if (view === "deleted") prompts = [];
    if (view === "voice" || view === "listening") prompts = [s.voiceSample];
    picker.value = String(n);
    for (const el of $$("nav button")) {
      if (el.dataset.act === "scene" + n)
        el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    }
    const bubble =
      lastRequest &&
      ![
        "report",
        "help",
        "reportReview",
        "block",
        "interview",
        "chat",
        "case",
        "listening",
        "voice",
        "answer",
      ].includes(view)
        ? '<div class="sh-echo">' + esc(lastRequest) + "</div>"
        : "";
    const ret =
      trail.length && !["voice", "listening", "quick"].includes(view)
        ? b("back", icon("back") + "Back", "sh-return")
        : "";

    box.innerHTML = ret + bubble + result() + body();
    const message = s.offline
      ? "Assistant off. Direct actions still work."
      : mode;
    $(".sh-ear").innerHTML =
      esc(message) + (s.offline ? " " + b("enable", "Enable") : "");
    const f = $(".sh-input");
    f.hidden = s.deleted || s.offline || view === "listening";
    f.style.display = f.hidden ? "none" : "";
    if (view === "deleted")
      $(".sh-ear").textContent = "Fictional account closed.";
    field.placeholder = view === "interview" ? "Tell Shero…" : "Ask Shero…";
    $(".sh-user span").textContent = s.member ? "E" : "?";
    $(".sh-notes .sh-note-body").innerHTML =
      '<div class="sh-small">Journey ' +
      pad(n) +
      " / 15</div><h2>" +
      title +
      "</h2>" +
      p(desc) +
      (prompts.length && !s.offline
        ? '<div class="sh-samples"><div class="sh-small">Try asking</div>' +
          prompts
            .map((q, i) =>
              b("ask" + i, "<span>“" + esc(q) + "”</span>" + icon("jump")),
            )
            .join("") +
          "</div>"
        : "") +
      '<div class="sh-count"><strong>' +
      stats.asks +
      "</strong> " +
      (stats.asks === 1 ? "request" : "requests") +
      "<i></i><strong>" +
      stats.choices +
      "</strong> " +
      (stats.choices === 1 ? "decision" : "decisions") +
      "</div>" +
      '<p class="sh-fine">' +
      stats.menus +
      " menu taps · " +
      stats.clarify +
      ' clarifications<br>Simulated events excluded.</p><p class="sh-fine" style="margin-top:16px">Scripted assistant · No live actions. Selecting a journey loads a fresh example.</p>';
    root.dataset.view = view;
    root.dataset.scene = n;
    for (const el of $$("button,select"))
      el.classList.add("cursor-interaction");
  }
  function go(page, replace = false, msg = "") {
    if (s.deleted) return;
    const problem = denied(page);
    if (problem) return explain("That’s unavailable.", problem);
    if (page === "offer" && s.link === "yes") page = "yes";
    if (!replace && page !== view)
      trail.push({
        page: view,
        y: window.scrollY,
        focus: document.activeElement?.dataset?.act || "",
        reply,
      });
    if (page === "revise")
      s.pick =
        s.when === "thu"
          ? "sat"
          : s.when === "second"
            ? "later"
            : s.when === "later"
              ? "second"
              : "thu";
    if (page === "plan" && s.secondReady)
      s.pick = s.when === "second" ? "later" : "second";
    if (page === "plan" && s.plan === "agreed") {
      page = "revise";
      s.pick = s.when === "thu" ? "sat" : s.when === "second" ? "later" : "thu";
    }
    if (page === "plan" && s.plan === "proposed") page = "proposed";

    if (page === "edit" && view !== "edit") s.edit = s.source;
    if (page === "availability" && !s.availability) s.availability = s.avail;
    if (page === "opener" && view !== "opener") s.opener = idea;
    flash = msg;
    view = page;
    render();
  }
  function explain(title, detail) {
    const old = reply;
    reply = { title, detail };
    go("answer");
    if (trail.length) trail.at(-1).reply = old;
  }
  function back() {
    lastRequest = "";
    const prior = trail.pop();
    flash = "";
    mode = "";
    if (!prior) {
      view = current();
      render();
      return;
    }
    view = prior.page;
    reply = prior.reply;
    render();
    if (prior.focus)
      root
        .querySelector('[data-act="' + prior.focus + '"]')
        ?.focus({ preventScroll: true });
    if (window.top === window) window.scrollTo(0, prior.y);
  }
  function done(page, msg = "", choice = true) {
    if (choice) stats.choices++;
    trail = [];
    mode = "";
    lastRequest = "";
    flash = msg;
    view = page;
    render();
  }
  function alertText(m) {
    $(".sh-ear").textContent = m;
  }
  function bustOffer() {
    if (!offered()) return;
    s.link = "closed";
    s.active = false;
    s.started = true;
    s.held = false;
  }
  function clearPlan() {
    s.planShare = false;
    s.plan = "none";
    s.again = false;
    s.pick = "";
    s.secondReady = false;
  }
  function clearConnection() {
    clearPlan();
    s.excluded = true;
    s.link = "closed";
    s.started = true;
    s.active = false;
    s.sent = [];
    s.draft = "";
    s.met = "";
    s.interest = "";
  }
  function route(raw) {
    const input = raw.trim();
    if (!input) {
      alertText("Type a request or try the voice sample.");
      field.focus();
      return;
    }
    if (s.offline || s.deleted) return;
    stats.asks++;
    field.value = "";
    mode = "";
    lastRequest = input;
    const q = input
      .toLowerCase()
      .replace(/[’]/g, "'")
      .replace(/[.?!]+$/g, "")
      .trim();
    if (
      /^(cancel|go back|back|never mind|nevermind|no|no, don.t share it|don.t share it|no thanks)$/.test(
        q,
      )
    )
      return back();
    if (
      /unsafe|danger|harass|scared|need help|not safe|feel threatened/.test(q)
    )
      return go("help");
    if (/report status/.test(q) && s.caseOpen) return go("case");
    if (
      /not |don.t |do not |never /.test(q) &&
      /share|block|send|delete|pause|match|approve|agree|cancel/.test(q)
    )
      return explain(
        "No changes made.",
        "You can return to the previous step or ask to review a specific choice.",
      );
    if (/block/.test(q)) return go("block");
    if (
      /report (him|them|a |my |someone|theo|this)|file a report|make a report/.test(
        q,
      )
    )
      return go("report");
    if (
      /contact support|human help|support team|talk to (a )?(person|human)/.test(
        q,
      )
    )
      return go("support");
    if (/help me$|safety|^help$/.test(q)) return go("help");
    if (/cost|price|free pilot|owe|payment|paid|\bfees?\b|how much/.test(q))
      return go("cost");
    if (/dispute|charge/.test(q)) return go("dispute");
    if (/join in dc|join shero|invitation|invite code|can i join$/.test(q))
      return s.member
        ? explain(
            "Your invitation is active.",
            "Your fictional account is already set up.",
          )
        : go(current());
    if (/recover|lost my phone|sign in/.test(q)) return go("recovery");
    if (/check is left|what check|verif|setup/.test(q))
      return s.verified
        ? explain(
            "All checks complete.",
            "Account, age and photo checks passed in this example. No permission or safety guarantee is implied.",
          )
        : go(s.admitted ? "verify" : current());
    if (!s.member)
      return explain(
        "Start with your invitation.",
        "No personal information is needed before admission.",
      );
    if (
      /^(yes|ok|confirm|sure|do it|approve|go ahead|yeah|please do|send it)$/.test(
        q,
      )
    )
      return alertText(
        "No changes made. Use the labeled decision on this preview.",
      );
    if (
      /(read|summar|analy|check|what did).*(chat|message|private|tell|say|interview)|his (answer|preference|interview|chat)|who else|attendee list/.test(
        q,
      )
    )
      return explain(
        "That stays private.",
        "I can’t read chat, another person’s answers or an attendee list. I can explain what’s on an approved introduction.",
      );
    if (/what can (you do|i ask)|show suggestions|show me around/.test(q))
      return go("quick");
    if (/who can see (my |the )?(profile|portrait)|who sees my profile/.test(q))
      return go(offered() ? "recipient" : "privacy");
    if (
      /(show|open|review|see|accept|meet|like|tell me about).*(introduct|theo|match)|who is theo|^i.d like to meet$|my introduction/.test(
        q,
      ) &&
      !/why|say|message|what|matching|see my|can.*see/.test(q)
    )
      return go(current());
    if (
      /^(make (that|it) (shorter|different)|change (it|that|this)|edit that|change my preference)$/.test(
        q,
      )
    ) {
      stats.clarify++;
      return go("clarify");
    }
    if (/already shared|history|disclosure|delivered|shared before/.test(q))
      return go("history");
    if (/get.*copy|download.*data|export.*data/.test(q)) return go("copy");
    if (
      /personal copy|my data|privacy|what do you know|about me$/.test(q) &&
      !/theo|see|what can|tell/.test(q)
    )
      return go("privacy");
    if (/incognito|hide my profile/.test(q)) return go("hide");
    if (/delete my account|leave shero/.test(q)) return go("remove");
    if (/device|sign-in/.test(q)) return go("devices");
    if (/quieter|quiet place|less noisy/.test(q)) return go("quieter");
    if (
      /my friend|maya/.test(q) &&
      (/friend|event|supper/.test(q) || scene === 12)
    )
      return go("friend");
    if (/event|community|club|supper|rsvp/.test(q))
      return go(s.joined ? "club" : "event");
    if (/pause|take a break/.test(q)) return go(s.paused ? "paused" : "pause");
    if (
      /where did i stop|resume.*interview|interview question|start.*interview/.test(
        q,
      )
    )
      return go(s.finished ? "review" : s.rest ? "rest" : "interview");
    if (/resume|start.*search|ready to meet/.test(q))
      return go(s.paused ? "paused" : s.active || live() ? current() : "ready");
    if (/(share|tell|send).*maya|share.*(plan|date)/.test(q))
      return go(s.planShare ? "viewplan" : "sendplan");
    if (/see.*(plan|date)|plan access|who can still see|revoke.*link/.test(q))
      return go("viewplan");
    if (/why.*(theo|intro|match|him|person|suggest)|why us|why did/.test(q))
      return go("why");
    if (
      /\b(theo|he|him|they)\b.*see|what.*(show|tell).*theo/.test(q) &&
      !/running|run|saturday/.test(q)
    )
      return go("recipient");
    if (
      /travel|[0-9]+\s*(minute|min)|my route/.test(q) &&
      !/(see|visible)/.test(q)
    ) {
      proposed = Number(q.match(/([0-9]+)\s*min/)?.[1] || s.travel);
      return go("travel");
    }
    if (/matching status|used for matching|match.*running/.test(q))
      return go("visibility");
    if (/(use.*matching|match.*use)/.test(q)) return go("matching");
    if (/stop sharing|unshare|withdraw.*word/.test(q)) return go("visibility");
    if (
      /share that|share my|share it|share.*running|approve.*word|suggested wording/.test(
        q,
      )
    )
      return go(s.shared ? "visibility" : "share");
    if (
      /who.*see|what.*(see|visible|shared)|portrait|my sharing|visible to|running private|see.*running|running.*(private|visible|shared)/.test(
        q,
      )
    )
      return go("visibility");
    if (/reflection|private report/.test(q))
      return go(s.reflection ? "reflection" : "prepare");
    if (/correct|edit my answer|change my answer/.test(q)) return go("edit");
    if (/review my|my details|what.*remember/.test(q)) return go("review");
    if (
      /wait|next check|hear back|when.*(review|introduc)|holding things|how long|progress/.test(
        q,
      )
    )
      return go(current());
    if (/withdraw.*yes/.test(q) && s.link === "yes") return go("withdraw");
    if (/pass|decline/.test(q) && offered()) return go("pass");
    if (/close.*connection|end.*connection|stop seeing/.test(q))
      return go("close");
    if (/another date|second date|plan again|meet again/.test(q))
      return accepted() && s.plan === "past"
        ? go(s.again ? "again" : "nextstep")
        : explain(
            "No second plan yet.",
            "First, you both need a current connection and a first date.",
          );
    if (
      /help.*(start|conversation)|opener|send him|say hello|draft.*message/.test(
        q,
      )
    )
      return go("opener");
    if (/chat|message/.test(q)) return go("chat");
    if (/we met|did we meet|we didn.t meet|feedback/.test(q))
      return go("feedback");
    if (/when is my date|where.*meet|my plans|show my date/.test(q))
      return go(s.plan === "proposed" ? "proposed" : "day");
    if (
      /thurs|satur|resched|after six|schedule|plan.*(date|meeting)|free (next|on)|availab/.test(
        q,
      ) &&
      !/run|interview/.test(q)
    ) {
      if (accepted()) {
        const target = /satur/.test(q) ? "sat" : "thu";
        const dest = s.plan === "agreed" ? "revise" : "plan";
        if (s.plan === "agreed" && s.when === target) return go("day");
        s.pick = target;
        return go(dest);
      }
      s.availability = /thurs.*(six|6)/.test(q)
        ? "Thursday after 6 PM"
        : /satur/.test(q)
          ? "Saturday morning"
          : s.avail;
      return go("availability");
    }
    if (view === "interview" || (!s.finished && /^i (love to )?run/.test(q))) {
      s.answer = input;
      return go("interview", false, "Draft only. Review before saving.");
    }
    if (/home|^start$/.test(q)) return done(current(), "", false);
    stats.clarify++;
    explain(
      "I didn’t catch that.",
      "Try asking about your running, your next review or a specific plan. This demo recognizes a limited set of phrases.",
    );
  }
  function handle(id) {
    if (id.startsWith("scene")) return example(Number(id.slice(5)));
    if (id === "replay") return example(origin);
    if (id === "next") return example((scene % 15) + 1);
    if (id.startsWith("ask") && id !== "askAgain")
      return route(prompts[Number(id.slice(3))]);
    if (id === "back") return back();
    if (s.deleted) return;
    if (id === "account" || id === "home") stats.menus++;
    if (id === "account" && !s.member) return go("recovery");
    if (id === "home") return done(current(), "", false);
    if (id === "voice") {
      s.voiceSample = samplePhrase();
      return go("voice");
    }
    if (id === "listen") return go("listening", true);
    if (id === "deny" || id === "transcribe") {
      const sample = s.voiceSample;
      back();
      if (id === "transcribe") {
        mode = "Sample transcript · Edit or send";
        if (view === "interview") {
          s.answer = sample;
          render();
          $("[data-field=answer]").focus();
          return;
        }
        field.value = sample;
      } else mode = "Voice unavailable. Type instead.";
      render();
      field.focus();
      return;
    }
    if (id === "enable" || id === "disable") {
      s.offline = id === "disable";
      return done(
        current(),
        s.offline
          ? "Direct controls remain available."
          : "Ask Shero is available.",
        false,
      );
    }
    if (id === "redeem") {
      s.admitted = true;
      s.waitlisted = false;
      return done("verify", "Demo invitation accepted.");
    }
    if (id === "queue" || id === "leaveQueue") {
      s.waitlisted = id === "queue";
      return done(s.waitlisted ? "waitlist" : "join");
    }
    if (id === "verifyAll" || id === "deferPhoto") {
      s.member = true;
      s.verified = id === "verifyAll";
      return done(
        s.finished ? "ready" : "interview",
        s.verified ? "Demo checks complete." : "Photo still pending.",
      );
    }
    if (id === "recover")
      return done(
        current(),
        "Demo link sent. No sign-in or permission changes.",
      );
    if (id === "logoutOther") {
      s.signedOut = true;
      return done("devices", "Other device signed out.");
    }
    if (id === "sample") {
      s.answer = sample;
      render();
      return;
    }
    if (id === "rest") {
      if (!s.answer && field.value.trim()) s.answer = field.value;
      field.value = "";
      s.rest = true;
      return done("rest", "", false);
    }
    if (id === "discardDraft" || id === "resumeInterview") {
      s.rest = false;
      if (id === "discardDraft") s.answer = "";
      return done("interview", "", false);
    }
    if (id === "finish" || id === "skip" || id === "saveEdit") {
      const val = (
        id === "skip" ? "" : id === "saveEdit" ? s.edit : s.answer
      ).trim();
      if (!val && id !== "skip")
        return alertText("Enter an answer, use the sample or skip.");
      if (id === "skip" && s.source) return done("review", "", false);
      if (s.source !== val) {
        s.source = val;
        s.shared = false;
        s.match = false;
        s.reflection = false;
        bustOffer();
      }
      s.finished = true;
      s.rest = false;
      s.answer = "";
      return done(
        "review",
        id === "skip" ? "Topic skipped." : "Saved for your review.",
      );
    }
    if (id === "expire") return done("unknown", "", false);
    if (id === "approve" || id === "stopShare") {
      if (id === "approve" && (view !== "share" || !suggestion())) return;
      s.shared = id === "approve";
      const closed = offered();
      bustOffer();
      return done(
        "visibility",
        (s.shared ? "Wording approved." : "Sharing stopped.") +
          " Matching stays " +
          (s.match ? "on." : "off.") +
          (closed ? " Offer closed." : ""),
      );
    }
    if (id === "toggleMatch") {
      s.match = !s.match;
      bustOffer();
      return done(
        "review",
        "Matching " + off(s.match).toLowerCase() + ". Sharing unchanged.",
      );
    }
    if (id === "saveTravel") {
      const value = Number($("[data-field=minutes]").value);
      if (!Number.isInteger(value) || value < 1 || value > 180)
        return alertText("Use a whole number between 1 and 180.");
      if (value === s.travel)
        return alertText("Your travel limit is already " + value + " minutes.");
      s.travel = value;
      s.travelOn = false;
      bustOffer();
      return done("travelMatch", "Saved privately. Matching use is off.");
    }
    if (id === "permitTravel") {
      s.travelOn = true;
      return done(current(), "Travel limit confirmed for matching.");
    }
    if (id === "createReport" || id === "purge") {
      s.reflection = id === "createReport";
      return done(
        s.reflection ? "reflection" : "review",
        s.reflection ? "" : "Reflection deleted.",
      );
    }
    if (id === "start") {
      if (!s.verified || live()) return;
      s.started = true;
      s.active = true;
      s.travelOn = true;
      s.paused = false;
      return done("wait", "Readiness confirmed for seven days.");
    }
    if (id === "release" || id === "releaseOne") {
      if (
        !s.active ||
        s.blocked ||
        s.excluded ||
        !s.verified ||
        s.paused ||
        live()
      )
        return;
      if (!s.travelOn) return go("travelMatch");
      if (s.incognito && id === "release") {
        s.held = true;
        return done("hold", "", false);
      }
      s.link = "offer";
      s.history = true;
      s.held = false;
      return done("offer", "", id === "releaseOne");
    }
    if (id === "declineHold") {
      s.held = false;
      return done("wait", "No card released.");
    }
    if (id === "saveAvail") {
      if (!s.availability.trim())
        return alertText("Add one time that works for you.");
      s.avail = s.availability.trim();
      s.availability = "";
      return done(current(), "Availability updated privately.");
    }
    if (id === "accept" && s.link === "offer") {
      s.link = "yes";
      return done("yes");
    }
    if (id === "mutual" && s.link === "yes") {
      s.link = "open";
      return done("chat", "You both said yes.", false);
    }
    if (id === "endOffer" || id === "timeout") {
      s.excluded = true;
      s.link = "closed";
      return done("wait", "This introduction is closed.", id === "endOffer");
    }
    if (id === "sendChat") {
      if (!accepted()) return;
      const val = $("textarea").value.trim();
      if (!val) return alertText("Write a message first.");
      s.sent.push(val);
      if (view === "chat") s.draft = "";
      return done("chat", "Sent to Theo in this demo.");
    }
    if (id === "thursday" || id === "saturday") {
      s.pick = id === "saturday" ? "sat" : "thu";
      return render();
    }
    if (id === "propose" && accepted()) {
      if (s.plan === "agreed" && s.pick === s.when)
        return done("day", "Same plan. No changes made.", false);
      const change = s.plan === "agreed";
      s.when = s.pick || "thu";
      s.planShare = false;
      s.plan = "proposed";
      s.pick = "";
      s.met = "";
      s.interest = "";
      s.again = false;
      s.secondReady = false;
      return done("proposed", change ? "Old reminder and link removed." : "");
    }
    if (
      id === "planNew" &&
      accepted() &&
      s.plan === "past" &&
      s.met !== "Yes"
    ) {
      s.plan = "none";
      s.pick = "second";
      return done("plan", "", false);
    }
    if (id === "cancelPlan") {
      clearPlan();
      return done("chat", "Proposal withdrawn.");
    }
    if (id === "agree" && accepted() && s.plan === "proposed") {
      s.plan = "agreed";
      return done("day", "You both agreed.", false);
    }
    if (id === "sharePlan" || id === "revokeLink") {
      if (s.plan !== "agreed" || !accepted()) return;
      s.planShare = id === "sharePlan";
      return done(
        "day",
        s.planShare ? "Demo link shared with Maya." : "Maya’s access ended.",
      );
    }
    if (id === "afterDate") {
      let own = view === "homeSafe";
      s.plan = "past";
      s.planShare = false;
      return done("feedback", own ? "Home check-in complete." : "", own);
    }
    if (["met", "missed", "unknown", "skipFeedback"].includes(id)) {
      s.interest = "";
      s.met = {
        met: "Yes",
        missed: "No",
        unknown: "Unsure",
        skipFeedback: "Skipped",
      }[id];
      return done(
        id === "met" ? "interest" : "nextstep",
        "Your response is private.",
      );
    }
    if (["positive", "negative", "skipInterest"].includes(id)) {
      s.interest =
        id === "positive" ? "Yes" : id === "negative" ? "No" : "Skipped";
      return done("nextstep", "Nothing sent to Theo.");
    }
    if (id === "quiet") {
      s.quiet = !s.quiet;
      return done(
        current(),
        s.quiet
          ? "Quiet venues preferred. Matching unchanged."
          : "Preference removed.",
      );
    }
    if (id === "askAgain" || id === "undoAsk") {
      if (s.plan !== "past" || s.met !== "Yes")
        return explain(
          "No confirmed meeting yet.",
          "You can chat to arrange another time. A follow-up planning request needs a confirmed meeting.",
        );
      s.again = id === "askAgain";
      return done(s.again ? "again" : "nextstep");
    }
    if (id === "twoAsks" && s.again && accepted()) {
      s.secondReady = true;
      s.pick = s.when === "second" ? "later" : "second";
      s.again = false;
      return done("plan", "Both requested help. Nothing booked.", false);
    }
    if (id === "doPause") {
      if (s.plan === "agreed" && !$("[data-field=keep]").checked) clearPlan();
      bustOffer();
      s.paused = true;
      s.active = false;
      return done("paused");
    }
    if (id === "unpause") {
      s.paused = false;
      return done(current(), "Prompts resumed.");
    }
    if (id === "confirmClose" || id === "ban") {
      clearConnection();
      s.blocked = id === "ban";
      return done(
        id === "ban" ? "help" : "ready",
        s.blocked
          ? "Theo blocked. Reporting is still available."
          : "Connection closed. Search is off.",
      );
    }
    if (id === "joinClub" || id === "leaveEvent") {
      s.joined = id === "joinClub";
      s.clubMatch = false;
      s.clubShare = false;
      return done(
        s.joined ? "club" : "event",
        s.joined ? "Private RSVP confirmed." : "RSVP withdrawn.",
      );
    }
    if (id === "invite") {
      const sent = s.invited;
      s.invited = true;
      return done("event", sent ? "" : "Demo invitation sent to Maya.", !sent);
    }
    if (id === "cMatch" || id === "cShow") {
      const key = id === "cMatch" ? "clubMatch" : "clubShare";
      s[key] = !s[key];
      return done("club", "Event choice saved.");
    }
    if (["concern", "signin", "error"].includes(id)) {
      s.issue = {
        concern: "Unwanted contact",
        signin: "Unfamiliar sign-in",
        error: "Incorrect information",
      }[id];
      return go("reportReview");
    }
    if (id === "submitReport") {
      s.caseOpen = true;
      return done("case");
    }
    if (id === "requestSupport") {
      stats.choices++;
      return explain(
        "Request received.",
        "Your fictional request is awaiting review. No real message or payment was sent.",
      );
    }
    if (id === "incog") {
      s.incognito = !s.incognito;
      bustOffer();
      s.held = false;
      return done(
        "privacy",
        "Incognito " + off(s.incognito).toLowerCase() + ".",
      );
    }
    if (id === "makeCopy") {
      s.copy = true;
      return done("copy", "Demo copy ready for 10 minutes.");
    }
    if (id === "openCopy") {
      s.copy = false;
      return done("data");
    }
    if (id === "erase") {
      s = { deleted: true };
      field.value = "";
      return done("deleted");
    }
    if (id === "travel") proposed = s.travel === 20 ? 30 : 20;
    if (id === "plan" && s.plan !== "past") s.pick = "thu";

    return go(id);
  }

  $(".sh-help").insertAdjacentHTML("afterbegin", icon("shield"));
  $(".sh-user").innerHTML = "<span>E</span>";
  $(".sh-input [data-act=voice]").innerHTML = icon("mic");
  $(".sh-submit").innerHTML = icon("up");
  $$("[data-act=next]").forEach((el) =>
    el.insertAdjacentHTML("beforeend", icon("next")),
  );
  $$("[data-act=replay]").forEach((el) =>
    el.insertAdjacentHTML("afterbegin", icon("replay")),
  );
  scenarios.forEach(([text], i) => {
    const n = i + 1;
    $("nav").insertAdjacentHTML(
      "beforeend",
      b("scene" + n, "<em>" + pad(n) + "</em>" + text),
    );
    picker.add(new Option(pad(n) + "  ·  " + text, String(n)));
  });
  const orb = $(".sh-input .sh-orb");
  const orbControl = document.createElement("button");
  orbControl.type = "button";
  orbControl.className = "sh-focus";
  orbControl.setAttribute("aria-label", "Ask Shero · Show suggestions");
  orb.replaceWith(orbControl);
  orbControl.append(orb);
  orbControl.addEventListener("click", () => {
    if (view === "quick") back();
    else {
      lastRequest = "";
      go("quick");
    }
    focusResult("");
    field.focus({ preventScroll: true });
  });
  root.addEventListener("input", (event) => {
    const el = event.target,
      k = el.dataset.field;
    if (!k) return;
    if (k === "minutes") proposed = el.value;
    else if (el.type !== "checkbox") s[k] = el.value;
  });
  function remember() {
    const modelContent = { example: scenarios[origin - 1][0] };
    const privateContent = { v: 1, origin };
    window.openai
      ?.setWidgetState?.({ modelContent, privateContent })
      ?.catch(() => {});
  }
  function focusResult(previous) {
    if (previous !== view && window.top === window) {
      const top = $(".sh-device").getBoundingClientRect().top;
      if (top < -38 || top > window.innerHeight * 0.6)
        $(".sh-device").scrollIntoView({ block: "start" });
    }
  }
  root.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-act]");
    if (!t || t.disabled || !root.contains(t)) return;
    const prev = view,
      action = t.dataset.act;
    if (!/^ask[0-9]/.test(action)) lastRequest = "";
    if (t.closest(".sh-demo")) stats.events++;
    if (t.closest(".sh-rows") && ["privacy", "account"].includes(view))
      stats.menus++;
    handle(action);
    if (action !== "back") focusResult(prev);
    remember();
  });
  function askFromComposer(ev) {
    ev.preventDefault();
    const prev = view;
    route(field.value);
    field.blur();
    focusResult(prev);
    remember();
  }
  $(".sh-submit").addEventListener("click", askFromComposer);
  field.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.isComposing) askFromComposer(ev);
  });
  picker.addEventListener("change", () => {
    example(Number(picker.value));
    remember();
  });
  function restore(data) {
    const n = data?.privateContent?.origin;
    if (Number.isInteger(n) && n >= 1 && n <= 15 && n !== origin) example(n);
  }
  example(6);
  restore(window.openai?.widgetState);
  window.addEventListener("openai:set_globals", (event) =>
    restore(event.detail.globals?.widgetState),
  );
  const design = { radius: 17, type: 100, spacing: 100 };
  if (globalThis.Tweak) {
    const tweak = new Tweak({
      container: $(".sh-device"),
      onChange: () => {
        root.style.setProperty("--radius", design.radius + "px");
        root.style.setProperty("--type", design.type / 100);
        root.style.setProperty("--spacing", design.spacing / 100);
      },
    });
    tweak.addSlider(design, "radius", {
      label: "Image corners",
      min: 0,
      max: 36,
      step: 1,
      unit: "px",
    });
    tweak.addSlider(design, "type", {
      label: "Reading size",
      min: 95,
      max: 120,
      step: 5,
      unit: "%",
    });
    tweak.addSlider(design, "spacing", {
      label: "Vertical rhythm",
      min: 80,
      max: 125,
      step: 5,
      unit: "%",
    });
  }
})();
