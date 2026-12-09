// Preview UI for Report Intelligence. Plain JavaScript, no build step.
// Server-provided *_html fields are already HTML-escaped (only <mark> is added); everything else
// is inserted with textContent, so report text can never inject markup.
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const PAGE = 25;
let state = { route: "search", q: "", type: "", from: "", to: "", equipment: "", partial: false, offset: 0 };
let visibleReportIds = [], currentReportId = null, currentReportData = null, editingReportId = null, shiftPresets = [];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function td(content, cls) {
  const c = el("td", cls);
  if (content instanceof Node) c.appendChild(content); else c.textContent = content ?? "";
  return c;
}
function htmlCell(html, cls) { const c = el("td", cls); c.innerHTML = html || ""; return c; }
async function api(path, params = {}, options = {}) {
  const u = new URL(path, location.origin);
  Object.entries(params).forEach(([k, v]) => { if (v !== "" && v != null && v !== false) u.searchParams.set(k, v); });
  const r = await fetch(u, options);
  if (!r.ok) { let m = r.statusText; try { const d = (await r.json()).detail; m = Array.isArray(d) ? d.map(x => x.msg).join("; ") : (d || m); } catch (_) {} const err = new Error(m); err.status = r.status; throw err; }
  return r.json();
}
const fmtDate = d => d || "";
const fmtNum = v => (v === null || v === undefined) ? "" : String(v);

// ---------------------------------------------------------------- theme
function applyTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem("theme", t); } catch (_) {} }
function initTheme() {
  let t = null; try { t = localStorage.getItem("theme"); } catch (_) {}
  applyTheme(t || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  $("#themeBtn").onclick = () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

// ---------------------------------------------------------------- summary cards
async function loadCards() {
  try {
    const s = await api("/api/stats");
    const box = $("#cards"); box.replaceChildren();
    const add = (label, value, opts = {}) => {
      const c = el("div", "card" + (opts.sel ? " sel" : "") + (opts.type !== undefined ? " clickable" : ""));
      c.appendChild(el("div", "label", label));
      c.appendChild(el("div", "num" + (opts.warn ? " warn" : ""), String(value)));
      if (opts.type !== undefined) c.onclick = () => { state.type = opts.type; $("#type").value = opts.type; state.offset = 0; run(); };
      box.appendChild(c);
    };
    add("Total reports", s.reports.toLocaleString(), { sel: state.type === "", type: "" });
    s.by_type.forEach(t => add(t.name + " reports", t.reports.toLocaleString(), { sel: state.type === t.name, type: t.name }));
    add("Failed files", s.failed_files.toLocaleString(), { warn: s.failed_files > 0 });
    $("#coverage").textContent = s.first_report_date ? `${s.reports.toLocaleString()} reports, ${s.lines.toLocaleString()} lines · ${s.first_report_date} to ${s.last_report_date}` : "No reports imported yet";
    const sel = $("#type");
    if (sel.options.length <= 1) s.by_type.forEach(t => sel.add(new Option(t.name, t.name)));
  } catch (e) { $("#status").textContent = "Cannot reach the database: " + e.message; $("#status").className = "status error"; }
}

// ---------------------------------------------------------------- routing and state
function readHash() {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const p = new URLSearchParams(query);
  state = { route: path === "reports" ? "reports" : path === "settings" ? "settings" : "search", q: p.get("q") || "", type: p.get("type") || "", from: p.get("from") || "",
            to: p.get("to") || "", equipment: p.get("equipment") || "", partial: p.get("partial") === "1", offset: parseInt(p.get("offset") || "0", 10) || 0 };
}
function writeHash() {
  const p = new URLSearchParams();
  [["q", state.q], ["type", state.type], ["from", state.from], ["to", state.to], ["equipment", state.equipment]].forEach(([k, v]) => v && p.set(k, v));
  if (state.partial) p.set("partial", "1");
  if (state.offset) p.set("offset", state.offset);
  history.replaceState(null, "", `#/${state.route}${p.toString() ? "?" + p : ""}`);
}
function syncForm() {
  $("#q").value = state.q; $("#type").value = state.type; $("#from").value = state.from; $("#to").value = state.to;
  $("#equipment").value = state.equipment; $("#partial").checked = state.partial;
  const isSearch = state.route === "search", isSettings = state.route === "settings";
  $("#qField").hidden = !isSearch; $("#equipment").hidden = !isSearch; $("#partialWrap").hidden = !isSearch;
  $("#filters").hidden = isSettings; $("#results").hidden = isSettings; $("#cards").hidden = isSettings;
  $("#settingsPanel").hidden = !isSettings;
  $("#pageTitle").textContent = isSearch ? "REPORT SEARCH" : isSettings ? "SETTINGS" : "REPORTS";
  $("#newReport").hidden = isSearch || isSettings;
  document.querySelectorAll("#menu a").forEach(a => a.classList.toggle("active", a.dataset.route === state.route));
}
function readForm() {
  state.q = $("#q").value.trim(); state.type = $("#type").value; state.from = $("#from").value; state.to = $("#to").value;
  state.equipment = $("#equipment").value.trim(); state.partial = $("#partial").checked;
}

// ---------------------------------------------------------------- results
function setStatus(text, error) { const s = $("#status"); s.textContent = text || ""; s.className = "status" + (error ? " error" : ""); }
function setHead(cols) { const h = $("#table thead"); h.replaceChildren(); const r = el("tr"); cols.forEach(c => r.appendChild(el("th", "", c))); h.appendChild(r); }

async function run() {
  writeHash(); syncForm(); if (state.route !== "settings") loadCards();
  setStatus("Loading…");
  try { if (state.route === "search") await runSearch(); else if (state.route === "reports") await runReports(); else await runSettings(); }
  catch (e) { setStatus(e.message, true); $("#table tbody").replaceChildren(); $("#pageInfo").textContent = ""; }
}
function pager(count, hasMore) {
  $("#prev").disabled = state.offset <= 0; $("#next").disabled = !hasMore;
  $("#pageInfo").textContent = count ? `Showing ${state.offset + 1}–${state.offset + count}` : "";
}
function emptyRow(cols, text) { const tr = el("tr"); const c = el("td", "empty", text); c.colSpan = cols; tr.appendChild(c); return tr; }

async function runSearch() {
  const cols = ["Date", "Type", "Shift", "Section", "Item", "Remarks", "Value"];
  setHead(cols);
  const page = await api("/api/search", { q: state.q, type: state.type, from: state.from, to: state.to, equipment: state.equipment,
                                          mode: state.partial ? "partial" : "fulltext", limit: PAGE, offset: state.offset });
  const body = $("#table tbody"); body.replaceChildren();
  visibleReportIds = [...new Set(page.hits.map(h => h.report_id))];
  if (!state.q && !state.type && !state.from && !state.to && !state.equipment) { setStatus("Type a keyword, or pick a type or date range."); }
  else setStatus(page.hits.length ? "" : "No matches. Try “Partial / typos”, fewer words, or a wider date range.");
  page.hits.forEach(h => {
    const tr = el("tr", "clickable");
    tr.append(td(fmtDate(h.report_date)), td(pill(h.report_type)), td(h.shift), htmlCell(h.section_html), htmlCell(h.label_html), htmlCell(h.text_html),
              td(h.numeric_value != null ? `${fmtNum(h.numeric_value)} ${h.unit || ""}`.trim() : "", "num"));
    tr.onclick = () => openReport(h.report_id, h.line_id);
    body.appendChild(tr);
  });
  if (!page.hits.length && body.children.length === 0) body.appendChild(emptyRow(cols.length, ""));
  pager(page.hits.length, page.has_more);
}

async function runReports() {
  const cols = ["Doc Number", "Report Date", "Type", "Shift Interval", "Shift Supervisor", ""];
  setHead(cols);
  const page = await api("/api/reports", { type: state.type, from: state.from, to: state.to, limit: PAGE, offset: state.offset });
  const body = $("#table tbody"); body.replaceChildren();
  visibleReportIds = page.reports.map(r => r.id);
  setStatus(page.reports.length ? "" : "No reports found for this selection.");
  page.reports.forEach(r => {
    const tr = el("tr", "clickable");
    const docNo = r.header?.doc_no || r.file_name?.replace(/\.[^.]+$/, "") || "";
    tr.append(td(el("span", "link", docNo)), td(fmtDate(r.report_date)), td(pill(r.report_type)), td(r.shift), td(r.header?.supervisor || ""), td(""));
    if (session.admin) {
      const remove = el("button", "btn danger", "Delete");
      remove.type = "button";
      remove.onclick = async e => { e.stopPropagation(); remove.disabled = true; if (await deleteReport(r.id, docNo || r.report_date)) await run(); else remove.disabled = false; };
      tr.lastElementChild.appendChild(remove);
    }
    tr.onclick = () => openReport(r.id);
    body.appendChild(tr);
  });
  pager(page.reports.length, page.has_more);
}
function pill(t) { return el("span", "pill", t); }

// ---------------------------------------------------------------- one report, every line in its own row
async function openReport(id, hitLineId) {
  $("#newOverlay").hidden = true; $("#newDrawer").hidden = true;
  $("#overlay").hidden = false; $("#drawer").hidden = false;
  currentReportId = id; updateReportNav();
  $("#dTitle").textContent = "Loading…"; $("#dSub").textContent = ""; $("#dHeader").replaceChildren(); $("#dSections").replaceChildren();
  try {
    const r = await api(`/api/reports/${id}`);
    currentReportData = r;
    $("#dTitle").textContent = `${r.report_type} report · ${r.report_date}${r.shift ? " · " + r.shift : ""}`;
    $("#dSub").textContent = `source: ${r.source.file_name} (${r.source.origin})`;
    const kv = $("#dHeader");
    [["Shift Supervisor", r.header.supervisor], ["CCR Members", r.header.ccr_members], ["Site Members", r.header.site_members]]
      .forEach(([k, v]) => { if (!v) return; const d = el("div"); d.append(el("b", "", k), document.createTextNode(String(v))); kv.appendChild(d); });
    kv.hidden = kv.children.length === 0;
    let visibleCount = 0, hitRow = null;
    for (const [section, rows] of Object.entries(r.groups)) {
      if (!rows.length) continue;
      const slug = section.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const card = el("section", `section-card section-${slug}`); card.appendChild(el("h2", "", section));
      const table = el("table"), head = el("thead"), hr = el("tr");
      const isAct = section === "Report Activity";
      (isAct ? ["Item", "Remarks", "WR / WO"] : ["Item", "Remarks", "Value", "Unit"]).forEach(c => hr.appendChild(el("th", "", c)));
      head.appendChild(hr); table.appendChild(head);
      const body = el("tbody");
      for (const row of rows) {
        const tr = el("tr", row.line_id === hitLineId ? "hit" : "");
        tr.append(td(row.item), td(row.remarks));
        if (isAct) tr.append(td(row.wr_wo || "")); else tr.append(td(fmtNum(row.value), "num"), td(row.unit));
        if (row.line_id === hitLineId) hitRow = tr;
        body.appendChild(tr); visibleCount++;
      }
      table.appendChild(body); card.appendChild(table); $("#dSections").appendChild(card);
    }
    $("#dSub").textContent = `${visibleCount} items · source: ${r.source.file_name} (${r.source.origin})`;
    updateAdminUi();
    updateReportNav();
    if (hitRow) hitRow.scrollIntoView({ block: "center" });
  } catch (e) { $("#dTitle").textContent = "Cannot open report"; $("#dSub").textContent = e.message; }
}
function closeReport() { $("#overlay").hidden = true; $("#drawer").hidden = true; currentReportData = null; if (typeof updateAdminUi === "function") updateAdminUi(); }

function updateReportNav() {
  const index = visibleReportIds.indexOf(currentReportId);
  $("#reportPrev").disabled = index <= 0;
  $("#reportNext").disabled = index < 0 || index >= visibleReportIds.length - 1;
}
function navigateReport(delta) {
  const index = visibleReportIds.indexOf(currentReportId), target = visibleReportIds[index + delta];
  if (target != null) openReport(target);
}

const MANUAL_SECTIONS = ["Report Activity", "GTG & Power Plant", "Storage Tanks Levels", "Other"];
let formSpec = null;

function addManualRow(section, holder, data = {}, standard = false) {
  const isAct = section === "Report Activity";
  const row = el("div", "manual-row" + (isAct ? " activity" : "")); row.dataset.section = section;
  if (data.line_id != null) row.dataset.lineId = data.line_id;
  if (data.part) row.dataset.part = data.part;
  const field = (title, name, type, value, readOnly) => {
    const label = el("label", "", title), input = type === "textarea" ? el("textarea") : el("input");
    input.name = name; if (type !== "textarea") input.type = type;
    if (type === "number") input.step = "any";
    if (type === "textarea") input.rows = isAct ? 2 : 1;
    input.value = value ?? ""; input.readOnly = !!readOnly;
    label.appendChild(input); row.appendChild(label); return label;
  };
  // the item names of a form row are fixed (standard rows and rows that already exist); only added lines can be named
  field("Item", "item", "text", data.item, isAct || standard || data.line_id != null);
  const remarks = field("Remarks", "remarks", "textarea", data.remarks);
  if (isAct) { if (data.wr_wo) remarks.appendChild(el("span", "wr-note", `WR / WO: ${data.wr_wo} (kept)`)); }
  else { field("Value", "value", "number", data.value); field("Unit", "unit", "text", data.unit); }
  const remove = el("button", "btn small", "×"); remove.type = "button"; remove.title = "Remove row";
  remove.onclick = () => { row.remove(); renumberManualRows(section, holder); }; row.appendChild(remove);
  holder.appendChild(row);
  renumberManualRows(section, holder);
  return row;
}
function renumberManualRows(section, holder) {
  if (section !== "Report Activity") return;
  [...holder.children].forEach((row, i) => { const input = row.querySelector('[name="item"]'); if (input) input.value = String(i + 1); });
}
// rows: null for a new report (the standard rows of the form are shown), or the rows of an existing report
function initManualForm(rowsByGroup = null) {
  const root = $("#manualSections"); root.replaceChildren();
  for (const section of MANUAL_SECTIONS) {
    const box = el("section", "manual-section"); box.dataset.section = section;
    box.appendChild(el("h2", "", section));
    const holder = el("div", "manual-rows"); box.appendChild(holder);
    if (rowsByGroup) (rowsByGroup[section] || []).forEach(r => addManualRow(section, holder, r));
    else if (section === "Report Activity") addManualRow(section, holder);
    else (formSpec.groups[section] || []).forEach(r => addManualRow(section, holder, r, true));
    const add = el("button", "btn small", "Add line"); add.type = "button"; add.onclick = () => addManualRow(section, holder); box.appendChild(add);
    root.appendChild(box);
  }
}
async function updateDocNo() {
  const f = $("#newForm").elements;
  if (editingReportId) return;                       // an existing report keeps its document number
  if (!f.report_date.value) { f.doc_no.value = ""; return; }
  try {
    const r = await api("/api/doc-no", { report_type: f.report_type.value, report_date: f.report_date.value, shift_interval: f.shift_interval.value });
    f.doc_no.value = r.doc_no; $("#newError").textContent = "";
  } catch (e) { f.doc_no.value = ""; $("#newError").textContent = e.message; }
}
function applyShiftPreset(shift) {
  const preset = (formSpec?.crews || []).find(p => p.crew_shift === shift);
  if (!preset) return;
  const f = $("#newForm").elements;
  f.supervisor.value = preset.supervisor || ""; f.ccr_members.value = preset.ccr_members || ""; f.site_members.value = preset.site_members || "";
}
async function openNewReport(report = null) {
  closeReport(); closeLogin(); $("#newForm").reset(); $("#newError").textContent = "";
  try { formSpec = await api("/api/report-form"); } catch (e) { setStatus("Cannot load the report form: " + e.message, true); return; }
  editingReportId = report?.id ?? null;
  const f = $("#newForm").elements;
  f.report_type.replaceChildren(...formSpec.report_types.map(t => { const o = new Option(t.enabled ? t.name : `${t.name} (not available yet)`, t.name); o.disabled = !t.enabled; return o; }));
  const crewCodes = formSpec.crews.map(c => c.crew_shift);
  const currentCrew = report ? String(report.header.crew_shift || report.header.crew || "").toUpperCase() : "";
  if (currentCrew && !crewCodes.includes(currentCrew)) crewCodes.push(currentCrew);
  f.crew_shift.replaceChildren(...crewCodes.map(c => new Option(c, c)));
  $("#newDrawer .drawer-title").textContent = report ? "Edit Report" : "New 12H Report";
  $("#newDrawer .drawer-sub").textContent = report ? "Admin: only the rows shown here can be changed; every other part of the report is kept." : "Enter the shift report using the CTEP template: fill in remarks, values and units.";
  f.report_type.value = report ? report.report_type : (formSpec.report_types.find(t => t.enabled) || {}).name || "";
  f.report_type.disabled = !!report;
  f.report_date.value = report?.report_date || "";
  f.shift_interval.value = report?.shift || "Day";
  f.crew_shift.value = report ? currentCrew || crewCodes[0] : crewCodes[0];
  f.doc_no.value = report ? (report.header.doc_no || "") : "";
  f.supervisor.value = report?.header?.supervisor || ""; f.ccr_members.value = report?.header?.ccr_members || ""; f.site_members.value = report?.header?.site_members || "";
  if (!report) applyShiftPreset(f.crew_shift.value);
  initManualForm(report ? report.groups : null);
  await updateDocNo();
  $("#newOverlay").hidden = false; $("#newDrawer").hidden = false;
}
function closeNewReport() { $("#newOverlay").hidden = true; $("#newDrawer").hidden = true; }
async function saveManualReport(event) {
  event.preventDefault(); $("#newError").textContent = "";
  const f = $("#newForm").elements;
  const lines = [...$("#manualSections").querySelectorAll(".manual-row")].map(row => {
    const get = name => row.querySelector(`[name="${name}"]`)?.value?.trim() || "";
    const rawValue = get("value");
    return { section: row.dataset.section, item: get("item"), remarks: get("remarks"), value: rawValue === "" ? null : Number(rawValue), unit: get("unit"),
             line_id: row.dataset.lineId ? Number(row.dataset.lineId) : null, part: row.dataset.part || null };
  }).filter(l => l.line_id !== null || l.remarks || l.value !== null);   // empty standard rows are simply not sent
  const payload = { report_type: f.report_type.value, report_date: f.report_date.value, shift_interval: f.shift_interval.value,
                    crew_shift: f.crew_shift.value, supervisor: f.supervisor.value.trim(), ccr_members: f.ccr_members.value.trim(),
                    site_members: f.site_members.value.trim(), lines };
  try {
    const result = await api(editingReportId ? `/api/reports/${editingReportId}` : "/api/reports", {},
      { method: editingReportId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    closeNewReport(); await run(); await openReport(result.id);
  } catch (error) {
    if (error.status === 401) { session.admin = false; updateAdminUi(); }
    $("#newError").textContent = error.message;
  }
}

// ---------------------------------------------------------------- admin login
let session = { admin: false, admin_configured: true };
async function loadMe() { try { session = await api("/api/me"); } catch (_) {} updateAdminUi(); }
function updateAdminUi() {
  $("#adminBtn").textContent = session.admin ? "Log out (admin)" : "Admin login";
  $("#adminInfo").textContent = session.admin ? "Admin mode" : "";
  const open = !!currentReportData && !$("#drawer").hidden;
  $("#editReport").hidden = !(session.admin && open); $("#deleteReport").hidden = !(session.admin && open);
}
function openLogin() {
  $("#loginError").textContent = ""; $("#loginPassword").value = "";
  $("#loginHint").textContent = session.admin_configured ? "Only the admin can edit or delete reports and change the crew list."
    : "Admin login is not set up yet: add ADMIN_PASSWORD=... to the .env file and restart the server.";
  $("#loginOverlay").hidden = false; $("#loginBox").hidden = false; $("#loginPassword").focus();
}
function closeLogin() { $("#loginOverlay").hidden = true; $("#loginBox").hidden = true; }
async function submitLogin(event) {
  event.preventDefault();
  try {
    await api("/api/admin/login", {}, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: $("#loginPassword").value }) });
    session.admin = true; closeLogin(); updateAdminUi(); await run();
  } catch (e) { $("#loginError").textContent = e.message; }
}
async function adminButton() {
  if (!session.admin) return openLogin();
  try { await api("/api/admin/logout", {}, { method: "POST" }); } catch (_) {}
  session.admin = false; closeReport(); closeNewReport(); updateAdminUi(); await run();
}
async function deleteReport(id, label) {
  if (!confirm(`Delete report ${label} COMPLETELY from the database?\n\nThis also removes its alerts and its file record. The Excel file itself is not touched. This cannot be undone.`)) return false;
  try { await api(`/api/reports/${id}`, {}, { method: "DELETE" }); return true; }
  catch (error) { if (error.status === 401) { session.admin = false; updateAdminUi(); } setStatus("Could not delete the report: " + error.message, true); return false; }
}

// ---------------------------------------------------------------- settings: the list of crew shifts
function crewBlock(p, isNew) {
  const block = el("section", "manual-section crew-block"); if (!isNew) block.dataset.code = p.crew_shift;
  const head = el("h2", "", ""); head.append(document.createTextNode("Crew shift "));
  const code = el("input"); code.name = "code"; code.value = p.crew_shift || ""; code.maxLength = 3; code.size = 3; code.readOnly = !isNew; code.placeholder = "E";
  code.disabled = !session.admin; head.appendChild(code);
  if (session.admin) { const rm = el("button", "btn small", "Remove"); rm.type = "button"; rm.onclick = () => block.remove(); head.appendChild(rm); }
  block.appendChild(head);
  const grid = el("div", "preset-grid");
  for (const [key, title] of [["supervisor", "Supervisor"], ["ccr_members", "CCR Members"], ["site_members", "Site Members"]]) {
    const label = el("label", "", title), input = el("textarea"); input.name = key; input.value = p[key] || ""; input.disabled = !session.admin;
    label.appendChild(input); grid.appendChild(label);
  }
  block.appendChild(grid); return block;
}
async function runSettings() {
  $("#cards").replaceChildren(); $("#table tbody").replaceChildren(); $("#pageInfo").textContent = ""; $("#status").textContent = "";
  const list = await api("/api/settings/shift-presets"), root = $("#presetRows"); root.replaceChildren();
  list.forEach(p => root.appendChild(crewBlock(p, false)));
  $("#addCrew").hidden = !session.admin; $("#saveSettings").hidden = !session.admin;
  $("#settingsHint").textContent = session.admin ? "" : "Only the admin can change these defaults (Admin login, top right).";
  $("#settingsStatus").textContent = "";
}
async function saveSettings(event) {
  event.preventDefault(); $("#settingsStatus").textContent = "Saving…";
  const presets = [...$("#presetRows").querySelectorAll(".crew-block")].map(b => ({
    crew_shift: b.querySelector('[name="code"]').value.trim().toUpperCase(), supervisor: b.querySelector('[name="supervisor"]').value.trim(),
    ccr_members: b.querySelector('[name="ccr_members"]').value.trim(), site_members: b.querySelector('[name="site_members"]').value.trim() }));
  try { await api("/api/settings/shift-presets", {}, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(presets) });
    $("#settingsStatus").textContent = "Saved."; await runSettings(); $("#settingsStatus").textContent = "Saved.";
  } catch (error) { if (error.status === 401) { session.admin = false; updateAdminUi(); } $("#settingsStatus").textContent = error.message; }
}

// ---------------------------------------------------------------- wiring
function init() {
  initTheme();
  $("#go").onclick = () => { readForm(); state.offset = 0; run(); };
  $("#clear").onclick = () => { state = { route: state.route, q: "", type: "", from: "", to: "", equipment: "", partial: false, offset: 0 }; run(); };
  $("#prev").onclick = () => { state.offset = Math.max(0, state.offset - PAGE); run(); };
  $("#next").onclick = () => { state.offset += PAGE; run(); };
  $("#filters").addEventListener("keydown", e => { if (e.key === "Enter") $("#go").click(); });
  $("#type").onchange = () => $("#go").click();
  $("#overlay").onclick = closeReport; $("#dClose").onclick = closeReport;
  $("#newReport").onclick = () => openNewReport(); $("#newOverlay").onclick = closeNewReport; $("#newClose").onclick = closeNewReport;
  $("#newForm").addEventListener("submit", saveManualReport);
  $("#newForm").elements.report_date.addEventListener("change", updateDocNo);
  $("#newForm").elements.shift_interval.addEventListener("change", updateDocNo);
  $("#newForm").elements.report_type.addEventListener("change", updateDocNo);
  $("#newForm").elements.crew_shift.addEventListener("change", e => applyShiftPreset(e.target.value));
  $("#editReport").onclick = () => currentReportData && session.admin && openNewReport(currentReportData);
  $("#deleteReport").onclick = async () => { const r = currentReportData; if (r && await deleteReport(r.id, r.header.doc_no || r.report_date)) { closeReport(); await run(); } };
  $("#adminBtn").onclick = adminButton; $("#loginOverlay").onclick = closeLogin; $("#loginCancel").onclick = closeLogin; $("#loginBox").addEventListener("submit", submitLogin);
  $("#addCrew").onclick = () => $("#presetRows").appendChild(crewBlock({ crew_shift: "" }, true));
  $("#reportPrev").onclick = () => navigateReport(-1); $("#reportNext").onclick = () => navigateReport(1);
  $("#settingsForm").addEventListener("submit", saveSettings);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeReport(); closeNewReport(); closeLogin(); }
    if (e.key === "/" && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
  });
  window.addEventListener("hashchange", () => { readHash(); run(); });
  if (!location.hash) location.hash = "#/search";
  readHash(); loadMe().then(run);
}
init();
