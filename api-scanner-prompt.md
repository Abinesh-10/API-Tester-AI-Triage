# Project Brief: API Security Scanner with AI Triage

## What we're building

A full-stack tool that performs real HTTP-based security probes against a live API target (OWASP Juice Shop or another intentionally-vulnerable practice app) and surfaces findings through a dashboard, with an LLM layer that reads raw findings and writes severity reasoning + remediation. Output culminates in an exportable PDF report formatted like a real VAPT deliverable (exec summary, findings table, evidence, remediation).

This is NOT a simulation. Every finding must come from an actual HTTP request/response pair against a real running target. No hardcoded "vulnerability found" results. No mock data anywhere, at any layer.

## Problem this solves

Manual API pentesting repeats the same checklist (OWASP API Security Top 10) by hand every time. This automates the repetitive 80% — broken auth, IDOR, verbose error leakage, missing security headers, weak JWTs — so a human only needs to investigate the interesting 20%. It is a triage accelerant, not a pentester replacement.

## Hard scope boundary

This tool only ever targets:
- The user's own deployed applications, OR
- Deliberately vulnerable practice targets (OWASP Juice Shop is the primary demo target)

No feature should make it easy or tempting to point this at a third-party production API. Mention this boundary in the README as an explicit ethics/usage section.

## Functional spec

### 1. Target intake
- Accept either: a base URL + OpenAPI/Postman spec upload, OR a base URL with manual endpoint entry if no spec is available.
- Store target config in DB (Postgres).

### 2. Scan engine (the real core — build this first, it's the part that must never be faked)
For each known endpoint, run real checks:
- **Broken auth**: strip Authorization header, resend request, compare response code/body against authenticated baseline.
- **IDOR**: using two real test accounts created on the target (User A, User B), attempt to access User B's resource using User A's token. Flag if data returns.
- **Verbose error leakage**: send malformed payloads (bad types, oversized strings, broken JSON), inspect responses for stack traces, SQL fragments, internal file paths.
- **Security header audit**: check for missing/misconfigured `Content-Security-Policy`, `X-Content-Type-Options`, `Access-Control-Allow-Origin: *` on sensitive routes, etc.
- **JWT weakness checks**: decode any JWT in use, flag `alg: none`, attempt crack against a small known-weak-secret wordlist (this either succeeds or fails for real — no faked cracks).

Every finding must store: the exact request sent, the exact response received, timestamp, and which check triggered it. This evidence is what gets shown in the dashboard and exported in the report — never a synthesized description.

### 3. AI triage layer
- Backend sends batches of raw findings (with evidence) to the Anthropic API.
- LLM writes: severity assessment with reasoning, plain-English explanation of the risk, concrete remediation steps.
- LLM does NOT generate findings — it only explains findings that already have real evidence attached. Make this separation explicit in code structure (e.g. `scanEngine/` vs `triage/` as clearly separate modules).

### 4. Dashboard
- List of scans, severity-sorted findings per scan, evidence viewer (raw request/response), LLM-generated explanation per finding.

### 5. Report export
- Generate a PDF formatted like a real VAPT report: exec summary, methodology, findings table with CVSS-style scoring, evidence appendix, remediation summary.

## Stack
- Backend: Node.js + Express + TypeScript
- Frontend: React + TypeScript + Vite
- DB: PostgreSQL
- AI: Anthropic API (Claude) for the triage layer only
- PDF generation: real library (e.g. Puppeteer-to-PDF or pdf-lib), not a static template image

## Weekend milestone plan
- **Day 1 AM**: Project scaffold, DB schema, target intake, get Juice Shop running locally (Docker), confirm scan engine can hit it and get real responses.
- **Day 1 PM**: Build out 3-4 core checks (auth bypass, IDOR, header audit, error leakage) against real Juice Shop responses. Store evidence in DB.
- **Day 2 AM**: JWT checks, dashboard UI to view findings + evidence.
- **Day 2 PM**: AI triage integration, PDF report export, README with ethics/usage boundary, final pass.

If time runs short, cut JWT checks and PDF export before cutting the evidence-capture quality of the other checks — real evidence on fewer checks beats fake polish on more.

---

# Design Directive — Anti-Default Mode (read this before writing any UI code)

This must look like a forensic security tool a real pentester would use — not a generated SaaS landing page. The following AI-default patterns are hard-forbidden.

## Forbidden colors
- Purple→blue→pink gradients, indigo-500/600, violet, fuchsia
- Glassmorphism (backdrop-blur on translucent cards)
- Pure #000 / pure #FFF as primaries
- Aurora/mesh/blob gradient backgrounds, animated noise overlays as decoration
- Neon-on-black cyberpunk HUD look (already used in a prior project — do not repeat)
- Stamp/paper/ink editorial look (already used in a prior project — do not repeat)

## Required palette direction for THIS project
Build a new identity not reused elsewhere: lean into **clinical/lab-report aesthetic** — think evidence logs, chain-of-custody documentation, redacted case files. Suggested direction (adjust but keep the spirit): off-white/bone paper background (`#F2F0EB` or similar) OR a cold clinical gray-blue dark mode (`#1A1D21` base, not slate/zinc default) with a single severity-coded accent system (e.g. amber/rust for medium, deep red for critical, muted teal for info/safe) — chosen deliberately, not pulled from Tailwind defaults.

## Forbidden typography
- Inter, Poppins, Montserrat, Roboto, DM Sans as headline face
- Two near-identical sans-serifs paired together
- Gradient text
- Sora, IBM Plex Sans/Mono, Chakra Petch, Space Mono, Space Grotesk, JetBrains Mono (all used in prior projects — pick fonts NOT in this list)

## Required typography for THIS project
Pick a genuinely distinct pairing not used before, e.g.: a slab serif or typewriter-influenced display face (evidence-log feel) + a clean technical mono for data/code. Consider: **Fraunces or Newsreader** (only if not already used elsewhere) is overused — instead try **Source Serif 4** or **Lora** for headers paired with **Berkeley Mono / Cousine / Red Hat Mono** for data tables and request/response viewers. Confirm final choice isn't a repeat before locking in.

## Forbidden layout
- Centered hero, three-column feature grid with icon-in-rounded-square
- Bento grids, logo marquees, "by the numbers" counters
- Card grids with rounded-2xl/3xl corners and soft shadows everywhere
- Sticky blurring nav

## Required layout for THIS project
Dashboard-first, not landing-page-first — this is a tool, not a product page. Think: dense data tables, monospace evidence panels, sharp/square corners (not rounded), a left-rail navigation like an actual security console, findings displayed like case files with reference numbers. Asymmetric where it helps scanning density, not for decoration.

## Forbidden motion
- fade-in-up on scroll for every element, hover:scale-105 everywhere, typewriter hero text, floating decorative shapes

## Required motion for THIS project
Animate only functional state changes: scan progress, finding severity reveal, evidence panel expand/collapse. Use restrained, fast easing — this is a tool people use under time pressure, not a marketing site. Respect `prefers-reduced-motion`.

## Icons & other rules
- Lucide icons only, no emoji anywhere (code, UI, copy, commits)
- No mock/seeded data anywhere — every number, every finding, every chart must come from real computed/fetched data
- `font-700`/`font-600` are not valid Tailwind utilities by default — register explicit font weights in `tailwind.config.js` or use `font-bold`/`font-semibold`
- Framer Motion for any animation, no GSAP/Lottie
- Deliver as a complete repo structure runnable with `npm install && npm run dev` in both `backend/` and `frontend/` (or a documented monorepo setup)

---

# Build instruction

Read this entire brief before writing code. Start with the scan engine against a real running Juice Shop instance (Docker) before touching any UI — confirm real findings work end-to-end first. Then build the dashboard around real data the engine already produces. Do not build the AI triage layer until there are real findings to triage. Do not build the PDF export until there's a real report's worth of data to put in it.

If any requirement above is unclear or you're about to fall back to a generic pattern because the real thing is harder, stop and say so explicitly rather than silently defaulting.
