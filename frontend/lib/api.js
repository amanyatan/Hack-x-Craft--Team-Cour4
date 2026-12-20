"use client";
const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem("token"));

export async function api(path, { method = "GET", body } = {}) {
  const t = getToken();
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
export const locate = () =>
  new Promise((ok, no) =>
    navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => no(new Error("Location permission denied"))) : no(new Error("Geolocation unsupported")));
