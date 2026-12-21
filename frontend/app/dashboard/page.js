"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { animate } from "motion/react";
import { ArrowUpRight, ChevronUp, Sparkles, FileText, Upload, PhoneCall, CalendarCheck } from "lucide-react";
import { api, inr } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";
import { useDash } from "@/components/dashContext";

const CAT = { test: ["Tests", "#3b5bdb"], consultation: ["Consultation", "#1f9e8f"], treatment: ["Treatment", "#7a4bc9"], operation: ["Operation", "#c23b3b"], room: ["Room / stay", "#e8870c"], medicine: ["Medicine", "var(--fy-700)"], other: ["Other", "#8d9a92"] };
const PICO = ["#3b5bdb", "#1f9e8f", "#e8870c", "#7a4bc9", "#d6558f", "#0b5f6b"];
const mname = (m) => new Date(m + "-01T00:00").toLocaleDateString("en-IN", { month: "short" });
const lbl = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const short = (n) => (n >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : String(n));
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

function useCountUp(to, { duration = 1.3, delay = 0.35 } = {}) {
  const [v, setV] = useState(0), cur = useRef(0), first = useRef(true);
  useEffect(() => {
    const c = animate(cur.current, to, { duration, delay: first.current ? delay : 0, ease: [0.22, 1, 0.36, 1], onUpdate: (x) => { cur.current = x; setV(x); } });
    first.current = false; return () => c.stop();
  }, [to, duration, delay]);
  return v;
}
const Count = ({ value, fmt = (x) => Math.round(x) }) => <>{fmt(useCountUp(value))}</>;

function Stat({ area, title, value, fmt, note, trend, hero, href, green }) {
  return (
    <article className={`card fy-stat ${hero ? "fy-hero" : ""}`} style={{ gridArea: area }}>
      <div className="top"><h2>{title}</h2><Link href={href} className="arrow" aria-label={`Open ${title}`}><ArrowUpRight size={20} /></Link></div>
      <p className="num"><Count value={value} fmt={fmt} /></p>
      <p className={`note ${green ? "g" : ""}`}>{trend != null && <span className="trend">{Math.abs(trend)}<ChevronUp size={10} strokeWidth={2.6} style={{ transform: trend < 0 ? "rotate(180deg)" : "none" }} /></span>}{note}</p>
    </article>);
}

function Gauge({ pct, label }) {
  const p = useCountUp(pct, { duration: 1.2, delay: 0.5 }), D = "M32 120a98 98 0 0 1 196 0";
  return (
    <div className="fy-gauge">
      <svg viewBox="0 0 260 142" aria-hidden="true">
        <path d={D} pathLength={100} fill="none" strokeWidth={44} strokeLinecap="round" style={{ stroke: "var(--background)" }} />
        <path d={D} pathLength={100} fill="none" strokeWidth={44} strokeLinecap="round" strokeDasharray={`${Math.max(p, 0.5)} 100`} style={{ stroke: "var(--fy-700)" }} />
      </svg>
      <p className="c"><b>{Math.round(p)}%</b><span>{label}</span></p>
    </div>);
}

export default function Dashboard() {
  const user = useRequireAuth();
  const { data: d, refresh } = useDash();
  const [sel, setSel] = useState(null);
  useEffect(() => { if (user) refresh(); }, [user]); // eslint-disable-line
  if (!user) return null;

  const hour = new Date().getHours(), greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const e = d?.expenses, r = d?.reminders, ap = d?.appointments, reps = d?.reports || [];
  const delta = e && e.previous > 0 ? Math.round(((e.total - e.previous) / e.previous) * 100) : null;
  const left = e?.budget != null ? e.budget - e.total : null, bpct = e?.budget ? Math.min(100, Math.round((e.total / e.budget) * 100)) : 0;
  const adherence = r && r.planned_14d ? Math.round((r.placed_14d / r.planned_14d) * 100) : null;
  const last = reps[reps.length - 1], inRange = last ? Math.round(((last.total - last.abnormal) / Math.max(last.total, 1)) * 100) : null;
  const series = e?.series || [], max = Math.max(1, ...series.map((s) => s.total)), selIdx = sel ?? series.length - 1;
  const cats = (e?.by_category || []).slice(0, 4);

  return (<>
    <div className="fy-head">
      <div><h1>Dashboard</h1><p>{greet}, {user.name.split(" ")[0]}. Your health, costs and reminders in one calm place.</p></div>
      <div className="acts"><Link className="btn" href="/ask-ai"><Sparkles size={19} />Talk to Asha</Link><Link className="btn ghost" href="/reports"><Upload size={19} />Upload report</Link></div>
    </div>

    <div className="fy-grid">
      <Stat area="s1" hero title="Spent this month" href="/expenses" value={e?.total || 0} fmt={(x) => inr(x)} trend={delta} note={delta != null ? "vs last month" : "No earlier month to compare"} />
      <Stat area="s2" title="Budget left" href="/expenses" value={left == null ? 0 : Math.abs(left)} fmt={(x) => (left == null ? "Not set" : inr(x))} note={left == null ? "Set a monthly budget" : left < 0 ? "over your budget" : `${bpct}% of ${inr(e.budget)} used`} green={left != null && left >= 0} />
      <Stat area="s3" title="Reminder calls, 14 days" href="/reminders" value={adherence ?? 0} fmt={(x) => (adherence == null ? "—" : `${Math.round(x)}%`)} note={r ? `${r.placed_14d} of ${r.planned_14d} calls placed${r.failed_14d ? `, ${r.failed_14d} failed` : ""}` : "Turn on Medicine Reminders"} green={adherence != null} />
      <Stat area="s4" title="Upcoming appointments" href="/appointments" value={ap?.upcoming.length || 0} note={ap ? `${ap.total} booked in total` : "Loading"} green />

      <section className="card" style={{ gridArea: "an", display: "flex", flexDirection: "column" }} aria-label="Spending trend">
        <h2 className="fy-card-title">Spending trend</h2><p className="fy-sub">Medical expenses, last 6 months. Hatched bars had no expenses.</p>
        {series.length ? <ol className="fy-bars" style={{ "--n": series.length }}>
          {series.map((s, i) => { const h = s.total ? Math.max(22, Math.round((s.total / max) * 100)) : 24, kind = !s.total ? "k-plan fy-hatch" : i === series.length - 1 ? "k-dark" : i === series.length - 2 ? "k-mid" : "k-light"; return (
            <li key={s.month} className={selIdx === i ? "on" : ""} style={{ "--h": `${h}%` }}>
              <span className="fy-tip" aria-hidden="true">{s.total ? inr(s.total) : "No expenses"}</span>
              <button type="button" className="fy-bar" aria-label={`${mname(s.month)}: ${s.total ? inr(s.total) : "no expenses"}`} aria-pressed={selIdx === i} onPointerEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => setSel(i)}><span className={kind} style={{ "--d": `${0.5 + i * 0.07}s` }} /></button>
              <span className="lab" aria-hidden="true">{mname(s.month)}</span>
            </li>); })}
        </ol> : <div className="fy-empty">Loading…</div>}
        {cats.length > 0 && <div className="fy-cats">{cats.map((c) => <span key={c.category}><i style={{ background: CAT[c.category]?.[1] }} />{CAT[c.category]?.[0] || c.category} {inr(c.total)}</span>)}</div>}
        {e && !series.some((s) => s.total) && <p className="fy-sub" style={{ marginTop: 14 }}>No expenses yet. <Link href="/expenses">Add your first one</Link>.</p>}
      </section>

      <section className="card fy-remind" style={{ gridArea: "re", display: "flex", flexDirection: "column" }} aria-label="Medicine reminders">
        <h2 className="fy-card-title">Medicine reminders</h2>
        {r ? <>
          <p className="big-t">{r.enabled ? (r.next ? `${r.next.when === "today" ? "Today" : "Tomorrow"}, ${lbl(r.next.time)}` : "No time set") : "Paused"}</p>
          <p className="meta">{r.enabled ? `${r.times.length} call${r.times.length === 1 ? "" : "s"} a day by Asha` : "Switch it on to get a call"}{r.times.length ? ` · ${r.times.map(lbl).join(", ")}` : ""}</p>
        </> : <><p className="big-t">Not set up</p><p className="meta">Asha can phone you when it is time for your medicine.</p></>}
        <Link href="/reminders" className="fy-cta"><PhoneCall size={19} />{r ? "Manage reminders" : "Set up reminders"}</Link>
      </section>

      <div className="fy-side">
        <section className="card grow" style={{ gridArea: "pr", display: "flex", flexDirection: "column" }} aria-label="Reports">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><h2 className="fy-card-title">Reports</h2><Link className="btn sm ghost" href="/reports">Upload</Link></div>
          {reps.length ? <ul className="fy-list">{[...reps].reverse().map((x, i) => (
            <li key={x.id} style={{ "--i": i }}><span className="pico" style={{ background: PICO[i % PICO.length] }}><FileText size={15} /></span>
              <span className="tx"><b>{x.title}</b><small>{new Date(x.date + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {x.total} values</small></span>
              <span className={`st ${x.abnormal ? "pend" : "done"}`}>{x.abnormal ? `${x.abnormal} to watch` : "All in range"}</span></li>))}</ul>
            : <p className="fy-sub" style={{ marginTop: 14 }}>No reports yet. Upload a lab report to get a plain-language summary.</p>}
        </section>

        <section className="fy-swirl card" style={{ gridArea: "tr", display: "flex", flexDirection: "column", minHeight: 200, background: "var(--fy-deep)", color: "#eef6f1" }} aria-label="Reminder calls">
          <h2 className="fy-card-title">Reminder calls</h2>
          <p className="fy-track" role="img" aria-label={r ? `${r.placed_14d} of ${r.planned_14d} calls placed` : "no schedule"}>{r ? <><Count value={r.placed_14d} />/{r.planned_14d}</> : "0/0"}</p>
          {r ? <div className="fy-dots" aria-hidden="true">{r.days.map((x) => <i key={x.date} className={x.failed ? "bad" : x.placed ? "ok" : ""} title={x.date} />)}</div> : null}
          <div className="row2"><Link href="/reminders" className="btn-w"><PhoneCall size={17} />Open</Link></div>
        </section>
      </div>

      <section className="card" style={{ gridArea: "tm" }} aria-label="Appointments">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><h2 className="fy-card-title">Upcoming appointments</h2><Link className="btn sm ghost" href="/find-doctor"><CalendarCheck size={14} />Find a doctor</Link></div>
        {ap?.upcoming.length ? <ul className="fy-list" style={{ maxHeight: "none" }}>{ap.upcoming.map((a, i) => (
          <li key={a.id} style={{ "--i": i + 3 }}><span className="avatar" style={{ width: 42, height: 42, fontSize: 13, background: ["#f6c6c2", "#cdeccf", "#cfd6f7", "#f5dfb5"][i % 4] }}>{initials(a.clinic_name)}</span>
            <span className="tx"><b>{a.clinic_name}</b><small>{a.specialty || "Consultation"} · {new Date(a.scheduled_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, {new Date(a.scheduled_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</small></span>
            <span className={`st ${a.status === "confirmed" ? "done" : "prog"}`}>{a.status}</span></li>))}</ul>
          : <p className="fy-sub" style={{ marginTop: 14 }}>No upcoming appointments. Search a doctor and book a slot.</p>}
      </section>

      <section className="card" style={{ gridArea: "pg", display: "flex", flexDirection: "column" }} aria-label="Report health">
        <h2 className="fy-card-title">Report health</h2><p className="fy-sub">Latest report: values inside the normal range</p>
        {last ? <><Gauge pct={inRange} label="In normal range" />
          <ul className="fy-legend"><li><i style={{ background: "var(--fy-700)" }} />In range ({last.total - last.abnormal})</li><li><i style={{ background: "var(--background)", boxShadow: "inset 0 0 0 1px var(--border)" }} />To watch ({last.abnormal})</li></ul></>
          : <div className="fy-empty" style={{ flex: 1 }}>Upload a report to see how many values are in range.</div>}
      </section>
    </div>
  </>);
}
