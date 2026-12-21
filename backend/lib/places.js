// Nearby doctors/clinics: OpenStreetMap (Overpass + Nominatim, no API key) with fallback to our own database.
const { q } = require("../db");

const UA = "MedNavigator/1.0 (hackathon demo)";
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const cache = new Map();
const noCache = new WeakSet(); // results built without OSM data are not cached, so a later retry can use the filled OSM cache
const TTL = 10 * 60_000;
const memo = async (key, fn) => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const v = await fn();
  if (!noCache.has(v)) cache.set(key, { t: Date.now(), v });
  return v;
};

const km = (a, b, c, d) => {
  const r = (x) => (x * Math.PI) / 180, h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return +(12742 * Math.asin(Math.sqrt(h))).toFixed(1);
};

// specialty -> words found in OSM names / healthcare:speciality tags
const SPEC = {
  "General Medicine": ["general", "physician", "family", "medicine", "polyclinic", "multi"],
  Pediatrics: ["pediatric", "paediatric", "child", "children", "kids", "baby"],
  Gynecology: ["gyn", "maternity", "women", "obstetric", "nursing home"],
  Orthopedics: ["ortho", "bone", "joint", "fracture"],
  Cardiology: ["cardio", "heart"],
  Neurology: ["neuro", "brain"],
  Pulmonology: ["pulmo", "chest", "lung", "respiratory"],
  Urology: ["uro", "kidney", "stone"],
  Ophthalmology: ["eye", "ophthal", "netra", "vision"],
  ENT: ["ent", "ear", "nose", "throat"],
  Dermatology: ["derma", "skin", "hair"],
  Dentistry: ["dental", "dentist", "teeth", "tooth"],
};

const geocodeCache = new Map();
async function geocode(place) {
  const key = place.trim().toLowerCase();
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(place)}`;
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  const out = j[0] ? { lat: +j[0].lat, lng: +j[0].lon, label: j[0].display_name.split(",").slice(0, 2).join(",") } : null;
  geocodeCache.set(key, out);
  return out;
}

const osmCache = new Map();
// Raw OSM elements, cached per ~1 km cell and shared while in flight. Failures are not cached.
function overpassCached(lat, lng, radius) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${radius}`;
  const hit = osmCache.get(key);
  if (hit && Date.now() - hit.t < 30 * 60_000) return hit.p;
  const p = overpass(lat, lng, radius);
  osmCache.set(key, { t: Date.now(), p });
  p.catch(() => osmCache.delete(key));
  return p;
}
const prefetch = (lat, lng) => overpassCached(lat, lng, 5000).catch(() => {});

async function overpass(lat, lng, radius) {
  const body = `[out:json][timeout:20];(nwr(around:${radius},${lat},${lng})[amenity~"^(clinic|doctors|hospital|dentist)$"];nwr(around:${radius},${lat},${lng})[healthcare~"^(doctor|clinic|hospital|dentist)$"];);out center tags 120;`;
  // Ask all mirrors at once and take the first good answer: public Overpass servers are often busy.
  const one = async (url) => {
    const r = await fetch(url, { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(body), signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()).elements || [];
  };
  return Promise.any(OVERPASS.map(one));
}

const fromOsm = (el, lat, lng) => {
  const t = el.tags || {}, c = el.center || el;
  if (!t.name || c.lat == null) return null;
  const addr = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] || t["addr:city"]].filter(Boolean).join(", ");
  const phone = t.phone || t["contact:phone"] || t["contact:mobile"] || null;
  return {
    name: t.name, kind: t.amenity || t.healthcare, specialty: t["healthcare:speciality"] || null, phone, hours: t.opening_hours || null,
    address: addr || null, lat: c.lat, lng: c.lon ?? c.lng, distance_km: km(lat, lng, c.lat, c.lon ?? c.lng), source: "OpenStreetMap",
  };
};

const matches = (p, specialty) => {
  if (!specialty) return true;
  const words = SPEC[specialty] || [specialty.toLowerCase()];
  const hay = `${p.name} ${p.specialty || ""} ${p.kind || ""}`.toLowerCase();
  return words.some((w) => hay.includes(w));
};

async function fromDb(lat, lng, specialty) {
  const [rows, docs] = await Promise.all([
    q("SELECT * FROM hospitals WHERE verified AND lat IS NOT NULL"),
    specialty ? q("SELECT hospital_id,name,fee FROM doctors WHERE specialty=$1", [specialty]) : [],
  ]);
  const out = [];
  for (const h of rows) {
    if (specialty && !h.specialties.includes(specialty)) continue;
    const d = km(lat, lng, h.lat, h.lng);
    if (d > 60) continue;
    out.push({ name: h.name, kind: h.kind, specialty: h.specialties.slice(0, 3).join(", "), phone: h.phone, hours: h.emergency ? "24x7 emergency" : null, address: h.address,
      lat: h.lat, lng: h.lng, distance_km: d, rating: h.rating ? +h.rating : null,
      doctors: docs.filter((x) => x.hospital_id === h.id).slice(0, 2).map((x) => `${x.name} (fee about ₹${x.fee})`), source: "demo database" });
  }
  return out;
}

// args: { specialty?, city?, lat?, lng?, radius_km? }, session: {lat,lng} from the browser
async function findNearby(args = {}, session = {}) {
  let { lat, lng } = session;
  let where = "your current location";
  if (args.city) {
    const g = await geocode(args.city).catch(() => null);
    if (g) { lat = g.lat; lng = g.lng; where = g.label; }
  }
  if (lat == null || lng == null) return { error: "Location unknown. Ask the user for their city or area." };

  const radius = Math.min(Math.max((+args.radius_km || 5) * 1000, 1000), 20000);
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${args.specialty || ""},${radius}`;
  return memo(key, async () => {
    let places = [], source = "OpenStreetMap";
    const dbP = fromDb(lat, lng, args.specialty).catch(() => []); // runs in parallel, used only if OSM has too few results
    // Give OpenStreetMap 1.5 s at most (instant when prefetched): a voice call cannot wait longer. The request keeps running and fills the cache for next time.
    const osm = overpassCached(lat, lng, radius);
    const els = await Promise.race([osm.catch(() => null), new Promise((r) => setTimeout(() => r(null), 1500))]);
    if (els) {
      places = els.map((e) => fromOsm(e, lat, lng)).filter(Boolean);
      const hit = places.filter((p) => matches(p, args.specialty));
      places = hit.length ? hit : places;
    }
    if (places.length < 3) { places = places.concat(await dbP); source = places.some((p) => p.source === "OpenStreetMap") ? "OpenStreetMap + demo database" : "demo database"; }
    const seen = new Set();
    places = places.filter((p) => !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()))
      .sort((a, b) => (b.phone ? 1 : 0) - (a.phone ? 1 : 0) || a.distance_km - b.distance_km).slice(0, 6)
      .sort((a, b) => a.distance_km - b.distance_km);
    const result = {
      searched_near: where, center: { lat, lng }, specialty: args.specialty || null, source, count: places.length, places,
      speak: "The full list is already on the user's screen. Reply in AT MOST two short spoken sentences: name only the closest clinic and tell them to pick one on screen. Do not read out the list.",
      note: "Data comes from OpenStreetMap listings and may be missing phone numbers or outdated. Ask the user to call and confirm. Never invent missing details.",
    };
    if (!els) noCache.add(result);
    return result;
  });
}

module.exports = { findNearby, geocode, prefetch, SPEC };
