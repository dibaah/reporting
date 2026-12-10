# HANDOVER.md — Project Status & AI Coordination

> **READ THIS FILE FIRST** before doing any work on this repository.
> **UPDATE THIS FILE** whenever you complete a meaningful piece of work.

**Last updated:** 2026-12-09  
**Updated by:** Claude 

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

### Phase 4b — Preview write side (search_engine/, NOT the final dashboard)
- [x] Admin login (single ADMIN_PASSWORD, signed cookie, throttling), New/Edit/Delete report,
  diff-based edit (no data loss), crew presets setting, host/origin guards
- [x] tools/run_preview.py, check_update.bat, tools/ui_smoke, docs/UPDATE_CHECKLIST.md
- NOTE: .NET plugin has none of this yet. Hard delete conflicts with rule "no hard deletes".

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

### Phase 7 — .NET host dashboard (`dotnet/`)
- [x] Five projects: Abstractions (plugin contract), Core (registry, identity, audit), Web (host),
  Plugins.Report, Tests
- [x] Plugin registry with per-plugin on/off and feature switches (`Workflow`, `Signatures`,
  `Notifications`, `Audit`, `Attachments`), stored in `data/plugin-states.json`
- [x] Menu, home cards and permissions come from the plugin, not from the host
- [x] Cookie sign-in behind `IIdentityProvider` (`LocalIdentityProvider`, PBKDF2-SHA256), permissions
  instead of hard-coded roles, admin sees plugin switches
- [x] Persian RTL shell without a build step (`wwwroot`), light/dark theme, guest layout
- [x] Audit log as JSONL (`data/audit.jsonl`), snake_case API, 503 when the database is down

### Phase 8 — Report plugin (`dotnet/src/Reporting.Plugins.Report`)
- [x] Search (full-text and partial) on the existing `report.search_report_lines`, `*_html` built
  server-side with only `<mark>`
- [x] Report list with type/date filters and a line-by-line viewer
- [x] Alerts with status/severity filters, acknowledge with a note (`report.alerts.ack` is separate
  from the read permission), jump to the source report
- [x] Keywords: add or update the same row, word/phrase/regex, severity, channel, activate/deactivate
- [x] Failed files queue with resolve
- [x] Settings screen over `report.app_settings` with server-side validation (positive integers,
  `HH:MM`, known keys only) and bilingual labels
- [x] Bilingual UI (Persian/English): every label lives in `wwwroot/app.js` in two packs, the
  `فارسی / English` button flips `<html lang/dir>`, CSS uses logical properties, and plugins,
  menu items, cards, permissions and the sign-in provider supply their own English labels
- [x] Worker status panel (`report.report_jobs`)

### Phase 9 — Deployment (`dotnet/deploy/`)
- [x] `publish-host.ps1`, `install-host-service.ps1` (sc.exe, service environment, ACLs),
  `install-worker-tasks.ps1` (Scheduled Tasks for live importer, alert service, nightly backup)
- [x] `backup-report-db.ps1` (pg_dump custom format, `pg_restore --list` verification, retention)
  and `restore-report-db.ps1` (guarded restore, typed confirmation for a live database)
- [x] File logging for the service (`logs/host-YYYYMMDD.log`, 14 days) and `/api/health`
- [x] Persian operations guide: `dotnet/deploy/README.md`

### Other
- [x] Preview web UI exists in `search_engine/web/` (this is **not** the final dashboard)
- [x] `dashboard_ui/` is only a Vite + React scaffold (almost empty) — the final dashboard is
  `dotnet/`, not this scaffold

---

## 4. What is NOT done yet

| Phase | Description | Status |
|-------|-------------|--------|
| 7 | .NET Host Dashboard (ASP.NET Core, AIMS look, Windows login, plugin registry, theme) | Done in `dotnet/` — cookie login behind `IIdentityProvider`, plugin registry with feature switches, bilingual shell (Persian RTL / English LTR with a language switch), light/dark. Windows/AD login is still one implementation swap (open decision) |
| 8 | Report Plugin (Search, Viewer, Alerts UI, Keywords, Failed files, Settings) | Done in `dotnet/src/Reporting.Plugins.Report` — checked against a live PostgreSQL 18 with synthetic data; not yet against your real database |
| 9 | Backup service + Windows services + proper deployment | Scripts and guide in `dotnet/deploy/`; backup and restore exercised end to end on PostgreSQL; service/Task scripts still need their first real run on Windows |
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
| `dotnet/` | **The dashboard**: host, Report plugin, tests (Phases 7 and 8) |
| `dotnet/deploy/` | Deployment, service/Task installers, backup and restore (Phase 9) |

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

## 8. Recommended next steps (as of 2026-12-08)

1. Run the Phase 0 inventory on the real archive and add templates.
2. Decide the identity provider: Windows/AD, Entra, or keep the local cookie login. Everything
   else in the host is ready for either (one `IIdentityProvider` implementation).
3. Run `dotnet/deploy/publish-host.ps1` and `install-host-service.ps1` once on the real server,
   then a restore drill with `restore-report-db.ps1`.
4. Point `ConnectionStrings:Report` at the real database and check one 12H report, one search and
   one acknowledge there; everything so far ran on synthetic data.
5. Add CSRF protection and sign-in rate limiting before the dashboard is exposed beyond the LAN.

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

### 2026-12-08 — Perplexity (Computer), bilingual UI
- Made the dashboard bilingual: Persian and English packs in `wwwroot/app.js`, a language switch in
  the top bar, `reporting-lang` in `localStorage` (default `en`), and `<html lang/dir>` flipping so
  the whole layout mirrors. CSS now uses logical properties and no longer hard-codes `direction: rtl`.
- Added English labels to the plugin contract (`DisplayNameEn`, `TitleEn`/`GroupEn`, `ValueEn`/
  `HintEn`) and to the shell API (`title_en`, `group_en`, `value_en`, `hint_en`, `display_name_en`,
  `provider_en`). Local users accept an optional `DisplayNameEn` in `Auth:Users`.
- Write endpoints now return `{ code, field, error }`: the code is stable and the UI translates it,
  the Persian `error` text stays for non-UI callers such as the Python workers.
- Verified in a browser in both languages against the local PostgreSQL: sign-in page, menu, home
  cards, all six report screens, report detail, search results, and the validation messages for an
  invalid digest time and an invalid keyword. Sidebar direction, header wrapping and the settings
  grid were fixed after the first pass. Tests unchanged: 58 passing.

### 2026-12-08 — Perplexity (Computer)
- Implemented Phase 7 host (`dotnet/`): plugin contract, registry with feature switches, local
  identity behind `IIdentityProvider`, permission policies, audit JSONL, Persian RTL shell.
- Implemented Phase 8 Report plugin screens and API: search, report list and line viewer, alerts
  with acknowledge and note, keywords, failed files, settings, worker jobs.
- Fixed three defects found while testing: camelCase request bodies were rejected, acknowledging an
  alert was possible with the read-only permission, and saving a keyword created duplicate rows.
- Added 45 unit tests (58 total) for input validation, tolerant JSON reading and the audit file.
- Added Phase 9 deployment: publish/service/Task scripts, backup and restore scripts with a real
  backup and restore round-trip on PostgreSQL 18, file logging and `/api/health`, and
  `dotnet/deploy/README.md`.
- Checked all screens in a browser against a local PostgreSQL with synthetic data. Phase 9 Windows
  service parts are syntax-checked only; the first run must happen on the server.
### Phase 4b — Preview write side (search_engine/, NOT the final dashboard)
- [x] Admin login (single ADMIN_PASSWORD, signed cookie, throttling), New/Edit/Delete report,
  diff-based edit (no data loss), crew presets setting, host/origin guards
- [x] tools/run_preview.py, check_update.bat, tools/ui_smoke, docs/UPDATE_CHECKLIST.md
- NOTE: .NET plugin has none of this yet. Hard delete conflicts with rule "no hard deletes".

### Known gaps (2026-12-09) claude
- No users/positions/departments tables; roles live in appsettings (Phase 10-lite needed first)
- No Administration UI in host (plugin switches only via API)
- No report.create/edit/delete/import/export permissions; no data-scope per position
- Rule 10 is a TARGET, not current state (local cookie login is active)

### Decisions (2026-12-09) claude
- Report types renamed: 12H→CTEP Daily Report, Biweekly→Abnormal Event Report, Monthly→PMR Report
  (migration 0005; Abnormal/PMR templates come later)
- Super admin = host-level (is_super_admin); plugin admins per plugin; permissions granular
- Delete = soft delete; purge = super admin only; write logic stays in Python behind the host
- Roles: a user may hold several roles; permissions are the union.
- "Shut down" access = permission to view the Abnormal Event Report type.
- Report delete = permanent removal (report.delete / report.delete.bulk), optional "ignore this file".
- Phase 10-lite tables live in schema `platform` (migration 0006); 9 roles seeded with no permissions.