"use client";
import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

// Drop-in replacement for <select>: same <option>/<optgroup> children and an onChange that receives { target: { value } },
// but renders a vertical glass dropdown (style from the 21st.dev "Liquid Select"). Keyboard: arrows, Enter, Escape, type-ahead.
function collect(children, group = null, out = []) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === Fragment) collect(c.props.children, group, out);
    else if (c.type === "optgroup") { out.push({ group: c.props.label }); collect(c.props.children, c.props.label, out); }
    else if (c.type === "option") {
      const label = Children.toArray(c.props.children).join("");
      out.push({ value: String(c.props.value ?? label), label, disabled: c.props.disabled });
    }
  });
  return out;
}

export default function Select({ value, onChange, children, disabled, className = "", style, id, "aria-label": ariaLabel, placeholder }) {
  const items = collect(children), opts = items.filter((i) => i.value !== undefined);
  const cur = opts.find((o) => o.value === String(value ?? ""));
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [pos, setPos] = useState(null);
  const btn = useRef(null), menu = useRef(null), typed = useRef({ s: "", t: 0 });
  const uid = useId();

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return;
    const below = window.innerHeight - r.bottom, h = Math.min(300, items.length * 38 + 16), up = below < Math.min(h, 220) && r.top > below;
    setPos({ left: r.left, width: r.width, ...(up ? { bottom: window.innerHeight - r.top + 6, maxHeight: Math.min(300, r.top - 12) } : { top: r.bottom + 6, maxHeight: Math.min(300, below - 12) }) });
  }, [items.length]);

  useEffect(() => {
    if (!open) return;
    place(); setHi(Math.max(0, opts.findIndex((o) => o.value === String(value ?? ""))));
    const off = (e) => { if (!menu.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    const close = (e) => { if (!menu.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", off); window.addEventListener("resize", place); window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("mousedown", off); window.removeEventListener("resize", place); window.removeEventListener("scroll", close, true); };
  }, [open]); // eslint-disable-line
  useEffect(() => { if (open) menu.current?.querySelector(".hi")?.scrollIntoView({ block: "nearest" }); }, [hi, open, pos]);

  const pick = (o) => { if (o.disabled) return; setOpen(false); btn.current?.focus(); if (o.value !== String(value ?? "")) onChange?.({ target: { value: o.value, name: undefined }, currentTarget: { value: o.value } }); };
  const key = (e) => {
    if (disabled) return;
    if (!open && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); return setOpen(true); }
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(opts.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Home") setHi(0); else if (e.key === "End") setHi(opts.length - 1);
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); opts[hi] && pick(opts[hi]); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) { // type-ahead
      const t = typed.current, now = Date.now(); t.s = now - t.t > 700 ? e.key.toLowerCase() : t.s + e.key.toLowerCase(); t.t = now;
      const i = opts.findIndex((o) => o.label.toLowerCase().startsWith(t.s)); if (i >= 0) setHi(i);
    }
  };

  let n = -1;
  return (
    <div className={`gsel ${className}`} style={style}>
      <button type="button" id={id} ref={btn} className="gsel-btn" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${uid}-list`} aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)} onKeyDown={key}>
        <span className={`v ${cur ? "" : "ph"}`}>{cur ? cur.label : placeholder || opts[0]?.label || "Select…"}</span><ChevronDown size={16} />
      </button>
      {open && pos && typeof document !== "undefined" && createPortal(
        <div ref={menu} id={`${uid}-list`} role="listbox" className="gsel-menu" style={pos}>
          {items.map((it, k) => {
            if (it.group !== undefined && it.value === undefined) return <div key={`g${k}`} className="gsel-grp">{it.group}</div>;
            n += 1; const idx = n, on = it.value === String(value ?? "");
            return <button key={k} type="button" role="option" aria-selected={on} disabled={it.disabled} className={`gsel-opt ${on ? "on" : ""} ${idx === hi ? "hi" : ""}`} onMouseEnter={() => setHi(idx)} onClick={() => pick(it)}><span>{it.label}</span>{on && <Check size={15} />}</button>;
          })}
        </div>, document.body)}
    </div>
  );
}
