"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

// "Features with panel" (21st.dev, scrollxui) in plain CSS: a numbered list on the left, a media panel on the right that swaps
// (and slowly zooms) as the active item changes, by click or on its own every few seconds.
const EVERY = 3800;

export default function FeaturePanel({ title, lead, items }) {
  const [a, setA] = useState(0);
  const hold = useRef(false);
  useEffect(() => {
    const t = setInterval(() => { if (!hold.current && !document.hidden) setA((i) => (i + 1) % items.length); }, EVERY);
    return () => clearInterval(t);
  }, [items.length]);
  const it = items[a];
  return (
    <div className="ld-fw" onMouseEnter={() => { hold.current = true; }} onMouseLeave={() => { hold.current = false; }}>
      <div className="ld-fw-l">
        <h2 className="ld-h2">{title}</h2>
        <p className="ld-lead">{lead}</p>
        <ul className="ld-fw-list">
          {items.map((x, i) => (
            <li key={x.title} className={i === a ? "on" : ""}>
              <button type="button" onClick={() => setA(i)} aria-expanded={i === a}><span className="n">{i + 1}</span><span className="t">{x.title}</span></button>
              <AnimatePresence initial={false}>
                {i === a && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }} className="ld-fw-more">
                    <p>{x.text}</p>
                    <i key={a} className="ld-fw-bar" style={{ animationDuration: `${EVERY}ms`, animationPlayState: hold.current ? "paused" : "running" }} />
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ul>
      </div>
      <div className="ld-fw-r">
        <div className="ld-fw-card">
          <AnimatePresence mode="wait">
            <motion.div key={a} className="ld-fw-media" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}>
              <motion.img src={it.img} alt={it.title} initial={{ scale: 1.04 }} animate={{ scale: 1.16 }} transition={{ duration: 7, ease: "linear" }} />
              <span className="ld-fw-n">{it.n}</span>
              <div className="ld-fw-chips">
                {it.tags.map((t, k) => <motion.span key={t} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + k * 0.15, duration: 0.45 }}>{t}</motion.span>)}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
