# Project memory

## Product intent & audience

- System: **Report Intelligence** — imports oil & gas shift reports (Excel, historical from 2013+ plus new ones from an Outlook folder), parses to standard structure, stores in PostgreSQL (`report` schema, 13 tables), keyword search across history, alerts on keywords in new reports, missing-report detection with acknowledgements.
- **Master Plan v4** frames Report as the first plugin of a larger company dashboard platform (platform core: login, departments, roles, approvals, signatures, audit — .NET host on Windows). A future "FCR" plugin will go paperless. Report deliberately excludes workflow/signatures.
- Users: internal company staff; operations/reporting focus.

## Brand personality & voice

- Not yet established; operational/enterprise tooling implies functional, plain, data-dense UI.

## Visual design & UX direction

- Existing UI is minimal: keyword search exists as CLI, small API, and a preview web page.
- Planned Phase 8 dashboard: search, report viewer, alerts with acknowledge, keywords, failed files, settings screens.

## Decisions, constraints & rationale

- Phases 0–6 complete: DB (migrations + seed), parser engine with templates (real CTEP shift report template for 2019 CSR/CWRS files), historical importer, Outlook live importer (Graph / desktop Outlook / .eml), search, alert service (digests, missing-report detection, acks). Golden tests + sample files exist.
- Remaining: Part B (dashboard host, Report plugin UI, settings, backups — Phases 7–9) and all of Part C.
- Sandbox environment is a web app with connected Supabase; production target is local Windows/.NET host with PostgreSQL — a tension the user must resolve before UI/data work.
- User asked for review + questions first, no code changes — signal: expects confirmation before acting.

## Open questions & assumptions

- Awaiting user answers on: session goal (build Phase 8 dashboard vs other work); dashboard location (web prototype here vs Python/preview-only vs no UI); whether to use sandbox Supabase for demo data or keep data work local; whether other report eras/layouts exist beyond 2019 CTEP; resolved values for open v4 decisions (Graph vs desktop Outlook, server placement, AIMS technology).
- Assumption: 2019 CTEP template is currently the only validated layout.