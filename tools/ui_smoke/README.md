# UI smoke test (optional)

Opens the real page in a headless browser engine (jsdom) against the running preview server and clicks through:
login, New report (document number, standard rows), Edit, "Save without change", Delete, crew list, logout.
It cannot judge how the page LOOKS, only that every button and form works.

```
cd tools/ui_smoke
npm install jsdom
set ADMIN_PW=your-admin-password         (the ADMIN_PASSWORD from .env; PowerShell:  $env:ADMIN_PW="...")
set BASE=http://127.0.0.1:8080
node smoke.js
```
Use it on a TEST database (see README): it creates and deletes one report dated 2096 and briefly replaces the crew list
(restored at the end). If the database holds an imported report with document number CWRS-20990105D it also checks
that Save-without-change loses nothing.
