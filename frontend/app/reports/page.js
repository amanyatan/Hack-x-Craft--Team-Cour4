"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";

const badge = { low: "high", high: "high", normal: "ok" };

export default function Reports() {
  const user = useRequireAuth();
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [res, setRes] = useState(null);
  const [hist, setHist] = useState([]);
  const [err, setErr] = useState("");
  const load = () => api("/reports").then(setHist).catch(() => {});
  useEffect(() => { if (user) load(); }, [user]); // eslint-disable-line
  if (!user) return null;

  const onFile = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setName(file.name); setErr("");
    if (!file.type.startsWith("image/")) return setErr("Upload a photo/scan (PNG or JPG), or paste the report text below.");
    setBusy("Reading image in your browser (OCR)…");
    try {
      const { createWorker } = await import("tesseract.js"); // runs locally; the image is never uploaded
      const w = await createWorker("eng");
      const { data } = await w.recognize(file);
      await w.terminate();
      setText(data.text);
    } catch { setErr("OCR failed. Paste the text instead."); }
    setBusy("");
  };
  const run = async () => {
    setErr(""); setBusy("Analysing…");
    try { setRes(await api("/reports", { method: "POST", body: { text, filename: name } })); load(); } catch (e) { setErr(e.message); }
    setBusy("");
  };
  const show = (r) => setRes({ ...r.summary, id: r.id });

  return (<>
    <h1>Medical report summary</h1>
    <p className="muted small">Use sample or your own reports. OCR runs in your browser; only the extracted text is sent to our server and saved to your account (you can delete it).</p>
    <div className="grid g2">
      <div className="card grid">
        <div><label>Upload report image (PNG/JPG)</label><input type="file" accept="image/*" onChange={onFile} /></div>
        <div><label>…or paste report text</label><textarea style={{ minHeight: 160 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Hemoglobin 11.2 g/dL\nFasting glucose 118 mg/dL\nTotal Cholesterol 215 mg/dL"} /></div>
        {busy && <p className="muted">{busy}</p>}{err && <p className="err">{err}</p>}
        <button className="btn" onClick={run} disabled={!text.trim() || !!busy}>Summarise</button>
      </div>
      <div className="card">{!res ? <p className="muted">Results appear here.</p> : <>
        <h3>Summary</h3><p>{res.summary}</p>
        {res.findings?.length > 0 && <table><thead><tr><th>Test</th><th className="r">Value</th><th>Typical</th><th>Status</th></tr></thead><tbody>
          {res.findings.map((f) => <tr key={f.test}><td>{f.test}</td><td className="r">{f.value} {f.unit}</td><td>{f.range}</td><td><span className={`pill ${badge[f.status]}`}>{f.status}</span></td></tr>)}</tbody></table>}
        <div className="alert warn small">{res.disclaimer}</div></>}
      </div>
    </div>
    {hist.length > 0 && <div className="card mt"><h3>Saved summaries</h3><table><tbody>{hist.map((r) => <tr key={r.id}><td>{r.filename || "Pasted text"}</td><td className="small muted">{new Date(r.created_at).toLocaleString()}</td>
      <td className="r"><button className="btn sm ghost" onClick={() => show(r)}>View</button> <button className="btn sm ghost" onClick={() => api(`/reports/${r.id}`, { method: "DELETE" }).then(load)}>Delete</button></td></tr>)}</tbody></table></div>}
  </>);
}
