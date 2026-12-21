"use client";
import { useEffect, useRef, useState } from "react";

// "Iris scroll": a line of text on a plain ground with a small circle set into it like a word. Scrolling lights the words up one by one, then
// the logo tile and the circle appear, then the circle opens in place until it fills the window with `visual` inside it.
// Ported from the ChatReach landing page (components/ui/iris-scroll.tsx), which itself adapts the 21st.dev "Iris Scroll" component.
// Plain CSS lives in landing.css (.ld-ir-*). words: strings, { node } for an inline piece (the logo tile), "\n" for a line break.
const PIECE_EM = 1.4;
const DOT_EM = 1.1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => t * t * (3 - 2 * t);

export default function Iris({ words, at, visual, length = 3, revealShare = 0.45, ground, ink, anchorId, className = "" }) {
  const anchor = useRef(null), veil = useRef(null), host = useRef(null), frameRef = useRef(null), dot = useRef(null), layer = useRef(null), visualRef = useRef(null), hint = useRef(null);
  const lines = useRef([]), items = useRef([[], []]), dotWraps = useRef([null, null]);
  const [arrived, setArrived] = useState(false);
  const slot = clamp(at ?? words.length - 1, 0, words.length);

  useEffect(() => {
    const el = host.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let p = 0, frame = 0, landed = false, geo = null, then = performance.now(), onScreen = false, running = false;
    // After the circle has filled the window, the same scroll keeps going and slides the track inside it sideways
    // (the "How it works" cards): the section gets that extra scroll length on top of the opening.
    const track = () => visualRef.current?.querySelector(".ld-hs-track");
    const bar = () => visualRef.current?.querySelector(".ld-hs-prog i");
    const distance = () => { const t = track(); return t ? Math.max(0, t.scrollWidth - t.clientWidth) : 0; };
    const layout = () => {
      const h = innerHeight, dist = distance();
      el.style.height = `${(length + 1) * h + dist}px`;
      if (anchor.current) { anchor.current.style.top = `${length * h}px`; anchor.current.style.height = `${Math.max(1, dist)}px`; }
    };
    layout();
    const wake = () => { if (running || !onScreen) return; running = true; then = performance.now(); frame = requestAnimationFrame(tick); };
    addEventListener("scroll", wake, { passive: true });
    const onResize = () => { geo = null; layout(); wake(); };
    const settle = setTimeout(layout, 1200); // images and fonts finish loading: measure the track again
    addEventListener("resize", onResize);
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); });
    io.observe(el);

    function tick() {
      if (!onScreen) { running = false; return; }
      const now = performance.now(), dt = Math.min(0.05, (now - then) / 1000); then = now;
      const b = el.getBoundingClientRect(), w = innerWidth, h = innerHeight;
      const target = clamp(-b.top / Math.max(1, b.height - h), 0, 1);
      const dist = distance(), openShare = (length * h) / (length * h + dist);
      p = reduced || Math.abs(target - p) > 0.5 || Math.abs(target - p) < 0.0001 ? target : p + (target - p) * (1 - Math.exp(-dt * 16));
      // phase 1: words light up one by one; phase 2: logo tile, then the circle, appear; phase 3: the circle opens from its spot
      const po = clamp(p / openShare, 0, 1); // progress of the opening only
      const reveal = clamp(po / revealShare, 0, 1);
      const piecesT = smooth(clamp((po - revealShare) / 0.05, 0, 1));
      const dotT = smooth(clamp((po - revealShare - 0.05) / 0.05, 0, 1));
      const openFrom = revealShare + 0.12, count = words.length;
      for (let copy = 0; copy < 2; copy++) {
        items.current[copy].forEach((node, i) => {
          if (!node) return;
          if (typeof words[i] !== "string") {
            node.style.width = `${(PIECE_EM * piecesT).toFixed(3)}em`; node.style.opacity = piecesT.toFixed(3);
            node.firstElementChild.style.transform = `scale(${(0.3 + 0.7 * piecesT).toFixed(3)})`;
            return;
          }
          const start = count <= 1 ? 0 : (i / (count - 1)) * 0.8;
          node.style.opacity = (0.28 + 0.72 * clamp((reveal - start) / 0.2, 0, 1)).toFixed(3);
        });
        if (dotWraps.current[copy]) dotWraps.current[copy].style.width = `${(DOT_EM * dotT).toFixed(3)}em`;
      }
      const q = clamp((po - openFrom) / (1 - openFrom), 0, 1), k = clamp(q / 0.88, 0, 1);
      if (k < 0.25 || !geo) {
        const f = frameRef.current.getBoundingClientRect(), d = dot.current.getBoundingClientRect(), r0 = d.width / 2;
        geo = { r0, x: d.left - f.left + r0, y: d.top - f.top + d.height / 2 };
      }
      const { r0, x, y } = geo;
      const rEnd = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 2;
      const r = k === 0 ? r0 * dotT : r0 * (rEnd / r0) ** (k * 0.75 + k * k * 0.25); // grows evenly to the eye
      layer.current.style.clipPath = `circle(${r.toFixed(2)}px at ${x.toFixed(2)}px ${y.toFixed(2)}px)`;
      const inner = visualRef.current; // counter-zoom: the visual eases back as the circle opens
      inner.style.transformOrigin = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      inner.style.transform = `scale(${(1.28 - 0.28 * smooth(k)).toFixed(4)})`;
      veil.current.style.opacity = (1 - clamp(k / 0.3, 0, 1)).toFixed(3); // closed, the circle is solid brand green; it clears as it opens
      lines.current[0].style.opacity = (1 - clamp((k - 0.3) / 0.4, 0, 1)).toFixed(3);
      lines.current[1].style.opacity = (1 - clamp((k - 0.2) / 0.35, 0, 1)).toFixed(3);
      hint.current.style.opacity = (0.75 * (1 - clamp(po / 0.03, 0, 1))).toFixed(3);
      const hp = clamp((p - openShare) / Math.max(0.0001, 1 - openShare), 0, 1); // sideways progress
      const t = track(); if (t) t.style.transform = `translate3d(${(-dist * hp).toFixed(1)}px,0,0)`;
      const pb = bar(); if (pb) pb.style.transform = `scaleX(${hp.toFixed(4)})`;
      if (!landed && q > 0.93) { landed = true; setArrived(true); } else if (landed && q < 0.88) { landed = false; setArrived(false); }
      if (p === target) { running = false; return; }
      frame = requestAnimationFrame(tick);
    }
    return () => { clearTimeout(settle); cancelAnimationFrame(frame); io.disconnect(); removeEventListener("scroll", wake); removeEventListener("resize", onResize); };
  }, [words, slot, revealShare]);

  // the circle's place in the line: a wrapper that starts with no width and opens after the logo tile
  const circle = (copy) => (
    <span ref={(n) => { dotWraps.current[copy] = n; }} aria-hidden="true" className="ld-ir-dotw" style={{ width: 0 }}>
      <span ref={copy === 0 ? dot : undefined} className="ld-ir-dot" />
    </span>
  );
  // the line is drawn twice in the same place (second copy sits inside the circle and fades a little earlier)
  const line = (copy) => (
    <p ref={(n) => { lines.current[copy] = n; }} aria-hidden={copy === 1} className="ld-ir-line">
      <span className="ld-ir-text">
        {words.map((word, i) => {
          if (word === "\n") return <br key={i} />;
          const piece = typeof word !== "string";
          return (
            <span key={i}>
              {i === slot && circle(copy)}
              <span ref={(n) => { items.current[copy][i] = n; }} className={piece ? "ld-ir-piece" : "ld-ir-word"} style={piece ? { width: 0, opacity: 0 } : { opacity: 0.28 }}>
                <span className="ld-ir-rise" style={{ animationDelay: `${0.15 + i * 0.06}s` }}>{piece ? word.node : word}</span>
              </span>
              {i < words.length - 1 && !piece ? " " : null}
            </span>
          );
        })}
        {slot >= words.length && circle(copy)}
      </span>
    </p>
  );

  return (
    <section ref={host} className={`ld-ir ${className}`} style={{ minHeight: `${(length + 1) * 100}svh`, background: ground }} aria-label="Your health, our priority">
      <div ref={frameRef} className="ld-ir-frame" style={{ color: ink }}>
        {line(0)}
        <div ref={layer} data-arrived={arrived} className="ld-ir-layer" style={{ clipPath: "circle(0px at 50% 50%)" }}>
          <div ref={visualRef} className="ld-ir-vis">{visual}</div>
          <div ref={veil} className="ld-ir-veil" aria-hidden="true" />
          {line(1)}
        </div>
        <p ref={hint} aria-hidden="true" className="ld-ir-hint">Scroll</p>
      </div>
      {anchorId ? <div id={anchorId} ref={anchor} className="ld-ir-anchor" aria-hidden="true" /> : null}
    </section>
  );
}
