"""Platform schema: users, roles, permissions, delegation (host-level, not Report data).

Revision ID: 0006
Revises: 0005
"""
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

TABLES = ("roles", "users", "user_roles", "role_permissions", "role_plugin_admin", "permission_delegation")

DDL = [
    "CREATE SCHEMA IF NOT EXISTS platform AUTHORIZATION CURRENT_USER",
    """CREATE TABLE platform.roles (
        id          serial PRIMARY KEY,
        name        varchar(100) NOT NULL UNIQUE,
        name_en     varchar(100),
        is_active   boolean NOT NULL DEFAULT true,
        created_at  timestamptz NOT NULL DEFAULT now())""",
    """CREATE TABLE platform.users (
        id             serial PRIMARY KEY,
        user_name      varchar(100) NOT NULL,
        display_name   text NOT NULL,
        display_name_en text,
        job_title      text,
        email          text,
        personnel_no   varchar(50),
        password_hash  text NOT NULL DEFAULT '',
        is_active      boolean NOT NULL DEFAULT true,
        is_super_admin boolean NOT NULL DEFAULT false,
        perm_version   integer NOT NULL DEFAULT 1,
        created_at     timestamptz NOT NULL DEFAULT now(),
        updated_at     timestamptz NOT NULL DEFAULT now())""",
    "CREATE UNIQUE INDEX ux_platform_users_name ON platform.users (lower(user_name))",
    """CREATE TABLE platform.user_roles (
        user_id integer NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
        role_id integer NOT NULL REFERENCES platform.roles(id) ON DELETE CASCADE,
        PRIMARY KEY (user_id, role_id))""",
    """CREATE TABLE platform.role_permissions (
        role_id    integer NOT NULL REFERENCES platform.roles(id) ON DELETE CASCADE,
        plugin_id  varchar(50) NOT NULL,
        permission varchar(200) NOT NULL,
        PRIMARY KEY (role_id, plugin_id, permission))""",
    """CREATE TABLE platform.role_plugin_admin (
        role_id   integer NOT NULL REFERENCES platform.roles(id) ON DELETE CASCADE,
        plugin_id varchar(50) NOT NULL,
        PRIMARY KEY (role_id, plugin_id))""",
    """CREATE TABLE platform.permission_delegation (
        plugin_id  varchar(50) NOT NULL,
        permission varchar(200) NOT NULL,
        delegable  boolean NOT NULL DEFAULT false,
        PRIMARY KEY (plugin_id, permission))""",
    # there must always be one active super admin
    """CREATE FUNCTION platform.keep_one_super_admin() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        IF OLD.is_super_admin AND (TG_OP = 'DELETE' OR NOT NEW.is_super_admin OR NOT NEW.is_active) THEN
            IF NOT EXISTS (SELECT 1 FROM platform.users
                           WHERE is_super_admin AND is_active AND id <> OLD.id) THEN
                RAISE EXCEPTION 'the last active super admin cannot be removed or deactivated';
            END IF;
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
    END $$""",
    """CREATE TRIGGER trg_keep_one_super_admin BEFORE UPDATE OR DELETE ON platform.users
       FOR EACH ROW EXECUTE FUNCTION platform.keep_one_super_admin()""",
    "GRANT USAGE ON SCHEMA platform TO report_app",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform TO report_app",
    "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA platform TO report_app",
    "ALTER DEFAULT PRIVILEGES FOR ROLE report_owner IN SCHEMA platform "
    "GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO report_app",
    "ALTER DEFAULT PRIVILEGES FOR ROLE report_owner IN SCHEMA platform "
    "GRANT USAGE, SELECT ON SEQUENCES TO report_app",
]


def upgrade() -> None:
    for stmt in DDL:
        op.execute(stmt)


def downgrade() -> None:
    op.execute("DROP SCHEMA platform CASCADE")