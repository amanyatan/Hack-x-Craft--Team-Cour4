// MOCK local clinics / labs that offer medical tests, for ANY location. Names, phone numbers, prices and hours are generated sample data
// (deterministic per map cell). Prices derive from each test's baseline cost in the treatments table.
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7);
const rng = (seed) => { let s = seed % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const digits = (r, n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join("");

const PREFIX = ["Shree", "Sai", "Jeevan", "Navjeevan", "Aarogya", "Metro", "City", "Green Cross", "Amrit", "Ganga", "Kiran", "Vatsalya", "Pathcare", "Trusted"];
const AREAS = ["Sector 12", "MG Road", "Station Road", "Civil Lines", "Market Chowk", "Housing Board Colony", "Nehru Nagar", "Gandhi Nagar", "Ring Road", "Lal Bagh", "Shivaji Nagar", "Model Town"];
// kind -> [name pool, price multiplier range, hours, report turnaround, home collection chance, listed rating range]
const KINDS = {
  government: [["Government District Hospital Lab", "Civil Hospital Pathology", "Community Health Centre Lab", "Medical College Diagnostic Unit"], [0.12, 0.3], "8:00 AM – 2:00 PM", "Same day to 2 days", 0, [3.3, 4.1]],
  clinic: [["Clinic Lab", "Polyclinic Diagnostics", "Family Clinic Pathology"], [0.55, 0.8], "9:00 AM – 8:00 PM", "Same day", 0.2, [3.7, 4.5]],
  private: [["Diagnostic Centre", "Path Lab", "Imaging & Pathology Centre", "Scan & Lab Centre"], [0.65, 0.95], "7:00 AM – 9:00 PM", "6 – 24 hours", 0.6, [3.9, 4.7]],
  chain: [["Diagnostics (Collection Centre)", "Labs Franchise"], [0.8, 1.15], "6:30 AM – 9:30 PM", "6 – 12 hours", 0.95, [4.1, 4.8]],
};
const HEAVY = /mri|ct-|pet|echo|tmt/; // imaging and cardiac tests are offered by fewer places

function generate({ lat, lng, tests, type, maxKm, sort, count = 12 }) {
  const r = rng(hash(`labs|${lat.toFixed(2)}|${lng.toFixed(2)}`)); // same cell, same labs (filters applied afterwards)
  const radius = Math.min(Math.max(+maxKm || 15, 1), 100);
  const mix = ["government", "government", "clinic", "clinic", "private", "private", "private", "chain", "chain", "clinic", "government", "private"];
  const out = [];
  for (let i = 0; i < count; i++) {
    const kind = mix[i % mix.length], [names, [lo, hi], hours, tat, home, [rl, rh]] = KINDS[kind];
    const mult = lo + r() * (hi - lo);
    const dist = +(0.3 + r() * 14).toFixed(1);
    const ang = r() * Math.PI * 2, dLat = (Math.cos(ang) * dist) / 111, dLng = (Math.sin(ang) * dist) / (111 * Math.cos((lat * Math.PI) / 180));
    const name = `${pick(r, PREFIX)} ${pick(r, names)}`;
    const prices = {};
    for (const t of tests) {
      const offered = kind === "government" ? (HEAVY.test(t.slug) ? r() < 0.4 : r() < 0.92) : kind === "clinic" ? (HEAVY.test(t.slug) ? r() < 0.12 : r() < 0.8) : (HEAVY.test(t.slug) ? r() < 0.7 : r() < 0.97);
      const floor = kind === "government" ? 30 : 100;
      const raw = t.base_cost * mult * (0.88 + r() * 0.24);
      prices[t.id] = offered ? Math.max(floor, Math.round(raw / (raw > 1000 ? 50 : 10)) * (raw > 1000 ? 50 : 10)) : null;
    }
    out.push({
      id: `${hash(lat.toFixed(2) + lng.toFixed(2))}-${i}`, name, type: kind === "government" ? "government" : "private", kind: kind === "chain" ? "diagnostic chain" : kind,
      address: `${pick(r, AREAS)}, near ${pick(r, AREAS)}`, phone: `+91 9${digits(r, 4)} ${digits(r, 5)}`, lat: +(lat + dLat).toFixed(5), lng: +(lng + dLng).toFixed(5),
      distance_km: dist, rating: +(rl + r() * (rh - rl)).toFixed(1), hours, report_time: tat, home_collection: r() < home, prices,
    });
  }
  let list = out.filter((c) => c.distance_km <= radius && (!type || type === "any" || c.type === type));
  for (const c of list) {
    const got = tests.filter((t) => c.prices[t.id] != null);
    c.offered = got.length; c.missing = tests.filter((t) => c.prices[t.id] == null).map((t) => t.id); c.total = got.reduce((s, t) => s + c.prices[t.id], 0);
  }
  const by = { price: (a, b) => b.offered - a.offered || a.total - b.total, nearest: (a, b) => a.distance_km - b.distance_km, rating: (a, b) => b.rating - a.rating };
  return list.sort(by[sort] || by.price);
}
module.exports = { generate };
