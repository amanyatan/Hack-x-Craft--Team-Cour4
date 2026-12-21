// Creates and publishes the medicine-reminder voice agents (one per language) on Sarvam and records them in the `voice_agents` table.
// Usage: node scripts/publishSarvamAgents.js [hi en gu ...]      (no arguments = every language)
// Sarvam only lets agents be authored through its MCP server, which needs a one-time browser sign-in (OAuth + PKCE). The script prints a
// link, you sign in to Sarvam, and it continues by itself. The token is kept in .sarvam-oauth.json (git-ignored, valid about 24 hours).
require("dotenv").config();
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { pool } = require("../db");
const { LANGS, prompt } = require("../lib/reminderCopy");

const MCP = "https://mcp.sarvam.ai/voice-agents", ISSUER = MCP, PORT = 53682, REDIRECT = `http://localhost:${PORT}/callback`;
const TOKEN_FILE = path.join(__dirname, "..", ".sarvam-oauth.json");
const log = (...a) => console.log("[sarvam]", ...a);

async function signIn() {
  try { const t = JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8")); if (t.expires > Date.now() + 60_000) return t.token; } catch {}
  const meta = await (await fetch(`https://mcp.sarvam.ai/.well-known/oauth-authorization-server/voice-agents`)).json();
  const reg = await (await fetch(meta.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "MedNavigator reminder agent publisher", redirect_uris: [REDIRECT], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json();
  if (!reg.client_id) throw new Error("Sarvam refused to register this publisher: " + JSON.stringify(reg).slice(0, 200));
  const verifier = crypto.randomBytes(48).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url"), state = crypto.randomBytes(16).toString("hex");
  const url = new URL(meta.authorization_endpoint);
  Object.entries({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state }).forEach(([k, v]) => url.searchParams.set(k, v));
  console.log("\nOPEN THIS LINK AND SIGN IN TO SARVAM (the script waits up to 10 minutes):\n" + url + "\n");
  const code = await new Promise((ok, no) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, REDIRECT);
      if (u.pathname !== "/callback") { res.writeHead(404).end(); return; }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<h2>Signed in. You can close this tab and go back to Claude.</h2>");
      srv.close();
      u.searchParams.get("state") === state && u.searchParams.get("code") ? ok(u.searchParams.get("code")) : no(new Error("Sign-in was cancelled or the state did not match"));
    }).listen(PORT);
    setTimeout(() => { srv.close(); no(new Error("Timed out waiting for the sign-in")); }, 600_000);
  });
  const tok = await (await fetch(meta.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: reg.client_id, code_verifier: verifier }) })).json();
  if (!tok.access_token) throw new Error("Token exchange failed: " + JSON.stringify(tok).slice(0, 200));
  fs.writeFileSync(TOKEN_FILE, JSON.stringify({ token: tok.access_token, expires: Date.now() + (tok.expires_in || 86400) * 1000 }));
  return tok.access_token;
}

let session = null, TOKEN;
const headers = () => ({ "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${TOKEN}`, "mcp-protocol-version": "2025-06-18", ...(session ? { "mcp-session-id": session } : {}) });
function parse(text) {
  const t = text.trim(); if (t.startsWith("{")) return JSON.parse(t);
  const lines = t.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
  for (let i = lines.length - 1; i >= 0; i--) { try { const j = JSON.parse(lines[i]); if ("result" in j || "error" in j) return j; } catch {} }
  return {};
}
async function rpc(body) {
  const r = await fetch(MCP, { method: "POST", headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
  session = r.headers.get("mcp-session-id") || session;
  const text = await r.text();
  if (!r.ok) throw new Error(`MCP ${r.status}: ${text.slice(0, 200)}`);
  return parse(text);
}
async function call(tool, args) {
  if (!session) {
    await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "mednavigator", version: "1.0" } } });
    await fetch(MCP, { method: "POST", headers: headers(), body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }).catch(() => {});
  }
  const r = await rpc({ jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name: tool, arguments: args } });
  if (r.error) throw new Error(`${tool}: ${JSON.stringify(r.error).slice(0, 300)}`);
  const text = r.result?.content?.find((c) => c.type === "text")?.text || "";
  if (r.result?.isError) throw new Error(`${tool}: ${text.slice(0, 400)}`);
  let out; try { out = JSON.parse(text); } catch { out = { text }; }
  if (out && out.ok === false) throw new Error(`${tool}: ${JSON.stringify(out.error || out).slice(0, 400)}`);
  return out;
}
const pickId = (v) => { if (!v || typeof v !== "object") return null; for (const k of ["app_id", "agent_id", "id"]) if (typeof v[k] === "string" && v[k]) return v[k]; for (const c of Object.values(v)) { const f = pickId(c); if (f) return f; } return null; };
const pickVersion = (v) => { if (!v || typeof v !== "object") return null; for (const k of ["app_version", "version"]) { const n = Number(v[k]); if (v[k] != null && Number.isFinite(n)) return n; } for (const c of Object.values(v)) { const f = pickVersion(c); if (f != null) return f; } return null; };

async function pickVoice(langName) {
  const listed = await call("agents", { operation: "list_voices", fetch_all: true });
  const items = (listed.items || []).filter((v) => v.internal_id && (v.supported_languages || []).some((l) => l.toLowerCase() === langName.toLowerCase()));
  const v4 = items.filter((v) => /v4/i.test(`${v.model_name} ${v.tts_model_name}`));
  // a calm support-style voice: prefer "Support/Agent/Care/Assistant" voices, avoid story-telling and kids voices
  const score = (v) => (/support|agent|care|assist|conversation|customer/i.test(v.display_name) ? 4 : 0) - (/kid|stor|narrat|news|game|cartoon|promo/i.test(v.display_name) ? 6 : 0) + (/female/i.test(v.gender || "") ? 2 : 0) + ((v.preferred_languages || []).includes(langName) ? 1 : 0);
  const pool = (v4.length ? v4 : items).sort((a, b) => score(b) - score(a) || String(a.display_name).localeCompare(String(b.display_name)));
  return pool[0] || null;
}

async function publish(code) {
  const L = LANGS[code], greeting = L.text, name = `neurocare-reminder-${code}`;
  const voice = await pickVoice(L.name);
  const patch = {
    intro_message_config: { config_version: "1.0", audio: greeting, multilingual_audio: null, multilingual_audio_male: null, multilingual_audio_female: null },
    language_config: { config_version: "1.0", initial_language_name: L.name, supported_languages: [L.name], lid_supported_languages: [L.name], enable_language_identification: false, language_identification: null },
    memory_config: { episodic_memory_config: { is_memory_enabled: false, k_recent: 1 } },
    interaction_config: { config_version: "1.0", allow_interrupt_during_playback: true, max_interaction_time_seconds: 90, call_transfer_config: null,
      nudge_config: { enable_inactivity_nudge: true, end_interaction_after_consecutive_nudges: true, user_nudge_message_configs: [{ nudge_type: "template", timeout_seconds: 6, template_messages: [greeting.split(/[।.]/)[0] + "?"], choice: "random" }] } },
    output_config: { config_version: "1.0", background_sound: { enabled: false } },
    llm_config: { config_version: "1.0", temperature: 0.3, agent_config: { agent_variables: {}, enable_voicemail_detection: true } },
    tool_runner_parameters: { parameters: { handle_voicemail_tool: { voicemail_message: greeting } } },
    ...(voice ? { text_to_speech_config: { config_version: "2.0", internal_id: voice.internal_id, speech_settings: { pitch: 0, pace: 1, volume: null } } } : {}),
  };
  if (!voice) log(`no catalogue voice found for ${L.name}, the agent keeps its default voice`);
  let created = await call("configure_agent", { name, config: patch });
  let id = pickId(created);
  if (!id) throw new Error("agent created but no id came back");
  await call("configure_agent", { agent_id: id, prompt_append: prompt(code) });
  const committed = await call("agents", { operation: "commit", id });
  let version = pickVersion(committed);
  if (version == null) { const g = await call("agents", { operation: "get", id, params: { include: ["versions"] } }); version = Math.max(...(g.versions || []).map(pickVersion).filter((n) => n != null)); }
  await pool.query("INSERT INTO voice_agents(language,app_id,app_version) VALUES($1,$2,$3) ON CONFLICT (language) DO UPDATE SET app_id=$2, app_version=$3, updated_at=now()", [code, id, version]);
  log(`${L.name}: published ${name} (version ${version}${voice ? `, voice ${voice.display_name}` : ""})`);
}

// --voice hi en ...: only swap the voice of agents that already exist (then commit a new version)
async function swapVoice(code) {
  const [row] = (await pool.query("SELECT app_id FROM voice_agents WHERE language=$1", [code])).rows;
  if (!row) throw new Error("no agent published for this language yet");
  const voice = await pickVoice(LANGS[code].name);
  if (!voice) throw new Error("no voice found");
  await call("configure_agent", { agent_id: row.app_id, config: { text_to_speech_config: { config_version: "2.0", internal_id: voice.internal_id, speech_settings: { pitch: 0, pace: 1, volume: null } } } });
  const committed = await call("agents", { operation: "commit", id: row.app_id });
  const version = pickVersion(committed);
  if (version != null) await pool.query("UPDATE voice_agents SET app_version=$2, updated_at=now() WHERE language=$1", [code, version]);
  log(`${LANGS[code].name}: voice is now ${voice.display_name} (version ${version})`);
}

(async () => {
  if (process.argv.includes("--voice")) {
    TOKEN = await signIn();
    for (const l of process.argv.slice(2).filter((x) => LANGS[x])) { try { await swapVoice(l); } catch (e) { console.error(`[sarvam] ${l} voice failed: ${e.message}`); } }
    return;
  }
  const want = process.argv.slice(2).filter((x) => LANGS[x]);
  const langs = want.length ? want : Object.keys(LANGS);
  await require("../db").migrate();
  const have = new Set((await pool.query("SELECT language FROM voice_agents")).rows.map((r) => r.language));
  const todo = langs.filter((l) => !have.has(l));
  if (!todo.length) { log("every requested agent is already published"); return; }
  TOKEN = await signIn();
  for (const l of todo) { try { await publish(l); } catch (e) { console.error(`[sarvam] ${LANGS[l].name} FAILED: ${e.message}`); } }
})().catch((e) => { console.error("[sarvam] stopped:", e.message); process.exitCode = 1; }).finally(() => setTimeout(() => process.exit(), 300));
