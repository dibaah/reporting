"""The report form: the four groups, the standard rows, doc numbers, and how an edit is applied.

The web page shows (and lets an admin edit) four groups of a report:

  Report Activity       the numbered activity items and the gas-treatment unit rows
  GTG & Power Plant     everything about GTG
  Storage Tanks Levels  tank levels only
  Other                 HC / LC well numbers, WD, HP/LP flare stack drain volumes, LC / HC export rates

Every other line of an imported report (Oil Treatment, Utility Systems status, Shut down ...) stays in the
database untouched: the form simply does not show it, and saving an edit never deletes it.

An edit is applied as a DIFFERENCE: each row sent by the page carries the id of the line it came from; a row that
did not change is not touched at all (so WR/WO links, item numbers and `extra` data survive), a changed row
updates its own line in place, a removed row removes its own line, a new row adds a line.
"""
from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass
from typing import Any, Iterable

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from database.models import Report, ReportLine, ReportMetric
from parser_engine.templates.ctep_shift_report import metrics_for_lines

GROUPS = ("Report Activity", "GTG & Power Plant", "Storage Tanks Levels", "Other")
DOC_PREFIX = {"12H": "CWRS"}  # report type -> fixed document-number prefix; a type without a prefix cannot be created here yet
SHIFT_CODE = {"Day": "D", "Night": "N"}

TANKS = ["LC TK 501", "LC TK 511", "HC TK502", "OFF Spec", "F W 901A", "F W 901B", "S W 701A", "S W 701B",
         "P W 401A", "P W 401B", "TK 901-61"]
STANDARD_ROWS: dict[str, list[dict[str, str]]] = {
    "Report Activity": [],
    "GTG & Power Plant": [{"item": "GTG units in service (fuel type)"}, {"item": "Available stand-by units"}],
    "Storage Tanks Levels": [{"item": t, "unit": "%"} for t in TANKS],
    "Other": [
        {"item": "HC No"}, {"item": "LC No"}, {"item": "WD"},
        {"item": "HP flare stack drain volume@ 06:00 A.M.", "unit": "lits"}, {"item": "LP flare stack drain volume@ 06:00 A.M.", "unit": "lits"},
        {"item": "HP flare stack drain volume@ 18:00 P.M.", "unit": "lits"}, {"item": "LP flare stack drain volume@ 18:00 P.M.", "unit": "lits"},
        {"item": "LC Export Rate", "unit": "bbl/day"}, {"item": "HC Export Rate", "unit": "bbl/day"},
    ],
}

RATE = re.compile(r"(?P<name>(?:L\.?C\.?|H\.?C\.?)\s+Export\s+Rate)\s*[:=]?\s*(?P<num>\d[\d,]*(?:\.\d+)?)\s*(?P<unit>[A-Za-z]+(?:\s*/\s*[A-Za-z]+)?)?", re.I)
WELLS = re.compile(r"^(?:H\.?C\.?|L\.?C\.?)\s*(?:well\s*)?no\b|^W\.?D\b", re.I)
FLARE = re.compile(r"(?:H\.?P\.?|L\.?P\.?)\s+flare\s+stack", re.I)


class FormError(ValueError):
    """The posted rows do not fit this report (unknown line id, bad value). Becomes HTTP 422."""


# ------------------------------------------------------------------ small helpers

def doc_no(report_type: str, date: dt.date, shift: str) -> str:
    prefix = DOC_PREFIX.get(report_type)
    if prefix is None:
        raise FormError(f"Report type {report_type!r} cannot be created here yet (no document number prefix is defined).")
    if shift not in SHIFT_CODE:
        raise FormError("Shift interval must be Day or Night.")
    return f"{prefix}-{date:%Y%m%d}{SHIFT_CODE[shift]}"


def _num(v: Any) -> float | int | None:
    if v is None or v == "":
        return None
    f = float(v)
    return int(f) if f.is_integer() else f


def _s(v: Any) -> str:
    return re.sub(r"\s+", " ", str(v)).strip() if v is not None else ""


def _rate_name(raw: str) -> str:
    return "LC Export Rate" if re.sub(r"[^A-Za-z]", "", raw)[0].upper() == "L" else "HC Export Rate"


def _rate_unit(raw: str | None) -> str:
    unit = re.sub(r"\s+", "", raw or "")
    return "bbl/day" if unit.lower() in ("", "bbl") else unit


def _fmt_rate_value(v: float | int) -> str:
    return f"{int(v):,}" if float(v).is_integer() else str(v)


# ------------------------------------------------------------------ which line belongs to which group

def classify(line: ReportLine) -> tuple[str, str] | None:
    """(group, kind) of a stored line, or None when the form does not show it. Same rules the page always used."""
    section, label = _s(line.section).lower(), _s(line.label).lower()
    if section == "crew":
        return None
    if label == "activity" or section in ("report activity", "activity report") and label != "wr/wo" or "gas treatment" in section:
        return ("Report Activity", "activity" if label == "activity" or section in ("report activity", "activity report") else "activity_unit")
    if "gtg" in section or "power plant" in section:
        return ("GTG & Power Plant", "gtg")
    if "storage tank" in section:
        return ("Storage Tanks Levels", "tank")
    text = line.text or ""
    if section == "remark" and RATE.search(text):
        return ("Other", "export")
    if section == "other" or ("utility" in section and FLARE.search(line.label or "")) or ("well" in section and WELLS.search(line.label or "")):
        return ("Other", "other")
    return None


def display_rows(lines: Iterable[ReportLine]) -> dict[str, list[dict[str, Any]]]:
    """The rows of the four groups: item, remarks, value, unit (+ the line id they came from)."""
    groups: dict[str, list[dict[str, Any]]] = {g: [] for g in GROUPS}
    activity_no = 0
    for line in lines:
        c = classify(line)
        if c is None:
            continue
        group, kind = c
        base = {"line_id": line.id, "part": None, "kind": kind, "value": _num(line.numeric_value), "unit": line.unit or ""}
        if kind in ("activity", "activity_unit"):
            activity_no += 1
            remarks = line.text or "" if kind == "activity" else ": ".join(x for x in (line.label, line.text) if x)
            groups[group].append({**base, "item": str(activity_no), "remarks": remarks, "value": None, "unit": "",
                                  "wr_wo": (line.extra or {}).get("wr_wo")})
        elif kind == "export":
            for m in RATE.finditer(line.text or ""):
                name = _rate_name(m.group("name"))
                groups[group].append({**base, "part": name, "item": name, "remarks": "", "value": _num(m.group("num").replace(",", "")),
                                      "unit": _rate_unit(m.group("unit"))})
        else:
            groups[group].append({**base, "item": line.label or "", "remarks": line.text or ""})
    return groups


def _flat(groups: dict[str, list[dict[str, Any]]]) -> dict[tuple, dict[str, Any]]:
    return {(r["line_id"], r["part"]): r for rows in groups.values() for r in rows}


# ------------------------------------------------------------------ applying rows (new report and edit)

@dataclass
class RowIn:
    section: str
    item: str = ""
    remarks: str = ""
    value: float | None = None
    unit: str = ""
    line_id: int | None = None
    part: str | None = None


@dataclass
class EditSummary:
    added: int = 0
    updated: int = 0
    removed: int = 0

    @property
    def changed(self) -> bool:
        return bool(self.added or self.updated or self.removed)


def _same(cur: dict[str, Any], row: RowIn) -> bool:
    if cur["kind"] in ("activity", "activity_unit"):
        return _s(cur["remarks"]) == _s(row.remarks)
    return (_s(cur["item"]) == _s(row.item) and _s(cur["remarks"]) == _s(row.remarks)
            and _num(cur["value"]) == _num(row.value) and _s(cur["unit"]) == _s(row.unit))


def _new_line_fields(row: RowIn) -> dict[str, Any]:
    """section / label / text for a row that has no line yet, named like the imported lines so search and metrics see no difference."""
    item, remarks = _s(row.item), (row.remarks or "").strip()
    if row.section == "GTG & Power Plant":
        section = "GTG & Power Plant"
    elif row.section == "Storage Tanks Levels":
        section = "Storage Tank Level"
    elif WELLS.search(item):
        section = "Wells & MFs"
    elif FLARE.search(item):
        section = "Utility Systems"
    else:
        section = "Other"
    return {"section": section, "label": item or None, "text": remarks or None}


def _rate_text(parts: dict[str, tuple[float | int, str]], leftover: str) -> str:
    text = ", ".join(f"{n} {_fmt_rate_value(v)} {u}" for n, (v, u) in parts.items())
    return f"{text} {leftover}".strip() if leftover else text


def apply_rows(session: Session, report: Report, rows: list[RowIn]) -> EditSummary:
    """Apply the rows of the form to a report (an empty report for 'New report'). See the module note."""
    lines = list(session.scalars(select(ReportLine).where(ReportLine.report_id == report.id).order_by(ReportLine.line_no, ReportLine.id)))
    by_id = {l.id: l for l in lines}
    current = _flat(display_rows(lines))
    summary = EditSummary()
    next_no = (max((l.line_no for l in lines), default=0)) + 1
    activity_count = sum(1 for l in lines if (l.extra or {}).get("kind") == "activity")
    kept: set[tuple] = set()
    rate_edits: dict[int, dict[str, tuple[float | int, str]]] = {}   # remark line id -> parts that stay
    rate_dirty: set[int] = set()                                      # remark lines whose text really has to change
    new_rates: dict[str, tuple[float | int, str]] = {}

    for row in rows:
        if row.line_id is not None:
            key = (row.line_id, row.part)
            cur = current.get(key)
            if cur is None:
                raise FormError("A row refers to a line that is not part of this report. Close the form and open it again.")
            kept.add(key)
            line = by_id[row.line_id]
            if cur["kind"] == "export":
                if row.value is None:          # an emptied export rate is a removed export rate
                    kept.discard(key)
                    continue
                rate_edits.setdefault(line.id, {})[cur["part"]] = (_num(row.value), _rate_unit(row.unit))
                if not _same(cur, row):
                    summary.updated += 1
                    rate_dirty.add(line.id)
                continue
            if _same(cur, row):
                continue
            kind = cur["kind"]
            if kind == "activity":
                if not (row.remarks or "").strip():
                    kept.discard(key)          # an emptied item is a removed item
                    continue
                line.text = row.remarks.strip()
            elif kind == "activity_unit":
                text = row.remarks.strip()
                prefix = f"{line.label}: " if line.label else ""
                line.text = text[len(prefix):] if prefix and text.startswith(prefix) else text
            else:
                line.label, line.text = _s(row.item) or None, (row.remarks or "").strip() or None
                line.numeric_value = _num(row.value)
                line.unit = _s(row.unit) or ("%" if kind == "tank" and row.value is not None else None)
            summary.updated += 1
            continue

        # a row without a line id is a new row; rows with nothing filled in are the form's empty standard rows
        if row.section not in GROUPS:
            raise FormError(f"Unknown group {row.section!r}.")
        has_value, has_text = row.value is not None, bool((row.remarks or "").strip())
        if row.section == "Report Activity":
            if not has_text:
                continue
            activity_count += 1
            session.add(ReportLine(report_id=report.id, line_no=next_no, section="Activity Report", label="Activity", text=row.remarks.strip(),
                                   extra={"kind": "activity", "item_no": activity_count, "manual": True}))
        elif not (has_value or has_text):
            continue
        elif row.section == "Other" and re.fullmatch(r"(?:L\.?C\.?|H\.?C\.?)\s+Export\s+Rate", _s(row.item), re.I) and has_value:
            new_rates[_rate_name(row.item)] = (_num(row.value), _rate_unit(row.unit))
            summary.added += 1
            continue
        else:
            f = _new_line_fields(row)
            session.add(ReportLine(report_id=report.id, line_no=next_no, numeric_value=_num(row.value),
                                   unit=_s(row.unit) or ("%" if row.section == "Storage Tanks Levels" and has_value else None),
                                   extra={"manual": True}, **f))
        next_no += 1
        summary.added += 1

    # lines the form showed but the page no longer sent: removed by the admin (export-rate parts are handled below)
    for key, cur in current.items():
        if key in kept or cur["kind"] == "export":
            continue
        session.delete(by_id[cur["line_id"]])
        summary.removed += 1

    # the remark line holds the export rates as text: rebuild it from the parts that stay (+ new ones)
    remark_lines = [l for l in lines if classify(l) == ("Other", "export")]
    for line in remark_lines:
        parts = rate_edits.get(line.id, {})
        removed_parts = [k for k in current if k[0] == line.id and k not in kept]
        summary.removed += len(removed_parts)
        if removed_parts:
            rate_dirty.add(line.id)
        if line is remark_lines[0] and new_rates:
            parts = {**parts, **new_rates}
            new_rates = {}
            rate_dirty.add(line.id)
        if line.id not in rate_dirty:
            continue                                   # nothing changed here: keep the original text exactly as it was
        leftover = re.sub(r"[\s,.&;]+$|^[\s,.&;]+", "", RATE.sub("", line.text or ""))
        rebuilt = _rate_text(parts, leftover)
        if rebuilt:
            line.text = rebuilt
        else:
            session.delete(line)
    if new_rates:
        session.add(ReportLine(report_id=report.id, line_no=next_no, section="Remark", label="Remark", text=_rate_text(new_rates, ""), extra={"manual": True}))

    session.flush()
    if summary.changed:
        rebuild_metrics(session, report)
    return summary


def rebuild_metrics(session: Session, report: Report) -> None:
    lines = list(session.scalars(select(ReportLine).where(ReportLine.report_id == report.id).order_by(ReportLine.line_no)))
    session.execute(delete(ReportMetric).where(ReportMetric.report_id == report.id))
    for m in metrics_for_lines(lines):
        session.add(ReportMetric(report_id=report.id, equipment=m.equipment, metric=m.metric, value=m.value, unit=m.unit, measured_at=m.measured_at))
