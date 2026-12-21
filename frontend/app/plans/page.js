"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, inr } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import TreatmentSelect from "@/components/TreatmentSelect";
import Select from "@/components/Select";

function Plans() {
  const user = useRequireAuth();
  const sp = useSearchParams();
  const [plans, setPlans] = useState([]);
  const [open, setOpen] = useState(+sp.get("open") || null);
  const [detail, setDetail] = useState(null);
  const [n, setN] = useState({ title: "", treatmentId: null, budget: "" });
  const [it, setIt] = useState({ kind: "consultation", title: "", due_at: "", amount: "" });
  const [err, setErr] = useState("");

  const load = () => api("/plans").then(setPlans).catch((e) => setErr(e.message));
  const loadDetail = (id) => api(`/plans/${id}`).then(setDetail).catch((e) => setErr(e.message));
  useEffect(() => { if (user) load(); }, [user]); // eslint-disable-line
  useEffect(() => { if (user && open) loadDetail(open); else setDetail(null); }, [open, user]); // eslint-disable-line
  if (!user) return null;

  const create = async (e) => {
    e.preventDefault(); setErr("");
    try { const p = await api("/plans", { method: "POST", body: { ...n, budget: +n.budget || undefined } }); setN({ title: "", treatmentId: null, budget: "" }); await load(); setOpen(p.id); } catch (e2) { setErr(e2.message); }
  };
  const add = async (e) => {
    e.preventDefault(); setErr("");
    try { await api(`/plans/${open}/items`, { method: "POST", body: { ...it, due_at: it.due_at ? new Date(it.due_at).toISOString() : null, amount: +it.amount || 0 } }); setIt({ ...it, title: "", amount: "", due_at: "" }); loadDetail(open); load(); } catch (e2) { setErr(e2.message); }
  };
  const toggle = (i) => api(`/plan-items/${i.id}`, { method: "PATCH", body: { done: !i.done } }).then(() => loadDetail(open));
  const del = (i) => api(`/plan-items/${i.id}`, { method: "DELETE" }).then(() => { loadDetail(open); load(); });
  const delPlan = (id) => confirm("Delete this plan?") && api(`/plans/${id}`, { method: "DELETE" }).then(() => { setOpen(null); load(); });
  const spent = detail?.items.filter((i) => i.kind === "expense").reduce((s, i) => s + i.amount, 0) || 0;

  return (<>
    <h1>Healthcare plans</h1>
    {err && <p className="err">{err}</p>}
    <div className="grid g2">
      <div>
        <form className="card grid" onSubmit={create}><h3>New plan</h3>
          <div><label>Title</label><input value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} required placeholder="e.g. Father's knee surgery" /></div>
          <div><label>Treatment (optional — auto-sets a budget)</label><TreatmentSelect value={n.treatmentId} onChange={(v) => setN({ ...n, treatmentId: v })} /></div>
          <div><label>Budget ₹ (optional)</label><input type="number" min="0" value={n.budget} onChange={(e) => setN({ ...n, budget: e.target.value })} /></div>
          <button className="btn">Create plan</button></form>
        <div className="grid mt">{plans.map((p) => <div key={p.id} className="card" style={open === p.id ? { borderColor: "var(--pri)" } : undefined}>
          <b>{p.title}</b><p className="small muted">{p.treatment_name || "Custom"} · budget {inr(p.budget)} · spent {inr(p.spent)}</p>
          <div className="bar"><i style={{ width: `${Math.min(100, p.budget ? (p.spent / p.budget) * 100 : 0)}%` }} /></div>
          <div className="row mt"><button className="btn sm ghost" onClick={() => setOpen(p.id)}>Open</button><button className="btn sm danger" onClick={() => delPlan(p.id)}>Delete</button></div></div>)}</div>
      </div>
      <div>{detail && <div className="card"><h3>{detail.title}</h3>
        <p>Budget {inr(detail.budget)} · Spent <b style={{ color: spent > detail.budget && detail.budget ? "var(--bad)" : undefined }}>{inr(spent)}</b> · Remaining {inr(Math.max(0, detail.budget - spent))}</p>
        <table><tbody>{detail.items.map((i) => <tr key={i.id}><td><input type="checkbox" checked={i.done} onChange={() => toggle(i)} style={{ width: "auto" }} /></td>
          <td style={i.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>{i.title}<div className="small muted"><span className="pill">{i.kind}</span>{i.due_at && new Date(i.due_at).toLocaleString()}</div></td>
          <td className="r">{i.amount ? inr(i.amount) : ""}</td><td><button className="btn sm ghost" onClick={() => del(i)}>✕</button></td></tr>)}</tbody></table>
        <form onSubmit={add} className="grid mt"><h4 style={{ margin: 0 }}>Add item</h4>
          <div className="row"><div><label>Type</label><Select value={it.kind} onChange={(e) => setIt({ ...it, kind: e.target.value })}><option value="consultation">Consultation</option><option value="test">Test</option><option value="followup">Follow-up</option><option value="expense">Expense (paid)</option></Select></div>
            <div style={{ flex: 2 }}><label>Title</label><input required value={it.title} onChange={(e) => setIt({ ...it, title: e.target.value })} /></div></div>
          <div className="row"><div><label>Date & time (reminder)</label><input type="datetime-local" value={it.due_at} onChange={(e) => setIt({ ...it, due_at: e.target.value })} /></div>
            <div><label>Amount ₹</label><input type="number" min="0" value={it.amount} onChange={(e) => setIt({ ...it, amount: e.target.value })} /></div><button className="btn">Add</button></div>
        </form></div>}</div>
    </div>
  </>);
}
export default function Page() { return <Suspense><Plans /></Suspense>; }
