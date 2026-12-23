// Inserted only into the launcher’s private copy. No reply text, authorization
// fields, ephemeral URLs or profile values appear in the returned evidence.
const options = JSON.parse(readFileSync("cases.json", "utf8")).measurement;
const transport = globalThis.fetch;
const live = options.live;
const endpoint = live ? process.env.LLM_PROVIDER_BASE_URL : "";
const localPort = live ? Number(new URL(endpoint).port) : 0;
if (live) {
  assert(/^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(endpoint));
  assert(localPort > 1023);
  assert.equal(process.env.LLM_PROVIDER_MODEL, "ministral-3:8b");
}
let trace;
const requested = (id) => options.ids.includes(id);
function begin(id) {
  trace = { id, heard: [], routes: [], calls: [], guards: [] };
}
function inputMode(refresh = false) {
  if (refresh || options.source === "text") return "text";
  return options.modes?.[trace.heard.at(-1)] ?? "voice";
}
function heard(original) {
  const u = options.lookup[original];
  assert(u, "Missing reference sentence");
  if (options.source === "text") return original;
  assert(Object.hasOwn(options.predictions, u));
  trace.heard.push(u);
  const text = options.predictions[u];
  if (!text || text.length > 500)
    throw Object.assign(Error(), { code: "EMPTY_OR_LONG_UTTERANCE" });
  return text;
}
function note(view) {
  trace.routes.push([view.router, view.kind]);
  if (
    !["answer", "unavailable", "draft", "clarify", "decision"].includes(
      view.kind,
    )
  )
    trace.guards.push("UNEXPECTED_VIEW");
}
function complete(row) {
  assert.equal(trace.id, row.id);
  return {
    ...row,
    heard: trace.heard,
    routes: trace.routes,
    actual: trace.calls,
    failures: [...new Set([...row.failures, ...trace.guards])].sort(),
  };
}
function failed(e) {
  // Test setup, DB and sandbox failures must never be mistaken for a score.
  if (
    ![
      "EMPTY_OR_LONG_UTTERANCE",
      "STALE",
      "CLARIFY_CHANGE",
      "REPHRASE_PRIVATELY",
      "UNRESOLVED",
      "BAD_INPUT",
    ].includes(e.code)
  )
    throw e;
  return complete({ id: trace.id, failures: [e.code] });
}
function expectedLabel(id) {
  if (id.startsWith("D")) return "travel_visibility";
  if (id.startsWith("G3-") || (id.startsWith("R") && id !== "R11"))
    return "running_visibility";
}
// Only allow exactly one scripted eligibility-checked prompt per call. Keep
// private-route tests local even if the recognizer garbles the marker.
async function measured(url, init, memberText, expected) {
  const body = JSON.parse(init.body);
  const [instruction, member] = body.messages;
  if (
    !live ||
    !expected ||
    String(url) !== endpoint + "/chat/completions" ||
    init.method !== "POST" ||
    init.redirect !== "error" ||
    body.messages.length !== 2 ||
    instruction.role !== "system" ||
    member.role !== "user" ||
    member.content !== memberText.trim().toLowerCase() ||
    !options.allowed.includes(member.content) ||
    /route|saturday|sunday|private_report|source_turn_id|evidence_span|\d/i.test(
      member.content,
    ) ||
    body.model !== "ministral-3:8b" ||
    body.temperature !== 0 ||
    body.stream !== false
  ) {
    trace.guards.push("BLOCKED_MODEL_CONTEXT");
    throw Error("Ineligible context");
  }
  const entry = { expected, status: "pending" };
  trace.calls.push(entry);
  const started = performance.now();
  try {
    const res = await transport(url, init);
    entry.status = String(res.status);
    if (res.ok) {
      try {
        const payload = await res.clone().json();
        const pred = JSON.parse(payload.choices[0].message.content).intent;
        entry.label =
          body.response_format.json_schema.schema.properties.intent.enum.includes(
            pred,
          )
            ? pred
            : "invalid";
      } catch {
        entry.label = "invalid";
      }
    }
    return res;
  } catch (e) {
    entry.status = init.signal?.aborted
      ? "deadline_or_abort"
      : "transport_error";
    throw e;
  } finally {
    entry.ms = Math.round(performance.now() - started);
  }
}
