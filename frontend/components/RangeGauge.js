"use client";
// Horizontal gauge: green band = reference range, filled dot = this value, hollow dot = earlier value.
export default function RangeGauge({ value, prev, lo, hi, unit, status }) {
  const pts = [value, prev, lo, hi].filter((v) => v != null && isFinite(v));
  let min = Math.min(...pts), max = Math.max(...pts);
  const span = (max - min) || Math.abs(max) * 0.2 || 1;
  min -= span * 0.25; max += span * 0.25;
  const x = (v) => `${((v - min) / (max - min)) * 100}%`;
  const color = status === "normal" ? "var(--ok)" : status === "critical" ? "#7b1fa2" : "var(--bad)";
  return (
    <div style={{ position: "relative", height: 26, margin: ".3rem 0" }} role="img" aria-label={`${value} ${unit || ""}, reference ${lo ?? "?"} to ${hi ?? "?"}`}>
      <div style={{ position: "absolute", top: 11, left: 0, right: 0, height: 4, background: "var(--line)", borderRadius: 4 }} />
      {(lo != null || hi != null) && <div style={{ position: "absolute", top: 8, height: 10, borderRadius: 5, background: "rgba(46,125,50,.28)", left: lo != null ? x(lo) : 0, right: hi != null ? `calc(100% - ${x(hi)})` : 0 }} />}
      {prev != null && <div title={`Earlier: ${prev}`} style={{ position: "absolute", top: 5, left: x(prev), width: 14, height: 14, marginLeft: -7, borderRadius: "50%", border: "2px solid var(--mut)", background: "var(--card)" }} />}
      <div title={`Now: ${value}`} style={{ position: "absolute", top: 4, left: x(value), width: 16, height: 16, marginLeft: -8, borderRadius: "50%", background: color, border: "2px solid var(--card)" }} />
    </div>
  );
}
