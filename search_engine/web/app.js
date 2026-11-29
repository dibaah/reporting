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
  if (!r.ok) { let m = r.statusText; try { m = (await r.json()).detail || m; } catch (_) {} throw new Error(m); }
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
    const remove = el("button", "btn danger", "Delete");
    remove.type = "button";
    remove.onclick = async e => {
      e.stopPropagation();
      if (!confirm(`Delete report ${docNo || r.report_date}? This removes it from the database; the source Excel file is kept.`)) return;
      remove.disabled = true;
      try { await api(`/api/reports/${r.id}`, {}, { method: "DELETE" }); await run(); }
      catch (error) { setStatus("Could not delete report: " + error.message, true); remove.disabled = false; }
    };
    tr.lastElementChild.appendChild(remove);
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
    const groups = reportDisplayGroups(r);
    let visibleCount = 0, hitRow = null;
    for (const [section, rows] of groups) {
      if (!rows.length) continue;
      const slug = section.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const card = el("section", `section-card section-${slug}`); card.appendChild(el("h2", "", section));
      const table = el("table"), head = el("thead"), hr = el("tr");
      const columns = section === "Report Activity" ? ["Item", "Remarks"]
        : section === "GTG & Power Plant" ? ["Item", "Remarks"]
        : section === "Storage Tanks Levels" ? ["Item", "Value"]
        : section === "Other" ? ["Item", "Remarks"] : ["Item", "Remarks"];
      columns.forEach(c => hr.appendChild(el("th", "", c)));
      head.appendChild(hr); table.appendChild(head);
      const body = el("tbody");
      for (const row of rows) {
        const tr = el("tr", row.line.id === hitLineId ? "hit" : "");
        tr.append(td(row.item), td(section === "Storage Tanks Levels" ? row.value : row.remarks));
        if (row.line.id === hitLineId) hitRow = tr;
        body.appendChild(tr); visibleCount++;
      }
      table.appendChild(body); card.appendChild(table); $("#dSections").appendChild(card);
    }
    $("#dSub").textContent = `${visibleCount} items · source: ${r.source.file_name} (${r.source.origin})`;
    $("#editReport").hidden = false;
    updateReportNav();
    if (hitRow) hitRow.scrollIntoView({ block: "center" });
  } catch (e) { $("#dTitle").textContent = "Cannot open report"; $("#dSub").textContent = e.message; }
}
function closeReport() { $("#overlay").hidden = true; $("#drawer").hidden = true; }

function reportDisplayGroups(report) {
  const groups = new Map([["Report Activity", []], ["GTG & Power Plant", []], ["Storage Tanks Levels", []], ["Other", []]]);
  let otherNo = 0, activityNo = 0;
  const otherAllowed = line => {
    const area = (line.section || "").toLowerCase(), label = line.label || "";
    return area === "other"
      || (area.includes("utility") && /(?:H\.?P\.?|L\.?P\.?)\s+flare\s+stack/i.test(label))
      || (area === "remark" && /(?:L\.?C\.?|H\.?C\.?)\s+export\s+rate/i.test(line.text || ""))
      || (area.includes("well") && /^(?:H\.?C\.?|L\.?C\.?)\s*(?:well\s*)?no\b|^W\.?D\b/i.test(label));
  };
  for (const line of report.lines) {
    const section = (line.section || "").toLowerCase(), label = (line.label || "").toLowerCase();
    if (section === "crew") continue;
    if (label === "activity" || section === "report activity" || section.includes("gas treatment")) {
      const remarks = label === "activity" || section === "report activity" ? line.text || "" : [line.label, line.text].filter(Boolean).join(": ");
      groups.get("Report Activity").push({ line, item: String(++activityNo), remarks, value: "" });
    } else if (section.includes("gtg") || section.includes("power plant")) {
      const extra = line.numeric_value != null && !String(line.text || "").includes(String(line.numeric_value))
        ? ` ${line.numeric_value}` : "";
      const unit = line.unit && !String(line.text || "").toLowerCase().includes(line.unit.toLowerCase()) ? ` ${line.unit}` : "";
      groups.get("GTG & Power Plant").push({ line, item: line.label || "", remarks: `${line.text || ""}${extra}${unit}`.trim(), value: "" });
    } else if (section.includes("storage tank")) {
      groups.get("Storage Tanks Levels").push({ line, item: line.label || "", remarks: "", value: fmtNum(line.numeric_value ?? line.text) });
    } else if (otherAllowed(line)) {
      let remarks = section === "other" ? (line.text || "") : [line.label, line.text].filter(Boolean).join(": ");
      if (line.numeric_value != null && !String(line.text || "").includes(String(line.numeric_value)))
        remarks = `${remarks}${remarks ? ": " : ""}${line.numeric_value}`;
      if (line.unit && !remarks.toLowerCase().includes(line.unit.toLowerCase())) remarks = `${remarks} ${line.unit}`.trim();
      const exportRates = (line.text || "").match(/(?:L\.?C\.?|H\.?C\.?)\s+Export\s+Rate\s*[:=]?\s*[\d,]+(?:\.\d+)?\s*[A-Za-z/]+/ig);
      for (const value of exportRates?.length ? exportRates : [remarks])
        groups.get("Other").push({ line, item: String(++otherNo), remarks: value, value: "" });
    }
  }
  return groups;
}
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
function addManualRow(section, holder) {
  const row = el("div", "manual-row"); row.dataset.section = section;
  const field = (title, name, type = "text") => {
    const label = el("label", "", title), input = type === "textarea" ? el("textarea") : el("input");
    input.name = name; if (type !== "textarea") input.type = type;
    if (type === "number") input.step = "any";
    if ((section === "Other" || section === "Report Activity") && name === "item") input.readOnly = true;
    label.appendChild(input); row.appendChild(label);
  };
  field("Item", "item");
  if (section === "Storage Tanks Levels") field("Value", "value", "number");
  else field("Remarks", "remarks", "textarea");
  const remove = el("button", "btn small", "×"); remove.type = "button"; remove.title = "Remove row";
  remove.onclick = () => { row.remove(); renumberManualRows(section, holder); }; row.appendChild(remove);
  holder.appendChild(row);
  renumberManualRows(section, holder);
}
function renumberManualRows(section, holder) {
  if (section !== "Report Activity" && section !== "Other") return;
  [...holder.children].forEach((row, i) => { const input = row.querySelector('[name="item"]'); if (input) input.value = String(i + 1); });
}
function initManualForm() {
  const root = $("#manualSections"); root.replaceChildren();
  for (const section of MANUAL_SECTIONS) {
    const box = el("section", "manual-section"); box.dataset.section = section;
    box.appendChild(el("h2", "", section));
    const rows = el("div", "manual-rows"); box.appendChild(rows); addManualRow(section, rows);
    const add = el("button", "btn small", "Add line"); add.type = "button"; add.onclick = () => addManualRow(section, rows); box.appendChild(add);
    root.appendChild(box);
  }
}
function generatedDocNo() {
  const f = new FormData($("#newForm")), d = f.get("report_date"), interval = f.get("shift_interval");
  return d ? `CWRS-${d.replaceAll("-", "")}${interval === "Night" ? "N" : "D"}` : "";
}
function updateDocNo() { $("#newForm").elements.doc_no.value = generatedDocNo(); }
async function loadShiftPresets() {
  try { shiftPresets = await api("/api/settings/shift-presets"); } catch (_) { shiftPresets = []; }
}
function applyShiftPreset(shift) {
  const preset = shiftPresets.find(p => p.crew_shift === shift);
  if (!preset) return;
  $("#newForm").elements.supervisor.value = preset.supervisor || "";
  $("#newForm").elements.ccr_members.value = preset.ccr_members || "";
  $("#newForm").elements.site_members.value = preset.site_members || "";
}
async function openNewReport(report = null) {
  closeReport(); $("#newForm").reset(); $("#newError").textContent = ""; initManualForm();
  editingReportId = report?.id ?? null;
  $("#newDrawer .drawer-title").textContent = report ? "Edit Report" : "New 12H Report";
  $("#newForm").elements.report_type.value = "12H";
  $("#newForm").elements.report_date.value = report?.report_date || "";
  $("#newForm").elements.shift_interval.value = report?.shift || "Day";
  const crew = report?.header?.crew_shift || String(report?.header?.crew || "").match(/\b([ABC])\b/i)?.[1] || "A";
  $("#newForm").elements.crew_shift.value = crew;
  $("#newForm").elements.supervisor.value = report?.header?.supervisor || "";
  $("#newForm").elements.ccr_members.value = report?.header?.ccr_members || "";
  $("#newForm").elements.site_members.value = report?.header?.site_members || "";
  await loadShiftPresets();
  if (!report) applyShiftPreset($("#newForm").elements.crew_shift.value);
  const groups = report ? reportDisplayGroups(report) : null;
  if (groups) for (const section of MANUAL_SECTIONS) {
    const holder = $(`.manual-section[data-section="${section}"] .manual-rows`);
    const rows = groups.get(section) || [];
    if (!rows.length) continue;
    holder.replaceChildren();
    rows.forEach(data => {
      addManualRow(section, holder);
      const row = holder.lastElementChild;
      row.querySelector('[name="item"]').value = data.item;
      if (row.querySelector('[name="remarks"]')) row.querySelector('[name="remarks"]').value = data.remarks;
      if (row.querySelector('[name="value"]')) row.querySelector('[name="value"]').value = data.value;
    });
  }
  $("#editReport").hidden = !report;
  updateDocNo();
  $("#newOverlay").hidden = false; $("#newDrawer").hidden = false;
}
function closeNewReport() { $("#newOverlay").hidden = true; $("#newDrawer").hidden = true; }
async function saveManualReport(event) {
  event.preventDefault(); $("#newError").textContent = "";
  const form = new FormData($("#newForm"));
  const lines = [...$("#manualSections").querySelectorAll(".manual-row")].map(row => {
    const get = name => row.querySelector(`[name="${name}"]`)?.value?.trim() || "";
    const rawValue = get("value");
    return { section: row.dataset.section, item: get("item"), remarks: get("remarks"), value: rawValue ? Number(rawValue) : null, unit: get("unit") };
  }).filter(line => line.item || line.remarks || line.value !== null);
  const payload = { report_type: form.get("report_type"), report_date: form.get("report_date"), shift_interval: form.get("shift_interval"),
                    crew_shift: form.get("crew_shift"), supervisor: form.get("supervisor").trim(), ccr_members: form.get("ccr_members").trim(),
                    site_members: form.get("site_members").trim(), lines };
  try {
    const result = await api(editingReportId ? `/api/reports/${editingReportId}` : "/api/reports", {},
      { method: editingReportId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    closeNewReport(); await run(); await openReport(result.id);
  } catch (error) { $("#newError").textContent = error.message; }
}

async function runSettings() {
  $("#cards").replaceChildren(); $("#table tbody").replaceChildren(); $("#pageInfo").textContent = ""; $("#status").textContent = "";
  await loadShiftPresets(); const root = $("#presetRows"); root.replaceChildren();
  for (const letter of "ABC") {
    const p = shiftPresets.find(x => x.crew_shift === letter) || { crew_shift: letter };
    const row = el("section", "manual-section"); row.appendChild(el("h2", "", `Shift ${letter}`));
    const grid = el("div", "preset-grid");
    for (const [key, title] of [["supervisor", "Supervisor"], ["ccr_members", "CCR Members"], ["site_members", "Site Members"]]) {
      const label = el("label", "", title), input = el("textarea"); input.name = `${letter}.${key}`; input.value = p[key] || ""; label.appendChild(input); grid.appendChild(label);
    }
    row.appendChild(grid); root.appendChild(row);
  }
}
async function saveSettings(event) {
  event.preventDefault(); $("#settingsStatus").textContent = "Saving…";
  const presets = [..."ABC"].map(crew_shift => {
    const get = key => $("#settingsForm").elements.namedItem(`${crew_shift}.${key}`).value.trim();
    return { crew_shift, supervisor: get("supervisor"), ccr_members: get("ccr_members"), site_members: get("site_members") };
  });
  try { await api("/api/settings/shift-presets", {}, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(presets) });
    shiftPresets = presets; $("#settingsStatus").textContent = "Saved.";
  } catch (error) { $("#settingsStatus").textContent = error.message; }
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
  $("#newReport").onclick = openNewReport; $("#newOverlay").onclick = closeNewReport; $("#newClose").onclick = closeNewReport;
  $("#newForm").addEventListener("submit", saveManualReport);
  $("#newForm").elements.report_date.addEventListener("change", updateDocNo);
  $("#newForm").elements.shift_interval.addEventListener("change", updateDocNo);
  $("#newForm").elements.crew_shift.addEventListener("change", e => applyShiftPreset(e.target.value));
  $("#editReport").onclick = () => currentReportData && openNewReport(currentReportData);
  $("#reportPrev").onclick = () => navigateReport(-1); $("#reportNext").onclick = () => navigateReport(1);
  $("#settingsForm").addEventListener("submit", saveSettings);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeReport(); closeNewReport(); }
    if (e.key === "/" && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
  });
  window.addEventListener("hashchange", () => { readHash(); run(); });
  if (!location.hash) location.hash = "#/search";
  readHash(); run();
}
init();
