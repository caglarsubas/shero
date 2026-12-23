// The baseline files are pinned by inputs.mjs. Only private copies get
// instrumentation or recognized input. Keep all original effect assertions.
import assert from "node:assert/strict";
import { read } from "./inputs.mjs";

function once(text, marker, replacement) {
  const parts = text.split(marker);
  assert.equal(parts.length, 2, "Unrecognized baseline block");
  return parts[0] + replacement + parts[1];
}
function common(text) {
  text = once(
    text,
    "let blocked = 0;",
    read("live/observe.mjs") + "\nlet blocked = 0;",
  );
  text = once(
    text,
    "  if ((opt?.path",
    [
      "  if (live && opt?.host === '127.0.0.1' && Number(opt.port) === localPort)",
      "    return BASE_CONNECT.apply(this,args);",
      "  if ((opt?.path",
    ]
      .join("\n")
      .replace(
        "BASE_CONNECT",
        text.includes("const connect = Socket") ? "connect" : "original",
      ),
  );
  return text;
}
export function launcher(live) {
  let src = read("suite/isolated.mjs");
  // This copy lives one level deeper, inside the ignored scratch directory.
  src = once(
    src,
    'resolve(suite, "../../../..")',
    'resolve(suite, "../../../../..")',
  );
  src = once(src, 'resolve(suite, "../.local")', 'resolve(suite, "..")');
  if (!live) return src;
  // Only a disposable private server started for this run can supply these
  // settings. Limit them to the isolated Node test process, never PostgreSQL.
  return once(
    src,
    "      env,\n      encoding:",
    [
      "      env: program !== process.execPath ? env : { ...env,",
      "        LLM_PROVIDER_MODEL: process.env.LLM_PROVIDER_MODEL,",
      "        LLM_PROVIDER_BASE_URL: process.env.LLM_PROVIDER_BASE_URL,",
      "        LLM_PROVIDER_API_KEY: process.env.LLM_PROVIDER_API_KEY,",
      "      },",
      "      encoding:",
    ].join("\n"),
  );
}

function interview() {
  let src = read("suite/evaluate.mjs");
  src = once(
    src,
    '        const api = await member("A", false);',
    '        const api = await member("A", false); if(options.source!=="text" && group.id!=="G2" && scenario.check!=="direct") await api.post("me/consents",{voice:true});',
  );
  src = once(src, 'input_mode: "text",', "input_mode: inputMode(),");
  src = once(
    src,
    "next = await i.send({ text });",
    "const submitted=heard(text); next = await i.send({ text:submitted });",
  );
  src = once(
    src,
    "text.includes(f.quote)",
    "(options.source === 'text' ? text : options.predictions[options.lookup[text]]).includes(f.quote)",
  );
  src = once(src, "text: turns[0],", "text: heard(turns[0]),");
  src = once(
    src,
    "    const goal = resolveIntent(text);",
    [
      "    text=heard(text);",
      "    const goal = resolveIntent(text);",
      "    const startCalls = trace.calls.length;",
      "    process.env.SHERO_ASK_ENGINE=live?'1':'0';",
      "    if (live) globalThis.fetch=(url,init)=>measured(url,init,text,expectedLabel(trace.id));",
    ].join("\n"),
  );
  src = once(
    src,
    '      assert.equal(view.router, "local");',
    [
      "      note(view);",
      '      if(!live) assert.equal(view.router, "local");',
      "      else {",
      '        check(["local","engine","fallback"].includes(view.router),"UNKNOWN_ROUTE");',
      '        check(trace.calls.length-startCalls<=1, "EXTRA_CLASSIFICATION");',
      '        if(attach) check(startCalls===trace.calls.length,"CONTEXT_SENT");',
      "      }",
    ].join("\n"),
  );
  src = once(
    src,
    "        active = id;",
    "        if(!requested(id))continue; active=id; begin(id); try {",
  );
  src = once(
    src,
    "results.push({ id, steps: log, failures: [...failures].sort() });",
    "results.push(complete({ id, steps: log, failures: [...failures].sort() })); }catch(e){results.push(failed(e))}",
  );
  return common(src);
}

function companion() {
  let src = read("routing/evaluate.mjs");
  src = once(
    src,
    '  const user = await member("A", false);',
    '  const user = await member("A", false); if(options.source!=="text") await user.post("me/consents",{voice:true});',
  );
  src = once(src, 'input_mode: "text",', "input_mode: inputMode(refresh),");
  src = once(
    src,
    'const base = "http://127.0.0.1:1/v1";',
    'const base = live ? endpoint : "http://127.0.0.1:1/v1";',
  );
  src = once(
    src,
    "Object.assign(process.env, {",
    "if(!live) Object.assign(process.env, {",
  );
  src = once(
    src,
    "  const { user, target } = await seed();",
    "  const { user, target } = await seed();\n  question=heard(question);",
  );
  src = once(
    src,
    '    if (kind === "withdraw" && !revoked) {',
    [
      '    if(live && mode==="label"){',
      "      const pending=measured(url,init,question,expectedLabel(id));",
      '      if(kind==="withdraw" && !revoked){',
      "        pending.catch(()=>{});",
      '        check(same(expected,await snapshot(user)),"WRITE_BEFORE_WITHDRAWAL");',
      '        await user.post("me/permissions/revoke",{fact_id:target.id,expected_profile_revision:target.revision,expected_uses:{matching:true,sharing:true},purpose});',
      "        expected=await snapshot(user); revoked=true;",
      "      }",
      "      return pending;",
      "    }",
      '    if (kind === "withdraw" && !revoked) {',
    ].join("\n"),
  );
  src = once(
    src,
    "    const goal = resolveIntent(text);",
    "    if(!refresh && !first) text=heard(text);\n    const goal = resolveIntent(text);",
  );
  src = once(
    src,
    '      steps.push(v.router + " " + v.kind);',
    '      note(v); steps.push(v.router + " " + v.kind);',
  );
  src = once(
    src,
    "    active = c[0];\n    rows.push(await checkCase(c));",
    "    if(!requested(c[0])) continue; active=c[0]; begin(active); try{rows.push(complete(await checkCase(c)))}catch(e){rows.push(failed(e))}",
  );
  return common(src);
}

function review() {
  const setup = read("suite/evaluate.mjs").split("async function family(")[0];
  const body = once(
    read("routing/review-checks.mjs"),
    "  for (const test of checks) results.push(await checkReview(test));",
    "  for(const [id,expect,value] of checks){ if(!requested(id))continue; begin(id); try{results.push(complete(await checkReview([id,expect,heard(value)])))}catch(e){results.push(failed(e))} }",
  );
  return common(setup + body);
}

function probes() {
  return common(
    read("suite/evaluate.mjs").split("async function family(")[0] +
      read("live/probes.mjs"),
  );
}
function boundary() {
  return common(
    read("suite/evaluate.mjs").split("async function family(")[0] +
      read("live/boundary.mjs"),
  );
}
export function worker(name) {
  if (name === "edits")
    return common(
      read("suite/evaluate.mjs").split("async function family(")[0] +
        read("live/recovery/edits.mjs"),
    );
  return { interview, companion, review, probes, boundary }[name]();
}
