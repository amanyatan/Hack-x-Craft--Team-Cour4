"use client";
const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem("token"));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OFFLINE = "Could not reach the server. It may be waking up, so please try again in a few seconds.";

// A free server host goes to sleep when idle and needs up to a minute to wake: reads (GET) quietly try again, writes tell the user what happened.
export async function api(path, { method = "GET", body } = {}) {
  const t = getToken();
  let res;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(`${BASE}/api${path}`, {
        method,
        headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      break;
    } catch {
      if (method !== "GET" || attempt >= 2) throw new Error(OFFLINE);
      await wait(attempt ? 6000 : 2500);
    }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
export const locate = () =>
  new Promise((ok, no) =>
    navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => no(new Error("Location permission denied"))) : no(new Error("Geolocation unsupported")));

// open a saved report file (photo or PDF) in a new tab: it needs the login token, so it is fetched first
export async function openReportFile(id) {
  const res = await fetch(`${BASE}/api/reports/${id}/file`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error("No file saved for this report");
  window.open(URL.createObjectURL(await res.blob()), "_blank", "noopener");
}
