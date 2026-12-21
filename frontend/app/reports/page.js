"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Upload, GitCompare, Volume2, Trash2, AlertTriangle, CheckCircle2, ArrowUp, ArrowDown, Minus, Pill, Stethoscope, HelpCircle, Salad } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import RangeGauge from "@/components/RangeGauge";
import VoiceCall from "@/components/VoiceCall";

const LANGS = [["en", "English"], ["hi", "हिन्दी (Hindi)"], ["gu", "ગુજરાતી (Gujarati)"], ["pa", "ਪੰਜਾਬੀ (Punjabi)"], ["ml", "മലയാളം (Malayalam)"], ["mr", "मराठी (Marathi)"], ["bn", "বাংলা (Bengali)"], ["ta", "தமிழ் (Tamil)"], ["te", "తెలుగు (Telugu)"], ["kn", "ಕನ್ನಡ (Kannada)"]];
const SEV = { mild: ["ok", "var(--ok)"], moderate: ["medium", "var(--warn)"], important: ["high", "var(--bad)"] };
const STAT = { low: "high", high: "high", critical: "high", normal: "ok", unknown: "" };
const VERDICT = { improved: ["Improved", "var(--ok)"], worsened: ["Worse", "var(--bad)"], stable: ["Stable", "var(--mut)"], changed: ["Changed", "var(--warn)"] };
const OVERALL = { better: ["Overall better", "var(--ok)"], worse: ["Overall worse", "var(--bad)"], mixed: ["Mixed changes", "var(--warn)"], same: ["No big change", "var(--mut)"], no_common_tests: ["No common tests", "var(--mut)"] };
const fmtDate = (d) => (d ? new Date(d + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

// shrink big phone photos before upload: faster, and stays under the server limit
async function prepare(file) {
  if (file.type === "application/pdf") { if (file.size > 6e6) throw new Error("PDF is larger than 6 MB"); return file; }
  if (!file.type.startsWith("image/")) throw new Error("Upload a photo (PNG, JPG, WEBP) or a PDF of the report");
  const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b), "image/jpeg", 0.85));
}
const toDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });

function Section({ icon: Icon, title, color, children }) {
  return <div className="card"><h3 style={{ margin: "0 0 .5rem", color }}><Icon size={17} style={{ verticalAlign: "-3px" }} /> {title}</h3>{children}</div>;
}
const Bullets = ({ items }) => <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

function Summary({ rep, narr, lang }) {
  if (!narr) return <p className="muted">Writing the summary…</p>;
  const abn = rep.tests.filter((t) => t.status !== "normal");
  return (
    <div className="grid" style={{ gap: "1rem" }}>
      <div className="card" style={{ borderLeft: `5px solid ${abn.length ? "var(--warn)" : "var(--ok)"}` }}>
        <div className="small muted">{rep.meta.report_type || "Medical report"}{rep.meta.lab ? ` · ${rep.meta.lab}` : ""} · {fmtDate(rep.report_date)}{rep.meta.patient_name ? ` · ${rep.meta.patient_name}` : ""}{rep.meta.age ? `, ${rep.meta.age}` : ""}{rep.meta.sex ? `/${rep.meta.sex}` : ""}</div>
        <h2 style={{ margin: ".3rem 0" }}>{narr.headline}</h2>
        <p style={{ margin: 0, fontSize: "1.05rem" }}>{narr.overview}</p>
        <div style={{ marginTop: ".6rem" }}><span className="pill ok">{rep.tests.length - abn.length} normal</span><span className={`pill ${abn.length ? "high" : "ok"}`}>{abn.length} need attention</span></div>
      </div>

      {narr.issues.length > 0 && <Section icon={AlertTriangle} title="What needs attention" color="var(--warn)">
        <div className="grid" style={{ gap: ".6rem" }}>{narr.issues.map((i, k) => (
          <div key={k} style={{ borderLeft: `4px solid ${(SEV[i.severity] || SEV.moderate)[1]}`, background: "var(--bg)", borderRadius: 8, padding: ".5rem .7rem" }}>
            <b>{i.title}</b> <span className={`pill ${(SEV[i.severity] || SEV.moderate)[0]}`}>{i.severity}</span>
            <div>{i.explanation}</div></div>))}</div>
      </Section>}

      <div className="card" style={{ overflowX: "auto" }}>
        <h3 style={{ margin: "0 0 .5rem" }}>All your values</h3>
        <table><thead><tr><th>Test</th><th className="r">Your value</th><th>Normal range</th><th style={{ minWidth: 170 }}>Where you are</th><th>Status</th></tr></thead>
          <tbody>{rep.tests.map((t) => <tr key={t.key + t.value}><td>{t.name}</td><td className="r"><b>{t.value}</b> {t.unit}</td><td>{t.ref_low != null || t.ref_high != null ? `${t.ref_low ?? "up to"}${t.ref_low != null && t.ref_high != null ? " – " : t.ref_low != null ? "+" : " "}${t.ref_high ?? ""}` : "—"}</td>
            <td><RangeGauge value={t.value} lo={t.ref_low} hi={t.ref_high} unit={t.unit} status={t.status} /></td><td><span className={`pill ${STAT[t.status] || ""}`}>{t.status}</span></td></tr>)}</tbody></table>
      </div>

      <div className="grid g2">
        {narr.normal_findings.length > 0 && <Section icon={CheckCircle2} title="What is fine" color="var(--ok)"><Bullets items={narr.normal_findings} /></Section>}
        {narr.what_it_may_suggest && <Section icon={Stethoscope} title="What this may suggest" color="var(--pri)"><p style={{ margin: 0 }}>{narr.what_it_may_suggest}</p><p className="small muted">Not a diagnosis. Only a doctor can confirm.</p></Section>}
        {narr.lifestyle.length > 0 && <Section icon={Salad} title="Food and lifestyle" color="var(--pri)"><Bullets items={narr.lifestyle} /></Section>}
        {narr.questions_for_doctor.length > 0 && <Section icon={HelpCircle} title="Ask your doctor" color="var(--pri)"><Bullets items={narr.questions_for_doctor} /></Section>}
        {(rep.medicines_listed.length > 0 || narr.medicines_note) && <Section icon={Pill} title="Medicines in this report" color="var(--pri)">
          {rep.medicines_listed.length > 0 && <Bullets items={rep.medicines_listed} />}<p className="small" style={{ marginBottom: 0 }}>{narr.medicines_note || "Take medicines only as your doctor prescribed."}</p></Section>}
      </div>
      {narr.see_doctor_soon && <div className="alert warn"><b>{narr.see_doctor_soon}</b></div>}
    </div>);
}

export default function Reports() {
  const user = useRequireAuth();
  const [tab, setTab] = useState("upload");
  const [lang, setLang] = useState("en");
  const [list, setList] = useState([]);
  const [cur, setCur] = useState(null); // full report being viewed
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [cmp, setCmp] = useState({ newer: "", older: "" });
  const [cres, setCres] = useState(null);
  const [vo, setVo] = useState({ report: "", compare: "" });
  const fileRef = useRef(null);

  const load = useCallback(() => api("/reports").then(setList).catch(() => {}), []);
  useEffect(() => { if (user) load(); }, [user, load]);

  const open = useCallback(async (id, l = lang) => {
    setErr(""); setBusy("Opening…");
    try {
      const r = await api(`/reports/${id}`);
      if (!r.narrative[l]?.overview && !(l === "en" && typeof r.narrative.en === "string")) {
        try { const n = await api(`/reports/${id}/narrate`, { method: "POST", body: { language: l } }); r.narrative[l] = n.narrative; } catch (e) { setErr(e.message); }
      }
      setCur(r); setTab("upload");
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  }, [lang]);

  const changeLang = async (l) => {
    setLang(l);
    if (cur && !cur.narrative[l]?.overview) {
      setBusy("Translating the summary…");
      try { const n = await api(`/reports/${cur.id}/narrate`, { method: "POST", body: { language: l } }); setCur((c) => ({ ...c, narrative: { ...c.narrative, [l]: n.narrative } })); } catch (e) { setErr(e.message); } finally { setBusy(""); }
    }
    setCres(null);
  };

  const analyze = async () => {
    setErr(""); setBusy("Reading your report… this takes about 10 to 20 seconds");
    try {
      const body = { language: lang, filename: file?.name || "Pasted text", ...(date ? { report_date: date } : {}) };
      if (file) body.image = await toDataUrl(await prepare(file)); else body.text = text;
      const r = await api("/reports/analyze", { method: "POST", body });
      setFile(null); setText(""); setDate(""); if (fileRef.current) fileRef.current.value = "";
      await load();
      setCur({ ...r, narrative: r.narrative }); // already contains the chosen language
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  };

  const compare = async () => {
    setErr(""); setCres(null); setBusy("Comparing your reports…");
    try { setCres(await api("/reports/compare", { method: "POST", body: { currentId: +cmp.newer, previousId: +cmp.older, language: lang } })); } catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  const del = async (id) => { if (!confirm("Delete this saved report?")) return; await api(`/reports/${id}`, { method: "DELETE" }); if (cur?.id === id) setCur(null); load(); };
  const setReportDate = async (id, d) => { try { await api(`/reports/${id}`, { method: "PUT", body: { report_date: d } }); await load(); if (cur?.id === id) setCur({ ...cur, report_date: d }); } catch (e) { setErr(e.message); } };

  // sensible defaults for the compare and voice pickers: newest vs the one before
  useEffect(() => {
    if (list.length && !cmp.newer) setCmp({ newer: String(list[0].id), older: list[1] ? String(list[1].id) : "" });
    if (list.length && !vo.report) setVo({ report: String(list[0].id), compare: "" });
  }, [list]); // eslint-disable-line

  if (!user) return null;
  const narr = cur?.narrative?.[lang]?.overview ? cur.narrative[lang] : (lang === "en" && typeof cur?.narrative?.en === "string" ? { headline: cur.narrative.en, overview: cur.narrative.en, issues: [], normal_findings: [], lifestyle: [], questions_for_doctor: [], what_it_may_suggest: "", see_doctor_soon: "", medicines_note: "" } : null);
  const Tab = ({ k, icon: Icon, children }) => <button className={`btn sm ${tab === k ? "" : "ghost"}`} style={{ flex: "0 0 auto" }} onClick={() => setTab(k)}><Icon size={14} style={{ verticalAlign: "-2px" }} /> {children}</button>;

  return (<>
    <div className="row" style={{ alignItems: "center" }}>
      <div style={{ flex: "1 1 280px" }}><h1 style={{ margin: 0 }}><FileText size={26} style={{ verticalAlign: "-4px" }} /> Report summary</h1>
        <p className="muted" style={{ margin: ".2rem 0 0" }}>Upload a lab report photo or PDF. Get a simple explanation in your language, compare with an older report, or listen to it explained.</p></div>
      <div style={{ flex: "0 0 220px" }}><label>Explain in</label><select value={lang} onChange={(e) => changeLang(e.target.value)}>{LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
    </div>
    <div className="row mt" style={{ gap: ".3rem", borderBottom: "1px solid var(--line)", paddingBottom: ".5rem" }}>
      <Tab k="upload" icon={Upload}>Upload and summary</Tab><Tab k="compare" icon={GitCompare}>Compare with older report</Tab><Tab k="voice" icon={Volume2}>Understand with voice agent</Tab>
    </div>
    {busy && <p className="mt" style={{ color: "var(--pri)", fontWeight: 600 }}>⏳ {busy}</p>}
    {err && <p className="err mt">{err}</p>}

    {tab === "upload" && <div className="mt grid" style={{ gap: "1rem" }}>
      <div className="card">
        <b>1. Upload your report</b>
        <div className="grid g2 mt" style={{ gap: ".8rem" }}>
          <div><label>Photo or PDF of the report</label><input ref={fileRef} type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
            {file && file.type.startsWith("image/") && <img alt="Report preview" src={URL.createObjectURL(file)} style={{ maxHeight: 160, marginTop: ".5rem", borderRadius: 8, border: "1px solid var(--line)" }} />}
          </div>
          <div><label>Report date (optional)</label><input type="date" max={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="small muted" style={{ marginTop: ".3rem" }}>If empty, we read the date from the report. For an older report, set its real date so the comparison is in the right order.</div></div>
        </div>
        <details style={{ marginTop: ".6rem" }}><summary className="small" style={{ cursor: "pointer" }}>No photo? Paste the report text instead</summary>
          <textarea style={{ minHeight: 120, marginTop: ".4rem" }} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Hemoglobin 11.2 g/dL (13-17)\nFasting glucose 142 mg/dL (70-100)"} /></details>
        <div className="row mt"><button className="btn" onClick={analyze} disabled={(!file && text.trim().length < 10) || !!busy}>Read and explain my report</button></div>
        <p className="small muted" style={{ marginBottom: 0 }}>Your photo is sent to Google Gemini only to read it, and it is not stored. We save the extracted values and the summary in your account; you can delete them any time.</p>
      </div>

      {cur && <>
        <div className="row" style={{ alignItems: "center" }}><h2 style={{ margin: 0, flex: "1 1 auto" }}>Your summary</h2>
          <button className="btn sm ghost" style={{ flex: "0 0 auto" }} onClick={() => { setCmp({ newer: String(cur.id), older: list.find((r) => r.id !== cur.id)?.id?.toString() || "" }); setTab("compare"); }}><GitCompare size={13} style={{ verticalAlign: "-2px" }} /> Compare with older</button>
          <button className="btn sm" style={{ flex: "0 0 auto" }} onClick={() => { setVo({ report: String(cur.id), compare: "" }); setTab("voice"); }}><Volume2 size={13} style={{ verticalAlign: "-2px" }} /> Listen</button></div>
        <Summary rep={cur} narr={narr} lang={lang} />
        <div className="alert warn small">This is an automated explanation, not a diagnosis. Reference ranges differ between labs and people. Please show the report to a doctor before any decision about treatment or medicines.</div>
      </>}

      {list.length > 0 && <div className="card" style={{ overflowX: "auto" }}>
        <h3 style={{ margin: "0 0 .5rem" }}>Your saved reports</h3>
        <table><thead><tr><th>Date</th><th>Report</th><th className="r">Values</th><th className="r">Need attention</th><th></th></tr></thead>
          <tbody>{list.map((r) => <tr key={r.id}>
            <td><input type="date" style={{ width: 150 }} value={r.report_date || ""} onChange={(e) => e.target.value && setReportDate(r.id, e.target.value)} aria-label="Report date" /></td>
            <td>{r.report_type || r.filename || "Report"}{r.lab && <div className="small muted">{r.lab}</div>}</td><td className="r">{r.test_count}</td><td className="r"><span className={`pill ${r.abnormal_count ? "high" : "ok"}`}>{r.abnormal_count}</span></td>
            <td className="r" style={{ whiteSpace: "nowrap" }}><button className="btn sm ghost" onClick={() => open(r.id)}>View</button> <button className="btn sm ghost" style={{ color: "var(--bad)", borderColor: "var(--bad)" }} onClick={() => del(r.id)} aria-label="Delete report"><Trash2 size={13} /></button></td></tr>)}</tbody></table>
      </div>}
    </div>}

    {tab === "compare" && <div className="mt grid" style={{ gap: "1rem" }}>
      {list.length < 2 ? <div className="card"><b>You need two saved reports to compare.</b><p className="muted">Upload your newer report and an older one (set its real date). Then come back here.</p><button className="btn" onClick={() => setTab("upload")}><Upload size={14} style={{ verticalAlign: "-2px" }} /> Upload a report</button></div> : <>
        <div className="card">
          <div className="grid g2" style={{ gap: ".8rem" }}>
            <div><label>Newer report</label><select value={cmp.newer} onChange={(e) => setCmp({ ...cmp, newer: e.target.value })}>{list.map((r) => <option key={r.id} value={r.id}>{fmtDate(r.report_date)} · {r.report_type || r.filename || "Report"}</option>)}</select></div>
            <div><label>Compare with (older)</label><select value={cmp.older} onChange={(e) => setCmp({ ...cmp, older: e.target.value })}><option value="">Choose…</option>{list.filter((r) => String(r.id) !== cmp.newer).map((r) => <option key={r.id} value={r.id}>{fmtDate(r.report_date)} · {r.report_type || r.filename || "Report"}</option>)}</select></div>
          </div>
          <div className="row mt"><button className="btn" onClick={compare} disabled={!cmp.newer || !cmp.older || !!busy}>Compare reports</button>
            <button className="btn ghost" onClick={() => setTab("upload")}><Upload size={14} style={{ verticalAlign: "-2px" }} /> Upload another older report</button></div>
        </div>

        {cres && (cres.rows.length === 0 ? <div className="card"><b>No common tests found</b><p className="muted">These two reports do not have the same tests, so they cannot be compared.</p></div> : <>
          <div className="card" style={{ borderLeft: `5px solid ${OVERALL[cres.overall][1]}` }}>
            <div className="small muted">{fmtDate(cres.older.date)} → {fmtDate(cres.newer.date)}</div>
            <h2 style={{ margin: ".2rem 0", color: OVERALL[cres.overall][1] }}>{OVERALL[cres.overall][0]}</h2>
            {cres.narrative?.headline && <p style={{ margin: 0, fontSize: "1.05rem" }}>{cres.narrative.headline}</p>}
            <div style={{ display: "flex", height: 14, borderRadius: 8, overflow: "hidden", margin: ".7rem 0 .3rem", background: "var(--line)" }}>
              {[["improved", "var(--ok)"], ["stable", "#9aa7b3"], ["changed", "var(--warn)"], ["worsened", "var(--bad)"]].map(([k, c]) => cres.counts[k] ? <div key={k} title={`${VERDICT[k][0]}: ${cres.counts[k]}`} style={{ width: `${(cres.counts[k] / cres.rows.length) * 100}%`, background: c }} /> : null)}</div>
            <div className="small">{[["improved", "var(--ok)"], ["stable", "#9aa7b3"], ["changed", "var(--warn)"], ["worsened", "var(--bad)"]].map(([k, c]) => <span key={k} style={{ marginRight: ".9rem" }}><span style={{ color: c }}>●</span> {VERDICT[k][0]} {cres.counts[k]}</span>)}</div>
          </div>

          {cres.narrative && <div className="grid g2">
            {cres.narrative.improvements.length > 0 && <Section icon={CheckCircle2} title="What improved" color="var(--ok)"><Bullets items={cres.narrative.improvements} /></Section>}
            {cres.narrative.concerns.length > 0 && <Section icon={AlertTriangle} title="Still needs attention" color="var(--warn)"><Bullets items={cres.narrative.concerns} /></Section>}
            {cres.narrative.unchanged.length > 0 && <Section icon={Minus} title="No big change" color="var(--mut)"><Bullets items={cres.narrative.unchanged} /></Section>}
            {cres.narrative.advice.length > 0 && <Section icon={Stethoscope} title="What to do next" color="var(--pri)"><Bullets items={cres.narrative.advice} /></Section>}
          </div>}

          <h3 style={{ margin: ".5rem 0 0" }}>Test by test</h3>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(290px,1fr))" }}>{cres.rows.map((r) => { const [vl, vc] = VERDICT[r.verdict], Icon = r.change > 0 ? ArrowUp : r.change < 0 ? ArrowDown : Minus; return (
            <div key={r.key} className="card" style={{ borderTop: `4px solid ${vc}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}><b>{r.name}</b><span style={{ color: vc, fontWeight: 700 }}><Icon size={14} style={{ verticalAlign: "-2px" }} /> {vl}</span></div>
              <div style={{ display: "flex", alignItems: "baseline", gap: ".5rem", margin: ".3rem 0" }}>
                <span className="muted">{r.previous}</span><span>→</span><b style={{ fontSize: "1.4rem" }}>{r.current}</b><span className="small muted">{r.unit}</span>
                {r.pct != null && <span className="small" style={{ marginLeft: "auto", color: vc }}>{r.pct > 0 ? "+" : ""}{r.pct}%</span>}</div>
              <RangeGauge value={r.current} prev={r.previous} lo={r.ref_low} hi={r.ref_high} unit={r.unit} status={r.status_now} />
              <div className="small muted">Normal {r.ref_low ?? "—"} to {r.ref_high ?? "—"} · hollow dot = {fmtDate(cres.older.date)}, filled = {fmtDate(cres.newer.date)}</div>
            </div>); })}</div>
          {(cres.only_now.length > 0 || cres.only_before.length > 0) && <p className="small muted">{cres.only_now.length > 0 && <>Only in the newer report: {cres.only_now.join(", ")}. </>}{cres.only_before.length > 0 && <>Only in the older report: {cres.only_before.join(", ")}.</>}</p>}
          <div className="row"><button className="btn" style={{ flex: "0 0 auto" }} onClick={() => { setVo({ report: String(cres.newer.id), compare: String(cres.older.id) }); setTab("voice"); }}><Volume2 size={14} style={{ verticalAlign: "-2px" }} /> Hear this comparison explained</button></div>
          <div className="alert warn small">{cres.disclaimer}</div>
        </>)}
      </>}
    </div>}

    {tab === "voice" && <div className="mt grid" style={{ gap: "1rem", maxWidth: 760 }}>
      {list.length === 0 ? <div className="card"><b>Upload a report first.</b><p className="muted">Then the voice agent can explain it to you.</p><button className="btn" onClick={() => setTab("upload")}>Upload a report</button></div> : <div className="card">
        <b>Understand your report with the voice agent</b>
        <p className="muted small">Asha explains what is high or low, what has improved, simple food and lifestyle tips and what to ask your doctor, in the language you chose ({LANGS.find(([k]) => k === lang)[1]}). You can interrupt and ask questions. She does not diagnose and does not suggest medicines.</p>
        <div className="grid g2" style={{ gap: ".8rem" }}>
          <div><label>Report to explain</label><select value={vo.report} onChange={(e) => setVo({ ...vo, report: e.target.value })}>{list.map((r) => <option key={r.id} value={r.id}>{fmtDate(r.report_date)} · {r.report_type || r.filename || "Report"}</option>)}</select></div>
          <div><label>Compare with older (optional)</label><select value={vo.compare} onChange={(e) => setVo({ ...vo, compare: e.target.value })}><option value="">No comparison</option>{list.filter((r) => String(r.id) !== vo.report).map((r) => <option key={r.id} value={r.id}>{fmtDate(r.report_date)} · {r.report_type || r.filename || "Report"}</option>)}</select></div>
        </div>
        <VoiceCall key={`${vo.report}-${vo.compare}-${lang}`} query={`report=${vo.report}&lang=${lang}${vo.compare ? `&compare=${vo.compare}` : ""}`} disabled={!vo.report} />
        <p className="small muted" style={{ marginBottom: 0 }}>Use headphones for the best result. Change the language at the top of the page before you start.</p>
      </div>}
    </div>}
  </>);
}
