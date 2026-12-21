import { ImageResponse } from "next/og";

// Home-screen icon on iPhone/iPad: the same logo mark, rendered to PNG.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
        <svg width="180" height="180" viewBox="0 0 64 64" fill="none">
          <defs><linearGradient id="g" x1="8" y1="4" x2="56" y2="62" gradientUnits="userSpaceOnUse"><stop stopColor="#2f9e66" /><stop offset="1" stopColor="#0b3a22" /></linearGradient></defs>
          <rect width="64" height="64" fill="url(#g)" />
          <path d="M19 12v14a13 13 0 0 0 26 0V12" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="19" cy="11" r="3.4" fill="#fff" /><circle cx="45" cy="11" r="3.4" fill="#fff" />
          <path d="M32 39v7c0 5.5 4.5 9 9.5 9" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="46" cy="50" r="8" fill="#cdeedb" />
          <path d="M46 55.2l-4.7-4.6a2.9 2.9 0 0 1 4.7-3.4 2.9 2.9 0 0 1 4.7 3.4z" fill="#1d7347" />
        </svg>
      </div>
    ),
    size,
  );
}
