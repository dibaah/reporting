"""One-click start of the report preview: updates the database, starts the server, opens the browser.

    python tools/run_preview.py            (or double-click run_preview.bat)
    python tools/run_preview.py --port 8090 --no-browser

Stop it with Ctrl+C (or close the window)."""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))


def run(cmd: list[str], what: str) -> bool:
    print(f"- {what} ...", flush=True)
    result = subprocess.run([sys.executable, *cmd])
    if result.returncode != 0:
        print(f"  PROBLEM: {what} failed (see the messages above).")
    return result.returncode == 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8080)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()

    if not (ROOT / ".env").exists():
        print("The file .env is missing. Copy .env.template to .env and fill in the database passwords.")
        return 1
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    if not run(["-m", "alembic", "upgrade", "head"], "updating the database to the latest version"):
        return 1
    if not run(["-m", "database.seed"], "checking the default settings"):
        return 1
    if os.environ.get("ADMIN_PASSWORD"):
        print("- admin login: ON (the password is ADMIN_PASSWORD in .env)")
    else:
        print("- admin login: OFF. To edit or delete reports add a line  ADMIN_PASSWORD=your-password  to .env and start again.")

    url = f"http://127.0.0.1:{args.port}"
    server = subprocess.Popen([sys.executable, "-m", "search_engine.api", "--port", str(args.port)])
    try:
        for _ in range(60):
            if server.poll() is not None:
                print("PROBLEM: the server stopped at start-up (see the messages above).")
                return 1
            try:
                urllib.request.urlopen(url + "/api/health", timeout=1).read()
                break
            except Exception:
                time.sleep(0.5)
        else:
            print("PROBLEM: the server did not answer in 30 seconds.")
            return 1
        print(f"\nReady: {url}   (Ctrl+C to stop)")
        if not args.no_browser:
            webbrowser.open(url)
        server.wait()
    except KeyboardInterrupt:
        pass
    finally:
        if server.poll() is None:
            server.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
