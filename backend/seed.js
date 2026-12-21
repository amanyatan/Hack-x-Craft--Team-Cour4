// All data here is SYNTHETIC / indicative, for demo only. Replace with sourced datasets (CGHS, PM-JAY, NABH) before real use.
const COMP = {
  consult: { Consultation: 0.7, Diagnostics: 0.2, Medicines: 0.1 },
  diag: { "Test / Procedure": 0.85, "Reporting & Consultation": 0.15 },
  medical: { Consultation: 0.15, Diagnostics: 0.3, Medicines: 0.3, "Room & Nursing": 0.2, "Follow-up": 0.05 },
  surgery: { "Surgeon & OT": 0.35, Diagnostics: 0.1, Medicines: 0.12, "Room & Nursing": 0.25, Implants: 0.1, "Follow-up": 0.08 },
};
// [slug, name, specialty, category, base cost INR (tier-1 private, semi-private room), stay days, components, symptom keywords (en + hi)]
const T = [
  ["gp-consult", "General Physician Consultation", "General Medicine", "consultation", 700, 0, "consult", ["fever", "cold", "cough", "weakness", "body ache", "बुखार", "खांसी", "सर्दी", "कमजोरी"]],
  ["cardio-consult", "Cardiologist Consultation", "Cardiology", "consultation", 1500, 0, "consult", ["chest pain", "palpitations", "सीने में दर्द", "धड़कन"]],
  ["ortho-consult", "Orthopedic Consultation", "Orthopedics", "consultation", 1200, 0, "consult", ["joint pain", "back pain", "knee pain", "जोड़ों में दर्द", "कमर दर्द", "घुटने"]],
  ["blood-cbc", "Complete Blood Count (CBC)", "Pathology", "diagnostic", 500, 0, "diag", ["anemia", "weakness"]],
  ["blood-sugar", "HbA1c + Fasting Glucose", "Pathology", "diagnostic", 900, 0, "diag", ["thirst", "frequent urination", "sugar", "मधुमेह", "प्यास"]],
  ["lipid", "Lipid Profile", "Pathology", "diagnostic", 800, 0, "diag", ["cholesterol"]],
  ["xray", "X-Ray (single view)", "Radiology", "diagnostic", 600, 0, "diag", ["fracture", "injury", "चोट"]],
  ["usg", "Ultrasound Abdomen", "Radiology", "diagnostic", 1500, 0, "diag", ["abdominal pain", "stomach pain", "पेट दर्द"]],
  ["ecg", "ECG", "Cardiology", "diagnostic", 500, 0, "diag", ["chest pain", "palpitations"]],
  ["mri-brain", "MRI Brain", "Radiology", "diagnostic", 9000, 0, "diag", ["seizure", "migraine", "सिरदर्द"]],
  ["ct-chest", "CT Scan Chest", "Radiology", "diagnostic", 6000, 0, "diag", ["breathlessness", "सांस"]],
  ["dengue", "Dengue Fever (admission)", "General Medicine", "treatment", 30000, 4, "medical", ["fever", "rash", "joint pain", "बुखार", "डेंगू"]],
  ["typhoid", "Typhoid Fever (admission)", "General Medicine", "treatment", 22000, 4, "medical", ["fever", "stomach pain", "बुखार", "टाइफाइड"]],
  ["diabetes-mgmt", "Diabetes Management (annual)", "Endocrinology", "treatment", 15000, 0, "medical", ["thirst", "frequent urination", "sugar", "मधुमेह"]],
  ["asthma", "Asthma Exacerbation Care", "Pulmonology", "treatment", 20000, 2, "medical", ["wheezing", "breathlessness", "cough", "दमा", "सांस फूलना"]],
  ["tb", "Tuberculosis Treatment (course)", "Pulmonology", "treatment", 35000, 0, "medical", ["persistent cough", "night sweats", "weight loss", "टीबी"]],
  ["pneumonia", "Pneumonia (admission)", "Pulmonology", "treatment", 45000, 5, "medical", ["fever", "cough", "breathlessness", "निमोनिया"]],
  ["kidney-stone", "Kidney Stone Removal (URS/Laser)", "Urology", "procedure", 90000, 2, "surgery", ["flank pain", "blood in urine", "kidney", "पथरी", "पेशाब में खून"]],
  ["appendectomy", "Appendectomy (Laparoscopic)", "General Surgery", "procedure", 75000, 3, "surgery", ["right abdominal pain", "appendix", "अपेंडिक्स"]],
  ["hernia", "Hernia Repair", "General Surgery", "procedure", 70000, 2, "surgery", ["hernia", "groin swelling", "हर्निया"]],
  ["fracture", "Fracture Fixation", "Orthopedics", "procedure", 80000, 4, "surgery", ["fracture", "broken bone", "फ्रैक्चर", "हड्डी"]],
  ["knee-replace", "Total Knee Replacement", "Orthopedics", "procedure", 280000, 6, "surgery", ["knee pain", "arthritis", "घुटने का दर्द"]],
  ["angioplasty", "Angioplasty (1 stent)", "Cardiology", "procedure", 260000, 3, "surgery", ["chest pain", "heart attack", "दिल का दौरा"]],
  ["cabg", "Bypass Surgery (CABG)", "Cardiology", "procedure", 450000, 9, "surgery", ["chest pain", "heart blockage"]],
  ["delivery-normal", "Normal Delivery", "Gynecology", "procedure", 45000, 2, "surgery", ["pregnancy", "delivery", "गर्भावस्था", "प्रसव"]],
  ["delivery-csection", "C-Section Delivery", "Gynecology", "procedure", 95000, 4, "surgery", ["pregnancy", "delivery", "प्रसव"]],
  ["cataract", "Cataract Surgery (per eye)", "Ophthalmology", "procedure", 40000, 0, "surgery", ["blurred vision", "cataract", "धुंधला दिखना", "मोतियाबिंद"]],
  ["stroke", "Stroke Care (admission)", "Neurology", "treatment", 200000, 8, "medical", ["facial droop", "slurred speech", "paralysis", "लकवा"]],
  ["dialysis", "Dialysis (per session)", "Nephrology", "treatment", 3000, 0, "medical", ["kidney failure", "swelling", "डायलिसिस"]],
  ["skin-consult", "Dermatology Consultation", "Dermatology", "consultation", 900, 0, "consult", ["rash", "itching", "skin", "खुजली", "त्वचा"]],
  ["ent-consult", "ENT Consultation", "ENT", "consultation", 900, 0, "consult", ["ear pain", "sore throat", "sinus", "कान दर्द", "गला"]],
  ["peds-consult", "Pediatrician Consultation", "Pediatrics", "consultation", 800, 0, "consult", ["child fever", "baby", "बच्चे"]],
];

const CITIES = [
  ["New Delhi", "Delhi", 1, 28.6139, 77.209], ["Mumbai", "Maharashtra", 1, 19.076, 72.8777], ["Bengaluru", "Karnataka", 1, 12.9716, 77.5946],
  ["Lucknow", "Uttar Pradesh", 2, 26.8467, 80.9462], ["Indore", "Madhya Pradesh", 2, 22.7196, 75.8577], ["Nagpur", "Maharashtra", 2, 21.1458, 79.0882],
  ["Patna", "Bihar", 2, 25.5941, 85.1376], ["Jaipur", "Rajasthan", 2, 26.9124, 75.7873], ["Ranchi", "Jharkhand", 2, 23.3441, 85.3096],
  ["Gorakhpur", "Uttar Pradesh", 3, 26.7606, 83.3732], ["Kota", "Rajasthan", 3, 25.2138, 75.8648], ["Dehradun", "Uttarakhand", 3, 30.3165, 78.0322],
];
const ALL = ["General Medicine", "Pediatrics", "Gynecology", "Orthopedics", "Cardiology", "Neurology", "Pulmonology", "Urology", "General Surgery", "Ophthalmology", "ENT", "Dermatology", "Nephrology", "Endocrinology", "Oncology"];
// [name suffix, kind, type, specialties, services, emergency, rating, accreditation]
const TEMPLATES = [
  ["District Government Hospital", "hospital", "government", ALL.slice(0, 9), ["24x7 emergency", "Blood bank", "Free medicines", "Ambulance"], true, 3.6, null],
  ["Medical College Hospital", "hospital", "government", ALL, ["24x7 emergency", "ICU", "Dialysis", "Blood bank", "Trauma centre", "Cancer care"], true, 4.0, "NABH"],
  ["City Care Multispeciality Hospital", "hospital", "private", [...ALL.slice(0, 10), "Oncology"], ["24x7 emergency", "ICU", "Pharmacy", "Cancer care", "Ambulance", "Cashless insurance"], true, 4.2, "NABH"],
  ["Sunrise Heart & Neuro Institute", "hospital", "corporate", ["Cardiology", "Neurology", "Orthopedics", "Nephrology", "Pulmonology", "General Surgery", "Oncology"], ["24x7 emergency", "ICU", "Cancer care", "Cath lab", "Dialysis", "Cashless insurance", "International patient desk"], true, 4.6, "NABH, JCI"],
  ["Lifeline Diagnostics Centre", "diagnostic", "private", ["Pathology", "Radiology"], ["MRI", "CT", "X-Ray", "Ultrasound", "Home sample collection"], false, 4.1, "NABL"],
  ["Community Health Clinic", "clinic", "private", ["General Medicine", "Pediatrics", "Dermatology", "ENT"], ["OPD", "Pharmacy"], false, 3.9, null],
];
const FIRST = ["Anil", "Sunita", "Rajesh", "Meera", "Vikram", "Priya", "Sanjay", "Neha", "Arvind", "Kavita", "Imran", "Deepa"];
const LAST = ["Sharma", "Verma", "Singh", "Patel", "Gupta", "Khan", "Iyer", "Reddy", "Mishra", "Das"];
const rnd = (a, i) => a[i % a.length];

// Adds the 6 facility templates (+3 doctors each) for one city. Returns the running counter used for deterministic jitter.
async function addCity(pool, [city, state, tier, lat, lng], n0 = 0) {
  let n = n0;
  for (const [i, [suffix, kind, type, spec, services, em, rating, acc]] of TEMPLATES.entries()) {
    n++;
    const jl = (((n * 37) % 100) - 50) / 1500; // small deterministic offset so markers do not overlap
    const r = await pool.query(
      `INSERT INTO hospitals(name,kind,city,state,tier,type,lat,lng,specialties,services,rating,accreditation,emergency,beds_available,verified,address)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,$15) RETURNING id`,
      [`${city} ${suffix}`, kind, city, state, tier, type, lat + jl, lng - jl, spec, services, Math.min(5, +(rating + (((n * 7) % 5) - 2) / 10).toFixed(1)), acc, em, em ? 5 + ((n * 13) % 40) : null, `${city} (demo address)`]);
    if (kind !== "diagnostic")
      for (let d = 0; d < 3; d++) {
        const s = spec[(d + i) % spec.length];
        await pool.query("INSERT INTO doctors(hospital_id,name,specialty,experience_years,fee,languages) VALUES($1,$2,$3,$4,$5,$6)", [
          r.rows[0].id, `Dr. ${rnd(FIRST, n + d)} ${rnd(LAST, n * 3 + d)} (demo)`, s, 5 + ((n + d * 5) % 25),
          Math.round((type === "government" ? 50 : type === "private" ? 500 : 900) * (tier === 1 ? 1.2 : tier === 2 ? 1 : 0.8)),
          ["English", "Hindi"]]);
      }
  }
  return n;
}

module.exports = async function seed(pool) {
  for (const [slug, name, specialty, category, base, stay, comp, symptoms] of T)
    await pool.query(
      "INSERT INTO treatments(slug,name,specialty,category,base_cost,stay_days,components,symptoms) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING",
      [slug, name, specialty, category, base, stay, JSON.stringify(COMP[comp]), symptoms]);

  let n = 0;
  for (const c of CITIES) n = await addCity(pool, c, n);
  // synthetic "crowd-reported" bills so the calibration model has something to learn from; flagged synthetic
  const tr = (await pool.query("SELECT id,base_cost FROM treatments")).rows;
  const tm = { 1: 1, 2: 0.75, 3: 0.6 }, ym = { government: 0.15, private: 0.7, corporate: 1.1 };
  let seedv = 42; const rand = () => ((seedv = (seedv * 16807) % 2147483647) / 2147483647);
  for (const t of tr) for (let k = 0; k < 6; k++) {
    const tier = 1 + Math.floor(rand() * 3), type = ["government", "private", "corporate"][Math.floor(rand() * 3)];
    const amt = Math.round(t.base_cost * tm[tier] * ym[type] * (0.85 + rand() * 0.5));
    await pool.query("INSERT INTO bill_reports(treatment_id,tier,hospital_type,amount,synthetic) VALUES($1,$2,$3,$4,true)", [t.id, tier, type, amt]);
  }
  console.log("Seeded treatments, hospitals, doctors, synthetic bills.");
};

// cities added after the first release (insights.js adds them to an existing database)
module.exports.EXTRA_CITIES = [
  ["Bhopal", "Madhya Pradesh", 2, 23.2599, 77.4126], ["Pune", "Maharashtra", 1, 18.5204, 73.8567], ["Hyderabad", "Telangana", 1, 17.385, 78.4867],
  ["Chennai", "Tamil Nadu", 1, 13.0827, 80.2707], ["Kolkata", "West Bengal", 1, 22.5726, 88.3639], ["Ahmedabad", "Gujarat", 1, 23.0225, 72.5714],
  ["Raipur", "Chhattisgarh", 2, 21.2514, 81.6296], ["Varanasi", "Uttar Pradesh", 3, 25.3176, 82.9739],
];
module.exports.addCity = addCity;
module.exports.ONCOLOGY = [
  ["chemo-cycle", "Chemotherapy (per cycle)", "Oncology", "treatment", 35000, 1, "medical", ["cancer", "chemotherapy", "कैंसर", "कीमोथेरेपी"]],
  ["radiotherapy", "Radiotherapy (full course)", "Oncology", "treatment", 180000, 0, "medical", ["cancer", "radiation", "tumour", "कैंसर", "रेडिएशन"]],
  ["breast-cancer", "Breast Cancer Surgery + Therapy", "Oncology", "procedure", 450000, 5, "surgery", ["breast lump", "breast cancer", "स्तन कैंसर", "गांठ"]],
  ["oral-cancer", "Oral Cancer Surgery", "Oncology", "procedure", 400000, 6, "surgery", ["mouth ulcer", "oral cancer", "मुंह का कैंसर", "तंबाकू"]],
  ["cervical-cancer", "Cervical Cancer Treatment", "Oncology", "procedure", 350000, 5, "surgery", ["cervical cancer", "bleeding", "बच्चेदानी का कैंसर"]],
  ["lung-cancer", "Lung Cancer Treatment (first line)", "Oncology", "treatment", 600000, 4, "medical", ["lung cancer", "persistent cough", "फेफड़ों का कैंसर"]],
  ["colorectal-cancer", "Colorectal Cancer Surgery", "Oncology", "procedure", 500000, 7, "surgery", ["colon cancer", "blood in stool", "आंत का कैंसर"]],
  ["pet-ct", "PET-CT Scan", "Oncology", "diagnostic", 25000, 0, "diag", ["cancer staging", "tumour", "कैंसर जांच"]],
];
module.exports.COMP = COMP;
module.exports.EXTRA_TESTS = [
  ["thyroid", "Thyroid Profile (T3, T4, TSH)", "Pathology", "diagnostic", 700, 0, "diag", ["thyroid", "weight gain", "थायराइड"]],
  ["lft", "Liver Function Test (LFT)", "Pathology", "diagnostic", 800, 0, "diag", ["jaundice", "liver"]],
  ["kft", "Kidney Function Test (KFT)", "Pathology", "diagnostic", 800, 0, "diag", ["kidney", "swelling"]],
  ["vitd", "Vitamin D (25-OH)", "Pathology", "diagnostic", 1200, 0, "diag", ["fatigue", "bone pain", "विटामिन डी"]],
  ["urine", "Urine Routine & Microscopy", "Pathology", "diagnostic", 250, 0, "diag", ["burning urination", "uti"]],
  ["dengue-ns1", "Dengue NS1 Antigen", "Pathology", "diagnostic", 900, 0, "diag", ["fever", "dengue", "डेंगू"]],
  ["widal", "Widal / Typhoid Test", "Pathology", "diagnostic", 400, 0, "diag", ["fever", "typhoid", "टाइफाइड"]],
  ["echo", "2D Echo (Heart Ultrasound)", "Cardiology", "diagnostic", 2500, 0, "diag", ["chest pain", "heart"]],
  ["tmt", "TMT (Stress Test)", "Cardiology", "diagnostic", 2200, 0, "diag", ["chest pain", "heart"]],
  ["hb", "Hemoglobin (Hb)", "Pathology", "diagnostic", 150, 0, "diag", ["anemia", "weakness"]],
];
