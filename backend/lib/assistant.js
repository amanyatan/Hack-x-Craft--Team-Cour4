const { q } = require("../db");

const EMERGENCY = [
  "chest pain", "heart attack", "not breathing", "can't breathe", "cannot breathe", "unconscious", "seizure", "severe bleeding", "stroke",
  "poison", "snake bite", "suicid", "सीने में दर्द", "सांस नहीं", "बेहोश", "दौरा", "खून बह", "जहर", "सांप", "लकवा",
];
const HI = /[\u0900-\u097F]/;

const detectLang = (t) => (HI.test(t) ? "hi" : "en");
const isEmergency = (t) => EMERGENCY.some((k) => t.toLowerCase().includes(k));

// Keyword scoring over treatment symptom lists -> specialties (no diagnosis, specialty guidance only).
async function suggest(text) {
  const lower = text.toLowerCase();
  const rows = await q("SELECT id,name,specialty,symptoms FROM treatments");
  const score = {}, treat = {};
  for (const r of rows) {
    const hits = r.symptoms.filter((s) => lower.includes(s.toLowerCase())).length;
    if (hits) { score[r.specialty] = (score[r.specialty] || 0) + hits; (treat[r.specialty] ||= []).push({ id: r.id, name: r.name }); }
  }
  return Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([specialty, s]) => ({ specialty, score: s, treatments: treat[specialty].slice(0, 4) }));
}

const T = {
  en: {
    emergency: "⚠️ This may be an emergency. Call 108 (ambulance) or go to the nearest emergency room right now. Do not wait.",
    found: (s) => `Based on what you described, you could start with: ${s.map((x) => x.specialty).join(", ")}. This is guidance on which doctor to see, not a diagnosis.`,
    none: "I couldn't match that to a specialty. Try describing symptoms (e.g. fever, joint pain, cough), or start with a General Physician.",
    foot: "I can't diagnose conditions. Please consult a qualified doctor.",
  },
  hi: {
    emergency: "⚠️ यह आपातकाल हो सकता है। तुरंत 108 (एम्बुलेंस) पर कॉल करें या नज़दीकी इमरजेंसी में जाएँ। देर न करें।",
    found: (s) => `आपके बताए लक्षणों के आधार पर आप इन विशेषज्ञों से शुरुआत कर सकते हैं: ${s.map((x) => x.specialty).join(", ")}। यह किस डॉक्टर को दिखाना है, इसकी सलाह है, निदान नहीं।`,
    none: "मैं इसे किसी विशेषज्ञता से नहीं जोड़ पाया। कृपया लक्षण बताएँ (जैसे बुखार, जोड़ों में दर्द, खांसी), या पहले जनरल फिजिशियन को दिखाएँ।",
    foot: "मैं बीमारी का निदान नहीं कर सकता। कृपया योग्य डॉक्टर से मिलें।",
  },
};

async function llm(message, lang, structured) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        temperature: 0.3,
        messages: [
          { role: "system", content: `You are a healthcare NAVIGATION assistant for patients in India. Reply in ${lang === "hi" ? "Hindi" : "English"}, under 120 words. Never diagnose or prescribe. Suggest which specialty to consult, mention that cost figures are indicative, and encourage seeing a doctor. Suggested specialties from our system: ${JSON.stringify(structured.map((s) => s.specialty))}.` },
          { role: "user", content: message },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    const j = await r.json();
    return j.choices?.[0]?.message?.content || null;
  } catch { return null; }
}

async function respond(message) {
  const lang = detectLang(message), t = T[lang];
  const emergency = isEmergency(message);
  const suggestions = await suggest(message);
  const ai = await llm(message, lang, suggestions);
  let reply = ai || (suggestions.length ? t.found(suggestions) : t.none);
  if (emergency) reply = `${t.emergency}\n\n${reply}`;
  return { reply: `${reply}\n\n${t.foot}`, lang, emergency, suggestions, ai_generated: !!ai };
}

module.exports = { respond, isEmergency };
