"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, GitCompare, Volume2, Trash2, Eye, MessagesSquare, FileImage, Upload } from "lucide-react";
import { api, openReportFile } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";

const fmtDate = (d) => (d ? new Date(String(d).slice(0, 10) + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const fmtTime = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const OVERALL = { better: ["Overall better", "ok"], worse: ["Overall worse", "high"], mixed: ["Mixed changes", "medium"], same: ["No big change", ""], no_common_tests: ["No common tests", ""] };

export default function History() {
  const user = useRequireAuth();
  const [reports, setReports] = useState(null), [cmps, setCmps] = useState([]), [calls, setCalls] = useState([]);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api("/reports").then(setReports).catch((e) => setErr(e.message));
    api("/report-comparisons").then(setCmps).catch(() => {});
    api("/voice-sessions").then(setCalls).catch(() => {});
  }, []);
  useEffect(() => { if (user) load(); }, [user, load]);
  const del = async (path, what) => { if (!confirm(`Delete this ${what}? This cannot be undone.`)) return; try { await api(path, { method: "DELETE" }); load(); } catch (e) { setErr(e.message); } };
  const setDate = async (id, d) => { try { await api(`/reports/${id}`, { method: "PUT", body: { report_date: d } }); load(); } catch (e) { setErr(e.message); } };
  if (!user) return null;

  return (<>
    <Link href="/reports" className="small" style={{ display: "inline-flex", gap: ".3rem", alignItems: "center", color: "var(--muted-foreground)" }}><ArrowLeft size={15} /> Report summary</Link>
    <div className="rp-head" style={{ marginTop: ".4rem" }}>
      <div><h1 style={{ margin: 0 }}>Past reports</h1>
        <p className="muted" style={{ margin: ".3rem 0 0" }}>Everything you saved: your reports with their original files, comparisons and voice conversations. Only you can see this.</p></div>
      <Link href="/reports" className="btn sm"><Upload size={15} style={{ verticalAlign: "-3px" }} /> Upload a new report</Link>
    </div>
    {err && <p className="err mt">{err}</p>}

    <h2 className="mt">Reports {reports ? `(${reports.length})` : ""}</h2>
    {reports && reports.length === 0 && <div className="card"><b>No saved reports yet.</b><p className="muted">Upload your first report and it will appear here, ready to compare or listen to.</p><Link href="/reports" className="btn">Upload a report</Link></div>}
    <div className="rp-grid">
      {(reports || []).map((r) => (
        <div key={r.id} className="card rp-card">
          <div className="rp-card-top"><FileText size={18} /><b>{r.report_type || r.filename || "Report"}</b></div>
          {r.lab && <div className="small muted">{r.lab}</div>}
          <label className="small muted" style={{ display: "block", marginTop: ".6rem" }}>Report date</label>
          <input type="date" value={r.report_date || ""} onChange={(e) => e.target.value && setDate(r.id, e.target.value)} aria-label="Report date" />
          <div style={{ margin: ".6rem 0" }}><span className="pill">{r.test_count} values</span><span className={`pill ${r.abnormal_count ? "high" : "ok"}`}>{r.abnormal_count} need attention</span></div>
          <div className="small muted">Saved {fmtTime(r.created_at)}</div>
          <div className="rp-acts">
            <Link className="btn sm" href={`/reports?open=${r.id}`}><Eye size={13} style={{ verticalAlign: "-2px" }} /> Summary</Link>
            <Link className="btn sm ghost" href={`/reports?tab=compare&newer=${r.id}`}><GitCompare size={13} style={{ verticalAlign: "-2px" }} /> Compare</Link>
            <Link className="btn sm ghost" href={`/reports?tab=voice&report=${r.id}`}><Volume2 size={13} style={{ verticalAlign: "-2px" }} /> Listen</Link>
            {r.has_file && <button className="btn sm ghost" onClick={() => openReportFile(r.id).catch((e) => setErr(e.message))}><FileImage size={13} style={{ verticalAlign: "-2px" }} /> Original</button>}
            <button className="btn sm ghost danger-t" onClick={() => del(`/reports/${r.id}`, "report")} aria-label="Delete report"><Trash2 size={13} /></button>
          </div>
        </div>))}
    </div>

    <h2 className="mt">Comparisons {cmps.length ? `(${cmps.length})` : ""}</h2>
    {cmps.length === 0 ? <p className="muted">When you compare two reports, the result is saved here.</p> : <div className="card rp-list">
      {cmps.map((c) => { const [t, cls] = OVERALL[c.overall] || OVERALL.same; return (
        <div key={c.id} className="rp-row">
          <GitCompare size={18} />
          <div style={{ flex: 1, minWidth: 0 }}><b>{fmtDate(c.older_date)} → {fmtDate(c.newer_date)}</b><div className="small muted">{c.newer_name || "Report"} vs {c.older_name || "Report"} · {c.language.toUpperCase()} · saved {fmtTime(c.created_at)}</div></div>
          <span className={`pill ${cls}`}>{t}</span>
          <Link className="btn sm ghost" href={`/reports?compareId=${c.id}`}>Open</Link>
          <button className="btn sm ghost danger-t" onClick={() => del(`/report-comparisons/${c.id}`, "comparison")} aria-label="Delete comparison"><Trash2 size={13} /></button>
        </div>); })}
    </div>}

    <h2 className="mt">Voice conversations {calls.length ? `(${calls.length})` : ""}</h2>
    {calls.length === 0 ? <p className="muted">Your voice calls (about a report, or Ask AI) are saved here as text.</p> : <div className="card rp-list">
      {calls.map((v) => (
        <details key={v.id} className="rp-call">
          <summary><MessagesSquare size={18} /><span style={{ flex: 1, minWidth: 0 }}><b>{v.kind === "report" ? `About a report${v.report_date ? ` (${fmtDate(v.report_date)})` : ""}` : "Ask AI"}</b><span className="small muted" style={{ display: "block" }}>with {v.guide || "Asha"} · {fmtTime(v.started_at)}</span></span><span className="small muted">{v.transcript.length} lines</span>
            <button className="btn sm ghost danger-t" onClick={(e) => { e.preventDefault(); del(`/voice-sessions/${v.id}`, "conversation"); }} aria-label="Delete conversation"><Trash2 size={13} /></button></summary>
          <div className="rp-tr">{v.transcript.map((l, i) => <p key={i} className={l.who === "you" ? "you" : "ai"}><small>{l.who === "you" ? "You" : v.guide || "Asha"}</small>{l.text}</p>)}</div>
        </details>))}
    </div>}
  </>);
}
