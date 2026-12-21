"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sparkles, CalendarCheck, LayoutDashboard, MessageSquare, IndianRupee, MapPin, Scale, Stethoscope, FlaskConical, Wallet, Pill, ClipboardList, FileText, ShieldCheck, Siren, Settings, PanelLeft, Moon, Sun, LogOut, Menu } from "lucide-react";
import { useAuth } from "./AuthProvider";
import Nav from "./Nav";

const ITEMS = [
  ["/ask-ai", "Ask AI", Sparkles], ["/compare", "Compare hospitals", Scale], ["/find-doctor", "Find my doctor", Stethoscope], ["/tests", "Tests and budget", FlaskConical], ["/expenses", "Medical expenses", Wallet], ["/reminders", "Medicine reminders", Pill], ["/appointments", "Appointments", CalendarCheck], ["/dashboard", "Dashboard", LayoutDashboard], ["/assistant", "Text chat", MessageSquare], ["/estimate", "Cost estimator", IndianRupee],
  ["/hospitals", "Hospitals", MapPin], ["/plans", "Plans", ClipboardList], ["/reports", "Report summary", FileText], ["/verify", "Verify claims", ShieldCheck], ["/emergency", "Emergency", Siren],
];

export default function Shell({ children }) {
  const { user, ready, logout } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => { setDark(localStorage.getItem("theme") === "dark"); setCollapsed(localStorage.getItem("sb") === "1"); }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; localStorage.setItem("theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => { setOpen(false); }, [path]);

  if (!ready || !user) return (<><Nav /><main className="wrap">{children}</main></>);

  const items = user.role === "admin" ? [...ITEMS, ["/admin", "Admin", Settings]] : ITEMS;
  const toggle = () => setCollapsed((c) => { localStorage.setItem("sb", c ? "0" : "1"); return !c; });
  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <button className="burger" onClick={() => setOpen(!open)} aria-label="Menu"><Menu size={20} /></button>
      <aside className={`side ${open ? "open" : ""}`}>
        <div className="side-top"><Link href="/dashboard" className="logo">🩺 <span>MedNavigator</span></Link>
          <button className="icon" onClick={toggle} aria-label="Collapse sidebar"><PanelLeft size={18} /></button></div>
        <nav>
          {items.map(([h, l, Icon]) => <Link key={h} href={h} className={path.startsWith(h) ? "on" : ""} title={l}><Icon size={19} /><span>{l}</span></Link>)}
        </nav>
        <div className="side-bot">
          <button className="row-btn" onClick={() => setDark(!dark)}><span>{dark ? "Light mode" : "Dark mode"}</span>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
          <div className="who"><Link href="/profile" className="me"><b>{user.name}</b><small>{user.email}</small></Link>
            <button className="icon" onClick={() => { logout(); router.push("/"); }} aria-label="Log out"><LogOut size={18} /></button></div>
        </div>
      </aside>
      <main className="content"><div className="wrap">{children}</div></main>
    </div>
  );
}
