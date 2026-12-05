"""The write side of the preview API: New report, Edit, Delete and the shift presets.

Tests without a marker describe what works today. Tests marked xfail(strict=True) describe a problem found in
review: they fail now, and will start to PASS when the problem is fixed. Then remove the marker.
Data is created through the real API (it commits), so every test cleans up after itself."""
import datetime as dt
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select

from database import seed
from database.db import session_scope
from database.models import AppSetting, Report, ReportLine, SourceFile
from parser_engine.pipeline import parse_file
from parser_engine.registry import Registry
from parser_engine.store import save_outcome
from parser_engine.templates.ctep_shift_report import CtepShiftReport
from search_engine.api import app

SAMPLES = Path(__file__).parent / "samples"
LINES = [{"section": "Report Activity", "item": "1", "remarks": "Strainer cleaning done"},
         {"section": "Storage Tanks Levels", "item": "LC TK 501", "value": 47.7},
         {"section": "Other", "item": "1", "remarks": "LC Export Rate 83,000 bbl/day"}]


def body(day=1, shift="Day", crew="A", lines=None, year=2095):
    return {"report_type": "12H", "report_date": f"{year}-01-{day:02d}", "shift_interval": shift, "crew_shift": crew,
            "supervisor": "T.Supervisor", "ccr_members": "A.One", "site_members": "B.Two", "lines": lines or LINES}


@pytest.fixture(scope="module", autouse=True)
def _seed():
    seed.run()


@pytest.fixture()
def api():
    with session_scope() as s:
        old = s.get(AppSetting, "shift_presets")
        saved = old.value if old else None
    yield TestClient(app)
    with session_scope() as s:                                   # remove everything these tests created
        ids = s.scalars(select(Report.id).where(Report.report_date >= dt.date(2090, 1, 1))).all()
        files = s.scalars(select(SourceFile.id).where(SourceFile.file_name.like("CWRS-209%") | SourceFile.file_name.like("CSR-209%"))).all()
        if ids:
            s.execute(delete(Report).where(Report.id.in_(ids)))
        if files:
            s.execute(delete(SourceFile).where(SourceFile.id.in_(files)))
        row = s.get(AppSetting, "shift_presets")
        if row is not None and saved is None:
            s.delete(row)
        elif row is not None:
            row.value = saved


def import_sample(name="CWRS-20990105D"):
    """An IMPORTED report, as the historical importer stores it."""
    reg = Registry()
    reg.add(CtepShiftReport())
    out = parse_file(SAMPLES / f"{name}.xlsx", reg)
    assert out.ok
    with session_scope() as s:
        sf = SourceFile(origin="archive", file_name=f"{name}.xlsx", sha256=uuid.uuid4().hex * 2, path=f"/x/{name}.xlsx")
        save_outcome(s, sf, out, reg)
        return s.scalar(select(Report.id).where(Report.source_file_id == sf.id)), sf.id


def line_count(report_id):
    with session_scope() as s:
        return s.scalar(select(func.count()).select_from(ReportLine).where(ReportLine.report_id == report_id))


# ---------------------------------------------------------------- what works today

def test_create_read_update_delete_a_manual_report(api):
    r = api.post("/api/reports", json=body(day=1))
    assert r.status_code == 201 and r.json()["doc_no"] == "CWRS-20950101D"
    rid = r.json()["id"]
    got = api.get(f"/api/reports/{rid}").json()
    assert got["header"]["manual_entry"] is True and got["header"]["supervisor"] == "T.Supervisor" and len(got["lines"]) == 3
    assert api.post("/api/reports", json=body(day=1)).status_code == 409                 # same shift twice
    upd = body(day=1, lines=LINES[:1])
    assert api.put(f"/api/reports/{rid}", json=upd).status_code == 200 and len(api.get(f"/api/reports/{rid}").json()["lines"]) == 1
    assert api.delete(f"/api/reports/{rid}").json() == {"deleted": rid}
    assert api.get(f"/api/reports/{rid}").status_code == 404
    with session_scope() as s:
        assert s.scalar(select(func.count()).select_from(SourceFile).where(SourceFile.file_name == "CWRS-20950101D.manual")) == 0


@pytest.mark.parametrize("change,status", [
    ({"supervisor": "  "}, 422), ({"lines": []}, 422), ({"lines": [{"section": "Nope", "item": "x"}]}, 422),
    ({"shift_interval": "Evening"}, 422), ({"report_date": "not-a-date"}, 422),
])
def test_bad_input_is_rejected(api, change, status):
    assert api.post("/api/reports", json={**body(day=2), **change}).status_code == status


def test_missing_report_gives_404(api):
    assert api.get("/api/reports/2000000000").status_code == 404
    assert api.put("/api/reports/2000000000", json=body()).status_code == 404
    assert api.delete("/api/reports/2000000000").status_code == 404


def test_shift_presets(api):
    default = api.get("/api/settings/shift-presets").json()
    assert [p["crew_shift"] for p in default] == ["A", "B", "C"]
    new = [{"crew_shift": c, "supervisor": f"Sup {c}", "ccr_members": "x", "site_members": "y"} for c in "ABC"]
    assert api.put("/api/settings/shift-presets", json=new).json() == {"saved": True}
    assert [p["supervisor"] for p in api.get("/api/settings/shift-presets").json()] == ["Sup A", "Sup B", "Sup C"]
    assert api.put("/api/settings/shift-presets", json=new[:2]).status_code == 422       # one preset per crew shift


# ---------------------------------------------------------------- problems found in review (see the notes in each reason)

@pytest.mark.xfail(strict=True, reason="PUT replaces ALL lines of an IMPORTED report with what the form carries. The form shows only 4 "
                   "groups, so Oil Treatment, Wells, Utility lines, item numbers, WR/WO links are deleted when someone just presses Save. "
                   "Fix: only replace the lines of the sections that were sent, or refuse to edit imported reports.")
def test_editing_an_imported_report_must_not_delete_lines_the_form_does_not_carry(api):
    rid, _ = import_sample()
    before = line_count(rid)
    rep = api.get(f"/api/reports/{rid}").json()
    assert any(l["section"] == "Oil Treatment" for l in rep["lines"])
    only_storage = [{"section": "Storage Tanks Levels", "item": "LC TK 501", "value": 47.7}]
    h = rep["header"]
    assert api.put(f"/api/reports/{rid}", json={**body(), "report_date": rep["report_date"], "shift_interval": rep["shift"],
                                                "supervisor": h["supervisor"], "lines": only_storage}).status_code == 200
    after = api.get(f"/api/reports/{rid}").json()["lines"]
    assert any(l["section"] == "Oil Treatment" for l in after) and len(after) >= before - 11


@pytest.mark.xfail(strict=True, reason="Crew shifts are fixed to A, B, C, but real reports also say 'Shift: D' (2024). The Edit form even "
                   "defaults an unknown crew to 'A', so saving would silently change the crew. Fix: make the list of crew shifts a setting.")
def test_crew_shift_d_is_accepted(api):
    assert api.post("/api/reports", json=body(day=3, crew="D")).status_code == 201


@pytest.mark.xfail(strict=True, reason="Deleting an IMPORTED report leaves its source_files row (status 'parsed'), so the importer treats the "
                   "file as already imported and never loads it again. Fix: delete or reset the source file too, or only allow deleting manual reports.")
def test_deleting_an_imported_report_must_not_block_re_import(api):
    rid, sfid = import_sample()
    assert api.delete(f"/api/reports/{rid}").status_code == 200
    with session_scope() as s:
        row = s.get(SourceFile, sfid)
        assert row is None or row.status != "parsed"


@pytest.mark.xfail(strict=True, reason="The duplicate check looks only at header.doc_no. Reports of the older layout have no document number, "
                   "so a manual report for the same date and shift is accepted as a second report. Fix: check (type, date, shift).")
def test_a_second_report_for_the_same_date_and_shift_is_refused(api):
    import_sample("CSR-20990106N")                                  # imported, no doc_no, Night shift of 2099-01-06
    assert api.post("/api/reports", json=body(day=6, shift="Night", year=2099)).status_code == 409


@pytest.mark.xfail(strict=True, reason="The write endpoints have no login and no Origin check. They only listen on this computer, but any web "
                   "page open in your browser can try to call them. Fix: reject requests whose Origin header is not this server (and add "
                   "login when the dashboard has users).")
def test_requests_from_another_website_are_refused(api):
    r = api.post("/api/reports", json=body(day=4), headers={"Origin": "http://evil.example"})
    assert r.status_code in (400, 403)
