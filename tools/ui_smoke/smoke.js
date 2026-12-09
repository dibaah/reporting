// Drives the real page (index.html + app.js) against the real server, like a person would. Run by tools/ui_smoke.js
const { JSDOM } = require("jsdom");
const BASE = process.env.BASE || "http://127.0.0.1:8765";
const ADMIN_PW = process.env.ADMIN_PW || "test-pass";
let cookie = "";
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "   -> " + detail}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function nodeFetch(url, opts = {}) {
  const u = new URL(url, BASE);
  const method = (opts.method || "GET").toUpperCase();
  const headers = { ...(opts.headers || {}) };
  if (cookie) headers.cookie = cookie;
  if (method !== "GET") headers.origin = BASE;                      // a browser always sends Origin on these
  const r = await fetch(u, { ...opts, method, headers });
  for (const c of (r.headers.getSetCookie?.() || [])) { const [kv] = c.split(";"); cookie = /Max-Age=0|expires=Thu, 01 Jan 1970/i.test(c) ? "" : kv; }
  return r;
}
const apiJson = async (path, opts) => (await nodeFetch(path, opts)).json();

async function openPage() {
  const dom = await JSDOM.fromURL(BASE + "/", {
    runScripts: "dangerously", resources: "usable", pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = (u, o) => nodeFetch(typeof u === "string" ? u : u.toString(), o);
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      w.Element.prototype.scrollIntoView = function () {};
      w.confirm = () => true; w.alert = () => {};
      w.addEventListener("error", e => { console.log("PAGE ERROR:", e.message); results.push({ name: "page error: " + e.message, ok: false }); });
    },
  });
  const w = dom.window, d = w.document;
  const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const until = async (fn, what, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = fn(); if (v) return v; } catch (_) {} await sleep(40); } throw new Error("timed out waiting for: " + what); };
  const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };
  const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
  const submit = form => form.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  await until(() => $("#adminBtn") && $("#status") !== null, "page start");
  return { dom, w, d, $, $$, until, type, click, submit };
}

(async () => {
  // set up: log in through the API, remember the crew list, put in a known one (restored at the end)
  await apiJson("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: ADMIN_PW }) });
  const originalPresets = await apiJson("/api/settings/shift-presets");
  const put = body => apiJson("/api/settings/shift-presets", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  await put(["A", "B", "C", "D"].map(c => ({ crew_shift: c, supervisor: c === "B" ? "M. Samaei" : "", ccr_members: "", site_members: "" })));
  await apiJson("/api/admin/logout", { method: "POST" }); cookie = "";
  let P = await openPage();
  const { until } = P;
  try {
    // ---- anyone (not admin) --------------------------------------------------------------
    P.w.location.hash = "#/reports";
    await until(() => P.$$("#table tbody tr").length > 0, "reports list");
    check("reports list loads, no Delete button for a normal user", P.$$("#table tbody .btn.danger").length === 0);
    check("admin button says 'Admin login'", P.$("#adminBtn").textContent === "Admin login");

    P.click(P.$("#newReport"));
    await until(() => !P.$("#newDrawer").hidden && P.$$(".manual-section").length === 4, "new report form");
    const f = P.$("#newForm").elements;
    const types = [...f.report_type.options].map(o => [o.value, o.disabled]);
    check("report types: 12H enabled, Biweekly and Monthly listed but disabled", JSON.stringify(types) === JSON.stringify([["12H", false], ["Biweekly", true], ["Monthly", true]]), JSON.stringify(types));
    check("crew list comes from settings (A to D)", [...f.crew_shift.options].map(o => o.value).join("") === "ABCD");
    const count = g => P.$$(`.manual-section[data-section="${g}"] .manual-row`).length;
    check("form follows the imported report: 11 tanks, 9 'Other' rows, 2 GTG rows, 1 activity row", count("Storage Tanks Levels") === 11 && count("Other") === 9 && count("GTG & Power Plant") === 2 && count("Report Activity") === 1, [count("Storage Tanks Levels"), count("Other"), count("GTG & Power Plant"), count("Report Activity")].join());
    const firstTank = P.$('.manual-section[data-section="Storage Tanks Levels"] .manual-row');
    check("standard rows: item fixed, unit prefilled with %, value empty", firstTank.querySelector('[name="item"]').readOnly && firstTank.querySelector('[name="item"]').value === "LC TK 501" && firstTank.querySelector('[name="unit"]').value === "%" && firstTank.querySelector('[name="value"]').value === "");
    const hc = [...P.$$('.manual-section[data-section="Other"] .manual-row')].find(r => r.querySelector('[name="item"]').value === "HP flare stack drain volume@ 06:00 A.M.");
    check("flare row has unit 'lits'", hc && hc.querySelector('[name="unit"]').value === "lits");

    P.type(f.report_date, "2096-03-04"); await until(() => f.doc_no.value === "CWRS-20960304D", "doc no day");
    P.type(f.shift_interval, "Night"); await until(() => f.doc_no.value === "CWRS-20960304N", "doc no night");
    check("document number is generated: CWRS + date + D/N", f.doc_no.value === "CWRS-20960304N" && f.doc_no.readOnly);

    // fill a few rows like a user, submit
    const rowOf = (g, item) => [...P.$$(`.manual-section[data-section="${g}"] .manual-row`)].find(r => r.querySelector('[name="item"]').value === item);
    P.type(f.crew_shift, "B"); await sleep(50);
    check("choosing crew B fills its default supervisor", f.supervisor.value === "M. Samaei", f.supervisor.value);
    P.type(rowOf("Storage Tanks Levels", "LC TK 501").querySelector('[name="value"]'), "50.5");
    P.type(rowOf("Other", "HC No").querySelector('[name="value"]'), "25");
    P.type(rowOf("Other", "LC Export Rate").querySelector('[name="value"]'), "83000");
    P.type(P.$('.manual-section[data-section="Report Activity"] [name="remarks"]'), "Strainer cleaning done");
    P.submit(P.$("#newForm"));
    await until(() => !P.$("#drawer").hidden && /CWRS|12H report/.test(P.$("#dTitle").textContent) && P.$$("#dSections .section-card").length >= 3, "new report shown");
    check("saved report opens in the viewer", P.$("#dTitle").textContent.startsWith("12H report · 2096-03-04 · Night"), P.$("#dTitle").textContent);
    const cards = P.$$("#dSections .section-card").map(c => c.querySelector("h2").textContent);
    check("viewer shows only the four groups (those with content)", cards.join("|") === "Report Activity|Storage Tanks Levels|Other", cards.join("|"));
    const tankRow = P.$$("#dSections .section-storage-tanks-levels tbody tr")[0];
    check("tank row shows value and unit", tankRow && tankRow.textContent.includes("LC TK 501") && tankRow.textContent.includes("50.5") && tankRow.textContent.includes("%"));
    check("normal user sees no Edit / Delete in the viewer", P.$("#editReport").hidden && P.$("#deleteReport").hidden);
    const created = (await apiJson("/api/reports", {})).reports.find(r => r.header.doc_no === "CWRS-20960304N");
    check("report exists in the database with the generated number", !!created);
    const newId = created.id;

    // ---- settings (read-only for a normal user) -----------------------------------------
    P.click(P.$("#drawer .icon-btn")); P.w.location.hash = "#/settings";
    await until(() => P.$$("#presetRows .crew-block").length === 4, "settings crews");
    check("settings: crew list visible, fields disabled, no Save / Add for a normal user", P.$$("#presetRows textarea").every(t => t.disabled) && P.$("#saveSettings").hidden && P.$("#addCrew").hidden && /admin/i.test(P.$("#settingsHint").textContent));

    // ---- admin login ---------------------------------------------------------------------
    P.click(P.$("#adminBtn")); await until(() => !P.$("#loginBox").hidden, "login box");
    P.type(P.$("#loginPassword"), "wrong"); P.submit(P.$("#loginBox"));
    await until(() => P.$("#loginError").textContent, "login error");
    check("wrong password shows an error", /wrong/i.test(P.$("#loginError").textContent), P.$("#loginError").textContent);
    P.type(P.$("#loginPassword"), ADMIN_PW); P.submit(P.$("#loginBox"));
    await until(() => P.$("#adminBtn").textContent.startsWith("Log out"), "admin mode");
    check("admin mode is on", P.$("#adminInfo").textContent === "Admin mode" && P.$("#loginBox").hidden);
    await until(() => !P.$("#saveSettings").hidden, "settings reload as admin");
    check("settings become editable for the admin", P.$$("#presetRows textarea").every(t => !t.disabled) && !P.$("#addCrew").hidden);

    // crew list as a setting: add crew E with a supervisor, remove nothing
    P.click(P.$("#addCrew")); const blocks = P.$$("#presetRows .crew-block"); const nb = blocks[blocks.length - 1];
    P.type(nb.querySelector('[name="code"]'), "e"); P.type(nb.querySelector('[name="supervisor"]'), "Sup E");
    P.submit(P.$("#settingsForm")); await until(() => P.$("#settingsStatus").textContent === "Saved." && P.$$("#presetRows .crew-block").length === 5, "settings saved");
    const presets = await apiJson("/api/settings/shift-presets");
    check("crew E was added to the setting", presets.map(p => p.crew_shift).join("") === "ABCDE" && presets[4].supervisor === "Sup E");

    // ---- the admin edits the hand-entered report ----------------------------------------
    P.w.location.hash = "#/reports"; await until(() => P.$$("#table tbody tr").length > 0 && P.$$("#table tbody .btn.danger").length > 0, "list with delete buttons");
    check("admin sees a Delete button on each row", P.$$("#table tbody .btn.danger").length === P.$$("#table tbody tr").length);
    const myRow = P.$$("#table tbody tr").find(tr => tr.textContent.includes("CWRS-20960304N")); P.click(myRow);
    await until(() => !P.$("#editReport").hidden && P.$("#dTitle").textContent.includes("2096-03-04"), "viewer with Edit");
    check("admin sees Edit and Delete in the viewer", !P.$("#editReport").hidden && !P.$("#deleteReport").hidden);
    P.click(P.$("#editReport")); await until(() => !P.$("#newDrawer").hidden && P.$("#newDrawer .drawer-title").textContent === "Edit Report", "edit form");
    const ef = P.$("#newForm").elements;
    check("edit form: type locked, number kept, header filled", ef.report_type.disabled && ef.doc_no.value === "CWRS-20960304N" && ef.supervisor.value === "M. Samaei" && ef.crew_shift.value === "B");
    const tankEdit = [...P.$$('.manual-section[data-section="Storage Tanks Levels"] .manual-row')][0];
    check("edit form shows only the rows that exist, with their values", P.$$('.manual-section[data-section="Storage Tanks Levels"] .manual-row').length === 1 && tankEdit.querySelector('[name="value"]').value === "50.5" && tankEdit.querySelector('[name="item"]').readOnly);
    P.type(tankEdit.querySelector('[name="value"]'), "51.25"); P.submit(P.$("#newForm"));
    await until(() => !P.$("#drawer").hidden && P.$("#dSections").textContent.includes("51.25"), "edited value shown");
    const edited = await apiJson(`/api/reports/${newId}`);
    check("edit saved: tank value 51.25, other lines unchanged", edited.lines.find(l => l.label === "LC TK 501").numeric_value === 51.25 && edited.lines.length === 4, JSON.stringify(edited.lines.map(l => [l.label, l.numeric_value])));

    // ---- Save on an IMPORTED report without changes must change nothing ------------------
    const imported = (await apiJson("/api/reports", {})).reports.find(r => r.header.doc_no === "CWRS-20990105D");
    if (imported) {
      const before = JSON.stringify((await apiJson(`/api/reports/${imported.id}`)).lines);
      P.w.location.hash = "#/reports"; await sleep(100); await until(() => P.$$("#table tbody tr").length > 0, "list");
      P.click(P.$$("#table tbody tr").find(tr => tr.textContent.includes("CWRS-20990105D")));
      await until(() => P.$("#dTitle").textContent.includes("2099-01-05"), "imported report open");
      P.click(P.$("#editReport")); await until(() => P.$("#newDrawer .drawer-title").textContent === "Edit Report" && P.$$(".manual-row").length > 20, "edit imported");
      const wr = P.$$(".wr-note").map(n => n.textContent);
      check("edit form shows the WR/WO links (kept, read-only)", wr.length === 2 && wr.every(t => t.includes("WO Request")), wr.join("|"));
      P.submit(P.$("#newForm")); await until(() => !P.$("#newDrawer").hidden === false, "saved"); await sleep(300);
      const after = JSON.stringify((await apiJson(`/api/reports/${imported.id}`)).lines);
      check("Save without any change leaves every line, extra and WR/WO link identical", before === after);
      const hasOil = (await apiJson(`/api/reports/${imported.id}`)).lines.some(l => l.section === "Oil Treatment");
      check("lines the form does not show (Oil Treatment ...) are still there", hasOil);
    } else console.log("(imported sample not found: skipping the imported-report checks)");

    // ---- delete from the viewer ---------------------------------------------------------
    P.click(P.$("#drawer .icon-btn")); P.w.location.hash = "#/reports"; await sleep(100);
    await until(() => P.$$("#table tbody tr").find(tr => tr.textContent.includes("CWRS-20960304N")), "row");
    P.click(P.$$("#table tbody tr").find(tr => tr.textContent.includes("CWRS-20960304N")));
    await until(() => !P.$("#deleteReport").hidden && P.$("#dTitle").textContent.includes("2096-03-04"), "viewer");
    P.click(P.$("#deleteReport")); await until(() => !P.$$("#table tbody tr").some(tr => tr.textContent.includes("CWRS-20960304N")) && P.$("#drawer").hidden, "deleted");
    check("Delete removes the report completely", (await nodeFetch(`/api/reports/${newId}`)).status === 404);

    // ---- log out --------------------------------------------------------------------------
    P.click(P.$("#adminBtn")); await until(() => P.$("#adminBtn").textContent === "Admin login", "logged out");
    check("after logout there are no Delete buttons and the API refuses admin calls", P.$$("#table tbody .btn.danger").length === 0 && (await nodeFetch("/api/reports/1", { method: "DELETE" })).status === 401);
  } catch (e) { console.log("HARNESS ERROR:", e.message); results.push({ name: "harness: " + e.message, ok: false }); }
  try { await apiJson("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: ADMIN_PW }) }); await put(originalPresets); } catch (_) {}
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} checks passed`);
  process.exit(bad ? 1 : 0);
})();
