"""Preview server: JSON API + a small web page for searching and viewing reports.

  python -m search_engine.api            # http://127.0.0.1:8080

For now it has NO login. It listens on this computer only. Do not expose it to the network:
the real dashboard (Phase 7, .NET host with Windows authentication) will replace it. The JSON
contract below is what the Report plugin will offer inside that dashboard.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import date
from pathlib import Path
from typing import Iterator, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from pydantic import BaseModel

from database.db import get_engine
from database.models import AppSetting, AlertEvent, ExpectedReport, Report, ReportLine, ReportMetric, ReportTemplate, ReportType, SourceFile

from .service import (
    SearchFilters, get_context, get_report, get_report_types, get_stats, list_reports, search,
)

WEB_DIR = Path(__file__).parent / "web"

app = FastAPI(title="Report Intelligence", version="0.4.0")


class ManualLine(BaseModel):
    section: Literal["Report Activity", "GTG & Power Plant", "Storage Tanks Levels", "Other"]
    item: str = ""
    remarks: str = ""
    value: float | None = None
    unit: str = ""


class ManualReport(BaseModel):
    report_type: Literal["12H"] = "12H"
    report_date: date
    shift_interval: Literal["Day", "Night"]
    crew_shift: Literal["A", "B", "C"]
    supervisor: str
    ccr_members: str = ""
    site_members: str = ""
    lines: list[ManualLine]


class ShiftPreset(BaseModel):
    crew_shift: Literal["A", "B", "C"]
    supervisor: str = ""
    ccr_members: str = ""
    site_members: str = ""


def _shift_presets(s: Session) -> list[dict]:
    row = s.get(AppSetting, "shift_presets")
    if row and row.value:
        try:
            return json.loads(row.value)
        except json.JSONDecodeError:
            pass
    return [ShiftPreset(crew_shift=letter).model_dump() for letter in "ABC"]


def get_session() -> Iterator[Session]:
    session = Session(bind=get_engine(), expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()


@app.get("/api/health")
def health(s: Session = Depends(get_session)) -> dict:
    get_stats(s)  # proves the database answers
    return {"status": "ok"}


@app.get("/api/stats")
def stats(s: Session = Depends(get_session)) -> dict:
    return get_stats(s)


@app.get("/api/report-types")
def report_types(s: Session = Depends(get_session)) -> list[dict]:
    return get_report_types(s)


@app.get("/api/settings/shift-presets")
def api_shift_presets(s: Session = Depends(get_session)) -> list[dict]:
    return _shift_presets(s)


@app.put("/api/settings/shift-presets")
def api_save_shift_presets(presets: list[ShiftPreset], s: Session = Depends(get_session)) -> dict:
    by_shift = {item.crew_shift: item for item in presets}
    if len(by_shift) != 3:
        raise HTTPException(422, "Provide one preset for each crew shift A, B and C")
    value = json.dumps([by_shift[x].model_dump() for x in "ABC"], ensure_ascii=False)
    row = s.get(AppSetting, "shift_presets")
    if row is None:
        row = AppSetting(key="shift_presets", value=value, description="Default supervisor and crew members for each operating crew shift")
        s.add(row)
    else:
        row.value = value
    s.commit()
    return {"saved": True}


@app.get("/api/search")
def api_search(
    q: str = "",
    type: str | None = None,
    date_from: date | None = Query(None, alias="from"),
    date_to: date | None = Query(None, alias="to"),
    equipment: str | None = None,
    mode: str = "fulltext",
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    s: Session = Depends(get_session),
) -> dict:
    try:
        page = search(s, SearchFilters(q, type, date_from, date_to, equipment, mode), limit, offset)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return page.to_dict()


@app.get("/api/reports")
def api_reports(
    type: str | None = None,
    date_from: date | None = Query(None, alias="from"),
    date_to: date | None = Query(None, alias="to"),
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    s: Session = Depends(get_session),
) -> dict:
    return list_reports(s, type, date_from, date_to, limit, offset)


@app.get("/api/reports/{report_id}")
def api_report(report_id: int, s: Session = Depends(get_session)) -> dict:
    rep = get_report(s, report_id)
    if rep is None:
        raise HTTPException(404, "report not found")
    return rep


@app.post("/api/reports", status_code=201)
def api_create_report(data: ManualReport, s: Session = Depends(get_session)) -> dict:
    if not data.supervisor.strip():
        raise HTTPException(422, "Shift Supervisor is required")
    lines = [line for line in data.lines if line.item.strip() or line.remarks.strip() or line.value is not None]
    if not lines:
        raise HTTPException(422, "Enter at least one report line")
    rt = s.scalar(select(ReportType).where(ReportType.name == "12H"))
    if rt is None:
        raise HTTPException(422, "Report type 12H is not configured")
    template = s.scalar(select(ReportTemplate).where(ReportTemplate.report_type_id == rt.id,
                                                      ReportTemplate.parser_name == "ctep_shift_report"))
    doc_no = f"CWRS-{data.report_date:%Y%m%d}{'D' if data.shift_interval == 'Day' else 'N'}"
    if s.scalar(select(Report.id).where(Report.header["doc_no"].astext == doc_no)):
        raise HTTPException(409, f"Report {doc_no} already exists")
    payload = data.model_dump(mode="json")
    payload["doc_no"] = doc_no
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
    sf = SourceFile(origin="archive", file_name=f"{doc_no}.manual", sha256=digest, status="parsed")
    s.add(sf)
    s.flush()
    report = Report(report_type_id=rt.id, template_id=template.id if template else None,
                    source_file_id=sf.id, report_date=data.report_date, shift=data.shift_interval,
                    header={"doc_no": doc_no, "supervisor": data.supervisor.strip(), "crew_shift": data.crew_shift,
                            "ccr_members": data.ccr_members.strip(), "site_members": data.site_members.strip(),
                            "manual_entry": True})
    report.lines = [ReportLine(line_no=i, section=line.section, label=line.item.strip() or None,
                               text=line.remarks.strip() or None, numeric_value=line.value,
                               unit=line.unit.strip() or None) for i, line in enumerate(lines, 1)]
    s.add(report)
    try:
        s.commit()
    except IntegrityError as exc:
        s.rollback()
        if "source_files_sha256_key" in str(exc.orig):
            raise HTTPException(409, "This manual report was already entered")
        raise
    return {"id": report.id, "doc_no": doc_no}


@app.put("/api/reports/{report_id}")
def api_update_report(report_id: int, data: ManualReport, s: Session = Depends(get_session)) -> dict:
    report = s.get(Report, report_id)
    if report is None:
        raise HTTPException(404, "report not found")
    if not data.supervisor.strip():
        raise HTTPException(422, "Shift Supervisor is required")
    lines = [line for line in data.lines if line.item.strip() or line.remarks.strip() or line.value is not None]
    if not lines:
        raise HTTPException(422, "Enter at least one report line")
    doc_no = f"CWRS-{data.report_date:%Y%m%d}{'D' if data.shift_interval == 'Day' else 'N'}"
    if s.scalar(select(Report.id).where(Report.header["doc_no"].astext == doc_no, Report.id != report_id)):
        raise HTTPException(409, f"Report {doc_no} already exists")
    report.report_date, report.shift = data.report_date, data.shift_interval
    report.header = {**(report.header or {}), "doc_no": doc_no, "supervisor": data.supervisor.strip(),
                     "crew_shift": data.crew_shift, "ccr_members": data.ccr_members.strip(),
                     "site_members": data.site_members.strip(), "manual_entry": True}
    report.lines = [ReportLine(line_no=i, section=line.section, label=line.item.strip() or None,
                               text=line.remarks.strip() or None, numeric_value=line.value,
                               unit=line.unit.strip() or None) for i, line in enumerate(lines, 1)]
    s.commit()
    return {"id": report_id, "doc_no": doc_no}


@app.delete("/api/reports/{report_id}")
def api_delete_report(report_id: int, s: Session = Depends(get_session)) -> dict:
    rep = s.get(Report, report_id)
    if rep is None:
        raise HTTPException(404, "report not found")
    manual_source = s.get(SourceFile, rep.source_file_id) if (rep.header or {}).get("manual_entry") else None
    line_ids = select(ReportLine.id).where(ReportLine.report_id == report_id)
    s.execute(delete(AlertEvent).where(AlertEvent.report_line_id.in_(line_ids)))
    s.execute(delete(AlertEvent).where(AlertEvent.report_id == report_id))
    s.execute(delete(ExpectedReport).where(ExpectedReport.received_report_id == report_id))
    s.execute(delete(ReportMetric).where(ReportMetric.report_id == report_id))
    s.execute(delete(ReportLine).where(ReportLine.report_id == report_id))
    s.delete(rep)
    s.flush()
    if manual_source is not None:
        s.delete(manual_source)
    s.commit()
    return {"deleted": report_id}


@app.get("/api/lines/{line_id}/context")
def api_context(line_id: int, n: int = Query(2, ge=0, le=20), s: Session = Depends(get_session)) -> list[dict]:
    return get_context(s, line_id, n)


app.mount("/static", StaticFiles(directory=WEB_DIR), name="static")


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")


def main(argv: list[str] | None = None) -> None:
    import uvicorn
    from dotenv import load_dotenv

    load_dotenv()
    ap = argparse.ArgumentParser(prog="search_engine.api")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8080)
    a = ap.parse_args(argv)
    if a.host not in ("127.0.0.1", "localhost", "::1"):
        print("WARNING: this preview has no login. Anyone who can reach this address can read all reports.")
    uvicorn.run(app, host=a.host, port=a.port)


if __name__ == "__main__":
    main()
