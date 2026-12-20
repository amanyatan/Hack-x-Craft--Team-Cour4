"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, inr } from "@/lib/api";
import { useRequireAuth } from "@/components/AuthProvider";

const TOOLS = [["/assistant", "🤖 Ask the assistant"], ["/estimate", "💰 Estimate a cost"], ["/hospitals", "📍 Find hospitals"], ["/compare", "⚖️ Compare options"], ["/reports", "📄 Summarise a report"], ["/verify", "🛡️ Check a quote or claim"]];

export default function Dashboard() {
  const user = useRequireAuth();
  const [plans, setPlans] = useState([]);
  const [rem, setRem] = useState([]);
  useEffect(() => {
    if (!user) return;
    api("/plans").then(setPlans).catch(() => {});
    api("/reminders").then((r) => {
      setRem(r);
      if (r.length && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
      if (r.length && "Notification" in window && Notification.permission === "granted") new Notification("MedNavigator", { body: `${r.length} upcoming healthcare item(s) in the next 7 days` });
    }).catch(() => {});
  }, [user]);
  if (!user) return null;
  return (<>
    <h1>Hello, {user.name.split(" ")[0]} 👋</h1>
    <div className="grid g3 mt">{TOOLS.map(([h, l]) => <Link key={h} href={h} className="card">{l}</Link>)}</div>
    <div className="grid g2 mt">
      <div className="card"><h3>Upcoming (7 days)</h3>
        {!rem.length ? <p className="muted">Nothing scheduled. <Link href="/plans">Create a plan</Link>.</p> :
          <table><tbody>{rem.map((r) => <tr key={r.id}><td>{r.title}<div className="small muted">{r.plan}</div></td><td className="r">{new Date(r.due_at).toLocaleString()}</td></tr>)}</tbody></table>}
      </div>
      <div className="card"><h3>Your plans</h3>
        {!plans.length ? <p className="muted">No plans yet.</p> : plans.slice(0, 4).map((p) => (
          <Link key={p.id} href={`/plans?open=${p.id}`}><div style={{ margin: ".6rem 0" }}><b>{p.title}</b><div className="small muted">{inr(p.spent)} spent of {inr(p.budget)}</div>
            <div className="bar"><i style={{ width: `${Math.min(100, p.budget ? (p.spent / p.budget) * 100 : 0)}%` }} /></div></div></Link>))}
      </div>
    </div>
  </>);
}
