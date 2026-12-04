# HANDOVER.md — Project Status & AI Coordination

> **READ THIS FILE FIRST** before doing any work on this repository.
> **UPDATE THIS FILE** whenever you complete a meaningful piece of work.

**Last updated:** 2026-12-04  
**Updated by:** Grok (initial version), Claude (Bolt sandbox)

---

## 1. Purpose of this file

This file is the single source of truth for the current state of the project.

Any AI (or human) working on this repository must:

1. Read this file at the start of the session.
2. Avoid redoing work that is already marked as done.
3. Respect the architectural rules listed below.
4. Update the relevant section of this file when finishing a task.

---

## 2. Project Overview (short)

**Oil & Gas Report Intelligence**

- Imports Excel operations reports (historical archive from 2013 + new reports from Outlook).
- Parses them into a standard structure and stores them in PostgreSQL (`report` schema).
- Provides full-text + trigram keyword search across all history.
- Sends keyword alerts **only for new Outlook reports** (forward-only).
- Detects missing reports.
- Will become the first **plugin** of a larger company .NET dashboard platform (AIMS-style).

Master Plan: `Master Plan v4 Dashboard Platform with Plugins.md`  
Older detailed plan: `materplanv3.md`

---

## 3. What is ALREADY DONE (Do NOT redo)

### Phase 0 – Discovery
- [x] Inventory script exists (`ingestion_engine.inventory`)
- [ ] Still needs to be run on the real archive by the user

### Phase 1 – Foundation
- [x] PostgreSQL schema in `report` schema (13 tables)
- [x] Alembic migrations + seed data
- [x] Shared Python DB layer (`database/`)
- [x] Windows setup scripts (`deploy/`)
- [x] Two DB roles (`report_owner` / `report_app`)

### Phase 2 – Parser Engine
- [x] Generic parser engine + template registry
- [x] Support for `.xls`, `.xlsx`, `.xlsm`, `.xlsb`
- [x] Raw cells always saved
- [x] Failed parse queue with clear reasons
- [x] Real template: **CTEP Shift Report** (`parser_engine/templates/ctep_shift_report.py`) for 12H Day/Night reports
- [x] Contract is strict (`parser_engine/contract.py`) — do not change without updating Master Plan first

### Phase 3 – Historical Importer
- [x] Idempotent by SHA-256
- [x] Resumable, dry-run, control (pause/resume/stop)
- [x] One transaction per file
- [x] Never creates alerts

### Phase 4 – Keyword Search
- [x] PostgreSQL search function (`search_report_lines`)
- [x] CLI + small API + preview web page (`search_engine/`)
- [x] Full-text (simple config) + partial/trigram support
- [x] Preview UI has dark/light mode and basic report viewer

### Phase 5 – Live Outlook Importer
- [x] Supports Microsoft Graph, desktop Outlook (pywin32), and `.eml` folder
- [x] Idempotent, stores original files outside repo
- [x] Not yet tested against real mailbox

### Phase 6 – Alerts
- [x] Keyword rules (word / phrase / regex)
- [x] Severity: critical (immediate), warning (daily digest), info (log only)
- [x] Forward-only (only Outlook reports after `alerts_active_from`)
- [x] Missing-report detection
- [x] Acknowledge with action note
- [x] CLI fully working
- [x] Not yet tested with real SMTP

### Other
- [x] Preview web UI exists in `search_engine/web/` (this is **not** the final dashboard)
- [x] `dashboard_ui/` is only a Vite + React scaffold (almost empty)

---

## 4. What is NOT done yet

| Phase | Description | Status |
|-------|-------------|--------|
| 7 | .NET Host Dashboard (ASP.NET Core, AIMS look, Windows login, plugin registry, theme) | Not started |
| 8 | Report Plugin (Search, Viewer, Alerts UI, Keywords, Failed files, Settings) | Not started |
| 9 | Backup service + Windows services + proper deployment | Not started |
| 10+ | Departments/roles, Workflow engine, FCR plugin | Future |

---

## 5. Critical Architectural Rules (must be respected)

1. **Alerts are forward-only** — never create alerts for historical imports.
2. **Idempotent imports** — always check SHA-256 before inserting.
3. **Dates come from report content**, never from folder names.
4. **Nothing is silently dropped** — failed files go to `failed_parse_queue` + raw cells are still saved.
5. **Report data lives only in the `report` schema**.
6. **Secrets only in `.env`** (never commit them).
7. **Parser contract is fixed** (`ParsedReport`, `ParsedLine`, etc.) — change only after updating Master Plan.
8. **Each plugin owns its own data**. No cross-plugin table access.
9. **Permissions, not hard-coded roles**.
10. **Identity = Windows/AD account**.

---

## 6. Important files & folders

| Path | Purpose |
|------|---------|
| `Master Plan v4 Dashboard Platform with Plugins.md` | Official roadmap & architecture |
| `materplanv3.md` | Detailed older plan (still useful) |
| `HANDOVER.md` | This file — current status |
| `database/models.py` | SQLAlchemy models |
| `parser_engine/contract.py` | Strict data contract |
| `parser_engine/templates/` | Real report templates |
| `docs/adding_a_template.md` | How to add new layouts |
| `docs/plugin_architecture.md` | Future plugin design |
| `search_engine/` | Working search + preview UI |
| `alert_service/` | Alert engine + CLI |
| `ingestion_engine/` | Historical + live importers |

---

## 7. How to update this file (for any AI)

When you finish a task:

1. Mark the relevant items as done with `[x]`.
2. Add a short note under **Change Log** at the bottom.
3. Update the **Last updated** date and your name/model.
4. If you change architecture or rules, also update the Master Plan.

**Example entry:**
```markdown
### 2026-12-05 — Claude
- Completed Phase 7 skeleton skeleton
- Added Windows Authentication
- Updated plugin registry interface
```

---

## 8. Recommended next steps (as of 2026-12-04)

1. User should run Phase 0 inventory on the real archive.
2. Add more real templates based on inventory results.
3. Decide .NET technology choices (see Open Decisions in Master Plan v4).
4. Start Phase 7 (Host) or Phase 8 (Report Plugin) depending on priority.

---

## 9. Change Log

### 2026-12-04 — Grok
- Created this HANDOVER.md file
- Documented full current status of Phases 0–6
- Linked from Master Plan v4

### 2026-12-04 — Claude (Bolt sandbox, Phase 8 prototype start)
- Applied a Phase 8 prototype schema to the **sandbox Supabase** (mirrors the `report` schema:
  report_types, source_files, reports, report_lines with tsvector, keyword_rules, alert_events,
  failed_parse_queue, app_settings; RLS on, no-auth policies). Two migrations:
  `0001_report_dashboard_schema`, `0002_search_function` (search_report_lines with full/partial modes).
  This is separate from the production PostgreSQL — the Alembic migrations here are untouched.
- Seeded the sandbox Supabase with synthetic demo data: 86 12H reports (45 days, Day/Night),
  774 lines, 84 alerts, 6 keywords, 2 failed files, 9 settings.
- Started the Report plugin web app in `dashboard_ui/` (Vite + React + TypeScript):
  package.json, vite.config.ts, tsconfig.json, index.html, src/styles.css (theme tokens for
  dark/light). Pages (Search, Reports, Alerts, Keywords, Failed files, Settings) not written yet.
- A safe copy of the repo was made at `/home/project-safe` (outside this project).
- No files in the Python backend were modified.
