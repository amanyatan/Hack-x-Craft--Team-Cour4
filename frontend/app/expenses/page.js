"use client";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Printer, Plus, Trash2, Pencil, Wallet, X } from "lucide-react";
import { api, inr } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import Select from "@/components/Select";

const CATS = { test: ["Test", "#2a6fdb"], consultation: ["Consultation", "#16a085"], treatment: ["Treatment", "#8e44ad"], operation: ["Operation", "#c0392b"], room: ["Room / stay", "#d9822b"], medicine: ["Medicine", "#0b7a75"], other: ["Other", "#7f8c8d"] };
const pad = (n) => String(n).padStart(2, "0");
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const blank = (date) => ({ spent_on: date, category: "test", title: "", hospital: "", amount: "", note: "" });

export default function Expenses() {
  const user = useRequireAuth();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(ymd(now.getFullYear(), now.getMonth(), now.getDate()));
  const [form, setForm] = useState(null); // null = closed; else {id?, ...fields}
  const [budget, setBudget] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false); // right-hand day panel
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const mk = monthKey(ym.y, ym.m);

  const load = useCallback(async () => {
    try { const d = await api(`/expenses?month=${mk}`); setData(d); setBudget(d.budget ?? ""); } catch (e) { setErr(e.message); }
  }, [mk]);
  useEffect(() => { if (user) load(); }, [user, load]);

  const byDay = useMemo(() => { const o = {}; for (const i of data?.items || []) (o[i.spent_on] ||= []).push(i); return o; }, [data]);
  const move = (n) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); setSel(ymd(d.getFullYear(), d.getMonth(), 1)); setForm(null); };
  const first = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7, dim = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const todayStr = ymd(now.getFullYear(), now.getMonth(), now.getDate());

  const save = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const body = { ...form, amount: +form.amount };
      await api(form.id ? `/expenses/${form.id}` : "/expenses", { method: form.id ? "PUT" : "POST", body });
      setForm(null); await load();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const del = async (id) => { if (!confirm("Delete this expense?")) return; try { await api(`/expenses/${id}`, { method: "DELETE" }); await load(); } catch (e) { setErr(e.message); } };
  const saveBudget = async () => { setErr(""); try { await api("/expenses-budget", { method: "PUT", body: { month: mk, amount: +budget || 0 } }); await load(); } catch (e) { setErr(e.message); } };

  const exportCsv = () => {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Date", "Category", "Item", "Hospital / clinic", "Amount (INR)", "Note"], ...data.items.map((i) => [i.spent_on, CATS[i.category][0], i.title, i.hospital, i.amount, i.note]),
      [], ["Total", "", "", "", data.total], ...Object.entries(data.by_category).filter(([, v]) => v).map(([k, v]) => ["By category", CATS[k][0], "", "", v]), ["Monthly budget", "", "", "", data.budget ?? ""]];
    const blob = new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `medical-expenses-${mk}.csv` });
    a.click(); URL.revokeObjectURL(a.href);
  };

  if (!user) return null;
  const total = data?.total || 0, bud = data?.budget, pct = bud ? Math.min(100, Math.round((total / bud) * 100)) : 0, over = bud != null && total > bud;
  const dayItems = byDay[sel] || [], dayTotal = dayItems.reduce((s, i) => s + i.amount, 0);
  const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  return (<>
    <div className="row no-print" style={{ alignItems: "center" }}>
      <div style={{ flex: "1 1 auto" }}><h1 style={{ margin: 0 }}><Wallet size={26} style={{ verticalAlign: "-4px" }} /> Medical expenses</h1>
        <p className="muted" style={{ margin: ".2rem 0 0" }}>Tap a date to see what happened that day and add tests, treatment, operation, room and medicine costs.</p></div>
      <button className="btn ghost" onClick={exportCsv} disabled={!data}><Download size={14} style={{ verticalAlign: "-2px" }} /> Export CSV</button>
      <button className="btn ghost" onClick={() => window.print()}><Printer size={14} style={{ verticalAlign: "-2px" }} /> Print / PDF</button>
    </div>
    {err && <p className="err">{err}</p>}

    <div className="card mt">
      <div className="row" style={{ alignItems: "center" }}>
        <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: ".4rem" }}>
          <button className="btn sm ghost no-print" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
          <h2 style={{ margin: 0, minWidth: 190, textAlign: "center" }}>{monthName}</h2>
          <button className="btn sm ghost no-print" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={16} /></button>
        </div>
        <div><div className="small muted">Spent this month</div><div style={{ fontSize: "1.6rem", fontWeight: 700, color: over ? "var(--bad)" : "var(--ink)" }}>{inr(total)}</div></div>
        <div><div className="small muted">Monthly budget</div>
          <div className="no-print" style={{ display: "flex", gap: ".3rem" }}><input type="number" min="0" placeholder="Set budget" value={budget} onChange={(e) => setBudget(e.target.value)} /><button className="btn sm" onClick={saveBudget}>Save</button></div>
          <div className="print-only"><b>{bud != null ? inr(bud) : "not set"}</b></div></div>
        <div><div className="small muted">{bud == null ? "Remaining" : over ? "Over budget by" : "Remaining"}</div><div style={{ fontSize: "1.3rem", fontWeight: 700, color: over ? "var(--bad)" : "var(--ok)" }}>{bud == null ? "—" : inr(Math.abs(bud - total))}</div></div>
      </div>
      {bud != null && <div style={{ background: "var(--line)", borderRadius: 8, height: 10, marginTop: ".6rem" }}><div style={{ width: `${pct}%`, height: "100%", borderRadius: 8, background: over ? "var(--bad)" : pct > 80 ? "var(--warn)" : "var(--ok)" }} /></div>}
      <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: ".8rem" }}>
        {Object.entries(CATS).map(([k, [l, c]]) => { const v = data?.by_category[k] || 0; return (
          <div key={k} style={{ flex: "1 1 120px", borderLeft: `4px solid ${c}`, paddingLeft: ".5rem" }}><div className="small muted">{l}</div><b>{inr(v)}</b>{total > 0 && <span className="small muted"> · {Math.round((v / total) * 100)}%</span>}</div>); })}
      </div>
    </div>

    <div className="exp-layout mt">
      <div className="card" style={{ padding: ".6rem" }}>
        <div className="cal-grid cal-head">{DAYS.map((d) => <div key={d} className="small muted center">{d}</div>)}</div>
        <div className="cal-grid">
          {cells.map((d, i) => {
            if (!d) return <div key={`b${i}`} />;
            const key = ymd(ym.y, ym.m, d), items = byDay[key] || [], sum = items.reduce((s, x) => s + x.amount, 0), cats = [...new Set(items.map((x) => x.category))];
            return (
              <button key={key} className={`cal-cell ${sel === key ? "on" : ""} ${key === todayStr ? "today" : ""}`} onClick={() => { setSel(key); setForm(null); setOpen(true); }}>
                <span className="cal-d">{d}</span>
                {sum > 0 && <b className="cal-amt">{inr(sum)}</b>}
                <span className="cal-dots">{cats.map((c) => <i key={c} title={CATS[c][0]} style={{ background: CATS[c][1] }} />)}</span>
                {items.length > 0 && <span className="small muted cal-n">{items.length} item{items.length > 1 ? "s" : ""}</span>}
              </button>);
          })}
        </div>
        <div className="small" style={{ marginTop: ".5rem" }}>{Object.entries(CATS).map(([k, [l, c]]) => <span key={k} style={{ marginRight: ".8rem", display: "inline-block" }}><span style={{ color: c }}>●</span> {l}</span>)}</div>
      </div>

      {mounted && createPortal(
      <aside className={`card exp-drawer ${open ? "open" : ""}`} aria-hidden={!open}>
        <button className="btn sm ghost" style={{ float: "right" }} onClick={() => setOpen(false)} aria-label="Close day panel"><X size={14} /></button>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".5rem", clear: "both" }}>
          <div><h3 style={{ margin: 0 }}>{new Date(sel + "T00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</h3>
            <div className="small muted">{dayItems.length ? `${dayItems.length} entr${dayItems.length > 1 ? "ies" : "y"} · ${inr(dayTotal)}` : "Nothing recorded for this day"}</div></div>
          {!form && <button className="btn sm no-print" onClick={() => setForm(blank(sel))}><Plus size={14} style={{ verticalAlign: "-2px" }} /> Add</button>}
        </div>

        {form && <form onSubmit={save} className="grid no-print" style={{ marginTop: ".8rem", gap: ".6rem" }}>
          <div className="row"><div><label>Type</label><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{Object.entries(CATS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select></div>
            <div><label>Date</label><input type="date" value={form.spent_on} onChange={(e) => setForm({ ...form, spent_on: e.target.value })} required /></div></div>
          <div><label>What was it?</label><input required maxLength={120} placeholder="e.g. Blood test (CBC), Knee surgery, Room charges" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div><label>Hospital / clinic</label><input maxLength={120} value={form.hospital} onChange={(e) => setForm({ ...form, hospital: e.target.value })} /></div>
          <div><label>Amount (₹)</label><input type="number" min="0" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
          <div><label>Note (optional)</label><input maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
          <div className="row"><button className="btn" disabled={busy}>{form.id ? "Save changes" : "Add expense"}</button><button type="button" className="btn ghost" onClick={() => setForm(null)}><X size={14} style={{ verticalAlign: "-2px" }} /> Cancel</button></div>
        </form>}

        <div style={{ marginTop: ".8rem", display: "grid", gap: ".5rem" }}>
          {dayItems.map((i) => (
            <div key={i.id} style={{ borderLeft: `4px solid ${CATS[i.category][1]}`, background: "var(--bg)", borderRadius: 8, padding: ".5rem .6rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}><b>{i.title}</b><b>{inr(i.amount)}</b></div>
              <div className="small muted">{CATS[i.category][0]}{i.hospital && ` · ${i.hospital}`}</div>
              {i.note && <div className="small">{i.note}</div>}
              <div className="no-print" style={{ marginTop: ".2rem" }}>
                <button className="btn sm ghost" onClick={() => setForm({ id: i.id, spent_on: i.spent_on, category: i.category, title: i.title, hospital: i.hospital || "", amount: i.amount, note: i.note || "" })}><Pencil size={12} style={{ verticalAlign: "-1px" }} /> Edit</button>{" "}
                <button className="btn sm ghost" style={{ color: "var(--bad)", borderColor: "var(--bad)" }} onClick={() => del(i.id)}><Trash2 size={12} style={{ verticalAlign: "-1px" }} /> Delete</button>
              </div>
            </div>))}
        </div>
        {dayItems.length > 0 && <div style={{ marginTop: ".8rem", borderTop: "1px solid var(--line)", paddingTop: ".5rem" }}>
          <div className="small muted">Day breakdown</div>
          {Object.entries(dayItems.reduce((o, i) => ((o[i.category] = (o[i.category] || 0) + i.amount), o), {})).map(([k, v]) => <div key={k} style={{ display: "flex", justifyContent: "space-between" }} className="small"><span><span style={{ color: CATS[k][1] }}>●</span> {CATS[k][0]}</span><b>{inr(v)}</b></div>)}
        </div>}
      </aside>,
        document.body)}
    </div>

    {data && data.items.length > 0 && <div className="card mt" style={{ overflowX: "auto" }}>
      <b>All entries in {monthName}</b>
      <table><thead><tr><th>Date</th><th>Type</th><th>Item</th><th>Hospital / clinic</th><th className="r">Amount</th></tr></thead>
        <tbody>{data.items.map((i) => <tr key={i.id}><td>{new Date(i.spent_on + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td><td>{CATS[i.category][0]}</td><td>{i.title}</td><td>{i.hospital || "—"}</td><td className="r">{inr(i.amount)}</td></tr>)}
          <tr><td colSpan={4}><b>Total</b></td><td className="r"><b>{inr(total)}</b></td></tr></tbody></table>
    </div>}
    <p className="small muted mt">Your expenses are saved in your account and are included in &quot;Export my data&quot; on your profile. Not financial or medical advice.</p>
  </>);
}
