"""The write side of the preview server: admin login, the report form, New / Edit / Delete, crew defaults.

Who may do what:  anyone  -> read, search, create a NEW report
                  admin   -> edit a report, delete a report (completely, from the database), change the crew defaults
"""
from __future__ import annotations

import hashlib
import re
import uuid
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from database.models import (
    AlertEvent, AppSetting, ExpectedReport, JobRun, Report, ReportTemplate, ReportType, SourceFile,
)

from . import security
from .deps import get_session
from .report_form import (
    DOC_PREFIX, GROUPS, STANDARD_ROWS, FormError, RowIn, apply_rows, doc_no,
)

router = APIRouter()
PRESET_KEY = "shift_presets"
DEFAULT_CREWS = ["A", "B", "C", "D"]


# ------------------------------------------------------------------ models

class LoginIn(BaseModel):
    password: str


class RowModel(BaseModel):
    section: Literal["Report Activity", "GTG & Power Plant", "Storage Tanks Levels", "Other"]
    item: str = Field("", max_length=300)
    remarks: str = Field("", max_length=8000)
    value: float | None = None
    unit: str = Field("", max_length=50)
    line_id: int | None = None
    part: str | None = None

    @field_validator("value")
    @classmethod
    def finite(cls, v):
        if v is not None and (v != v or abs(v) == float("inf")):
            raise ValueError("value must be a number")
        return v


class ReportModel(BaseModel):
    report_type: str
    report_date: date
    shift_interval: Literal["Day", "Night"]
    crew_shift: str = Field(min_length=1, max_length=3)
    supervisor: str = Field(max_length=300)
    ccr_members: str = Field("", max_length=2000)
    site_members: str = Field("", max_length=2000)
    lines: list[RowModel] = Field(max_length=500)


class PresetModel(BaseModel):
    crew_shift: str = Field(min_length=1, max_length=3, pattern=r"^[A-Za-z0-9]+$")
    supervisor: str = Field("", max_length=300)
    ccr_members: str = Field("", max_length=2000)
    site_members: str = Field("", max_length=2000)


# ------------------------------------------------------------------ crew defaults (a setting)

def crew_presets(s: Session) -> list[dict]:
    import json

    row = s.get(AppSetting, PRESET_KEY)
    try:
        saved = json.loads(row.value) if row and row.value else []
    except ValueError:
        saved = []
    ok = [p for p in saved if isinstance(p, dict) and p.get("crew_shift")]
    if not ok:
        ok = [{"crew_shift": c, "supervisor": "", "ccr_members": "", "site_members": ""} for c in DEFAULT_CREWS]
    return [{"crew_shift": str(p["crew_shift"]).upper(), "supervisor": p.get("supervisor", ""), "ccr_members": p.get("ccr_members", ""),
             "site_members": p.get("site_members", "")} for p in ok]


# ------------------------------------------------------------------ login

@router.get("/api/me")
def me(request: Request) -> dict:
    return {"admin": security.is_admin(request), "admin_configured": security.admin_configured()}


@router.post("/api/admin/login")
def admin_login(body: LoginIn, request: Request, response: Response) -> dict:
    security.login(request, response, body.password)
    return {"admin": True}


@router.post("/api/admin/logout")
def admin_logout(response: Response) -> dict:
    security.logout(response)
    return {"admin": False}


# ------------------------------------------------------------------ form and settings

@router.get("/api/report-form")
def report_form(s: Session = Depends(get_session)) -> dict:
    types = [{"name": t.name, "frequency": t.frequency, "doc_prefix": DOC_PREFIX.get(t.name), "enabled": t.name in DOC_PREFIX}
             for t in s.scalars(select(ReportType).where(ReportType.is_active.is_(True)).order_by(ReportType.id))]
    return {"report_types": types, "groups": {g: STANDARD_ROWS[g] for g in GROUPS}, "crews": crew_presets(s)}


@router.get("/api/doc-no")
def api_doc_no(report_type: str, report_date: date, shift_interval: str) -> dict:
    try:
        return {"doc_no": doc_no(report_type, report_date, shift_interval)}
    except FormError as e:
        raise HTTPException(422, str(e))


@router.get("/api/settings/shift-presets")
def get_presets(s: Session = Depends(get_session)) -> list[dict]:
    return crew_presets(s)


@router.put("/api/settings/shift-presets", dependencies=[Depends(security.require_admin)])
def save_presets(presets: list[PresetModel], s: Session = Depends(get_session)) -> dict:
    import json

    codes = [p.crew_shift.upper() for p in presets]
    if not 1 <= len(codes) <= 12:
        raise HTTPException(422, "Keep between 1 and 12 crew shifts.")
    if len(set(codes)) != len(codes):
        raise HTTPException(422, "Each crew shift can appear only once.")
    value = json.dumps([{**p.model_dump(), "crew_shift": c} for p, c in zip(presets, codes)])
    row = s.get(AppSetting, PRESET_KEY)
    if row is None:
        s.add(AppSetting(key=PRESET_KEY, value=value, description="Crew shifts with default supervisor and crew lists (JSON)"))
    else:
        row.value = value
    s.commit()
    return {"saved": True}


# ------------------------------------------------------------------ New / Edit / Delete

def _check(s: Session, data: ReportModel, existing: Report | None) -> ReportType:
    rt = s.scalar(select(ReportType).where(ReportType.name == data.report_type, ReportType.is_active.is_(True)))
    if rt is None:
        raise HTTPException(422, f"Unknown report type {data.report_type!r}.")
    if rt.name not in DOC_PREFIX:
        raise HTTPException(422, f"{rt.name} reports cannot be created here yet.")
    known = {p["crew_shift"] for p in crew_presets(s)}
    current_crew = ((existing.header or {}).get("crew_shift") or (existing.header or {}).get("crew") or "") if existing else ""
    if data.crew_shift.upper() not in known and data.crew_shift.upper() != str(current_crew).upper():
        raise HTTPException(422, f"Crew shift {data.crew_shift!r} is not in the list (Settings).")
    if not data.supervisor.strip():
        raise HTTPException(422, "Shift supervisor is required.")
    clash = s.scalar(select(Report).where(Report.report_type_id == rt.id, Report.report_date == data.report_date,
                                          Report.shift == data.shift_interval, *( [Report.id != existing.id] if existing else [])))
    if clash is not None:
        raise HTTPException(409, f"A {rt.name} report for {data.report_date} ({data.shift_interval}) already exists "
                                 f"({(clash.header or {}).get('doc_no') or 'id ' + str(clash.id)}).")
    return rt


def _rows(data: ReportModel) -> list[RowIn]:
    return [RowIn(r.section, r.item, r.remarks, r.value, r.unit, r.line_id, r.part) for r in data.lines]


@router.post("/api/reports", status_code=201)
def create_report(data: ReportModel, s: Session = Depends(get_session)) -> dict:
    rt = _check(s, data, None)
    number = doc_no(data.report_type, data.report_date, data.shift_interval)
    sf = SourceFile(origin="archive", file_name=f"{number}.manual", path="manual entry", status="parsed",
                    sha256=hashlib.sha256(f"manual|{number}|{uuid.uuid4()}".encode()).hexdigest())
    s.add(sf)
    s.flush()
    tpl = s.scalar(select(ReportTemplate).where(ReportTemplate.report_type_id == rt.id, ReportTemplate.parser_name == "ctep_shift_report"))
    report = Report(report_type_id=rt.id, template_id=tpl.id if tpl else None, source_file_id=sf.id, report_date=data.report_date,
                    shift=data.shift_interval,
                    header={"doc_no": number, "report_title": "CTEP Shift Report", "supervisor": data.supervisor.strip(),
                            "ccr_members": data.ccr_members.strip(), "site_members": data.site_members.strip(),
                            "crew": data.crew_shift.upper(), "crew_shift": data.crew_shift.upper(), "manual_entry": True,
                            "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
    s.add(report)
    s.flush()
    try:
        summary = apply_rows(s, report, _rows(data))
    except FormError as e:
        s.rollback()
        raise HTTPException(422, str(e))
    if not summary.added:
        s.rollback()
        raise HTTPException(422, "Fill in at least one value or remark.")
    s.commit()
    return {"id": report.id, "doc_no": number}


@router.put("/api/reports/{report_id}", dependencies=[Depends(security.require_admin)])
def update_report(report_id: int, data: ReportModel, s: Session = Depends(get_session)) -> dict:
    report = s.get(Report, report_id)
    if report is None:
        raise HTTPException(404, "report not found")
    rt = _check(s, data, report)
    if rt.id != report.report_type_id:
        raise HTTPException(422, "The report type of an existing report cannot be changed.")
    try:
        summary = apply_rows(s, report, _rows(data))
    except FormError as e:
        s.rollback()
        raise HTTPException(422, str(e))
    header = dict(report.header or {})
    before = (report.report_date, report.shift, header.get("supervisor"), header.get("ccr_members"), header.get("site_members"), header.get("crew_shift") or header.get("crew"))
    header.update(supervisor=data.supervisor.strip(), ccr_members=data.ccr_members.strip(), site_members=data.site_members.strip(),
                  crew=data.crew_shift.upper(), crew_shift=data.crew_shift.upper())
    report.report_date, report.shift = data.report_date, data.shift_interval
    after = (report.report_date, report.shift, header["supervisor"], header["ccr_members"], header["site_members"], header["crew_shift"])
    if summary.changed or before != after:
        history = list(header.get("_edit_history", []))[-19:]
        history.append({"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "by": "admin", "added": summary.added,
                        "updated": summary.updated, "removed": summary.removed, "header_changed": before != after})
        header["_edit_history"], header["edited_at"] = history, history[-1]["at"]
    report.header = header
    s.commit()
    return {"id": report.id, "doc_no": header.get("doc_no"), "changes": {"added": summary.added, "updated": summary.updated, "removed": summary.removed}}


@router.delete("/api/reports/{report_id}", dependencies=[Depends(security.require_admin)])
def delete_report(report_id: int, s: Session = Depends(get_session)) -> dict:
    """Remove a report COMPLETELY from the database: its lines, metrics, alerts, raw cells and its source-file record
    (so a corrupt file can be cleaned out). The Excel file on disk is not touched. A note is kept in job_runs."""
    report = s.get(Report, report_id)
    if report is None:
        raise HTTPException(404, "report not found")
    sf_id = report.source_file_id
    sf = s.get(SourceFile, sf_id)
    info = {"report_id": report.id, "doc_no": (report.header or {}).get("doc_no"), "report_date": str(report.report_date),
            "shift": report.shift, "file_name": sf.file_name if sf else None, "origin": sf.origin if sf else None}
    s.execute(delete(AlertEvent).where((AlertEvent.report_id == report.id) | (AlertEvent.source_file_id == sf_id)))
    s.execute(update(ExpectedReport).where(ExpectedReport.received_report_id == report.id).values(received_report_id=None))
    s.execute(delete(Report).where(Report.source_file_id == sf_id))        # lines and metrics go with it
    if sf is not None:
        s.delete(sf)                                                       # raw cells and the failed-file entry go with it
    s.add(JobRun(job_type="admin_delete", status="success", finished_at=datetime.now(timezone.utc), details=info))
    s.commit()
    return {"deleted": report_id, "source_file_removed": sf is not None}
