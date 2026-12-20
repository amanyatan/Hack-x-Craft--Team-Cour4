const { WebSocketServer } = require("ws");
const jwt = require("jsonwebtoken");
const { GoogleGenAI, Modality } = require("@google/genai");
const prompt = require("./voicePrompt");

const VOICES = { female: "Kore", male: "Charon" };

module.exports = function attachVoice(server) {
  const key = process.env.GEMINI_API_KEY;
  const wss = new WebSocketServer({ server, path: "/ws/voice", maxPayload: 1 << 20 });
  const ai = key ? new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: "v1beta" } }) : null;

  wss.on("connection", async (client, req) => {
    const url = new URL(req.url, "http://x");
    const send = (o) => client.readyState === 1 && client.send(JSON.stringify(o));
    try { jwt.verify(url.searchParams.get("token") || "", process.env.JWT_SECRET); }
    catch { send({ type: "error", message: "Login required" }); return client.close(); }
    if (!ai) { send({ type: "error", message: "GEMINI_API_KEY is not configured on the server" }); return client.close(); }

    const voice = VOICES[url.searchParams.get("voice")] || VOICES.female;
    let session;
    try {
      session = await ai.live.connect({
        model: process.env.GEMINI_LIVE_MODEL || "gemini-2.5-flash-native-audio-preview-12-2025",
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: prompt,
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => send({ type: "ready" }),
          onmessage: (m) => {
            const sc = m.serverContent;
            if (!sc) return;
            for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data) send({ type: "audio", data: p.inlineData.data });
            if (sc.interrupted) send({ type: "interrupted" });
            if (sc.inputTranscription?.text) send({ type: "user_text", text: sc.inputTranscription.text });
            if (sc.outputTranscription?.text) send({ type: "agent_text", text: sc.outputTranscription.text });
            if (sc.turnComplete) send({ type: "turn_complete" });
          },
          onerror: (e) => { console.error("Gemini Live error:", e.message); send({ type: "error", message: "Voice service error" }); },
          onclose: () => client.close(),
        },
      });
    } catch (e) {
      console.error("Gemini Live connect failed:", e.message);
      send({ type: "error", message: "Could not start the voice agent" });
      return client.close();
    }

    // Greet first so the user hears the agent right away.
    session.sendClientContent({ turns: [{ role: "user", parts: [{ text: "Start the conversation now with your short greeting." }] }], turnComplete: true });

    client.on("message", (raw) => {
      try {
        const m = JSON.parse(raw);
        if (m.type === "audio" && typeof m.data === "string") session.sendRealtimeInput({ audio: { data: m.data, mimeType: "audio/pcm;rate=16000" } });
      } catch { /* ignore malformed frames */ }
    });
    client.on("close", () => { try { session.close(); } catch {} });
  });
};
