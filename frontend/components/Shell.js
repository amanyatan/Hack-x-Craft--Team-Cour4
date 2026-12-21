"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sparkles, CalendarCheck, LayoutDashboard, MessageSquare, IndianRupee, MapPin, Scale, Stethoscope, FlaskConical, Wallet, Pill, ClipboardList, FileText, ShieldCheck, Siren, Settings, Moon, Sun, Bell, Search, Flag, Ellipsis, X, UserRound } from "lucide-react";
import { ChevronDown, History, LogOut, UserRound as UserIcon } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "./AuthProvider";
import { DashContext } from "./dashContext";
import Nav from "./Nav";

// Dashboard first, then grouped by what the user is doing. Order = priority.
const GROUPS = [
  ["Menu", [["/dashboard", "Dashboard", LayoutDashboard]]],
  ["Care", [["/ask-ai", "AI Voice Assistant", Sparkles], ["/find-doctor", "Find a Doctor", Stethoscope], ["/appointments", "Appointments", CalendarCheck]]],
  ["My health", [["/reports", "Report Explainer", FileText], ["/reports/history", "Past reports", History], ["/expenses", "Medical Expenses", Wallet], ["/tests", "Lab Tests & Budget", FlaskConical], ["/reminders", "Medicine Reminders", Pill]]],
  ["Compare & plan", [["/compare", "Hospital Comparison", Scale], ["/estimate", "Cost Estimator", IndianRupee], ["/hospitals", "Hospital Directory", MapPin], ["/plans", "Care Plans", ClipboardList], ["/verify", "Verify a Quote", ShieldCheck], ["/assistant", "Text Assistant", MessageSquare]]],
  ["General", [["/emergency", "Emergency", Siren], ["/profile", "Profile & privacy", UserRound]]],
];
const PHONE_MAIN = [["/dashboard", "Dashboard", LayoutDashboard], ["/ask-ai", "Voice", Sparkles], ["/expenses", "Expenses", Wallet]];

export const Logo = ({ className }) => <img src="/logo.svg" alt="" width={40} height={40} className={className} />;
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const lbl = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

export default function Shell({ children }) {
  const { user, ready, logout } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [tray, setTray] = useState(false);
  const [more, setMore] = useState(false);
  const [read, setRead] = useState([]);
  const [openG, setOpenG] = useState({});
  const [acct, setAcct] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const acctRef = useRef(null);
  const navRef = useRef(null), railRef = useRef(null), linkRefs = useRef({}), bellRef = useRef(null), trayRef = useRef(null);

  useEffect(() => { setDark(localStorage.getItem("theme") === "dark"); try { setRead(JSON.parse(localStorage.getItem("read-notes") || "[]")); } catch {} }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; localStorage.setItem("theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => { setMore(false); setTray(false); setQ(""); setAcct(false); }, [path]);
  const refresh = useCallback(() => { if (user) api("/dashboard").then(setData).catch(() => {}); }, [user]);
  useEffect(() => { refresh(); }, [refresh, path]);

  useEffect(() => { if (ready && user && ["/", "/why-we-are-better", "/about"].includes(path)) router.replace("/dashboard"); }, [ready, user, path, router]);

  const groups = useMemo(() => (user?.role === "admin" ? [...GROUPS, ["Admin", [["/admin", "Admin panel", Settings]]]] : GROUPS), [user]);
  const flat = groups.flatMap(([, l]) => l);
  const active = [...flat].sort((a, b) => b[0].length - a[0].length).find(([h]) => path.startsWith(h))?.[0]; // longest match, so /reports/history does not light up /reports

  // every section starts open; the user can fold any of them
  const isOpen = (g) => openG[g] ?? true;

  useEffect(() => {
    if (!acct && !confirm) return;
    const away = (e) => { if (acct && !acctRef.current?.contains(e.target)) setAcct(false); };
    const key = (e) => { if (e.key === "Escape") { setAcct(false); setConfirm(false); } };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [acct, confirm]);
  const signOut = () => { logout(); window.location.assign("/"); };

  // notifications are built from the dashboard data
  const notes = useMemo(() => {
    if (!data) return [];
    const n = [], e = data.expenses, r = data.reminders;
    if (e.budget != null && e.total > e.budget) n.push({ id: `over-${data.month}`, href: "/expenses", text: <><b>Over budget</b> by {inr(e.total - e.budget)} this month</>, ago: "this month" });
    if (r?.enabled && r.next) n.push({ id: `rem-${r.next.when}-${r.next.time}`, href: "/reminders", text: <>Next medicine reminder call <b>{r.next.when} at {lbl(r.next.time)}</b></>, ago: "reminder" });
    for (const a of data.appointments.upcoming.slice(0, 2)) n.push({ id: `ap-${a.id}`, href: "/appointments", text: <>Appointment at <b>{a.clinic_name}</b> on {new Date(a.scheduled_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</>, ago: a.status });
    const last = data.reports[data.reports.length - 1];
    if (last?.abnormal) n.push({ id: `rep-${last.id}`, href: "/reports", text: <>Your latest report has <b>{last.abnormal} value{last.abnormal > 1 ? "s" : ""} to watch</b></>, ago: "report" });
    return n;
  }, [data]);
  const unread = notes.filter((n) => !read.includes(n.id));
  const markRead = () => { const ids = notes.map((n) => n.id); setRead(ids); localStorage.setItem("read-notes", JSON.stringify(ids)); };
  useEffect(() => {
    if (!tray) return;
    const away = (e) => { if (!trayRef.current?.contains(e.target) && !bellRef.current?.contains(e.target)) setTray(false); };
    const key = (e) => e.key === "Escape" && setTray(false);
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [tray]);

  // the landing page brings its own header, footer and smooth scrolling, so it renders on its own for everyone (inside the workspace frame it could not scroll the window)
  if (["/", "/why-we-are-better", "/about"].includes(path)) {
    // signed-in users stay in the workspace: the public pages are for visitors (log out to see them)
    if (ready && user) return null;
    return <>{children}</>;
  }
  // sign-in and sign-up show only the form: no sidebar, top bar or site menu, even if a session is still stored
  if (path === "/login" || path === "/signup") return (<main className="auth-bare"><Link href="/" className="auth-logo"><Logo /> <span>NuroCare</span></Link>{children}</main>);
  if (!ready || !user) return (<><Nav /><main className="wrap">{children}</main></>);

  const hits = q.trim() ? flat.filter(([, l]) => l.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const e = data?.expenses, r = data?.reminders, pct = e?.budget ? Math.min(100, Math.round((e.total / e.budget) * 100)) : 0;
  const moreOn = !PHONE_MAIN.some(([h]) => path.startsWith(h));

  return (
    <DashContext.Provider value={{ data, refresh }}>
      <div className="shell">
        <aside className="side" aria-label="Primary">
          <Link href="/dashboard" className="logo"><Logo /> <span>NuroCare</span></Link>
          <div className="side-nav" ref={navRef}>
            {groups.map(([g, list]) => {
              const single = g === "Menu", open = single || isOpen(g);
              return (
                <div key={g} className={`grp ${open ? "open" : ""}`} role="group" aria-label={g}>
                  {!single && <button type="button" className="nav-group" aria-expanded={open} onClick={() => setOpenG({ ...openG, [g]: !open })}>{g}<ChevronDown size={15} /></button>}
                  <div className="grp-body"><div>
                    {list.map(([h, l, Icon]) => (
                      <Link key={h} href={h} tabIndex={open ? 0 : -1} className={h === active ? "on" : ""} aria-current={h === active ? "page" : undefined}>
                        <Icon />{l}{h === "/appointments" && data?.appointments.upcoming.length ? <span className="count">{data.appointments.upcoming.length}</span> : null}
                      </Link>))}
                  </div></div>
                </div>);
            })}
          </div>
        </aside>

        <div className="main-col">
          <header className="topbar">
            <Link href="/dashboard" className="round mini-logo" aria-label="Dashboard"><Logo /></Link>
            <form role="search" className="search" onSubmit={(ev) => { ev.preventDefault(); if (hits[0]) router.push(hits[0][0]); }}>
              <label htmlFor="fy-search" className="sr-only" style={{ position: "absolute", left: -9999 }}>Search pages and features</label>
              <Search aria-hidden="true" />
              <input id="fy-search" type="search" autoComplete="off" placeholder="Search features" value={q} onChange={(ev) => setQ(ev.target.value)} onKeyDown={(ev) => ev.key === "Escape" && setQ("")} />
              {hits.length > 0 && <div className="search-pop">{hits.map(([h, l, Icon], i) => <Link key={h} href={h} className={i === 0 ? "hi" : ""}><Icon />{l}</Link>)}</div>}
            </form>
            <div className="top-actions">
              <button type="button" className="round" onClick={() => setDark(!dark)} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
              <div style={{ position: "relative" }}>
                <button ref={bellRef} type="button" className="round" aria-expanded={tray} aria-label={unread.length ? `Notifications, ${unread.length} new` : "Notifications"} onClick={() => setTray((o) => !o)}>
                  <Bell size={20} />{unread.length > 0 && <span className="dot" />}
                </button>
                {tray && <div ref={trayRef} className="tray" role="dialog" aria-label="Notifications">
                  <div className="hd"><b>Notifications</b><button type="button" onClick={markRead}>Mark all read</button></div>
                  {notes.length ? notes.map((n) => <Link key={n.id} href={n.href} className={`it ${read.includes(n.id) ? "" : "un"}`} onClick={() => setTray(false)}><span>{n.text}<small>{n.ago}</small></span></Link>) : <p className="muted small" style={{ margin: 0 }}>You are all caught up.</p>}
                </div>}
              </div>
              <div ref={acctRef} style={{ position: "relative" }}>
                <button type="button" className="who" aria-haspopup="menu" aria-expanded={acct} onClick={() => setAcct((o) => !o)} aria-label={`Account for ${user.name}`}>
                  <span className="avatar" style={{ width: 44, height: 44, fontSize: 14 }}>{initials(user.name)}</span>
                  <span className="me"><b>{user.name}</b><small>{user.email}</small></span>
                </button>
                {acct && <div className="acct-pop" role="menu">
                  <div className="who-card"><b>{user.name}</b><small>{user.email}</small></div>
                  <Link href="/profile" role="menuitem" onClick={() => setAcct(false)}><UserIcon size={18} />Profile &amp; privacy</Link>
                  <button type="button" role="menuitem" className="out" onClick={() => { setAcct(false); setConfirm(true); }}><LogOut size={18} />Log out</button>
                </div>}
              </div>
            </div>
          </header>
          <main className="content fy-scroll"><div className="wrap">{children}</div></main>
        </div>

        <div className="tabbar">
          {more && <><button className="scrim" aria-label="Close" onClick={() => setMore(false)} />
            <div className="more" role="dialog" aria-label="More pages">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 8px" }}><b>More</b><button className="icon" onClick={() => setMore(false)} aria-label="Close"><X size={18} /></button></div>
              {groups.map(([g, list]) => { const rest = list.filter(([h]) => !PHONE_MAIN.some(([m]) => m === h)); return rest.length ? <div key={g}><p className="g">{g}</p>{rest.map(([h, l, Icon]) => <Link key={h} href={h} className={h === active ? "on" : ""}><Icon size={19} />{l}</Link>)}</div> : null; })}
              <p className="g">Account</p>
              <a href="#" onClick={(ev) => { ev.preventDefault(); setMore(false); setConfirm(true); }}>Log out</a>
            </div></>}
          <ul>
            {PHONE_MAIN.map(([h, l, Icon]) => <li key={h}><Link href={h} className={path.startsWith(h) ? "on" : ""}><Icon size={20} />{l}</Link></li>)}
            <li><button type="button" className={moreOn || more ? "on" : ""} aria-expanded={more} onClick={() => setMore((o) => !o)}><Ellipsis size={20} />More</button></li>
          </ul>
        </div>
      </div>
      {confirm && (
        <div className="fy-modal" role="presentation" onClick={() => setConfirm(false)}>
          <div className="box" role="alertdialog" aria-modal="true" aria-labelledby="lo-t" aria-describedby="lo-d" onClick={(ev) => ev.stopPropagation()}>
            <span className="ic"><LogOut size={22} /></span>
            <h2 id="lo-t">Log out of NuroCare?</h2>
            <p id="lo-d">You will need to log in again to see your dashboard, reports and reminders. Nothing is deleted.</p>
            <div className="row">
              <button type="button" className="ghost" autoFocus onClick={() => setConfirm(false)}>Stay logged in</button>
              <button type="button" className="danger" onClick={signOut}>Log out</button>
            </div>
          </div>
        </div>)}
    </DashContext.Provider>
  );
}
