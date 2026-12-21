import { ImageResponse } from "next/og";

// Share preview (WhatsApp, LinkedIn, Facebook, Slack...): logo mark, name and the one-line promise, drawn in the brand greens.
export const alt = "NuroCare: the right doctor, the likely cost, before you walk in";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#0b3a22 0%,#145733 55%,#1d7347 100%)", color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <svg width="132" height="132" viewBox="0 0 64 64" fill="none">
            <defs><linearGradient id="g" x1="8" y1="4" x2="56" y2="62" gradientUnits="userSpaceOnUse"><stop stopColor="#3fb57a" /><stop offset="1" stopColor="#0b3a22" /></linearGradient></defs>
            <rect width="64" height="64" rx="18" fill="url(#g)" />
            <path d="M19 12v14a13 13 0 0 0 26 0V12" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="19" cy="11" r="3.4" fill="#fff" /><circle cx="45" cy="11" r="3.4" fill="#fff" />
            <path d="M32 39v7c0 5.5 4.5 9 9.5 9" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" />
            <circle cx="46" cy="50" r="8" fill="#cdeedb" />
            <path d="M46 55.2l-4.7-4.6a2.9 2.9 0 0 1 4.7-3.4 2.9 2.9 0 0 1 4.7 3.4z" fill="#1d7347" />
          </svg>
          <div style={{ fontSize: 96, fontWeight: 800, letterSpacing: -3, display: "flex" }}>NuroCare</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2 }}>
          <div style={{ display: "flex" }}>The right doctor.</div>
          <div style={{ display: "flex", color: "#9fe0bd" }}>The likely cost.</div>
          <div style={{ display: "flex" }}>Before you walk in.</div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#cdeedb" }}>AI healthcare navigation for patients across India</div>
      </div>
    ),
    size,
  );
}
