# NuroCare: pricing model and how to pitch it

This is a working proposal, not a finished business plan. The prices are hypotheses to test with real users. The unit costs below are assumptions: replace them with the real per-minute costs from the Sarvam and Gemini invoices before you rely on a margin.

## 1. Who pays, and who uses it

The patient in a Tier 2 or Tier 3 town is the user we care about most, but is the weakest payer. The person who pays more easily is often **someone else who worries about that patient**. So the model separates the user from the buyer.

| Segment | User | Buyer | Why they pay | Priority |
| --- | --- | --- | --- | --- |
| Families (B2C) | Elderly parent or patient in a smaller town | Adult child in a metro or abroad | Peace of mind: a daily check-in call, medicine reminders, someone to call if there is no answer | 1 |
| Individual patients (B2C) | The patient | The patient | Voice help in their language, report explanations | 3 (mostly free) |
| Clinics and hospitals (B2B) | Their patients | The clinic | Fewer missed appointments and follow-ups, and a verified profile where patients compare | 2 |
| Employers, insurers, TPAs (B2B) | Employees and members, and their parents | HR or the benefits team | Healthier members, lower claims, a benefit people actually use | 4 |
| NGOs, CSR and health missions (B2B/G) | Beneficiaries | Funder or programme | Reach and follow-up at low cost, in local languages | 4 |

Recommended order: start with **families** (fastest to test, no sales cycle) and **three or four clinics** (proof and data). Employers, insurers and programmes come after there are numbers to show.

## 2. The plans (all prices in rupees)

### Families (GST included)

| | Free | Plus | Family Care |
| --- | --- | --- | --- |
| Monthly | 0 | 199 | 449 |
| Yearly | 0 | 1,999 (about 167 a month) | 4,499 (about 375 a month) |
| Yearly saving | | about 16% | about 16% |
| For | Planning care and costs | One person who wants voice help and a daily reminder | Children caring for parents from far away |
| Cost estimator, hospital comparison, find a doctor, text assistant, emergency help, expense calendar | yes | yes | yes |
| Report summaries | 3 a month | unlimited, with history and comparisons | unlimited |
| Voice assistant | 15 min | 120 min | 300 min |
| Medicine reminder calls | none | 1 a day | up to 4 a day |
| Safety check-in calls and emergency contact | none | none | every 12 or 24 hours |
| Support | community | email | priority |

Rules that protect trust: emergency features are always free, hospitals can never buy a better rank, no ads, no selling data.

### Organisations (before GST)

| Plan | Price | What it is |
| --- | --- | --- |
| Clinic Connect | 2,999 a month per location. First 3 months free for the first 10 clinics | Verified profile, appointment and follow-up reminder calls (300 a month, extra calls 4 each), data shown the way patients compare |
| Hospital Pro | 14,999 a month per hospital | Everything above, 2,000 follow-up calls a month (for example after discharge), dashboard of answers and call-backs, export |
| Employers, insurers, programmes | From 149 per member a year, minimum 500 members. Pilot: 49,999 for 500 members for 3 months | Voice help and reminders in the member's language, a monthly wellbeing call, safety check-ins for seniors, an anonymous summary report |
| NGOs and health missions | Custom, funded by grant or CSR, per beneficiary | Same as above, with field-worker onboarding |

The pilot features for organisations are not all built yet (verified profile, appointment inbox, dashboard). Agree what is included in writing before a pilot starts.

## 3. Does the money work? (assumptions to verify)

Assumed costs: an outbound AI phone call about 3 rupees a minute all-in (telephony, speech and language model), the voice assistant about 2 rupees a minute, a report summary about 1.5 rupees, 18% GST included in family prices, 2.5% payment fee. A reminder call lasts about 0.5 minute and a check-in call about 0.5 to 0.75 minute.

| Per paying user a month | Plus (199) | Family Care (449) |
| --- | --- | --- |
| Price without GST and payment fee | about 164 | about 369 |
| Reminder calls (typical use) | 1 a day: about 45 | 2 a day: about 90 |
| Check-in calls (typical use) | none | 1 to 2 a day: about 90 |
| Voice assistant (typical use, a quarter of the cap) | 30 min: about 60 | 75 min: about 150 (but real use is usually lower) |
| Report summaries | about 9 | about 9 |
| **Cost to serve (typical)** | **about 94 to 115** | **about 250 to 340** |
| **Gross margin (typical)** | **about 30 to 40%** | **about 10 to 30%** |

What this says:

- **Phone calls are the cost.** Everything that makes Family Care valuable is also what makes it expensive. The levers are call length (keep calls short), usage caps, a better per-minute rate from Sarvam at volume, and yearly billing.
- **The margin is thin before volume.** Treat the first 200 paying users as a pricing experiment, not a profit centre.
- **Organisations are the better margin.** A clinic with 300 calls a month costs us about 450 rupees in calls against 2,999 in revenue, so about 80% gross margin on calls before support.
- **Fixed costs** are small: the Render Starter plan (about 600 rupees a month) must stay on, because the call schedulers run inside it, and Neon is cheap at this size.

Before launch: put per-user monthly caps in the code (voice minutes and calls). They are not enforced today, and without them one heavy user can cost more than they pay.

## 4. How to pitch each client

### Families: "Someone calls your parents every day, so you do not have to worry."
- **Opening:** "Your parents live in Bhopal and you work in Bengaluru. NuroCare calls them every morning in Hindi, asks how they are and whether they took their medicines. If they do not pick up three times, it calls you."
- **Proof to show:** the live demo of the call, the emergency contact call, and the summary of every check-in.
- **Objections:** "My parents will not talk to a machine" (the voice is warm, in their language, and the call is two minutes; start with a trial week). "Is it a replacement for a doctor?" (no, and it says so: it never diagnoses or names medicines).
- **How to reach them:** WhatsApp groups of NRIs and metro professionals, community and alumni groups, local doctors who see elderly patients, and word of mouth from the first 20 families.
- **Success metric:** share of check-in calls answered, number of times an emergency contact was called, and renewal after the free period.

### Clinics and hospitals: "Fewer missed follow-ups, and patients can find you for the right reasons."
- **Opening:** "Patients skip follow-ups and tests. NuroCare calls them in their language to remind them, and tells you who did not answer. You show up in a place where patients compare cost and results."
- **Proof to show:** a pilot with your own patient list, and the call report after one month.
- **Objections:** "Will you rank us lower if we do not pay?" (no: rank is never for sale, and that is why patients trust the page). "We have no IT staff" (setup is one spreadsheet of patients and appointment times).
- **How to reach them:** direct visits to owners of multi-doctor clinics and small hospitals in Tier 2 towns, local medical associations, diagnostic lab chains.
- **Success metric:** drop in no-shows, share of follow-up calls answered, patients who book again.

### Employers and insurers (later): "A health benefit your people actually use, for them and their parents."
- **Opening:** "Members get voice help in their own language and a monthly wellbeing call. You get an anonymous report on what members ask and where follow-ups are missed."
- **Proof to show:** the clinic pilot numbers and the privacy design (consent first, no health details in reports).
- **How to reach them:** HR and benefits heads, wellness vendors, TPAs. Expect a long sales cycle, so do not wait on them.

### NGOs, CSR and health missions (later): "Follow-up at scale, in the beneficiary's language, at a few rupees a month."
- **Opening:** "A field worker enrols a patient. NuroCare keeps calling for reminders and tells the worker who needs a visit."
- **How to reach them:** programme managers at NGOs and the district health office, through a CSR partner. Fund it with grants, not with the patients.

## 5. What to do in the next 90 days

1. **Weeks 1 to 3:** put the pricing page live with the waitlist and pilot form (already built). Collect the requests in the `leads` table. Add voice-minute and call caps per user.
2. **Weeks 2 to 6:** get 20 families to use Family Care free for a month. Measure answered calls and ask: would you pay 449?
3. **Weeks 3 to 8:** run 3 to 4 clinic pilots with a real patient list. Write down no-show numbers before and after.
4. **Week 6:** compare real call costs with the assumptions above and fix the prices.
5. **Weeks 8 to 12:** turn on billing (Razorpay or Cashfree) for Plus and Family Care, and take the best clinic result to the first employer or insurer.

## 6. Where the requests go

The pricing page saves waitlist and pilot requests in the `leads` table (name, organisation, email or mobile, message, consent). Admins can read them at `GET /api/admin/leads`. There is no payment system yet: nobody is charged, and the page says so.
