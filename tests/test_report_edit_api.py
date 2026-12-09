"""The write side of the preview server: admin login, New report, Edit, Delete, crew defaults, request guards.

Everything goes through the real API (it commits), so every test cleans up after itself."""
import datetime as dt
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select

from database import seed
from database.db import session_scope
from database.models import (
    AlertEvent, AppSetting, JobRun, KeywordRule, RawCells, Report, ReportLine, ReportMetric, SourceFile,
)
from ingestion_engine.historical import run_import
from parser_engine.pipeline import parse_file
from parser_engine.registry import Registry
from parser_engine.store import save_outcome
from parser_engine.templates.ctep_shift_report import CtepShiftReport
from search_engine import security
from search_engine.api import app
from search_engine.report_form import display_rows
from search_engine.report_form import GROUPS

SAMPLES = Path(__file__).parent / "samples"


def registry():
    r = Registry()
    r.add(CtepShiftReport())
    return r


def body(day=1, shift="Day", crew="A", rows=None, year=2095, **kw):
    return {"report_type": "12H", "report_date": f"{year}-01-{day:02d}", "shift_interval": shift, "crew_shift": crew,
            "supervisor": "T.Supervisor", "ccr_members": "A.One", "site_members": "B.Two",
            "lines": rows if rows is not None else NEW_ROWS, **kw}


NEW_ROWS = [
    {"section": "Report Activity", "item": "1", "remarks": "Strainer cleaning done"},
    {"section": "Report Activity", "item": "2", "remarks": "Filter elements replaced"},
    {"section": "Storage Tanks Levels", "item": "LC TK 501", "value": 47.7, "unit": "%"},
    {"section": "Storage Tanks Levels", "item": "LC TK 511"},                       # a standard row left empty
    {"section": "Other", "item": "HC No", "value": 25},
    {"section": "Other", "item": "HP flare stack drain volume@ 06:00 A.M.", "value": 200, "unit": "lits"},
    {"section": "Other", "item": "LC Export Rate", "value": 83000, "unit": "bbl/day"},
    {"section": "GTG & Power Plant", "item": "Available stand-by units", "remarks": "GTG 2 and GTG 5 are standby."},
]


@pytest.fixture(scope="module", autouse=True)
def _seed():
    seed.run()


@pytest.fixture()
def env(monkeypatch):
    monkeypatch.setenv("ADMIN_PASSWORD", "test-pass")
    monkeypatch.setenv("ALLOWED_HOSTS", "testserver")
    security._failed.clear()
    with session_scope() as s:
        old = s.get(AppSetting, "shift_presets")
        saved = old.value if old else None
        if old is not None:
            s.delete(old)                                  # every test starts from the default crew list (A, B, C, D)
        max_job = s.scalar(select(func.max(JobRun.id))) or 0
    yield
    with session_scope() as s:
        ids = s.scalars(select(Report.id).where(Report.report_date >= dt.date(2090, 1, 1))).all()
        files = s.scalars(select(SourceFile.id).where(SourceFile.file_name.like("CWRS-209%") | SourceFile.file_name.like("CSR-209%"))).all()
        s.execute(delete(AlertEvent).where(AlertEvent.source_file_id.in_(files))) if files else None
        if ids:
            s.execute(delete(Report).where(Report.id.in_(ids)))
        if files:
            s.execute(delete(SourceFile).where(SourceFile.id.in_(files)))
        s.execute(delete(KeywordRule).where(KeywordRule.keyword == "zq-edit-test"))
        s.execute(delete(JobRun).where(JobRun.job_type == "admin_delete", JobRun.id > max_job))
        row = s.get(AppSetting, "shift_presets")
        if row is not None:
            s.delete(row)
        if saved is not None:                              # put back what the database had before the test
            s.flush()
            s.add(AppSetting(key="shift_presets", value=saved, description="Crew shifts with default supervisor and crew lists (JSON)"))
    security._failed.clear()


@pytest.fixture()
def anon(env):
    return TestClient(app)


@pytest.fixture()
def admin(env):
    c = TestClient(app)
    assert c.post("/api/admin/login", json={"password": "test-pass"}).status_code == 200
    return c


def import_sample(name="CWRS-20990105D"):
    """An IMPORTED report, as the historical importer stores it (synthetic file, same structure as the real ones)."""
    reg = registry()
    out = parse_file(SAMPLES / f"{name}.xlsx", reg)
    assert out.ok
    with session_scope() as s:
        sf = SourceFile(origin="archive", file_name=f"{name}.xlsx", sha256=uuid.uuid4().hex * 2, path=f"/x/{name}.xlsx")
        save_outcome(s, sf, out, reg)
        return s.scalar(select(Report.id).where(Report.source_file_id == sf.id)), sf.id


def dump(report_id):
    """Everything stored for a report, to compare before and after an edit."""
    with session_scope() as s:
        lines = s.scalars(select(ReportLine).where(ReportLine.report_id == report_id).order_by(ReportLine.id)).all()
        metrics = s.scalars(select(ReportMetric).where(ReportMetric.report_id == report_id)).all()
        return ([(l.id, l.line_no, l.section, l.label, l.text, float(l.numeric_value) if l.numeric_value is not None else None, l.unit, l.extra) for l in lines],
                sorted((m.metric, m.equipment, float(m.value), m.unit) for m in metrics))


def form_body(api, rid, edit=None):
    """What the Edit form sends when the admin presses Save: the rows it was given (with their line ids)."""
    rep = api.get(f"/api/reports/{rid}").json()
    rows = [{"section": g, "item": r["item"], "remarks": r["remarks"], "value": r["value"], "unit": r["unit"], "line_id": r["line_id"], "part": r["part"]}
            for g in GROUPS for r in rep["groups"][g]]
    if edit:
        edit(rows)
    h = rep["header"]
    return rep, {"report_type": rep["report_type"], "report_date": rep["report_date"], "shift_interval": rep["shift"],
                 "crew_shift": h.get("crew_shift") or h.get("crew") or "A", "supervisor": h.get("supervisor") or "x",
                 "ccr_members": h.get("ccr_members") or "", "site_members": h.get("site_members") or "", "lines": rows}


def row(rows, group, item):
    return next(r for r in rows if r["section"] == group and r["item"] == item)


# ================================================================ who may do what

def test_only_the_admin_may_edit_delete_or_change_the_crew_list(anon):
    assert anon.get("/api/me").json() == {"admin": False, "admin_configured": True}
    assert anon.put("/api/reports/1", json=body()).status_code == 401
    assert anon.delete("/api/reports/1").status_code == 401
    assert anon.put("/api/settings/shift-presets", json=[{"crew_shift": "A"}]).status_code == 401
    assert anon.get("/api/settings/shift-presets").status_code == 200              # reading the list is open
    assert anon.post("/api/reports", json=body(day=20)).status_code == 201          # anyone may create a NEW report


def test_login_logout_and_forged_cookies(anon):
    assert anon.post("/api/admin/login", json={"password": "wrong"}).status_code == 401
    assert anon.post("/api/admin/login", json={"password": "test-pass"}).json() == {"admin": True}
    assert anon.get("/api/me").json()["admin"] is True
    cookie = anon.cookies.get("ri_admin")
    anon.post("/api/admin/logout")
    assert anon.get("/api/me").json()["admin"] is False
    for forged in ("9999999999.deadbeef", "1.abc", "garbage", cookie.split(".")[0] + ".00"):
        c = TestClient(app, cookies={"ri_admin": forged})
        assert c.get("/api/me").json()["admin"] is False and c.delete("/api/reports/1").status_code == 401
    expired = f"{int(security.time.time()) - 5}"
    assert not security.valid_token(f"{expired}.{security._sign(expired)}")        # correctly signed but expired


def test_without_a_configured_password_nobody_is_admin(anon, monkeypatch):
    monkeypatch.delenv("ADMIN_PASSWORD")
    assert anon.get("/api/me").json() == {"admin": False, "admin_configured": False}
    assert anon.post("/api/admin/login", json={"password": "anything"}).status_code == 503
    assert anon.put("/api/reports/1", json=body()).status_code == 503


def test_too_many_wrong_passwords_are_throttled(anon):
    codes = [anon.post("/api/admin/login", json={"password": "x"}).status_code for _ in range(7)]
    assert codes[:5] == [401] * 5 and codes[5:] == [429, 429]
    assert anon.post("/api/admin/login", json={"password": "test-pass"}).status_code == 429     # even the right one waits


def test_requests_from_another_website_or_host_are_refused(anon):
    assert anon.post("/api/reports", json=body(day=21), headers={"Origin": "http://evil.example"}).status_code == 403
    assert anon.post("/api/reports", json=body(day=21), headers={"Origin": "http://testserver"}).status_code == 201
    assert anon.get("/api/me", headers={"Host": "evil.example"}).status_code == 403          # DNS-rebinding style
    r = anon.get("/api/me")
    assert r.headers["x-frame-options"] == "DENY" and r.headers["x-content-type-options"] == "nosniff" and r.headers["cache-control"] == "no-store"


# ================================================================ the form, doc numbers, crews

def test_form_template_and_document_numbers(anon):
    f = anon.get("/api/report-form").json()
    assert [(t["name"], t["enabled"], t["doc_prefix"]) for t in f["report_types"]] == [("12H", True, "CWRS"), ("Biweekly", False, None), ("Monthly", False, None)]
    assert [c["crew_shift"] for c in f["crews"]] == ["A", "B", "C", "D"]
    assert [r["item"] for r in f["groups"]["Other"]][:3] == ["HC No", "LC No", "WD"] and len(f["groups"]["Storage Tanks Levels"]) == 11
    assert {r["unit"] for r in f["groups"]["Storage Tanks Levels"]} == {"%"} and f["groups"]["Report Activity"] == []
    q = {"report_type": "12H", "report_date": "2026-11-30", "shift_interval": "Day"}
    assert anon.get("/api/doc-no", params=q).json() == {"doc_no": "CWRS-20261130D"}
    assert anon.get("/api/doc-no", params={**q, "shift_interval": "Night"}).json() == {"doc_no": "CWRS-20261130N"}
    assert anon.get("/api/doc-no", params={**q, "report_type": "Monthly"}).status_code == 422
    assert anon.get("/api/doc-no", params={**q, "shift_interval": "Evening"}).status_code == 422


def test_crew_list_is_a_setting(admin, anon):
    assert admin.post("/api/reports", json=body(day=2, crew="D")).status_code == 201           # D exists by default
    new = [{"crew_shift": c, "supervisor": f"Sup {c}", "ccr_members": "x", "site_members": "y"} for c in ("a", "B", "E")]
    assert admin.put("/api/settings/shift-presets", json=new).json() == {"saved": True}
    got = anon.get("/api/settings/shift-presets").json()
    assert [p["crew_shift"] for p in got] == ["A", "B", "E"] and got[2]["supervisor"] == "Sup E"
    assert admin.post("/api/reports", json=body(day=3, crew="E")).status_code == 201
    assert admin.post("/api/reports", json=body(day=4, crew="D")).status_code == 422             # no longer in the list
    for bad in ([], new + new, [{"crew_shift": c} for c in "ABCDEFGHIJKLM"], [{"crew_shift": "A B"}], [{"crew_shift": "ABCD"}]):
        assert admin.put("/api/settings/shift-presets", json=bad).status_code == 422


# ================================================================ New report

def test_new_report_from_the_standard_rows(anon):
    r = anon.post("/api/reports", json=body(day=1))
    assert r.status_code == 201 and r.json()["doc_no"] == "CWRS-20950101D"
    rep = anon.get(f"/api/reports/{r.json()['id']}").json()
    assert rep["header"]["manual_entry"] is True and rep["header"]["crew"] == "A" and rep["header"]["doc_no"] == "CWRS-20950101D"
    sections = {(l["section"], l["label"]): l for l in rep["lines"]}
    assert ("Storage Tank Level", "LC TK 511") not in sections                                # empty standard rows are not stored
    tank = sections[("Storage Tank Level", "LC TK 501")]
    assert (tank["numeric_value"], tank["unit"]) == (47.7, "%")
    assert sections[("Wells & MFs", "HC No")]["numeric_value"] == 25 and ("Utility Systems", "HP flare stack drain volume@ 06:00 A.M.") in sections
    assert sections[("Remark", "Remark")]["text"] == "LC Export Rate 83,000 bbl/day"
    assert [l["text"] for l in rep["lines"] if l["section"] == "Activity Report"] == ["Strainer cleaning done", "Filter elements replaced"]
    g = rep["groups"]
    assert [r["remarks"] for r in g["Report Activity"]] == ["Strainer cleaning done", "Filter elements replaced"]
    assert [(r["item"], r["value"], r["unit"]) for r in g["Storage Tanks Levels"]] == [("LC TK 501", 47.7, "%")]
    assert [(r["item"], r["value"], r["unit"]) for r in g["Other"]] == [("HC No", 25, ""), ("HP flare stack drain volume@ 06:00 A.M.", 200, "lits"), ("LC Export Rate", 83000, "bbl/day")]
    with session_scope() as s:                                                                # trend data exists for hand-entered reports too
        metrics = {(m.metric, m.equipment): (float(m.value), m.unit) for m in s.scalars(select(ReportMetric).where(ReportMetric.report_id == rep["id"]))}
    assert metrics[("tank level", "LC TK 501")] == (47.7, "%") and metrics[("LC Export Rate", None)] == (83000, "bbl/day") and metrics[("HC No", "Wells & MFs")] == (25, None)


def test_new_report_checks(anon):
    assert anon.post("/api/reports", json=body(day=5)).status_code == 201
    dup = anon.post("/api/reports", json=body(day=5))
    assert dup.status_code == 409 and "CWRS-20950105D" in dup.json()["detail"]
    assert anon.post("/api/reports", json=body(day=5, shift="Night")).status_code == 201     # the other shift is fine
    for change, status in [({"supervisor": "  "}, 422), ({"lines": []}, 422), ({"crew_shift": "Z"}, 422), ({"report_type": "Monthly"}, 422),
                           ({"report_type": "Nope"}, 422), ({"shift_interval": "Evening"}, 422), ({"report_date": "x"}, 422),
                           ({"lines": [{"section": "Nope", "item": "x", "remarks": "y"}]}, 422)]:
        assert anon.post("/api/reports", json={**body(day=6), **change}).status_code == status, change
    only_empty = [{"section": "Other", "item": "HC No"}, {"section": "Storage Tanks Levels", "item": "LC TK 501", "unit": "%"}]
    assert anon.post("/api/reports", json=body(day=6, rows=only_empty)).status_code == 422   # nothing filled in
    assert anon.get("/api/reports", params={"from": "2095-01-06", "to": "2095-01-06"}).json()["reports"] == []   # and nothing was kept


def test_a_manual_report_cannot_duplicate_an_imported_one_without_a_document_number(anon):
    import_sample("CSR-20990106N")                         # older layout: no document number in the file
    r = anon.post("/api/reports", json=body(day=6, shift="Night", year=2099))
    assert r.status_code == 409


# ================================================================ Edit (admin)

def test_saving_without_a_change_changes_nothing(admin):
    """The bug this replaces: pressing Save on an imported report deleted lines, item numbers and WR/WO links."""
    rid, _ = import_sample()
    before = dump(rid)
    rep, payload = form_body(admin, rid)
    assert any(l["section"] == "Oil Treatment" for l in rep["lines"]) and any((l["extra"] or {}).get("wr_wo") for l in rep["lines"])
    r = admin.put(f"/api/reports/{rid}", json=payload)
    assert r.status_code == 200 and r.json()["changes"] == {"added": 0, "updated": 0, "removed": 0}
    assert dump(rid) == before                                       # every line, every extra, every metric: identical
    with session_scope() as s:
        assert "_edit_history" not in (s.get(Report, rid).header or {})


def test_editing_changes_only_what_was_edited(admin):
    rid, _ = import_sample()
    before_lines, before_metrics = dump(rid)
    _, payload = form_body(admin, rid, lambda rows: (row(rows, "Storage Tanks Levels", "F W 901A").update(value=88.5),
                                                      row(rows, "Report Activity", "1").update(remarks="Strainer cleaning done (edited)")))
    r = admin.put(f"/api/reports/{rid}", json=payload)
    assert r.json()["changes"] == {"added": 0, "updated": 2, "removed": 0}
    lines, metrics = dump(rid)
    changed = [(a, b) for a, b in zip(before_lines, lines) if a != b]
    assert len(lines) == len(before_lines) and len(changed) == 2
    tank = next(b for a, b in changed if b[3] == "F W 901A")
    assert tank[5] == 88.5 and tank[6] == "%" and tank[2] == "Storage Tank Level"                   # value changed, section kept
    activity = next(b for a, b in changed if b[3] == "Activity")
    assert activity[4] == "Strainer cleaning done (edited)" and activity[7]["item_no"] is None and activity[7]["kind"] == "activity"
    assert ("tank level", "F W 901A", 88.5, "%") in metrics and ("tank level", "F W 901A", 98.23, "%") not in metrics   # metrics follow the lines
    assert len(metrics) == len(before_metrics)


def test_wr_wo_links_and_item_numbers_survive_an_edit_of_the_item_text(admin):
    rid, _ = import_sample()
    _, payload = form_body(admin, rid, lambda rows: [r.update(remarks=r["remarks"] + " (checked)") for r in rows if r["section"] == "Report Activity" and "PRV" in r["remarks"]])
    assert admin.put(f"/api/reports/{rid}", json=payload).status_code == 200
    lines, _ = dump(rid)
    prv = next(l for l in lines if l[4] and "leakage of PRV" in l[4])
    assert prv[4].endswith("(checked)") and prv[7]["item_no"] == 3 and prv[7]["wr_wo"] == "WO Request" and prv[7]["covers"] == ["Gas Treatment", "Utility Systems"]


def test_removing_adding_and_export_rates(admin):
    rid, _ = import_sample()
    lines0, _ = dump(rid)
    def edit(rows):
        rows.remove(row(rows, "Storage Tanks Levels", "P W 401B"))                                   # removed row
        row(rows, "Other", "HC Export Rate").update(value=31500)                                       # edited export rate
        rows.append({"section": "Storage Tanks Levels", "item": "NEW TK", "value": 12})                # added tank
        rows.append({"section": "Report Activity", "item": "9", "remarks": "A brand new activity"})
    _, payload = form_body(admin, rid, edit)
    r = admin.put(f"/api/reports/{rid}", json=payload)
    assert r.json()["changes"] == {"added": 2, "updated": 1, "removed": 1}
    lines, metrics = dump(rid)
    assert not [l for l in lines if l[3] == "P W 401B"]
    new_tank = next(l for l in lines if l[3] == "NEW TK")
    assert (new_tank[2], new_tank[5], new_tank[6], new_tank[7]) == ("Storage Tank Level", 12.0, "%", {"manual": True})
    new_act = next(l for l in lines if l[4] == "A brand new activity")
    assert new_act[7] == {"kind": "activity", "item_no": 11, "manual": True} and new_act[1] > max(l[1] for l in lines0)
    remark = next(l for l in lines if l[2] == "Remark")
    assert remark[4] == "LC Export Rate 70,000 bbl/day, HC Export Rate 31,500 bbl/day"
    assert ("HC Export Rate", None, 31500.0, "bbl/day") in metrics and ("LC Export Rate", None, 70000.0, "bbl/day") in metrics
    assert ("tank level", "NEW TK", 12.0, "%") in metrics and not [m for m in metrics if m[1] == "P W 401B"]
    # removing an export rate takes it out of the remark text only
    _, payload = form_body(admin, rid, lambda rows: rows.remove(row(rows, "Other", "LC Export Rate")))
    assert admin.put(f"/api/reports/{rid}", json=payload).json()["changes"]["removed"] == 1
    assert next(l for l in dump(rid)[0] if l[2] == "Remark")[4] == "HC Export Rate 31,500 bbl/day"


def test_lines_the_form_does_not_show_are_never_touched(admin):
    rid, _ = import_sample()
    hidden_before = [l for l in dump(rid)[0] if l[2] in ("Oil Treatment", "Wells & MFs") and l[3] not in ("HC No", "LC No", "WD")]
    assert hidden_before
    _, payload = form_body(admin, rid, lambda rows: rows.clear() or rows.append({"section": "Other", "item": "HC No", "value": 26}))   # even an almost empty form
    assert admin.put(f"/api/reports/{rid}", json=payload).status_code == 200
    after = dump(rid)[0]
    assert all(l in after for l in hidden_before)                                       # Oil Treatment, Wells status ... are still there


def test_edit_checks_and_header_changes(admin):
    rid, _ = import_sample()
    _, payload = form_body(admin, rid, lambda rows: rows.append({"section": "Other", "item": "x", "remarks": "y", "line_id": 2_000_000_000}))
    assert admin.put(f"/api/reports/{rid}", json=payload).status_code == 422                 # a line that is not in this report
    _, payload = form_body(admin, rid)
    assert admin.put(f"/api/reports/{rid}", json={**payload, "report_type": "Monthly"}).status_code == 422
    other = admin.post("/api/reports", json=body(day=9)).json()["id"]
    assert admin.put(f"/api/reports/{other}", json=body(day=9, shift="Day", report_date="2099-01-05")).status_code in (409, 422)
    # fixing a wrong date, crew and supervisor on the imported report
    fixed = {**payload, "report_date": "2099-02-07", "supervisor": "New Supervisor", "crew_shift": "D"}
    r = admin.put(f"/api/reports/{rid}", json=fixed)
    assert r.status_code == 200 and r.json()["changes"] == {"added": 0, "updated": 0, "removed": 0}
    rep = admin.get(f"/api/reports/{rid}").json()
    assert rep["report_date"] == "2099-02-07" and rep["header"]["supervisor"] == "New Supervisor" and rep["header"]["crew_shift"] == "D"
    assert rep["header"]["doc_no"] == "CWRS-20990105D"                                       # the document number is the file's identity
    with session_scope() as s:
        history = s.get(Report, rid).header["_edit_history"]
    assert len(history) == 1 and history[0]["by"] == "admin" and history[0]["header_changed"] is True
    assert admin.put("/api/reports/2000000000", json=payload).status_code == 404


# ================================================================ Delete (admin): completely from the database

def test_delete_removes_everything_and_the_file_can_be_imported_again(admin, tmp_path):
    rid, sfid = import_sample()
    with session_scope() as s:                                                              # an alert on it, and a failed-file note
        rule = KeywordRule(keyword="zq-edit-test", match_type="word", severity="warning", channel="email")
        s.add(rule)
        s.flush()
        s.add(AlertEvent(rule_id=rule.id, report_id=rid, source_file_id=sfid, matched_text="x", dedupe_key=uuid.uuid4().hex))
    r = admin.delete(f"/api/reports/{rid}")
    assert r.status_code == 200 and r.json() == {"deleted": rid, "source_file_removed": True}
    with session_scope() as s:
        assert s.get(Report, rid) is None and s.get(SourceFile, sfid) is None
        for model, col in ((ReportLine, ReportLine.report_id), (ReportMetric, ReportMetric.report_id)):
            assert s.scalar(select(func.count()).select_from(model).where(col == rid)) == 0
        assert s.scalar(select(func.count()).select_from(RawCells).where(RawCells.source_file_id == sfid)) == 0
        assert s.scalar(select(func.count()).select_from(AlertEvent).where(AlertEvent.source_file_id == sfid)) == 0
        audit = s.scalar(select(JobRun).where(JobRun.job_type == "admin_delete").order_by(JobRun.id.desc()))
        assert audit.details["doc_no"] == "CWRS-20990105D" and audit.details["file_name"] == "CWRS-20990105D.xlsx"
    assert admin.get(f"/api/reports/{rid}").status_code == 404 and admin.delete(f"/api/reports/{rid}").status_code == 404
    # the importer sees the same file as new again (the point of deleting a corrupt report)
    folder = tmp_path / "2099" / "2099-01"
    folder.mkdir(parents=True)
    (folder / "CWRS-20990105D.xlsx").write_bytes((SAMPLES / "CWRS-20990105D.xlsx").read_bytes())
    sm = run_import(tmp_path, registry=registry())
    assert sm.imported == 1 and sm.skipped_known == 0
    with session_scope() as s:
        for sf in s.scalars(select(SourceFile).where(SourceFile.path.like(str(tmp_path) + "%"))).all():
            s.execute(delete(Report).where(Report.source_file_id == sf.id))
            s.delete(sf)


def test_delete_a_hand_entered_report(admin):
    rid = admin.post("/api/reports", json=body(day=10)).json()["id"]
    assert admin.delete(f"/api/reports/{rid}").json()["source_file_removed"] is True
    with session_scope() as s:
        assert s.scalar(select(func.count()).select_from(SourceFile).where(SourceFile.file_name == "CWRS-20950110D.manual")) == 0
    assert admin.post("/api/reports", json=body(day=10)).status_code == 201                  # the shift is free again


# ================================================================ what the form shows

def test_the_four_groups_of_an_imported_report():
    rid, _ = import_sample()
    with session_scope() as s:
        g = display_rows(s.scalars(select(ReportLine).where(ReportLine.report_id == rid).order_by(ReportLine.line_no)))
    assert [r["item"] for r in g["Report Activity"]] == [str(n) for n in range(1, len(g["Report Activity"]) + 1)] and len(g["Report Activity"]) == 11
    assert any("leakage of PRV" in r["remarks"] and r["wr_wo"] == "WO Request" for r in g["Report Activity"])
    assert [r["item"] for r in g["GTG & Power Plant"]] == ["GTG units in service (fuel type)", "Available stand-by units"]
    assert [(r["item"], r["value"], r["unit"]) for r in g["Storage Tanks Levels"]][:2] == [("LC TK 501", 26.9, "%"), ("F W 901A", 98.23, "%")] and len(g["Storage Tanks Levels"]) == 11
    other = [(r["item"], r["value"], r["unit"]) for r in g["Other"]]
    assert other == [("HC No", 25, ""), ("LC No", 22, ""), ("WD", 2, ""), ("HP flare stack drain volume@ 06:00 A.M.", 200, "lits"),
                     ("LP flare stack drain volume@ 06:00 A.M.", 0, ""), ("LC Export Rate", 70000, "bbl/day"), ("HC Export Rate", 30000, "bbl/day")]
    shown = {r["line_id"] for rows in g.values() for r in rows}
    assert len(shown) < 35                                                                   # Oil Treatment, Utility status ... are not in the form
