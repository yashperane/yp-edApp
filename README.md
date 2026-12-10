# CodeVerify

Socratic C-Programming Tutor and Viva Checker for a BCA first-year lab. Students get bilingual logic hints with **no C code**, then prove they understand their own program with 3 code-specific MCQs. A 3/3 score issues a printable verification receipt. Professors review everything at `/admin`.

## Folder structure

```text
yp-edApp/
├── README.md
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── server.js
│   └── src/
│       ├── config/db.js
│       ├── middleware/adminAuth.js
│       ├── middleware/rateLimit.js
│       ├── models/HintCache.js
│       ├── models/Submission.js
│       ├── models/VivaSession.js
│       ├── routes/admin.js
│       ├── routes/hints.js
│       ├── routes/viva.js
│       ├── services/gemini.js
│       └── utils/cValidator.js
│       └── utils/normalize.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vercel.json
    ├── vite.config.js
    └── src/
        ├── api.js
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── problems.js
        └── components/
            ├── AdminDashboard.jsx
            ├── CodeEditor.jsx
            ├── HintTutor.jsx
            ├── ReceiptModal.jsx
            └── VivaChecker.jsx
```

## Local run (5 minutes)

1. Create a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster, allow `0.0.0.0/0`, and copy the connection string.
2. Create a free [Gemini API key](https://aistudio.google.com/app/apikey).
3. Backend:

```bash
cd backend
copy .env.example .env
```

Fill `.env`, then:

```bash
npm install
npm run dev
```

4. Frontend:

```bash
cd frontend
copy .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. Professor dashboard: `http://localhost:5173/admin`.

## Lab-scale Gemini free-tier design

- Hint responses are cached in memory and MongoDB by a normalized problem title, so 30 leap-year requests cost **one** Gemini call.
- All Gemini calls share a **concurrency-1 queue** plus **429 retries** at 2s → 4s → 8s.
- Per IP + roll number + route rate limit: **30 seconds**.
- Empty / non-C / <3-line submissions are rejected **before** Gemini is called.
- Viva answer keys stay in MongoDB (`VivaSession`, 15-minute TTL) and are scored only at `POST /api/verify-answers`.

## API keys and database contents

### Gemini API key

Create a key in Google AI Studio, then set `GEMINI_API_KEY` only on the Render backend. Never put it in `VITE_*` variables or commit it to GitHub. `GEMINI_MODEL` should normally remain `gemini-2.5-flash-lite`.

### MongoDB Atlas

Create a database user and set its URI as `MONGODB_URI` on Render. In Network Access, `0.0.0.0/0` is simple for a demo, but restrict it if a fixed backend IP is available.

The database stores:

| Collection | Stored data | Purpose |
| --- | --- | --- |
| `HintCache` | normalized problem title, problem title, generated English/Marathi hints | Reuse Gemini hints and reduce API usage |
| `VivaSession` | session ID, student name, roll number, assignment title, submitted code, questions, answer keys, consumed flag, expiry | Run and validate a 15-minute viva |
| `Submission` | student name, roll number, assignment title, submitted code, score, verification time, unique receipt ID | Professor records and CSV export |

The database does not store the Gemini API key or MongoDB password. The browser receives only public viva questions, never `correctIndex`; answer keys remain server-side. `VivaSession` documents expire through MongoDB TTL after 15 minutes. Only submissions with a 3/3 score are written to `Submission`.

## Deploy in under 15 minutes

### A. MongoDB Atlas

Create a free M0 cluster, database user, and network access `0.0.0.0/0`. Connection string example:

`mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/codeverify?retryWrites=true&w=majority`

### B. Backend on Render (or Railway)

1. Push this repo to GitHub.
2. [Render](https://render.com) → New Web Service → this repo.
3. Root directory: `backend`
4. Build: `npm install`
5. Start: `npm start`
6. Environment:

```text
PORT=5000
MONGODB_URI=mongodb+srv://...
GEMINI_API_KEY=...
ADMIN_PASSWORD=a-long-secret
FRONTEND_ORIGIN=https://your-app.vercel.app
GEMINI_MODEL=gemini-2.5-flash-lite
```

Railway is the same variables with start command `npm start` in `backend`.

Copy the public API URL, for example `https://codeverify-api.onrender.com`.

### C. Frontend on Vercel

1. [Vercel](https://vercel.com) → Add Project → this repo.
2. Root directory: `frontend`
3. Framework preset: Vite
4. Environment:

```text
VITE_API_URL=https://codeverify-api.onrender.com
```

5. Deploy. Then set backend `FRONTEND_ORIGIN` to the Vercel URL and restart the API.

### D. First lab checklist

- Open the student page and generate hints for Leap Year (second student should see a cache hit).
- Paste a real C program, complete viva, print the receipt.
- Log into `/admin`, search a roll number, open the code modal, export CSV.

## API map

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/hints` | Socratic JSON hints (cached) |
| POST | `/api/viva/start` | Validate C code, create 15-min viva session |
| POST | `/api/verify-answers` | Score answers on the server, save 3/3 receipts |
| POST | `/api/admin/login` | Check `x-admin-password` |
| GET | `/api/admin/submissions` | Filter verified records |
| GET | `/api/admin/export.csv` | CSV download |
