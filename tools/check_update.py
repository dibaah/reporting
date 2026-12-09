"""Run this after every update (or double-click check_update.bat). It tells you in plain words if something is wrong.

It does NOT change your reports. It updates the database structure to the newest version, checks the code, and runs
the automatic tests when TEST_DATABASE_URL is set in .env (so the tests never touch your real reports)."""
from __future__ import annotations

import compileall
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))
problems: list[str] = []


def step(title: str, ok: bool, hint: str = "") -> None:
    print(f"{'OK     ' if ok else 'PROBLEM'}  {title}")
    if not ok:
        problems.append(title + (f"  ->  {hint}" if hint else ""))


def sh(cmd: list[str], quiet: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=quiet, text=True)


def main() -> int:
    if not (ROOT / ".env").exists():
        print("The file .env is missing. Copy .env.template to .env first.")
        return 1
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    step("code compiles (no typing mistakes in the Python files)", compileall.compile_dir(str(ROOT / "search_engine"), quiet=1) and compileall.compile_dir(str(ROOT / "parser_engine"), quiet=1)
         and compileall.compile_dir(str(ROOT / "ingestion_engine"), quiet=1) and compileall.compile_dir(str(ROOT / "alert_service"), quiet=1) and compileall.compile_dir(str(ROOT / "database"), quiet=1))
    node = shutil.which("node")
    if node:
        r = sh([node, "--check", str(ROOT / "search_engine" / "web" / "app.js")])
        step("web page code (app.js) has no syntax errors", r.returncode == 0, r.stderr.strip()[:300])
    else:
        print("skip     web page code check (Node.js is not installed; that is fine)")
    r = sh([sys.executable, "-m", "alembic", "upgrade", "head"])
    step("database structure is at the newest version", r.returncode == 0, (r.stderr or r.stdout).strip()[-400:])
    r = sh([sys.executable, "-m", "alembic", "check"])
    step("database and code agree (no forgotten migration)", r.returncode == 0, (r.stderr or r.stdout).strip()[-400:])
    if os.environ.get("TEST_DATABASE_URL"):
        print("- running the automatic tests on the TEST database (takes about a minute) ...", flush=True)
        r = sh([sys.executable, "-m", "pytest", "-q", "-x", "tests"], quiet=False)
        step("automatic tests", r.returncode == 0, "see the failing test above and send me that text")
    else:
        print("skip     automatic tests: set TEST_DATABASE_URL in .env to a separate test database to run them (see README)")
    print()
    if problems:
        print("SOMETHING IS WRONG:")
        for p in problems:
            print("  -", p)
        print("\nSend me this window's text.")
        return 1
    print("ALL GOOD. Now double-click run_preview.bat and look at the page (see docs/UPDATE_CHECKLIST.md).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
