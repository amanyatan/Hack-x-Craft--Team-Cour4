// Safety check-in calls. A scheduler (every 30 s) starts a check-in at each saved time (Asia/Kolkata): the Sarvam "checkin" agent phones the
// user. If nobody really picks up (no conversation), it tries again 10 minutes later, up to 3 tries; after the third miss the "contact" agent
// phones the emergency contact (same Sarvam caller number) to say the user did not answer. Whether a call was picked up is read back from
// Sarvam's analytics (attempts list), because an outbound call returns before it has rung.
const { q } = require("../db");
const { normPhone, nowIst } = require("./reminders");

const TZ = "Asia/Kolkata", GRACE_MIN = 5;
const MAX_TRIES = 3, RETRY_GAP_MIN = 10;       // 3 tries on the user, 10 minutes apart
const MAX_CONTACT_TRIES = 2, CONTACT_GAP_MIN = 5;
const SETTLE_MS = 150_000;                     // a call is judged 2.5 minutes after it was placed
const OUTBOUND = "https://apps.sarvam.ai/api/outbounds/v1/orgs", ANALYTICS = "https://apps.sarvam.ai/api/analytics/v1";

const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const slotsFor = (s) => (s.interval_hours === 12 ? [s.first_time, `${String((toMin(s.first_time) / 60 + 12) % 24 | 0).padStart(2, "0")}:${s.first_time.slice(3)}`] : [s.first_time]);
const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "there";

const agentRow = async (kind, lang) => (await q("SELECT app_id, app_version FROM voice_agents WHERE language=$1", [`${kind}:${lang}`]))[0];

// ask Sarvam to phone `phone` with the given agent; returns the attempt id
async function dial(agent, phone, vars) {
  const { SARVAM_API_KEY: key, SARVAM_ORG_ID: org, SARVAM_WORKSPACE_ID: ws, SARVAM_CONNECTION_ID: conn, SARVAM_AGENT_PHONE_NUMBER: from } = process.env;
  if (!key || !org || !ws) throw new Error("Sarvam is not configured on the server");
  const res = await fetch(`${OUTBOUND}/${org}/workspaces/${ws}/outbounds`, {
    method: "POST", headers: { "x-api-key": key, "content-type": "application/json", accept: "application/json" }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ app_config: { app_id: agent.app_id, app_version: agent.app_version, app_type: "agent", agent_variables: vars, ...(conn ? { connection_config: { connection_id: conn, ...(from ? { agent_phone_number: from } : {}) } } : {}) }, user_config: { user_phone_number: phone } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Call provider said ${res.status}: ${String(body.detail || body.message || body.error || "").slice(0, 160)}`);
  return body.attempt_id || null;
}

// did the person pick up and talk? one analytics list per agent per tick
const seen = new Map();
async function attemptsOf(agent) {
  const hit = seen.get(agent.app_id); if (hit && Date.now() - hit.at < 20_000) return hit.items;
  const { SARVAM_API_KEY: key, SARVAM_ORG_ID: org, SARVAM_WORKSPACE_ID: ws } = process.env;
  const s = encodeURIComponent(new Date(Date.now() - 2 * 864e5).toISOString()), e = encodeURIComponent(new Date(Date.now() + 3600e3).toISOString());
  const res = await fetch(`${ANALYTICS}/${org}/${ws}/${agent.app_id}/attempts?start_datetime=${s}&end_datetime=${e}&limit=200&sort_by=attempted_at&sort_order=desc`, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Analytics said ${res.status}`);
  const items = (await res.json()).items || [];
  seen.set(agent.app_id, { at: Date.now(), items });
  return items;
}
async function judge(agent, call) {
  if (Date.now() - new Date(call.placed_at).getTime() < SETTLE_MS) return "pending";
  const items = await attemptsOf(agent);
  const it = items.find((x) => x.attempt_id === call.attempt_id);
  if (!it) return Date.now() - new Date(call.placed_at).getTime() > 8 * 60_000 ? "missed" : "pending"; // nothing reported after 8 minutes: nobody picked up
  return it.connectivity_status === "connected" && (it.num_messages || 0) >= 2 ? "answered" : "missed";
}

async function place(run, s, kind, who) {
  const n = kind === "patient" ? run.attempts + 1 : run.contact_attempts + 1;
  const [call] = await q("INSERT INTO checkin_calls(run_id,user_id,kind,attempt_no) VALUES($1,$2,$3,$4) RETURNING id", [run.id, run.user_id, kind, n]);
  await q(kind === "patient" ? "UPDATE checkin_runs SET attempts=attempts+1, next_try_at=NULL, updated_at=now() WHERE id=$1" : "UPDATE checkin_runs SET contact_attempts=contact_attempts+1, next_try_at=NULL, updated_at=now() WHERE id=$1", [run.id]);
  try {
    const agent = await agentRow(kind === "patient" ? "checkin" : "contact", s.language);
    if (!agent) throw new Error(`The ${s.language} check-in agent is not published yet`);
    const phone = kind === "patient" ? s.phone : s.contact_phone;
    const vars = kind === "patient" ? { user_name: firstName(who) } : { user_name: firstName(who), contact_name: firstName(s.contact_name), relation: s.contact_relation || "relative" };
    const attempt = await dial(agent, phone, vars);
    await q("UPDATE checkin_calls SET attempt_id=$2 WHERE id=$1", [call.id, attempt]);
  } catch (e) {
    console.error(`[checkin] ${kind} call for user ${run.user_id} failed:`, e.message);
    await q("UPDATE checkin_calls SET status='failed', error=$2, checked_at=now() WHERE id=$1", [call.id, e.message.slice(0, 300)]);
  }
}

async function advance(run) {
  const [s] = await q("SELECT * FROM checkin_settings WHERE user_id=$1", [run.user_id]);
  const [u] = await q("SELECT name FROM users WHERE id=$1", [run.user_id]);
  if (!s || !u) return;
  const kind = run.state === "calling" ? "patient" : "contact";
  const [open] = await q("SELECT * FROM checkin_calls WHERE run_id=$1 AND kind=$2 AND status='placed' ORDER BY id DESC LIMIT 1", [run.id, kind]);
  // only real tries count: a call that could not even be placed (our fault, not the user\'s) must never lead to an alarm for the contact
  const [c] = await q("SELECT count(*) FILTER (WHERE status<>'failed')::int ok, count(*)::int total FROM checkin_calls WHERE run_id=$1 AND kind=$2", [run.id, kind]);
  const tries = c.ok, max = kind === "patient" ? MAX_TRIES : MAX_CONTACT_TRIES, gap = kind === "patient" ? RETRY_GAP_MIN : CONTACT_GAP_MIN;
  if (!open && c.total >= 6) return void await q("UPDATE checkin_runs SET state=$2, updated_at=now() WHERE id=$1", [run.id, kind === "patient" ? "failed" : "contact_unreached"]);
  if (open) {
    let result = "pending";
    if (open.attempt_id) { try { result = await judge(await agentRow(kind === "patient" ? "checkin" : "contact", s.language), open); } catch (e) { console.error("[checkin] status check failed:", e.message); } }
    else result = "missed";
    if (result === "pending") return;
    await q("UPDATE checkin_calls SET status=$2, checked_at=now() WHERE id=$1", [open.id, result]);
    if (result === "answered") return void await q("UPDATE checkin_runs SET state=$2, updated_at=now() WHERE id=$1", [run.id, kind === "patient" ? "answered" : "contact_reached"]);
    if (tries < max) return void await q("UPDATE checkin_runs SET next_try_at=now() + ($2 || ' minutes')::interval, updated_at=now() WHERE id=$1", [run.id, String(gap)]);
    // out of tries
    if (kind === "contact") return void await q("UPDATE checkin_runs SET state='contact_unreached', updated_at=now() WHERE id=$1", [run.id]);
    if (!s.contact_phone || !s.contact_consent_at) return void await q("UPDATE checkin_runs SET state='no_contact', updated_at=now() WHERE id=$1", [run.id]);
    await q("UPDATE checkin_runs SET state='contact', next_try_at=now(), updated_at=now() WHERE id=$1", [run.id]);
    return;
  }
  // nothing in flight: place the next try when it is due. A failed try still counts as one try.
  if (run.next_try_at && new Date(run.next_try_at) > new Date()) return;
  if (tries >= max) {
    if (kind === "contact") return void await q("UPDATE checkin_runs SET state='contact_unreached', updated_at=now() WHERE id=$1", [run.id]);
    return void await q("UPDATE checkin_runs SET state=$2, next_try_at=now(), updated_at=now() WHERE id=$1", [run.id, s.contact_phone && s.contact_consent_at ? "contact" : "no_contact"]);
  }
  await place(run, s, kind, u.name);
  // a try that could not even be placed is judged "missed" on the next tick (it has status 'failed'): schedule the following one
  const [last] = await q("SELECT status FROM checkin_calls WHERE run_id=$1 AND kind=$2 ORDER BY id DESC LIMIT 1", [run.id, kind]);
  if (last?.status === "failed") await q("UPDATE checkin_runs SET next_try_at=now() + ($2 || ' minutes')::interval WHERE id=$1", [run.id, String(gap)]);
}

let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try {
    const { date, minutes } = nowIst();
    for (const s of await q("SELECT * FROM checkin_settings WHERE enabled AND consent_at IS NOT NULL")) {
      for (const slot of slotsFor(s)) {
        const late = minutes - toMin(slot);
        if (late < 0 || late >= GRACE_MIN) continue;
        const [run] = await q("INSERT INTO checkin_runs(user_id,slot_date,slot_time) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *", [s.user_id, date, slot]);
        if (run) await advance(run);
      }
    }
    for (const run of await q("SELECT * FROM checkin_runs WHERE state IN ('calling','contact')")) await advance(run);
  } catch (e) { console.error("[checkin] tick failed:", e.message); } finally { busy = false; }
}
const startScheduler = () => { setInterval(tick, 30_000).unref?.(); setTimeout(tick, 7000); };

// "call me now": one test call to the user's own saved number (3 a day); it never escalates to the contact
async function testCall(userId) {
  const [s] = await q("SELECT * FROM checkin_settings WHERE user_id=$1 AND consent_at IS NOT NULL", [userId]);
  if (!s) throw Object.assign(new Error("Save your number and agree to the calls first"), { status: 400 });
  const { date } = nowIst();
  const [{ n }] = await q("SELECT count(*)::int n FROM checkin_runs WHERE user_id=$1 AND slot_date=$2 AND slot_time LIKE 'test-%'", [userId, date]);
  if (n >= 3) throw Object.assign(new Error("You can request 3 test calls a day"), { status: 429 });
  const [u] = await q("SELECT name FROM users WHERE id=$1", [userId]);
  const agent = await agentRow("checkin", s.language);
  if (!agent) throw Object.assign(new Error("The check-in agent for this language is not ready yet"), { status: 503 });
  const [run] = await q("INSERT INTO checkin_runs(user_id,slot_date,slot_time,state,attempts) VALUES($1,$2,$3,'answered',1) RETURNING id", [userId, date, `test-${Date.now()}`]);
  const [call] = await q("INSERT INTO checkin_calls(run_id,user_id,kind,attempt_no) VALUES($1,$2,'patient',1) RETURNING id", [run.id, userId]);
  try { const attempt = await dial(agent, s.phone, { user_name: firstName(u.name) }); await q("UPDATE checkin_calls SET attempt_id=$2 WHERE id=$1", [call.id, attempt]); }
  catch (e) { await q("UPDATE checkin_calls SET status='failed', error=$2, checked_at=now() WHERE id=$1", [call.id, e.message.slice(0, 300)]); throw Object.assign(e, { status: 502 }); }
}

module.exports = { startScheduler, tick, advance, testCall, slotsFor, normPhone, MAX_TRIES, RETRY_GAP_MIN, __seen: seen };
