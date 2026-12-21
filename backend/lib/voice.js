const { WebSocketServer } = require("ws");
const jwt = require("jsonwebtoken");
const { GoogleGenAI, Modality, Type, StartSensitivity, EndSensitivity } = require("@google/genai");
const { findNearby, prefetch, SPEC } = require("./places");
const prompt = require("./voicePrompt");
const reportPrompt = require("./voiceReportPrompt");
const RAI = require("./reportAI");
const { loadReport } = require("./reportStore");
const { q } = require("../db");

const MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-4-live";
const VOICES = { female: "Kore", male: "Charon" };
// the two guides the user can pick: Asha (nurse) and Kamran. Same rules, own name, own grammatical gender
const PERSONAS = { female: { name: "Asha", gender: "female" }, male: { name: "Kamran", gender: "male" } };
const TOOLS = [{ functionDeclarations: [{
  name: "find_nearby_doctors",
  description: "Find real nearby doctors, clinics and hospitals (with phone numbers when known) and show them on the user's screen with booking buttons. Call it once you know the specialty the user needs. Uses the user's GPS location if shared, or a city/area name.",
  parameters: { type: Type.OBJECT, properties: {
    specialty: { type: Type.STRING, description: "One of: " + Object.keys(SPEC).join(", ") + ". Omit if unknown." },
    concern: { type: Type.STRING, description: "The user's problem in 2-4 words, for the screen heading, e.g. 'cold and fever'." },
    city: { type: Type.STRING, description: "City or area the user named. Omit to use their GPS location." },
    radius_km: { type: Type.NUMBER, description: "Search radius in km, default 5." },
  } },
}] }];

const GPS_NOTE = "[System note, not spoken by the user: the user's GPS location is available. Never ask for their city; call find_nearby_doctors right away and it will use their location.]";

module.exports = function attachVoice(server) {
  const key = process.env.GEMINI_API_KEY;
  const wss = new WebSocketServer({ server, path: "/ws/voice", maxPayload: 1 << 20, perMessageDeflate: false });
  const ai = key ? new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: "v1beta" } }) : null;

  wss.on("connection", async (client, req) => {
    const url = new URL(req.url, "http://x");
    const send = (o) => client.readyState === 1 && client.send(JSON.stringify(o));
    let claims;
    try { claims = jwt.verify(url.searchParams.get("token") || "", process.env.JWT_SECRET); }
    catch { send({ type: "error", message: "Login required" }); return client.close(); }
    if (!ai) { send({ type: "error", message: "GEMINI_API_KEY is not configured on the server" }); return client.close(); }

    const voiceKey = VOICES[url.searchParams.get("voice")] ? url.searchParams.get("voice") : "female";
    const voice = VOICES[voiceKey], persona = PERSONAS[voiceKey];
    const sysPrompt = prompt.replace(/Asha/g, persona.name) + `\n\n# Who you are\nYour name is ${persona.name} and you are ${persona.gender}. In Hindi and other gendered languages always use ${persona.gender} forms about yourself.`;
    // "explain my report" mode: ?report=<id>[&compare=<olderId>]&lang=hi  (the report must belong to the logged-in user)
    let reportInstruction = null; const reportIds = { report: null, compare: null };
    if (url.searchParams.get("report")) {
      try {
        const lang = RAI.LANGS[url.searchParams.get("lang")] ? url.searchParams.get("lang") : "en";
        const [cur, prev] = await Promise.all([loadReport(claims.id, url.searchParams.get("report")), url.searchParams.get("compare") ? loadReport(claims.id, url.searchParams.get("compare")) : null]);
        if (!cur) throw new Error("report not found");
        reportIds.report = cur.id; reportIds.compare = prev && prev.id !== cur.id ? prev.id : null;
        let compare = null;
        if (prev && prev.id !== cur.id) { const [o, n] = cur.report_date >= prev.report_date ? [prev, cur] : [cur, prev]; compare = { older: { date: o.report_date }, newer: { date: n.report_date }, ...RAI.diff(n, o) }; }
        reportInstruction = reportPrompt({ lang, report: cur, compare });
      } catch (e) { send({ type: "error", message: "Could not load that report" }); return client.close(); }
    }
    // text transcript of the call, saved to the user's account when it ends (voice_sessions)
    const transcript = []; let newLine = false;
    const note = (who, text) => { const last = transcript[transcript.length - 1]; if (!last || last.who !== who || newLine) transcript.push({ who, text: text.trimStart() }); else last.text += text; newLine = false; };
    const startedAt = new Date();
    const saveSession = async () => { if (!transcript.length) return; try { await q("INSERT INTO voice_sessions(user_id,kind,report_id,compare_id,language,guide,transcript,started_at,ended_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())", [claims.id, reportInstruction ? "report" : "ask", reportIds.report, reportIds.compare, url.searchParams.get("lang") || null, persona.name, JSON.stringify(transcript), startedAt]); } catch (e) { console.error("save voice session:", e.message); } };
    const loc = {}; // user's browser location, kept in memory for this call only
    let session, closed = false;

    // Audio from the browser can arrive while Gemini is still connecting: queue it instead of dropping it.
    const pending = [];
    let noted = false;
    const noteGps = () => { if (session && loc.lat != null && !noted) { noted = true; session.sendClientContent({ turns: [{ role: "user", parts: [{ text: GPS_NOTE }] }], turnComplete: false }); } };
    client.on("message", (raw, isBinary) => {
      if (isBinary) {
        const b64 = Buffer.from(raw).toString("base64");
        return session ? session.sendRealtimeInput({ audio: { data: b64, mimeType: "audio/pcm;rate=16000" } }) : pending.length < 100 && pending.push(b64);
      }
      try {
        const m = JSON.parse(raw);
        if (m.type === "location" && Number.isFinite(m.lat) && Number.isFinite(m.lng)) { loc.lat = m.lat; loc.lng = m.lng; prefetch(m.lat, m.lng); noteGps(); }
        else if (m.type === "text" && typeof m.text === "string" && session) session.sendClientContent({ turns: [{ role: "user", parts: [{ text: m.text.slice(0, 500) }] }], turnComplete: true });
      } catch { /* ignore malformed frames */ }
    });
    client.on("close", () => { closed = true; try { session?.close(); } catch {} saveSession(); });

    try {
      session = await ai.live.connect({
        model: MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: reportInstruction || sysPrompt,
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          ...(reportInstruction ? {} : { tools: TOOLS }),
          // live captions for the call screen: forwarded to the browser as text, never stored
          outputAudioTranscription: {}, inputAudioTranscription: {},
          ...(/native-audio/.test(MODEL) ? { thinkingConfig: { thinkingBudget: 0 } } : {}), // 2.5 native-audio: no hidden reasoning pass; newer live models reject thinkingBudget
          realtimeInputConfig: { automaticActivityDetection: { // answer soon after the user stops talking
            startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH, endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
            prefixPaddingMs: 20, silenceDurationMs: 300 } },
        },
        callbacks: {
          onopen: () => send({ type: "ready" }),
          onmessage: (m) => {
            if (m.toolCall) {
              send({ type: "searching" });
              Promise.all(m.toolCall.functionCalls.map(async (fc) => {
                let out; const t0 = Date.now();
                try { out = fc.name === "find_nearby_doctors" ? await findNearby(fc.args, loc) : { error: "Unknown tool" }; }
                catch (e) { console.error("tool failed:", e.message); out = { error: "Lookup failed. Tell the user you could not fetch doctors right now." }; }
                console.log(`[voice] tool ${fc.name} took ${Date.now() - t0} ms`);
                if (out.places) send({ type: "places", concern: fc.args?.concern || null, ...out });
                return { id: fc.id, name: fc.name, response: { output: out } };
              })).then((functionResponses) => !closed && session.sendToolResponse({ functionResponses }));
              return;
            }
            const sc = m.serverContent;
            if (!sc) return;
            // raw PCM16 24 kHz as a binary frame: no JSON/base64 on the way to the speaker
            for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data && client.readyState === 1) client.send(Buffer.from(p.inlineData.data, "base64"), { binary: true });
            if (process.env.VOICE_DEBUG && sc.outputTranscription?.text) console.log("[agent]", sc.outputTranscription.text);
            if (sc.inputTranscription?.text) { note("you", sc.inputTranscription.text); send({ type: "caption", who: "you", text: sc.inputTranscription.text }); }
            if (sc.outputTranscription?.text) { note("ai", sc.outputTranscription.text); send({ type: "caption", who: "ai", text: sc.outputTranscription.text }); }
            if (sc.interrupted) send({ type: "interrupted" });
            if (sc.turnComplete) { newLine = true; send({ type: "turn_complete" }); }
          },
          onerror: (e) => { console.error("Gemini Live error:", e.message); send({ type: "error", message: /quota/i.test(e.message) ? "Voice quota exceeded. Try again in a minute." : "Voice service error" }); },
          onclose: (e) => { if (e?.reason && /quota/i.test(e.reason)) send({ type: "error", message: "Voice quota exceeded. Try again in a minute." }); client.close(); },
        },
      });
    } catch (e) {
      console.error("Gemini Live connect failed:", e.message);
      send({ type: "error", message: "Could not start the voice agent" });
      return client.close();
    }
    if (closed) return session.close();
    noteGps();
    for (const b64 of pending) session.sendRealtimeInput({ audio: { data: b64, mimeType: "audio/pcm;rate=16000" } });
    session.sendClientContent({ turns: [{ role: "user", parts: [{ text: reportInstruction ? "Start now: greet me and explain my report as instructed." : "Start the conversation now with your short greeting, using your own name." }] }], turnComplete: true });
  });
};
