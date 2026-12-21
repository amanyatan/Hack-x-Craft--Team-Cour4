// Self-test of the safety check-in state machine against a fake Sarvam (no real calls). Creates a throw-away user and removes it again.
// Usage: node scripts/checkin.selftest.js
require("dotenv").config();
const assert = require("assert");
const { pool, q } = (() => { const d = require("../db"); return { pool: d.pool, q: d.q }; })();
const CHK = require("../lib/checkin");

const placed = []; let mode = "answered", n = 0;
global.fetch = async (url, opts = {}) => {
  const u = String(url), json = (b, ok = true, status = 200) => ({ ok, status, json: async () => b, text: async () => JSON.stringify(b) });
  if (u.includes("/outbounds")) {
    const b = JSON.parse(opts.body); placed.push({ agent: b.app_config.app_id, phone: b.user_config.user_phone_number, vars: b.app_config.agent_variables });
    if (mode === "fail") return json({ detail: "boom" }, false, 500);
    return json({ attempt_id: `att-${++n}` });
  }
  if (u.includes("/attempts")) { // analytics: which attempts were picked up
    const items = placed.map((p, i) => ({ attempt_id: `att-${i + 1}`, connectivity_status: (mode === "answered" || (mode === "contact_picks" && /contact/.test(p.agent))) ? "connected" : "no_answer", num_messages: (mode === "answered" || (mode === "contact_picks" && /contact/.test(p.agent))) ? 4 : 0 }));
    return json({ items });
  }
  throw new Error("unexpected fetch " + u);
};
const age = (runId) => q("UPDATE checkin_calls SET placed_at = now() - interval '20 minutes' WHERE run_id=$1; UPDATE checkin_runs SET next_try_at = now() - interval '1 minute' WHERE run_id=$1", [runId]).catch(() => {});

(async () => {
  await require("../db").migrate();
  process.env.SARVAM_API_KEY = "k"; process.env.SARVAM_ORG_ID = "o"; process.env.SARVAM_WORKSPACE_ID = "w";
  // test-only agents under a made-up language code, so the real published agents are never touched
  for (const l of ["checkin:zz", "contact:zz"]) await q("INSERT INTO voice_agents(language,app_id,app_version) VALUES($1,$2,1) ON CONFLICT (language) DO UPDATE SET app_id=$2", [l, `${l.split(":")[0]}-app`]);
  const [u] = await q("INSERT INTO users(email,name,password_hash,role) VALUES('checkin-selftest@example.test','Test Patient','x','patient') RETURNING id");
  try {
    await q("INSERT INTO checkin_settings(user_id,enabled,phone,language,contact_name,contact_relation,contact_phone,consent_at,contact_consent_at) VALUES($1,true,'+919000000001','zz','Rahul','Parent','+919000000002',now(),now())", [u.id]);
    const newRun = async (slot) => (await q("INSERT INTO checkin_runs(user_id,slot_date,slot_time) VALUES($1,current_date,$2) RETURNING *", [u.id, slot]))[0];
    const step = async (run) => { await q("UPDATE checkin_calls SET placed_at = now() - interval '20 minutes' WHERE run_id=$1", [run.id]); await q("UPDATE checkin_runs SET next_try_at = now() - interval '1 minute' WHERE id=$1 AND next_try_at IS NOT NULL", [run.id]); CHK.__seen.clear(); const [r] = await q("SELECT * FROM checkin_runs WHERE id=$1", [run.id]); await CHK.advance(r); return (await q("SELECT * FROM checkin_runs WHERE id=$1", [run.id]))[0]; };

    // A: the user picks up on the first call
    mode = "answered"; placed.length = 0; n = 0;
    let run = await newRun("t-a"); run = await step(run);          // places call 1
    run = await step(run);                                          // judges it
    assert.equal(run.state, "answered"); assert.equal(placed.length, 1); assert.deepEqual(placed[0].vars, { user_name: "Test" });
    console.log("A ok: answered on the first call, no contact call");

    // B: nobody picks up three times -> the contact is called, and picks up
    mode = "no_answer"; placed.length = 0; n = 0;
    run = await newRun("t-b");
    for (let i = 0; i < 12 && !["contact_reached", "contact_unreached", "answered"].includes(run.state); i++) { if (placed.filter((p) => /contact/.test(p.agent)).length) mode = "contact_picks"; run = await step(run); if (process.env.DEBUG_SELFTEST) console.log(i, run.state, run.attempts, run.contact_attempts, placed.length, mode); }
    assert.equal(run.state, "contact_reached", `state was ${run.state}`);
    const patient = placed.filter((p) => /checkin/.test(p.agent)), contact = placed.filter((p) => /contact/.test(p.agent));
    assert.equal(patient.length, 3, "3 tries on the user"); assert.equal(contact.length, 1, "then 1 call to the contact");
    assert.equal(contact[0].phone, "+919000000002"); assert.deepEqual(contact[0].vars, { user_name: "Test", contact_name: "Rahul", relation: "Parent" });
    console.log("B ok: 3 missed calls, then the contact was called with the right name and relation");

    // C: the provider is down: calls cannot even be placed -> the contact must NOT be alarmed
    mode = "fail"; placed.length = 0;
    run = await newRun("t-c");
    for (let i = 0; i < 14 && run.state === "calling"; i++) run = await step(run);
    assert.equal(run.state, "failed", `state was ${run.state}`); assert.equal(placed.filter((p) => /contact/.test(p.agent)).length, 0);
    console.log("C ok: provider errors never trigger a call to the contact");

    // D: no contact saved: three misses end quietly
    await q("UPDATE checkin_settings SET contact_phone=NULL, contact_consent_at=NULL WHERE user_id=$1", [u.id]);
    mode = "no_answer"; placed.length = 0; n = 0;
    run = await newRun("t-d");
    for (let i = 0; i < 12 && run.state === "calling"; i++) run = await step(run);
    assert.equal(run.state, "no_contact", `state was ${run.state}`);
    console.log("D ok: without a contact the run ends as no_contact");
  } finally { await q("DELETE FROM users WHERE id=$1", [u.id]); await q("DELETE FROM voice_agents WHERE language IN ('checkin:zz','contact:zz')"); await pool.end(); }
})().catch((e) => { console.error("SELF-TEST FAILED:", e.message); process.exit(1); });
