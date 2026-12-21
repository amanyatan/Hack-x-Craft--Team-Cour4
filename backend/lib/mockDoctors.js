// "Find my doctor": MOCK doctors for ANY location. Everything here (names, phone numbers, fees, slots, bookings, newsletters) is generated
// deterministically from the map cell + filters, so results are stable between searches. Replace generate() with a real provider
// (hospital HMIS / Practo-style API / OpenStreetMap + a booking system) later; the response shape can stay the same.
const SPECIALTIES = ["General Physician", "Pediatrician", "Gynecologist", "Orthopedic", "Cardiologist", "Neurologist", "Dermatologist", "ENT Specialist", "Ophthalmologist", "Dentist", "Pulmonologist", "Urologist", "Oncologist", "Psychiatrist"];
const FEE = { "General Physician": 400, Pediatrician: 500, Gynecologist: 700, Orthopedic: 800, Cardiologist: 1000, Neurologist: 1000, Dermatologist: 700, "ENT Specialist": 600, Ophthalmologist: 600, Dentist: 500, Pulmonologist: 800, Urologist: 800, Oncologist: 1200, Psychiatrist: 900 };
const QUAL = { "General Physician": ["MBBS", "MBBS, MD (Medicine)"], Pediatrician: ["MBBS, MD (Pediatrics)", "MBBS, DCH"], Gynecologist: ["MBBS, MS (OBG)", "MBBS, DGO"], Orthopedic: ["MBBS, MS (Ortho)", "MBBS, D.Ortho"], Cardiologist: ["MBBS, MD, DM (Cardiology)"], Neurologist: ["MBBS, MD, DM (Neurology)"], Dermatologist: ["MBBS, MD (Dermatology)"], "ENT Specialist": ["MBBS, MS (ENT)"], Ophthalmologist: ["MBBS, MS (Ophthalmology)"], Dentist: ["BDS", "BDS, MDS"], Pulmonologist: ["MBBS, MD (Pulmonary Medicine)"], Urologist: ["MBBS, MS, MCh (Urology)"], Oncologist: ["MBBS, MD, DM (Oncology)"], Psychiatrist: ["MBBS, MD (Psychiatry)"] };
const FIRST = ["Anil", "Sunita", "Rajesh", "Meera", "Vikram", "Priya", "Sanjay", "Neha", "Arvind", "Kavita", "Imran", "Deepa", "Rohit", "Anjali", "Faisal", "Pooja", "Harish", "Swati", "Manoj", "Nidhi", "Suresh", "Ritu", "Alok", "Shalini"];
const LAST = ["Sharma", "Verma", "Singh", "Patel", "Gupta", "Khan", "Iyer", "Reddy", "Mishra", "Das", "Joshi", "Nair", "Chaturvedi", "Bansal", "Kulkarni", "Ahmed"];
const AREAS = ["Sector 12", "MG Road", "Station Road", "Civil Lines", "Market Chowk", "Housing Board Colony", "Nehru Nagar", "Gandhi Nagar", "Ring Road", "Lal Bagh", "Shivaji Nagar", "Model Town"];
const FAC = {
  government: ["Government District Hospital", "Civil Hospital", "Community Health Centre", "Medical College OPD"],
  private: ["Care Clinic", "Wellness Polyclinic", "Sanjeevani Nursing Home", "LifeLine Clinic", "Arogya Hospital"],
  corporate: ["Sunrise Super Speciality Hospital", "Medicare Institute", "Apex Multispeciality Hospital"],
  clinic: ["Family Health Clinic", "Dr's Consultation Clinic", "HealthFirst Clinic", "Sunshine Clinic"],
};
const PREFIX = ["Shree", "Sai", "Jeevan", "Navjeevan", "Aarogya", "Metro", "City", "Green Cross", "Amrit", "Ganga", "Kiran", "Vatsalya"];
const FAC_TYPES = Object.keys(FAC);
const LANGS = [["Hindi", "English"], ["Hindi"], ["Hindi", "English", "Marathi"], ["Hindi", "English", "Gujarati"], ["English", "Hindi", "Urdu"], ["Hindi", "English", "Bengali"]];

const NEWS_POS = [
  ["{f} starts evening OPD", "Patients can now book consultations until 8 PM on weekdays."],
  ["{f} organises free health check-up camp", "Hundreds of residents were screened; the newsletter was widely shared by local groups."],
  ["{f} adds online appointment reminders", "Patients now get SMS reminders a day before their visit."],
  ["{f} publishes monthly health newsletter", "Seasonal advice on fever, hydration and vaccinations from the doctors."],
];
const NEWS_NEG = [["Patients report long waiting time at {f}", "Local posts mention waits of over an hour during morning OPD."]];

const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7);
const rng = (seed) => { let s = seed % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const km = (a, b, c, d) => { const x = (v) => (v * Math.PI) / 180, h = Math.sin(x(c - a) / 2) ** 2 + Math.cos(x(a)) * Math.cos(x(c)) * Math.sin(x(d - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const digits = (r, n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join("");
const phone = (r) => `+91 9${digits(r, 4)} ${digits(r, 5)}`;

// ISO string of a local time `day` days from now at hh:mm
const at = (day, h, m) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(h, m, 0, 0); return d.toISOString(); };

function slots(r, todayOnly) {
  const out = [], now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  for (let day = 0; day < 3; day++) {
    const n = 2 + Math.floor(r() * 3), used = new Set();
    for (let i = 0; i < n * 2 && used.size < n; i++) {
      const min = (9 * 60) + Math.floor(r() * 18) * 30; // 9:00 - 17:30, every 30 minutes
      if (used.has(min) || (day === 0 && min <= nowMin + 30)) continue;
      used.add(min);
    }
    [...used].sort((a, b) => a - b).forEach((min) => out.push(at(day, Math.floor(min / 60), min % 60)));
  }
  if (todayOnly && !out.some((s) => new Date(s).getDate() === now.getDate())) { // guarantee a slot today when asked
    const min = Math.min(18 * 60, (Math.floor(nowMin / 30) + 2) * 30);
    out.unshift(at(0, Math.floor(min / 60), min % 60));
  }
  return out.slice(0, 7);
}

function generate({ lat, lng, specialty, type, maxKm, maxFee, today, sort, count = 12 }) {
  const cell = `${lat.toFixed(2)}|${lng.toFixed(2)}|${specialty || "any"}|${type || "any"}`;
  const r = rng(hash(cell));
  const radius = Math.min(Math.max(+maxKm || 10, 1), 100);
  const docs = [];
  for (let i = 0; i < count; i++) {
    const sp = specialty || (i < 3 ? "General Physician" : pick(r, SPECIALTIES));
    const ft = type || pick(r, ["private", "private", "clinic", "government", "corporate"]);
    const fname = `${pick(r, PREFIX)} ${pick(r, FAC[ft])}`, area = pick(r, AREAS);
    const dist = +(0.3 + r() * (radius * (i < 4 ? 0.35 : 1)) * 0.95).toFixed(1);
    const ang = r() * Math.PI * 2, dLat = (Math.cos(ang) * dist) / 111, dLng = (Math.sin(ang) * dist) / (111 * Math.cos((lat * Math.PI) / 180));
    const mult = { government: 0.15, clinic: 0.8, private: 1, corporate: 1.7 }[ft];
    let fee = Math.max(30, Math.round((FEE[sp] * mult * (0.85 + r() * 0.35)) / 10) * 10);
    if (maxFee) fee = Math.min(fee, Math.max(30, Math.round(+maxFee / 10) * 10));
    const exp = 4 + Math.floor(r() * 26), sl = slots(r, today);
    const b30 = Math.round((20 + r() * 140) * (ft === "government" ? 2.2 : ft === "corporate" ? 1.1 : 1));
    const f = fname;
    let news = null;
    if (r() < 0.55) {
      const neg = r() < 0.18, [t, s] = pick(r, neg ? NEWS_NEG : NEWS_POS), shares = Math.round(r() * (neg ? 300 : 1400));
      news = { title: t.replace("{f}", f), summary: s, source: pick(r, ["Local news desk (mock)", "Clinic newsletter (mock)", "City Health Bulletin (mock)"]), sentiment: neg ? "negative" : "positive", published_at: at(-Math.floor(r() * 45) - 1, 9, 0), shares, viral: shares > 800 };
    }
    docs.push({
      id: `${hash(cell)}-${i}`, name: `Dr. ${pick(r, FIRST)} ${pick(r, LAST)}`, specialty: sp, qualification: pick(r, QUAL[sp]), experience_years: exp, languages: pick(r, LANGS),
      rating: +(3.6 + r() * 1.3).toFixed(1), reviews: 20 + Math.floor(r() * 480),
      facility: { name: f, type: ft, address: `${area}, near ${pick(r, AREAS)}`, phone: phone(r), lat: +(lat + dLat).toFixed(5), lng: +(lng + dLng).toFixed(5) },
      distance_km: dist, fee, estimated_cost: { low: Math.round((fee * 1.3) / 10) * 10, high: Math.round((fee * 2.6) / 10) * 10 },
      next_available: sl[0], slots: sl, available_today: new Date(sl[0]).toDateString() === new Date().toDateString(),
      bookings_30d: b30, avg_bookings_per_day: +(b30 / 30).toFixed(1), news,
    });
  }
  const by = { nearest: (a, b) => a.distance_km - b.distance_km, cheapest: (a, b) => a.fee - b.fee, earliest: (a, b) => new Date(a.next_available) - new Date(b.next_available), rating: (a, b) => b.rating - a.rating, popular: (a, b) => b.bookings_30d - a.bookings_30d };
  docs.sort(by[sort] || by.nearest);
  return docs;
}

// Area level analytics derived from the generated doctors (still mock)
function analytics(docs, lat, lng) {
  const r = rng(hash(`an|${lat.toFixed(2)}|${lng.toFixed(2)}`));
  const total = docs.reduce((s, d) => s + d.bookings_30d, 0);
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => ({ label: d, value: Math.round((total / 7) * (i === 0 ? 1.35 : i === 6 ? 0.6 : i === 5 ? 0.9 : 0.95 + r() * 0.2)) }));
  const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((h) => ({ label: `${h > 12 ? h - 12 : h}${h >= 12 ? "pm" : "am"}`, value: Math.round((total / 10) * ([10, 11].includes(h) ? 1.7 : [17, 18].includes(h) ? 1.35 : [13, 14].includes(h) ? 0.5 : 0.9 + r() * 0.2)) }));
  const spec = {}; for (const d of docs) (spec[d.specialty] ||= []).push(d.bookings_30d);
  return {
    total_bookings_30d: total, avg_per_doctor_per_day: +(total / docs.length / 30).toFixed(1), avg_per_doctor_30d: Math.round(total / docs.length),
    busiest_day: weekday.reduce((a, b) => (b.value > a.value ? b : a)).label, busiest_hour: hours.reduce((a, b) => (b.value > a.value ? b : a)).label,
    by_weekday: weekday, by_hour: hours,
    by_specialty: Object.entries(spec).map(([label, v]) => ({ label, value: Math.round(v.reduce((a, b) => a + b, 0) / v.length) })).sort((a, b) => b.value - a.value),
    top_doctors: [...docs].sort((a, b) => b.bookings_30d - a.bookings_30d).slice(0, 5).map((d) => ({ label: d.name, value: d.bookings_30d })),
    fee: { min: Math.min(...docs.map((d) => d.fee)), max: Math.max(...docs.map((d) => d.fee)), avg: Math.round(docs.reduce((s, d) => s + d.fee, 0) / docs.length) },
  };
}

module.exports = { generate, analytics, SPECIALTIES, FAC_TYPES, km };
