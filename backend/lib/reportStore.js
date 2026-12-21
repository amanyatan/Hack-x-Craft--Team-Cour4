const { q } = require("../db");
const RAI = require("./reportAI");
// normalise old (regex) rows and new (AI) rows to one shape
async function loadReport(userId, id) {
  const [r] = await q("SELECT id,filename,extracted_text,summary,created_at,to_char(report_date,'YYYY-MM-DD') report_date FROM reports WHERE id=$1 AND user_id=$2", [+id, userId]);
  if (!r) return null;
  let s = r.summary || {};
  if (!s.tests) s = { ...RAI.fallback(r.extracted_text || ""), narrative: {} }; // legacy row
  return { id: r.id, filename: r.filename, created_at: r.created_at, report_date: r.report_date || String(r.created_at.toISOString?.() || r.created_at).slice(0, 10), meta: s.meta || {}, tests: s.tests || [], medicines_listed: s.medicines_listed || [], narrative: s.narrative || (s.summary ? { en: s.summary } : {}) };
}

module.exports = { loadReport };
