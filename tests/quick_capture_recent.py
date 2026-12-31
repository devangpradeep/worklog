"""Run the recent-task regression against a built Linux WorkLog binary."""

import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time


def wait_for(check):
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        value = check()
        if value is not None:
            return value
        time.sleep(0.05)
    raise AssertionError("Timed out waiting for Quick Capture")


def check_recent_task(binary):
    import gi

    gi.require_version("Atspi", "2.0")
    from gi.repository import Atspi

    database = Path(os.environ["XDG_DATA_HOME"]) / "io.worklog.desktop" / "worklog.sqlite3"
    database.parent.mkdir(parents=True)
    migrations = Path(__file__).resolve().parents[1] / "src-tauri/core/migrations"
    title = "Testing the payment export"
    with sqlite3.connect(database) as conn:
        for version, migration in enumerate(sorted(migrations.glob("*.sql")), start=1):
            conn.executescript(migration.read_text())
            conn.execute(f"PRAGMA user_version = {version}")
        conn.execute("PRAGMA application_id = 0x574C4F47")
        conn.execute("INSERT INTO settings VALUES ('preferences', ?)", (json.dumps({
            "taskChecksEnabled": False,
            "taskRemindersEnabled": False,
            "lunchReminderEnabled": False,
        }),))
        finished = time.time_ns() // 1_000_000
        conn.execute(
            """INSERT INTO work_entries (
                description, category_id, reference_type, reference_number,
                activity_at, created_at, updated_at, end_at
            ) VALUES (?, 1, 'NCR', '0523', ?2, ?2, ?2, ?2)""",
            (title, finished),
        )

    def entries():
        with sqlite3.connect(database) as conn:
            return conn.execute(
                """SELECT description, category_id, reference_type, reference_number,
                    activity_at, end_at, is_running FROM work_entries ORDER BY id"""
            ).fetchall()

    def find(role, name, *, prefix=False):
        def visit(node):
            if node is None:
                return None
            label = node.get_name()
            if node.get_role_name() == role and (label.startswith(name) if prefix else label == name):
                return node
            for index in range(node.get_child_count()):
                match = visit(node.get_child_at_index(index))
                if match is not None:
                    return match
            return None

        return wait_for(lambda: visit(Atspi.get_desktop(0)))

    def click(role, name, **options):
        box = find(role, name, **options).get_extents(Atspi.CoordType.SCREEN)
        subprocess.run([
            "xdotool", "mousemove", str(box.x + box.width // 2),
            str(box.y + box.height // 2), "click", "1",
        ], check=True)

    before = entries()
    app = subprocess.Popen([binary, "--quick-add"])
    try:
        click("push button", "Start task")
        click("push button", "Recent tasks")
        click("push button", title, prefix=True)
        task_input = find("entry", "Task")
        assert entries() == before, "Picking a recent task wrote an activity"
        assert Atspi.Text.get_text(task_input, 0, -1) == title

        click("combo box", "Started")
        find("list box", "Started")
        subprocess.run(["xdotool", "key", "--delay", "80", "End", "Escape"], check=True)
        assert Atspi.Text.get_text(find("entry", "Task"), 0, -1) == title
        assert entries() == before, "Dismissing the Started menu wrote an activity"

        click("combo box", "Started")
        subprocess.run(["xdotool", "key", "--delay", "80", "Home", "Down", "Return"], check=True)
        click("push button", "Recent tasks")
        click("push button", title, prefix=True)
        find("entry", "Task")
        assert entries() == before, "Picking again wrote an activity"

        started_before = time.time_ns() // 1_000_000
        click("push button", "Start task")
        saved = wait_for(lambda: (rows if len(rows := entries()) > len(before) else None))
        started_after = time.time_ns() // 1_000_000
        assert len(saved) == len(before) + 1
        assert saved[:-1] == before
        description, category, prefix, number, start, end, running = saved[-1]
        assert (description, category, prefix, number) == (title, 1, "NCR", "0523")
        assert (end, running) == (None, 1)
        fifteen_minutes = 15 * 60 * 1000
        assert started_before - fifteen_minutes <= start <= started_after - fifteen_minutes, (
            "Saving used the wrong start time",
            start,
        )
        print("Quick Capture recent-task prefill and backdated save passed")
    finally:
        app.terminate()
        app.wait(timeout=5)


def run_isolated(binary):
    with tempfile.TemporaryDirectory(prefix="worklog-recent-test-") as temp:
        env = os.environ.copy()
        for variable in ("WAYLAND_DISPLAY", "AT_SPI_BUS_ADDRESS", "NO_AT_BRIDGE"):
            env.pop(variable, None)
        env.update(
            XDG_SESSION_TYPE="x11",
            GDK_BACKEND="x11",
            GTK_MODULES="atk-bridge",
            **{f"XDG_{name}_HOME": str(Path(temp) / name.lower()) for name in ("DATA", "CONFIG", "CACHE")},
            XDG_RUNTIME_DIR=str(Path(temp) / "runtime"),
        )
        Path(env["XDG_RUNTIME_DIR"]).mkdir(mode=0o700)
        subprocess.run([
            "xvfb-run", "-a", "-s", "-screen 0 1280x900x24 -nolisten tcp",
            "dbus-run-session", "--", sys.executable, __file__, "--isolated", binary,
        ], env=env, check=True, timeout=30)


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--isolated":
        check_recent_task(sys.argv[2])
    elif len(sys.argv) == 2:
        run_isolated(str(Path(sys.argv[1]).resolve(strict=True)))
    else:
        raise SystemExit("Usage: /usr/bin/python3 tests/quick_capture_recent.py path/to/worklog")
