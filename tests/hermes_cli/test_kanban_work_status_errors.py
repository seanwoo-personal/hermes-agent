"""AC8 truthful error contract for :func:`kanban_db.profiles_work_status`.

The dashboard must be able to tell three cases apart, so a Kanban read
failure is never silently rendered as a profile being *Idle*:

* ``status="ok"``      — every board (and the board list itself) read cleanly.
* ``status="partial"`` — the board list read, but at least one existing
  board's DB could not be read. The profiles we *did* see are real, but a
  missing profile can no longer be trusted to mean "idle" (its work might
  live on the unreadable board).
* ``status="error"``   — total failure: the board list couldn't be
  enumerated, or every board that exists on disk failed to read. Nothing
  about the returned map can be trusted.

These are the RED-first tests for the remediation: the pre-remediation
function returns only ``{checked_at, profiles}`` with no ``status`` field,
so every assertion on ``status`` fails until the contract is added.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest

from hermes_cli import kanban_db as kb


@pytest.fixture
def kanban_home(tmp_path, monkeypatch):
    home = tmp_path / ".hermes"
    home.mkdir()
    monkeypatch.setenv("HERMES_HOME", str(home))
    monkeypatch.setenv("HERMES_KANBAN_HOME", str(home))
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    kb.init_db()
    return home


def _make_working(conn, *, title, assignee, priority=0):
    tid = kb.create_task(conn, title=title, assignee=assignee, priority=priority)
    claimed = kb.claim_task(conn, tid)
    assert claimed is not None and claimed.status == "running"
    return tid


# ---------------------------------------------------------------------------
# Clean read → status="ok"
# ---------------------------------------------------------------------------

def test_clean_read_reports_status_ok(kanban_home):
    conn = kb.connect()
    try:
        _make_working(conn, title="live", assignee="worker_a")
    finally:
        conn.close()

    result = kb.profiles_work_status()
    assert result["status"] == "ok"
    assert result["profiles"]["worker_a"]["status"] == "working"


def test_no_work_still_reports_status_ok(kanban_home):
    result = kb.profiles_work_status()
    assert result["status"] == "ok"
    assert result["profiles"] == {}


# ---------------------------------------------------------------------------
# Total failure → status="error"
# ---------------------------------------------------------------------------

def test_board_list_failure_is_total_error(kanban_home, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("cannot enumerate boards")

    monkeypatch.setattr(kb, "list_boards", boom)

    result = kb.profiles_work_status()
    # We could not enumerate boards, so absence of any profile is untrustworthy.
    assert result["status"] == "error"
    assert result["profiles"] == {}


def test_all_boards_unreadable_is_total_error(kanban_home, monkeypatch):
    # There is a working task on the only board, but every DB read blows up.
    conn = kb.connect()
    try:
        _make_working(conn, title="live", assignee="worker_a")
    finally:
        conn.close()

    real_connect = kb._sqlite_connect

    def always_fail(path):
        raise sqlite3.DatabaseError("disk I/O error")

    monkeypatch.setattr(kb, "_sqlite_connect", always_fail)

    result = kb.profiles_work_status()
    assert result["status"] == "error"
    # No board contributed, so nothing is asserted about worker_a.
    assert result["profiles"] == {}
    # Sanity: the read really would have found work if the DB were readable.
    monkeypatch.setattr(kb, "_sqlite_connect", real_connect)
    assert kb.profiles_work_status()["profiles"]["worker_a"]["status"] == "working"


# ---------------------------------------------------------------------------
# Partial failure → status="partial", real data preserved
# ---------------------------------------------------------------------------

def test_partial_board_failure_preserves_working_and_flags_partial(
    kanban_home, monkeypatch
):
    kb.create_board("beta")
    default_conn = kb.connect()
    try:
        _make_working(default_conn, title="on-default", assignee="worker_a")
    finally:
        default_conn.close()
    beta_conn = kb.connect(board="beta")
    try:
        _make_working(beta_conn, title="on-beta", assignee="worker_b")
    finally:
        beta_conn.close()

    beta_path = kb.kanban_db_path("beta")
    real_connect = kb._sqlite_connect

    def fail_beta(path):
        if Path(path) == Path(beta_path):
            raise sqlite3.DatabaseError("beta board corrupt")
        return real_connect(path)

    monkeypatch.setattr(kb, "_sqlite_connect", fail_beta)

    result = kb.profiles_work_status()
    # Default read cleanly, beta failed → partial, not ok, not error.
    assert result["status"] == "partial"
    # The profile we DID read is real and preserved.
    assert result["profiles"]["worker_a"]["status"] == "working"
    assert result["profiles"]["worker_a"]["task"]["title"] == "on-default"
    # worker_b's board failed → we cannot claim to know its state; it must not
    # appear as a normal entry (its absence is "unknown", surfaced via status).
    assert "worker_b" not in result["profiles"]
    # The failed board is named so callers can diagnose.
    assert "beta" in result.get("boards", {}).get("failed", [])


# ---------------------------------------------------------------------------
# Recovery: a later clean read restores status="ok"
# ---------------------------------------------------------------------------

def test_recovery_after_partial_returns_ok(kanban_home, monkeypatch):
    kb.create_board("beta")
    default_conn = kb.connect()
    try:
        _make_working(default_conn, title="on-default", assignee="worker_a")
    finally:
        default_conn.close()

    beta_path = kb.kanban_db_path("beta")
    real_connect = kb._sqlite_connect

    def fail_beta(path):
        if Path(path) == Path(beta_path):
            raise sqlite3.DatabaseError("beta board corrupt")
        return real_connect(path)

    monkeypatch.setattr(kb, "_sqlite_connect", fail_beta)
    assert kb.profiles_work_status()["status"] == "partial"

    # Board recovers.
    monkeypatch.setattr(kb, "_sqlite_connect", real_connect)
    recovered = kb.profiles_work_status()
    assert recovered["status"] == "ok"
    assert recovered["profiles"]["worker_a"]["status"] == "working"


# ---------------------------------------------------------------------------
# Endpoint surfaces the contract and never fabricates an ok/empty map
# ---------------------------------------------------------------------------

def test_endpoint_reports_error_on_total_failure(kanban_home, monkeypatch):
    try:
        from starlette.testclient import TestClient
    except ImportError:  # pragma: no cover
        pytest.skip("fastapi/starlette not installed")

    from hermes_cli.web_server import app, _SESSION_HEADER_NAME, _SESSION_TOKEN

    def boom():
        raise RuntimeError("kanban subsystem down")

    monkeypatch.setattr(kb, "profiles_work_status", boom)

    client = TestClient(app)
    client.headers[_SESSION_HEADER_NAME] = _SESSION_TOKEN
    resp = client.get("/api/profiles/work-status")
    assert resp.status_code == 200
    body = resp.json()
    # The endpoint must NOT masquerade a crash as a clean empty board.
    assert body["status"] == "error"
    assert body["profiles"] == {}


def test_endpoint_passes_through_ok_status(kanban_home):
    try:
        from starlette.testclient import TestClient
    except ImportError:  # pragma: no cover
        pytest.skip("fastapi/starlette not installed")

    from hermes_cli.web_server import app, _SESSION_HEADER_NAME, _SESSION_TOKEN

    conn = kb.connect()
    try:
        _make_working(conn, title="via-http", assignee="http_worker")
    finally:
        conn.close()

    client = TestClient(app)
    client.headers[_SESSION_HEADER_NAME] = _SESSION_TOKEN
    body = client.get("/api/profiles/work-status").json()
    assert body["status"] == "ok"
    assert body["profiles"]["http_worker"]["status"] == "working"
