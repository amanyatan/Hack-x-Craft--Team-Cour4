// Medicine reminder calls: a scheduler checks every 30 s which saved times are due (Asia/Kolkata) and asks the Sarvam voice agent to
// phone the user. Each (user, day, time) is claimed in the database first, so a restart or a second server never calls twice.
const { q } = require("../db");
const { LANGS } = require("./reminderCopy");

const TZ = "Asia/Kolkata", GRACE_MIN = 5; // a slot still fires up to 5 minutes late (server busy or restarting)
const OUTBOUND = "https://apps.sarvam.ai/api/outbounds/v1/orgs";

const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
const normPhone = (p) => { const d = String(p || "").replace(/\D+/g, "").replace(/^(91|0)(?=\d{10}$)/, ""); return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null; };

function nowIst() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}
const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3);

async function placeCall(phone, language) {
  const [agent] = await q("SELECT app_id, app_version FROM voice_agents WHERE language=$1", [language]);
  if (!agent) throw new Error(`The ${LANGS[language]?.name || language} voice agent is not published yet`);
  const { SARVAM_API_KEY: key, SARVAM_ORG_ID: org, SARVAM_WORKSPACE_ID: ws, SARVAM_CONNECTION_ID: conn, SARVAM_AGENT_PHONE_NUMBER: from } = process.env;
  if (!key || !org || !ws) throw new Error("Sarvam is not configured on the server");
  const res = await fetch(`${OUTBOUND}/${org}/workspaces/${ws}/outbounds`, {
    method: "POST", headers: { "x-api-key": key, "content-type": "application/json", accept: "application/json" }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ app_config: { app_id: agent.app_id, app_version: agent.app_version, app_type: "agent", ...(conn ? { connection_config: { connection_id: conn, ...(from ? { agent_phone_number: from } : {}) } } : {}) }, user_config: { user_phone_number: phone } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Call provider said ${res.status}: ${String(body.detail || body.message || body.error || "").slice(0, 160)}`);
  return body.attempt_id || null;
}

async function claimAndCall(r, date, slot) {
  const [claim] = await q("INSERT INTO reminder_calls(user_id,slot_date,slot_time,status) VALUES($1,$2,$3,'calling') ON CONFLICT DO NOTHING RETURNING id", [r.user_id, date, slot]);
  if (!claim) return null; // someone else already took this slot
  try {
    const attempt = await placeCall(r.phone, r.language);
    await q("UPDATE reminder_calls SET status='placed', attempt_id=$2 WHERE id=$1", [claim.id, attempt]);
    return { ok: true };
  } catch (e) {
    console.error(`[reminders] call for user ${r.user_id} at ${slot} failed:`, e.message);
    await q("UPDATE reminder_calls SET status='failed', error=$2 WHERE id=$1", [claim.id, e.message.slice(0, 300)]);
    return { ok: false, error: e.message };
  }
}

let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try {
    const { date, minutes } = nowIst();
    for (const r of await q("SELECT * FROM med_reminders WHERE enabled AND consent_at IS NOT NULL")) {
      for (const slot of r.times) {
        const late = minutes - toMin(slot);
        if (late >= 0 && late < GRACE_MIN) await claimAndCall(r, date, slot);
      }
    }
  } catch (e) { console.error("[reminders] tick failed:", e.message); } finally { busy = false; }
}
const startScheduler = () => { setInterval(tick, 30_000).unref?.(); setTimeout(tick, 5000); };

module.exports = { startScheduler, normPhone, hhmm, placeCall, claimAndCall, nowIst, tick };
