"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ArrowUpRight, Check, Menu, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import "./landing.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });

// the top nav of the public site (also used by the landing page itself)
export const SITE_NAV = [["/", "Home"], ["/why-we-are-better", "Why we are better"], ["/about", "About"]];

export function SiteNav({ active }) {
  const [menu, setMenu] = useState(false);
  const { user } = useAuth() || {};
  const cta = user ? ["/dashboard", "Dashboard"] : ["/signup", "Get started"];
  return (
    <header className="ld-pillnav">
      <Link href="/" className="ld-logo"><img className="ld-mark" src="/logo.svg" alt="" width={38} height={38} />NuroCare</Link>
      <nav className="ld-links" aria-label="Pages">
        {SITE_NAV.map(([h, l]) => <Link key={h} href={h} className={h === active ? "on" : ""} aria-current={h === active ? "page" : undefined}>{l}</Link>)}
      </nav>
      <div className="ld-navr">
        {!user && <Link href="/login" className="ld-login">Log in</Link>}
        <Link href={cta[0]} className="ld-btn ld-btn-sm">{cta[1]}</Link>
        <button className="ld-burger" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={20} /> : <Menu size={20} />}</button>
      </div>
      <div className={`ld-sheet ${menu ? "open" : ""}`}>
        {SITE_NAV.map(([h, l]) => <Link key={h} href={h} onClick={() => setMenu(false)}>{l}</Link>)}
        {!user && <Link href="/login" onClick={() => setMenu(false)}>Log in</Link>}
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { user } = useAuth() || {};
  return (
    <footer className="ld-foot">
      <div className="ld-wrap">
        <div className="ld-foot-top">
          <Link href="/" className="ld-logo"><img className="ld-mark" src="/logo.svg" alt="" width={38} height={38} />NuroCare</Link>
          <nav>
            {SITE_NAV.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}
            {user ? <Link href="/dashboard">Dashboard</Link> : <><Link href="/login">Log in</Link><Link href="/signup">Sign up</Link></>}
          </nav>
        </div>
        <p>NuroCare is a navigation aid. Cost figures are <b>indicative</b> and built on synthetic demo data. It does not diagnose or replace a doctor. Emergency? Call <b>108</b> / <b>112</b>.</p>
      </div>
    </footer>
  );
}

// page frame: same fonts, colours and nav as the landing page
export function PageShell({ active, children }) {
  return (
    <div className={`ld-root ${jakarta.className}`}>
      <SiteNav active={active} />
      <main className="ld-pg">{children}</main>
      <SiteFooter />
    </div>
  );
}
// fades and lifts its children in once, when they scroll into view
export function Reveal({ as: Tag = "div", delay = 0, className = "", children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) { el?.classList.add("in"); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`ld-rv ${className}`} style={{ transitionDelay: `${delay}ms` }} {...rest}>{children}</Tag>;
}

export function CtaBlock({ user, title, text }) {
  return (
    <Reveal className="ld-cta-card">
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="ld-cta-row">
        <Link href={user ? "/dashboard" : "/signup"} className="ld-btn ld-btn-w">{user ? "Open dashboard" : "Get started free"}<span className="ld-arrow"><ArrowUpRight size={16} /></span></Link>
        {!user && <Link href="/login" className="ld-btn ld-btn-ghost">Log in</Link>}
      </div>
      <ul className="ld-cta-chips">{["Free to start", "English and हिन्दी", "No diagnoses, ever"].map((c) => <li key={c}><Check size={15} />{c}</li>)}</ul>
    </Reveal>
  );
}
