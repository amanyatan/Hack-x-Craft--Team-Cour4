# Hack-x-Craft--Team-Cour4
AI-Powered Smart Healthcare Navigator &amp; Intelligent Medical Cost Optimization Platform 

## Structure
- `frontend/` – Next.js app (`npm i && npm run dev`, port 3000)
- `backend/` – Node.js/Express REST API (`npm i && npm start`, port 5000)

Frontend calls the backend via `NEXT_PUBLIC_API_URL` (default `http://localhost:5000`).

## Deployment

The website goes on Vercel, the API on Render, the data on Neon. The architecture, settings and steps are in [DEPLOYMENT.md](DEPLOYMENT.md); the settings files are `frontend/vercel.json` and `render.yaml`.
