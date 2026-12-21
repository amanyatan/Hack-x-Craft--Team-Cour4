"use client";
import { useEffect, useRef } from "react";

// "Scroll media expansion hero" (21st.dev, arunachalam) on the page's own scroll: a small video sits in the middle of a solid green stage,
// the two halves of the title slide apart, and the video grows until it fills the window; then `children` fade in over it.
// Plain CSS in landing.css (.ld-xh-*). Sticky stage inside a taller section, driven by scroll position (works with Lenis).
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (t) => 1 - (1 - t) ** 3;

export default function ExpandHero({ id, src, titleA, titleB, hint, children }) {
  const host = useRef(null), media = useRef(null), a = useRef(null), b = useRef(null), shade = useRef(null), over = useRef(null), hintEl = useRef(null);
  useEffect(() => {
    const el = host.current;
    let raf = 0;
    const draw = () => {
      raf = 0;
      const w = innerWidth, h = innerHeight, small = w < 768;
      const r = el.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - h));
      const e = ease(clamp(p / 0.6)); // growing takes the first 60% of the scroll
      const m = media.current;
      m.style.width = `${(small ? 220 : 300) + e * (w - (small ? 220 : 300))}px`;
      m.style.height = `${(small ? 300 : 400) + e * (h - (small ? 300 : 400))}px`;
      m.style.borderRadius = `${28 * (1 - e)}px`;
      const gone = (1 - clamp((e - 0.45) / 0.4)).toFixed(3); // the halves also fade, so none is left at the edges
      a.current.style.transform = `translate3d(${(-e * (small ? 110 : 75)).toFixed(2)}vw,0,0)`;
      b.current.style.transform = `translate3d(${(e * (small ? 110 : 75)).toFixed(2)}vw,0,0)`;
      a.current.style.opacity = b.current.style.opacity = gone;
      shade.current.style.opacity = (0.55 - 0.25 * e).toFixed(3);
      hintEl.current.style.opacity = (1 - clamp(p / 0.08)).toFixed(3);
      const o = ease(clamp((p - 0.62) / 0.25));
      over.current.style.opacity = o.toFixed(3);
      over.current.style.transform = `translate3d(0,${((1 - o) * 30).toFixed(1)}px,0)`;
      over.current.style.pointerEvents = o > 0.6 ? "auto" : "none";
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(draw); };
    draw();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, []);

  return (
    <section ref={host} id={id} className="ld-xh">
      <div className="ld-xh-stage">
        <div ref={media} className="ld-xh-media">
          <video src={src} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
          <div ref={shade} className="ld-xh-shade" />
        </div>
        <h2 className="ld-xh-title">
          <span ref={a}>{titleA}</span>
          <span ref={b}>{titleB}</span>
        </h2>
        <p ref={hintEl} className="ld-xh-hint">{hint}</p>
        <div ref={over} className="ld-xh-over">{children}</div>
      </div>
    </section>
  );
}
