"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";

const MARK = "MedNavigator";
const BY = "AI healthcare navigation";
const STRIPES = 6;
let shown = false; // survives in-app navigation, resets on a full reload

/**
 * First-paint loader (the same one built for voice.criyx): a white screen of six stripes, green type typed letter by letter,
 * a 000 to 100 counter and a bar. Typing, counter and bar are pure CSS (landing.css, .ld-*) so they start with the very first paint;
 * the script only decides when to leave: after the count has finished the stripes slide up one after another and the hero starts.
 */
export default function Loader({ onDone }) {
  const root = useRef(null);
  const content = useRef(null);
  const stripes = useRef(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || shown) { el.style.display = "none"; done.current(); return; }

    const strips = Array.from(stripes.current?.children ?? []);
    const tl = gsap.timeline({ paused: true, onComplete: () => { el.style.display = "none"; shown = true; } });
    tl.to({}, { duration: 0.35 })
      .to(content.current, { opacity: 0, duration: 0.3, ease: "power2.out" })
      .to(strips, { "--stripe": "#0b3a22", duration: 0.3, ease: "power1.inOut" }, "<") // white screen turns one solid dark green
      .call(() => done.current())
      .to(strips, { yPercent: -101, duration: 0.8, ease: "power4.inOut", stagger: 0.055 }, "<");

    let raf1 = 0, raf2 = 0, cancelled = false;
    const leave = () => {
      if (cancelled) return;
      raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => tl.play()); });
    };
    const count = el.querySelector(".ld-num-strip")?.getAnimations()[0];
    if (count) count.finished.then(leave, leave); else leave();
    return () => { cancelled = true; cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); tl.kill(); };
  }, []);

  return (
    <div ref={root} className="ld-loader" aria-hidden>
      <div ref={content} className="ld-loader-in">
        <div className="ld-mono ld-loader-top"><span>MedNavigator</span><span>Healthcare, simplified</span></div>
        <div className="ld-loader-mid">
          <div className="ld-display ld-loader-mark">
            {MARK.split("").map((c, i) => (
              <span key={i} className={`ld-l ${i >= 3 ? "ld-soft" : ""}`} style={{ "--i": i }}>
                <i className={`ld-c ${i === MARK.length - 1 ? "ld-c-last" : ""}`} />{c}
              </span>
            ))}
          </div>
          <p className="ld-display ld-loader-by">
            {BY.split("").map((c, i) => <span key={i} className="ld-b" style={{ "--i": i }}>{c}</span>)}
          </p>
        </div>
        <div className="ld-loader-prog">
          <div className="ld-loader-line"><div className="ld-bar" /></div>
          <span className="ld-num ld-display">
            <span className="ld-num-strip">
              {Array.from({ length: 101 }, (_, n) => <span key={n}>{String(n).padStart(3, "0")}</span>)}
            </span>
          </span>
        </div>
      </div>
      <div ref={stripes} className="ld-loader-stripes">
        {Array.from({ length: STRIPES }, (_, i) => <i key={i} />)}
      </div>
    </div>
  );
}
