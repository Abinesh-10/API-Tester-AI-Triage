# API Security Scanner with AI Triage

A full-stack tool that runs **real HTTP-based security probes** against a live API
target and surfaces findings through a forensic dashboard, with an LLM layer that
reads raw findings and writes severity reasoning + remediation. Findings can be
exported as a VAPT-style PDF report.

Every finding originates from an actual request/response pair against a real
running target. There is **no mock data, no seeded findings, and no hardcoded
"vulnerability found" results** anywhere in the codebase. The LLM never invents
findings — it only explains findings that already carry captured HTTP evidence.

---

## Ethics & usage boundary

This tool sends adversarial traffic (missing-auth replays, malformed payloads,
cross-account access attempts, JWT cracking). Running it against a system you do
not own or are not explicitly authorised to test is very likely illegal and is
not the purpose of this project.

**Only ever point this tool at:**

1. Applications you personally own and operate, or
2. Deliberately-vulnerable practice targets (OWASP Juice Shop is the primary
   demo target, shipped in `docker-compose.yml`).

There is intentionally no convenience feature for scanning arbitrary third-party
production APIs. You are responsible for the targets you configure.

---

## Architecture

```
backend/                Node.js + Express + TypeScript
  src/scanEngine/       Real HTTP probes — the part that must never be faked
  src/triage/           Anthropic API layer — explains real findings only
  src/report/           PDF generation (pdf-lib)
  src/db/               PostgreSQL schema + access
frontend/               React + TypeScript + Vite + Tailwind + Framer Motion
```

The separation between **discovery** (`scanEngine/`) and **explanation**
(`triage/`) is enforced in the module structure: the scan engine writes findings
with evidence; the triage layer only reads findings that already exist and
attaches reasoning. The triage layer has no path to create a finding.

### Real checks performed

| Check | What it actually does |
|-------|------------------------|
| Broken auth | Replays each authenticated request with the `Authorization` header stripped; compares status/body to the authenticated baseline. |
| IDOR | Logs in as two real test accounts (A and B), then attempts to read User B's resource with User A's token. Flags only if B's data returns. |
| Verbose error leakage | Sends malformed payloads (broken JSON, wrong types, oversized strings) and inspects responses for stack traces, SQL fragments, internal paths. |
| Security headers | Audits `Content-Security-Policy`, `X-Content-Type-Options`, `Strict-Transport-Security`, `Access-Control-Allow-Origin: *` on sensitive routes, etc. |
| JWT weakness | Decodes JWTs in use, flags `alg: none`, and attempts a real HS256 crack against a small known-weak-secret wordlist (succeeds or fails for real). |

Every finding stores the exact request sent, the exact response received, a
timestamp, and which check triggered it.

---

## Prerequisites

- Node.js 18+ (uses the built-in `fetch`)
- Docker (for Postgres and the Juice Shop target)
- An Anthropic API key (for the triage layer only — scanning works without it)

---

## Quick start

### 1. Start Postgres and the Juice Shop target

```bash
docker compose up -d
```

Wait until Juice Shop is reachable at <http://localhost:3000> and Postgres is
healthy.

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env        # then edit .env: set ANTHROPIC_API_KEY for triage
npm run migrate             # creates tables in Postgres
npm run dev                 # API on http://localhost:4000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # UI on http://localhost:5173
```

### 4. Run a scan against Juice Shop

The migration seeds **a target configuration only** (base URL + endpoint list +
two test-account credentials for Juice Shop) — it seeds **no findings**. Open the
UI, select the Juice Shop target, and start a scan. Findings appear as the engine
gets real responses. Open a finding to view its raw evidence and (if an API key
is configured) request AI triage. Export the scan as a PDF from the scan view.

> The two Juice Shop test accounts are auto-registered by the scan engine on
> first run via Juice Shop's public registration endpoint — no manual setup.

---

## Configuration

Backend `.env` (see `backend/.env.example`):

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres connection string |
| `ANTHROPIC_API_KEY` | Enables the triage layer. Without it, scanning + evidence still work; triage endpoints return a clear "not configured" error. |
| `ANTHROPIC_MODEL` | Defaults to `claude-opus-4-8`. |
| `PORT` | Backend port (default 4000). |
| `FRONTEND_ORIGIN` | CORS allow-origin (default `http://localhost:5173`). |

---

## Scripts

Backend:
- `npm run dev` — start API with reload
- `npm run migrate` — apply `src/db/schema.sql`
- `npm run build` / `npm start` — compile and run

Frontend:
- `npm run dev` — Vite dev server
- `npm run build` — type-check and production build
- `npm run preview` — preview the production build

---

## Notes on "no mock data"

- The scan engine only writes a finding when a real response satisfies the
  check's condition. Preconditions that aren't met (e.g. no auth configured)
  produce a recorded *skip*, never a fabricated finding.
- Dashboard counts, severity charts, and the PDF are all computed from rows the
  engine actually wrote.
- The triage module is given real evidence and asked to reason about it; it
  cannot add findings to the database.
