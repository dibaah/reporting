"""The page's JavaScript must only use elements that exist in the HTML, and must have no syntax errors."""
import re
import shutil
import subprocess
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parents[1] / "search_engine" / "web"


def test_every_element_the_script_uses_exists_in_the_page():
    js, html = (WEB / "app.js").read_text(encoding="utf-8"), (WEB / "index.html").read_text(encoding="utf-8")
    used = set(re.findall(r'\$\("#([A-Za-z0-9_]+)', js)) | set(re.findall(r'getElementById\("([A-Za-z0-9_]+)"\)', js))
    assert used - set(re.findall(r'id="([^"]+)"', html)) == set()


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_script_has_no_syntax_errors():
    r = subprocess.run(["node", "--check", str(WEB / "app.js")], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr


def test_script_never_inserts_server_text_as_html_except_the_escaped_fields():
    js = (WEB / "app.js").read_text(encoding="utf-8")
    uses = re.findall(r"^.*\binnerHTML\b.*$", js, flags=re.M)
    assert all("htmlCell" in u or "= html" in u for u in uses), uses            # only the server-escaped *_html fields
