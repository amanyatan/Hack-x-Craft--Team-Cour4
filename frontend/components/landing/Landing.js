"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowRight, ArrowUpRight, Check, ClipboardList, FileText, IndianRupee, LayoutGrid, MapPin, Menu, MessageSquare, Scale, LogIn, ShieldCheck, Siren, Sparkles, Stethoscope, X, Mic, PhoneCall, Phone, PhoneOff, Clock, Languages
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import Loader from "./Loader";
import Iris from "./Iris";
import "./landing.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });

const NAV = [["/", "Home"], ["/why-we-are-better", "Why we are better"], ["/about", "About"]];
const DOCK = [["top", "Overview", Sparkles], ["how", "How it works", Stethoscope], ["features", "Features", LayoutGrid], ["voice", "Voice", Mic], ["cost", "Cost", IndianRupee], ["safety", "Safety", ShieldCheck]];

const STEPS = [
  ["01", "Tell us what is wrong", "Chat in English or Hindi. The assistant maps symptoms to a specialty and flags emergencies instantly.", "/landing/doctor-phone.jpg", ["English + हिन्दी", "Emergency alerts"]],
  ["02", "See what it may cost", "Pick a treatment, city tier and hospital type. Get an itemised range with confidence and sources, plus likely extra costs.", "/landing/tablet.jpg", ["Itemised ranges", "Data source shown"]],
  ["03", "Compare providers", "Rank hospitals by cost, distance, rating and facilities. The weights are yours, and every recommendation says why.", "/landing/consult.jpg", ["Your weights", "Plain-language reasons"]],
  ["04", "Plan and track", "Turn a choice into a plan with a budget, visits, tests, expenses and reminders.", "/landing/chart.jpg", ["Budget tracking", "Reminders"]],
];

const MARQUEE = ["Symptom to specialty", "Cost estimates", "Hospital comparison", "Emergency alerts", "Report summaries", "Care plans", "English + हिन्दी", "Privacy-first"];

const FAQ = [
  ["Is this a diagnosis?", "No. NuroCare suggests which kind of specialist to see and flags emergencies. It never diagnoses and does not replace a doctor."],
  ["Where do the cost figures come from?", "Estimates are indicative ranges, each labelled with its confidence and data source. The current build runs on synthetic demo data, so treat figures as examples."],
  ["Who is it for?", "Patients in Tier 2 and Tier 3 India, where price and choice are hardest to see, and administrators who keep facility data fresh."],
  ["What happens to my health data?", "It is stored only with your consent, and you can export or delete it at any time."],
];

const stepCard = ([n, t, d, img, tags], eager = false) => (
  <article className="ld-hs-card" key={n}>
    <div className="ld-hs-img"><img src={img} alt="" width="1600" height="1067" loading={eager ? "eager" : "lazy"} /><span className="ld-hs-n">{n}</span></div>
    <div className="ld-hs-body">
      <h3>{t}</h3>
      <p>{d}</p>
      <div className="ld-tags">{tags.map((x) => <span key={x}>{x}</span>)}</div>
    </div>
  </article>
);

// The text that slides over the hero: "Your health, our priority" with the NuroCare logo as an inline tile and a circle that opens onto "How it works".
const IRIS_WORDS = ["Your", "health,", { node: <span className="ld-ir-tile"><img src="/logo.svg" alt="" width="64" height="64" /></span> }, "\n", "our", "priority."];
const IRIS_AT = IRIS_WORDS.indexOf("priority.");

export default function Landing() {
  const root = useRef(null);
  const lenisRef = useRef(null);
  const intro = useRef(null);
  const loaderDone = useRef(false);
  const [menu, setMenu] = useState(false);
  const auth = useAuth();
  const user = auth?.user;

  const onLoaderDone = useCallback(() => {
    loaderDone.current = true;
    intro.current?.play();
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, []);

  const go = useCallback((e, id) => {
    e.preventDefault();
    setMenu(false);
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { offset: id === "top" ? 0 : -12, duration: 1.3 });
    else target.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // a hero taller than the window sticks by its bottom edge, so all of it is seen before the next section slides over
    const heroEl = el.querySelector(".ld-hero");
    const fitHero = () => { if (heroEl) heroEl.style.top = `${Math.min(0, window.innerHeight - heroEl.offsetHeight)}px`; };
    fitHero();
    window.addEventListener("resize", fitHero);

    // top pill nav only on the hero; once the page scrolls it slides up and the bottom dock takes over (and back again at the top).
    // A plain class driven by scrollY, with !important rules in landing.css, so no intro animation or refresh can bring the pill back.
    const topDock = el.querySelector(".ld-dock");
    const syncBars = () => { const away = window.scrollY > 40; el.classList.toggle("ld-away", away); topDock.classList.toggle("on", away); };
    window.addEventListener("scroll", syncBars, { passive: true });
    syncBars();

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const q = (s) => el.querySelectorAll(s);
      const st = (trigger, extra = {}) => ({ trigger, ...extra });

      // ---- hero intro: plays when the loader leaves
      gsap.set(".ld-pillnav", { yPercent: -160, opacity: 0 });
      gsap.set(".ld-hl > span", { yPercent: 115 });
      gsap.set(".ld-fade", { y: 26, opacity: 0 });
      gsap.set(".ld-heroimg", { clipPath: "inset(14% 10% 14% 10% round 44px)" });
      gsap.set(".ld-heroimg img", { scale: 1.3 });
      gsap.set(".ld-float", { y: 60, opacity: 0, scale: 0.92 });
      const tl = gsap.timeline({ paused: true, defaults: { ease: "power4.out" } });
      tl.to(".ld-pillnav", { yPercent: 0, opacity: 1, duration: 0.9 })
        .to(".ld-hl > span", { yPercent: 0, duration: 1.15, stagger: 0.11 }, "<0.1")
        .to(".ld-heroimg", { clipPath: "inset(0% 0% 0% 0% round 44px)", duration: 1.5, ease: "power3.inOut" }, "<0.1")
        .to(".ld-heroimg img", { scale: 1, duration: 1.8, ease: "power3.out" }, "<")
        .to(".ld-fade", { y: 0, opacity: 1, duration: 0.9, stagger: 0.09 }, "<0.45")
        .to(".ld-float", { y: 0, opacity: 1, scale: 1, duration: 1, stagger: 0.16, ease: "back.out(1.5)" }, "<0.35");
      if (loaderDone.current) tl.play(); else intro.current = tl;

      // ---- reveals
      gsap.utils.toArray("[data-rv]").forEach((n) => gsap.from(n, { y: 54, opacity: 0, duration: 1.05, ease: "power3.out", scrollTrigger: st(n, { start: "top 89%", once: true }) }));
      gsap.utils.toArray("[data-rvs]").forEach((g) => gsap.from(g.children, { y: 64, opacity: 0, duration: 1, ease: "power3.out", stagger: 0.12, scrollTrigger: st(g, { start: "top 86%", once: true }) }));
      gsap.utils.toArray("[data-par]").forEach((img) => gsap.fromTo(img, { yPercent: -9, scale: 1.2 }, { yPercent: 9, scale: 1.2, ease: "none", scrollTrigger: st(img.parentElement, { start: "top bottom", end: "bottom top", scrub: true }) }));
      gsap.utils.toArray("[data-title]").forEach((t) => gsap.from(t.querySelectorAll("span"), { yPercent: 110, duration: 1.1, ease: "power4.out", stagger: 0.1, scrollTrigger: st(t, { start: "top 88%", once: true }) }));

      // ---- counters and bars
      gsap.utils.toArray("[data-count]").forEach((n) => {
        const to = Number(n.dataset.count); const o = { v: 0 };
        gsap.to(o, { v: to, duration: 1.6, ease: "power2.out", onUpdate: () => { n.textContent = Math.round(o.v); }, scrollTrigger: st(n, { start: "top 90%", once: true }) });
      });
      gsap.utils.toArray(".ld-bar-i").forEach((b) => gsap.fromTo(b, { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: "power3.out", scrollTrigger: st(b, { start: "top 92%", once: true }) }));
      gsap.from(".ld-est-total", { opacity: 0, y: 14, duration: 0.8, delay: 0.5, scrollTrigger: st(".ld-est", { start: "top 80%", once: true }) });

      const dock = el.querySelector(".ld-dock");
      // the hero stays put while the iris text slides over it, and darkens as it is covered
      gsap.to(".ld-hero-shade", { opacity: 0.55, ease: "none", scrollTrigger: st(".ld-ir", { start: "top bottom", end: "top top", scrub: true }) });
      DOCK.forEach(([id]) => {
        const sec = document.getElementById(id);
        if (!sec) return;
        ScrollTrigger.create({
          trigger: sec, start: "top 55%", end: "bottom 55%",
          onToggle: (s) => { if (s.isActive) dock.querySelectorAll("a[data-sec]").forEach((a) => a.classList.toggle("on", a.dataset.sec === id)); },
        });
      });
    });

    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);
    return () => {
      window.removeEventListener("load", refresh);
      window.removeEventListener("resize", fitHero);
      window.removeEventListener("scroll", syncBars);
      mm.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
      intro.current = null;
    };
  }, []);

  const cta = user ? ["/dashboard", "Open dashboard"] : ["/signup", "Get started free"];

  return (
    <div ref={root} className={`ld-root ${jakarta.className}`}>
      <Loader onDone={onLoaderDone} />

      {/* ---------- nav ---------- */}
      <header className="ld-pillnav">
        <a href="#top" className="ld-logo" onClick={(e) => go(e, "top")}><img className="ld-mark" src="/logo.svg" alt="" width={38} height={38} />NuroCare</a>
        <nav className="ld-links" aria-label="Sections">
          {NAV.map(([h, l]) => <Link key={h} href={h} className={h === "/" ? "on" : ""} aria-current={h === "/" ? "page" : undefined}>{l}</Link>)}
        </nav>
        <div className="ld-navr">
          {!user && <Link href="/login" className="ld-login">Log in</Link>}
          <Link href={cta[0]} className="ld-btn ld-btn-sm">{user ? "Dashboard" : "Get started"}</Link>
          <button className="ld-burger" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
        <div className={`ld-sheet ${menu ? "open" : ""}`}>
          {NAV.map(([h, l]) => <Link key={h} href={h} onClick={() => setMenu(false)}>{l}</Link>)}
          {!user && <Link href="/login" onClick={() => setMenu(false)}>Log in</Link>}
        </div>
      </header>

      <main>
        {/* ---------- hero ---------- */}
        <section className="ld-hero" id="top">
          <div className="ld-hero-shade" aria-hidden />
          <div className="ld-wrap ld-hero-grid">
            <div className="ld-hero-copy">
              <h1 className="ld-h1">
                <span className="ld-hl"><span>The right doctor.</span></span>
                <span className="ld-hl"><span className="ld-g">The likely cost.</span></span>
                <span className="ld-hl"><span>Before you walk in.</span></span>
              </h1>
              <p className="ld-lead ld-fade">NuroCare helps patients in Tier 2 and Tier 3 India find the right specialist, compare hospitals and see an itemised cost range, in English and हिन्दी.</p>
              <div className="ld-cta-row ld-fade">
                <Link href={cta[0]} className="ld-btn">{cta[1]}<span className="ld-arrow"><ArrowUpRight size={16} /></span></Link>
                <a href="#how" className="ld-btn ld-btn-line" onClick={(e) => go(e, "how")}>See how it works</a>
              </div>
              <ul className="ld-trust ld-fade">
                <li><Check size={15} />Indicative, never final</li>
                <li><Check size={15} />No diagnoses</li>
                <li><Check size={15} />Privacy-first</li>
              </ul>
            </div>
            <div className="ld-hero-vis">
              <div className="ld-heroimg"><img src="/landing/hero-family.jpg" alt="A family of four smiling together" width="1600" height="1067" fetchPriority="high" /></div>
              <div className="ld-fp ld-fp-a"><div className="ld-float ld-card-w">
                <span className="ld-ic ld-ic-r"><Siren size={18} /></span>
                <div><b>Emergency words detected</b><small>Call 108 / 112 right away</small></div>
              </div></div>
              <div className="ld-fp ld-fp-b"><div className="ld-float ld-card-g">
                <small>Likely cost · illustrative</small>
                <b>₹1,000 – ₹2,200</b>
                <span>Orthopaedic consult + X-ray</span>
              </div></div>
              <div className="ld-fp ld-fp-c"><div className="ld-float ld-chip"><MessageSquare size={15} />EN · हिन्दी</div></div>
            </div>
          </div>
        </section>

        {/* ---------- iris scroll: slides over the hero, its circle opens onto "How it works" ---------- */}
        <Iris
          words={IRIS_WORDS} at={IRIS_AT} length={3} revealShare={0.45} ground="var(--ld-bg)" ink="var(--ld-g3)"
          anchorId="how"
          visual={(
            <div className="ld-hs" aria-hidden>
              <div className="ld-hs-track">
                <div className="ld-hs-intro">
                  <h2 className="ld-h2">From the first symptom to a budgeted plan.</h2>
                  <p className="ld-lead">One workflow, four steps. Keep scrolling and the story slides across.</p>
                  <span className="ld-hint">Scroll <ArrowRight size={16} /></span>
                </div>
                {STEPS.map((step) => stepCard(step, true))}
                <div className="ld-hs-end">
                  <h3>Ready when you are.</h3>
                  <Link href={cta[0]} className="ld-btn" tabIndex={-1}>{cta[1]}<span className="ld-arrow"><ArrowUpRight size={16} /></span></Link>
                </div>
              </div>
              <div className="ld-hs-prog"><i /></div>
            </div>
          )}
        />

        <div className="ld-after">
        {/* ---------- marquee ---------- */}
        <section className="ld-marq" aria-hidden>
          <div className="ld-marq-in">
            {[0, 1].map((k) => (
              <div className="ld-marq-row" key={k}>
                {MARQUEE.map((t) => <span key={t + k}><i />{t}</span>)}
              </div>
            ))}
          </div>
        </section>

        {/* ---------- features ---------- */}
        <section className="ld-sec" id="features">
          <div className="ld-wrap">
            <div className="ld-head" data-rv>
              <h2 className="ld-h2">Everything between &ldquo;I feel unwell&rdquo; and &ldquo;I know what to expect&rdquo;.</h2>
            </div>
            <div className="ld-bento" data-rvs>
              <article className="ld-bt ld-bt-g ld-bt-w2">
                <span className="ld-ic ld-ic-w"><MessageSquare size={20} /></span>
                <h3>AI assistant in English + हिन्दी</h3>
                <p>Describe symptoms and get the right specialty to see, plus automatic emergency alerts. Never a diagnosis.</p>
                <div className="ld-chat">
                  <span className="u">My father has chest pain since morning</span>
                  <span className="a">This can be serious. Call 108 or 112 now. Then see a cardiologist.</span>
                </div>
              </article>
              <article className="ld-bt"><span className="ic"><IndianRupee size={20} /></span><h3>Cost estimator</h3><p>Itemised ranges by city tier, hospital type and room, with a confidence level and sources.</p></article>
              <article className="ld-bt ld-bt-img">
                <img src="/landing/corridor.jpg" alt="" width="1600" height="1067" loading="lazy" />
                <div><span className="ld-ic ld-ic-w"><MapPin size={20} /></span><h3>Hospital discovery</h3><p>Nearby hospitals, clinics and diagnostic centres by specialty, distance and price.</p></div>
              </article>
              <article className="ld-bt"><span className="ic"><Scale size={20} /></span><h3>Compare &amp; decide</h3><p>Side-by-side comparison with a ranking that explains why a hospital is recommended.</p></article>
              <article className="ld-bt"><span className="ic"><ClipboardList size={20} /></span><h3>Healthcare plans</h3><p>Budgets, planned visits and tests, expense tracking and appointment reminders.</p></article>
              <article className="ld-bt ld-bt-w2 ld-bt-soft">
                <span className="ic"><FileText size={20} /></span>
                <h3>Report summaries + OCR</h3>
                <p>Upload a lab report. Text is extracted in your browser and key values are flagged when they fall out of range.</p>
                <div className="ld-vals"><span>Hemoglobin <b>11.2</b><em className="lo">low</em></span><span>Fasting sugar <b>92</b><em>ok</em></span><span>Vitamin D <b>14</b><em className="lo">low</em></span></div>
              </article>
            </div>
          </div>
        </section>

        {/* ---------- voice + reminder calls ---------- */}
        <section className="ld-sec" id="voice">
          <div className="ld-wrap">
            <div className="ld-head" data-rv>
              <h2 className="ld-h2">Talk to it. Let it call you.</h2>
              <p className="ld-lead">A voice assistant that speaks your language, and phone calls that remind you about your medicines.</p>
            </div>
            <div className="ld-vx" data-rvs>
              <article className="ld-vcard">
                <div className="ld-vis">
                  <div className="ld-call">
                    <div className="ld-call-top"><img src="/logo.svg" alt="" width={34} height={34} /><div><b>Asha &middot; NuroCare</b><span><i />On call &middot; 00:42</span></div><Mic size={18} /></div>
                    <div className="ld-wave" aria-hidden>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 9) * 0.11}s` }} />)}</div>
                    <span className="ld-say u">मेरे पिताजी को सुबह से सीने में दर्द है</span>
                    <span className="ld-say a">यह गंभीर हो सकता है। अभी 108 पर कॉल करें, फिर हृदय रोग विशेषज्ञ को दिखाइए।</span>
                  </div>
                </div>
                <h3>Voice-to-voice assistant</h3>
                <p>Just speak. Asha listens and answers out loud in Hindi, English and other Indian languages, finds nearby clinics and flags emergencies at once.</p>
              </article>
              <article className="ld-vcard ld-vcard-g">
                <div className="ld-vis">
                  <div className="ld-ringcard">
                    <div className="ld-avatar"><span /><span /><img src="/logo.svg" alt="" width={56} height={56} /></div>
                    <b>Asha &middot; NuroCare</b>
                    <span className="ld-ring-sub">Incoming call &middot; Medicine reminder</span>
                    <div className="ld-ring-btns"><span className="no"><PhoneOff size={20} /></span><span className="yes"><Phone size={20} /></span></div>
                  </div>
                  <ul className="ld-sched">
                    <li className="done"><Clock size={15} />8:00 AM<em>Morning tablets &middot; called</em></li>
                    <li className="done"><Clock size={15} />2:00 PM<em>After lunch &middot; called</em></li>
                    <li><Clock size={15} />9:00 PM<em>Night tablets &middot; next call</em></li>
                  </ul>
                </div>
                <h3>Scheduled medicine reminder calls</h3>
                <p>Set your times once. Asha phones you on schedule, in your language, and tells you it is time for the medicines already on your list. No app to open.</p>
              </article>
            </div>
          </div>
        </section>

        {/* ---------- cost ---------- */}
        <section className="ld-sec ld-sec-alt" id="cost">
          <div className="ld-wrap ld-cost">
            <div className="ld-cost-copy">
              <h2 className="ld-h2">See the likely cost before you step in.</h2>
              <p className="ld-lead">Price is the hardest thing to see in a Tier 2 or Tier 3 city. NuroCare turns it into a range you can plan around.</p>
              <ul className="ld-checks">
                <li><Check size={16} />Itemised by consultation, tests, procedure and room</li>
                <li><Check size={16} />A confidence level and a data source on every estimate</li>
                <li><Check size={16} />Likely extra expenses called out, not hidden</li>
                <li><Check size={16} />Government, private and corporate hospitals side by side</li>
              </ul>
              <Link href={cta[0]} className="ld-btn">Try the estimator<span className="ld-arrow"><ArrowUpRight size={16} /></span></Link>
            </div>
            <div className="ld-cost-vis">
              <div className="ld-cost-img"><img data-par src="/landing/room.jpg" alt="A clean hospital room" width="1600" height="1067" loading="lazy" /></div>
              <div className="ld-est">
                <div className="ld-est-head"><b>Orthopaedic consult + X-ray</b><span>Tier 2 city</span></div>
                {[["Consultation", "₹300 – ₹700", 42], ["X-ray", "₹400 – ₹900", 56], ["Follow-up visit", "₹300 – ₹600", 36]].map(([l, r, w]) => (
                  <div className="ld-est-row" key={l}>
                    <div><span>{l}</span><em>{r}</em></div>
                    <div className="ld-track"><i className="ld-bar-i" style={{ width: `${w}%` }} /></div>
                  </div>
                ))}
                <div className="ld-est-total"><span>Likely total</span><b>₹1,000 – ₹2,200</b></div>
                <div className="ld-est-meta"><span><ShieldCheck size={14} />Confidence <b>High</b></span><span>Source <b>NuroCare demo data</b></span></div>
                <div className="ld-est-types">{[["Government", "₹300 – ₹800"], ["Private", "₹1,000 – ₹2,200"], ["Corporate", "₹2,000 – ₹4,000"]].map(([t, v], i) => <span key={t} className={i === 1 ? "on" : ""}>{t}<b>{v}</b></span>)}</div>
                <small>Illustrative example. Real estimates show their data source and confidence.</small>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- safety ---------- */}
        <section className="ld-sec" id="safety">
          <div className="ld-wrap">
            <div className="ld-safe" data-rv>
              <div className="ld-safe-top">
                <h2 className="ld-h2">A navigation aid, not a doctor.</h2>
              </div>
              <div className="ld-stats">
                <div><b><span data-count="2">2</span></b><small>languages · English + हिन्दी</small></div>
                <div><b><span data-count="108">108</span><span> / 112</span></b><small>emergency prompts</small></div>
                <div><b><span data-count="0">0</span></b><small>diagnoses given</small></div>
              </div>
              <div className="ld-pr">
                <div><ShieldCheck size={20} /><h3>Indicative, never final</h3><p>Every estimate is labelled with its data source.</p></div>
                <div><Stethoscope size={20} /><h3>Guidance, not diagnosis</h3><p>Which specialty to see, plus automatic emergency alerts.</p></div>
                <div><FileText size={20} /><h3>Consent-based data</h3><p>Health data is stored only with your consent.</p></div>
                <div><X size={20} /><h3>Export or delete</h3><p>Take your data with you or remove it, any time.</p></div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- faq ---------- */}
        <section className="ld-sec ld-faq-sec">
          <div className="ld-wrap ld-faq">
            <div data-rv><h2 className="ld-h2">Questions, answered.</h2></div>
            <div data-rvs>
              {FAQ.map(([q, a]) => <details key={q}><summary>{q}<i className="ld-pm" /></summary><p>{a}</p></details>)}
            </div>
          </div>
        </section>

        {/* ---------- final cta ---------- */}
        <section className="ld-sec ld-last">
          <div className="ld-wrap">
            <div className="ld-final" data-rv>
              <img data-par src="/landing/family-green.jpg" alt="" width="1600" height="1067" loading="lazy" />
              <div className="ld-final-in">
                <h2 className="ld-h2">Walk in knowing more.</h2>
                <p>Free to start. Built for the patients who need price and choice to be clearer.</p>
                <Link href={cta[0]} className="ld-btn ld-btn-w">{cta[1]}<span className="ld-arrow"><ArrowUpRight size={16} /></span></Link>
              </div>
            </div>
          </div>
        </section>
        </div>
      </main>

      <footer className="ld-foot">
        <div className="ld-wrap">
          <div className="ld-foot-top">
            <a href="#top" className="ld-logo" onClick={(e) => go(e, "top")}><img className="ld-mark" src="/logo.svg" alt="" width={38} height={38} />NuroCare</a>
            <nav>
              <Link href="/why-we-are-better">Why we are better</Link><Link href="/about">About</Link>
              {user ? <Link href="/dashboard">Dashboard</Link> : <><Link href="/login">Log in</Link><Link href="/signup">Sign up</Link></>}
            </nav>
          </div>
          <p>NuroCare is a navigation aid. Cost figures are <b>indicative</b> and built on synthetic demo data. It does not diagnose or replace a doctor. Emergency? Call <b>108</b> / <b>112</b>.</p>
        </div>
      </footer>

      {/* ---------- dock ---------- */}
      <nav className="ld-dock" aria-label="Jump to section">
        {DOCK.map(([id, l, Icon], i) => <a key={id} href={`#${id}`} data-sec={id} className={i === 0 ? "on" : ""} onClick={(e) => go(e, id)}><Icon size={18} /><span>{l}</span></a>)}
        <i className="ld-dock-sep" aria-hidden />
        <Link href={user ? "/dashboard" : "/login"} className="ld-dock-login"><LogIn size={18} /><span>{user ? "Dashboard" : "Log in"}</span></Link>
      </nav>
    </div>
  );
}
