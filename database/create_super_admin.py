"""Create (or reset) the super admin.

  python -m database.create_super_admin F.Meshkipour --display-name "Farzad"
The password is asked on the keyboard; it is never stored in a file or a command line.
"""
from __future__ import annotations

import argparse
import base64
import getpass
import hashlib
import os
import sys

from sqlalchemy import text

from database.db import session_scope

ITERATIONS = 210_000  # same as PasswordHasher.cs


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS, 32)
    return f"pbkdf2$sha256${ITERATIONS}${base64.b64encode(salt).decode()}${base64.b64encode(key).decode()}"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("user_name")
    ap.add_argument("--display-name", default="")
    args = ap.parse_args(argv)
    pw = getpass.getpass("Password: ")
    if len(pw) < 10 or pw != getpass.getpass("Repeat: "):
        print("error: passwords differ or are shorter than 10 characters")
        return 2
    with session_scope() as s:
        s.execute(text("""
            INSERT INTO platform.users (user_name, display_name, password_hash, is_super_admin)
            VALUES (:u, :d, :h, true)
            ON CONFLICT (lower(user_name)) DO UPDATE
               SET password_hash = :h, is_super_admin = true, is_active = true,
                   perm_version = platform.users.perm_version + 1, updated_at = now()"""),
            {"u": args.user_name, "d": args.display_name or args.user_name, "h": hash_password(pw)})
    print(f"super admin {args.user_name} is ready")
    return 0


if __name__ == "__main__":
    sys.exit(main())