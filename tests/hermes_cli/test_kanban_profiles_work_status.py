"""Tests for :func:`hermes_cli.kanban_db.profiles_work_status` and the
``/api/profiles/work-status`` dashboard endpoint.

The profiles dashboard shows two *independent* signals per profile:

* **Gateway** running/stopped — a process/connectivity probe (unchanged).
* **Agent work** — working / ready / blocked, derived *only* from live
  Kanban task/run lifecycle so it can never assert "Working" without a
  real, non-stale run that actually claimed a task.

These tests pin the honest mapping, deterministic precedence across
multiple cards/boards, and the stale/completed/deleted fallbacks.
"""

from __future__ import annotations

import time
from pathlib import Path

import pytest

from hermes_cli import kanban_db as kb


@pytest.fixture
def kanban_home(tmp_path, monkeypatch):
    home = tmp_path / ".hermes"
    home.mkdir()
    monkeypatch.setenv("HERMES_HOME", str(home))
    # Keep the shared kanban root pinned to this isolated home.
    monkeypatch.setenv("HERMES_KANBAN_HOME", str(home))
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    kb.init_db()
    return home


def _make_ready(conn, *, title, assignee, priority=0):
    return kb.create_task(conn, title=title, assignee=assignee, priority=priority)


def _make_blocked(conn, *, title, assignee):
    return kb.create_task(
        conn, title=title, assignee=assignee, initial_status="blocked"
    )


def _make_working(conn, *, title, assignee, priority=0):
    """Create a ready task and claim it, mimicking a live worker/run."""
    tid = _make_ready(conn, title=title, assignee=assignee, priority=priority)
    claimed = kb.claim_task(conn, tid)
    assert claimed is not None and claimed.status == "running"
    return tid


# ---------------------------------------------------------------------------
# Mapping
# ---------------------------------------------------------------------------

def test_working_maps_running_claimed_run_to_profile_and_task(kanban_home):
    conn = kb.connect()
    try:
        tid = _make_working(conn, title="Ship the thing", assignee="worker_a")
    finally:
        conn.close()

    result = kb.profiles_work_status()
    entry = result["profiles"]["worker_a"]
    assert entry["status"] == "working"
    assert entry["task"] is not None
    assert entry["task"]["id"] == tid
    assert entry["task"]["title"] == "Ship the thing"
    assert entry["task"]["board"] == kb.DEFAULT_BOARD
    assert entry["counts"]["working"] == 1


def test_ready_and_blocked_map_by_assignee(kanban_home):
    conn = kb.connect()
    try:
        _make_ready(conn, title="queued", assignee="ready_worker")
        _make_blocked(conn, title="stuck", assignee="blocked_worker")
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    assert profiles["ready_worker"]["status"] == "ready"
    assert profiles["ready_worker"]["task"] is None
    assert profiles["ready_worker"]["counts"]["ready"] == 1
    assert profiles["blocked_worker"]["status"] == "blocked"
    assert profiles["blocked_worker"]["counts"]["blocked"] == 1


# ---------------------------------------------------------------------------
# Precedence (deterministic across multiple cards)
# ---------------------------------------------------------------------------

def test_precedence_working_over_ready_over_blocked(kanban_home):
    conn = kb.connect()
    try:
        # busy_worker has all three kinds of card — working must win.
        _make_ready(conn, title="also-ready", assignee="busy_worker")
        _make_blocked(conn, title="also-blocked", assignee="busy_worker")
        _make_working(conn, title="the-live-one", assignee="busy_worker")
        # ready_over_blocked has ready + blocked but nothing running.
        _make_ready(conn, title="r", assignee="mixed_worker")
        _make_blocked(conn, title="b", assignee="mixed_worker")
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    assert profiles["busy_worker"]["status"] == "working"
    assert profiles["busy_worker"]["task"]["title"] == "the-live-one"
    # Executable (ready) work outranks blocked when nothing is running.
    assert profiles["mixed_worker"]["status"] == "ready"
    assert profiles["mixed_worker"]["counts"]["blocked"] == 1


# ---------------------------------------------------------------------------
# Staleness / never-false-Working
# ---------------------------------------------------------------------------

def test_expired_claim_does_not_report_working(kanban_home):
    conn = kb.connect()
    try:
        tid = _make_working(conn, title="stale", assignee="ghost")
        # Simulate a crashed/stale worker: claim lapsed in the past on BOTH
        # the task and its run. The task is still status='running' (the
        # dispatcher hasn't reclaimed it yet) but must NOT read as Working.
        past = int(time.time()) - 10_000
        with kb.write_txn(conn):
            conn.execute(
                "UPDATE tasks SET claim_expires = ? WHERE id = ?", (past, tid)
            )
            conn.execute(
                "UPDATE task_runs SET claim_expires = ? WHERE task_id = ?",
                (past, tid),
            )
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    # No working assertion, and with no other work the profile is absent.
    assert "ghost" not in profiles or profiles["ghost"]["status"] != "working"


def test_task_claim_expired_but_run_fresh_is_not_working(kanban_home):
    # Inconsistent state: the run row still holds a fresh claim, but the task's
    # own claim has lapsed. This must not read as Working (task/run must agree).
    conn = kb.connect()
    try:
        tid = _make_working(conn, title="half-stale", assignee="halfghost")
        past = int(time.time()) - 10_000
        with kb.write_txn(conn):
            conn.execute(
                "UPDATE tasks SET claim_expires = ? WHERE id = ?", (past, tid)
            )
            # Run claim intentionally left fresh.
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    assert "halfghost" not in profiles or profiles["halfghost"]["status"] != "working"


def test_current_run_id_pointing_at_foreign_run_is_not_working(kanban_home):
    # A stale current_run_id denormalisation that points at ANOTHER task's run
    # must never attribute that run's task to this profile.
    conn = kb.connect()
    try:
        t_alpha = _make_working(conn, title="alpha-task", assignee="alpha")
        t_beta = _make_working(conn, title="beta-task", assignee="beta")
        beta_run = conn.execute(
            "SELECT current_run_id FROM tasks WHERE id = ?", (t_beta,)
        ).fetchone()["current_run_id"]
        # Corrupt alpha's pointer to beta's run.
        with kb.write_txn(conn):
            conn.execute(
                "UPDATE tasks SET current_run_id = ? WHERE id = ?",
                (beta_run, t_alpha),
            )
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    # alpha's mispointed run belongs to beta -> alpha is not Working.
    assert "alpha" not in profiles or profiles["alpha"]["status"] != "working"
    # beta still legitimately working on its own task.
    assert profiles["beta"]["status"] == "working"
    assert profiles["beta"]["task"]["id"] == t_beta


def test_completed_task_clears_working(kanban_home):
    conn = kb.connect()
    try:
        tid = _make_working(conn, title="finishing", assignee="finisher")
        kb.complete_task(conn, tid, summary="done")
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    assert "finisher" not in profiles


def test_deleted_task_clears_working(kanban_home):
    conn = kb.connect()
    try:
        tid = _make_working(conn, title="doomed", assignee="deleter")
        with kb.write_txn(conn):
            conn.execute("DELETE FROM tasks WHERE id = ?", (tid,))
    finally:
        conn.close()

    profiles = kb.profiles_work_status()["profiles"]
    assert "deleter" not in profiles


# ---------------------------------------------------------------------------
# Multi-board aggregation
# ---------------------------------------------------------------------------

def test_multi_board_working_pick_is_deterministic(kanban_home):
    kb.create_board("beta")
    default_conn = kb.connect()
    try:
        hi = _make_working(
            default_conn, title="high-priority", assignee="omni", priority=5
        )
    finally:
        default_conn.close()
    beta_conn = kb.connect(board="beta")
    try:
        _make_working(beta_conn, title="low-priority", assignee="omni", priority=1)
    finally:
        beta_conn.close()

    entry = kb.profiles_work_status()["profiles"]["omni"]
    assert entry["status"] == "working"
    # Higher priority card wins deterministically, and both runs are counted.
    assert entry["task"]["id"] == hi
    assert entry["task"]["board"] == kb.DEFAULT_BOARD
    assert entry["counts"]["working"] == 2


def test_no_work_returns_empty_profiles(kanban_home):
    result = kb.profiles_work_status()
    assert result["profiles"] == {}
    assert isinstance(result["checked_at"], int)


# ---------------------------------------------------------------------------
# Endpoint wiring
# ---------------------------------------------------------------------------

def test_work_status_endpoint(kanban_home, monkeypatch):
    try:
        from starlette.testclient import TestClient
    except ImportError:  # pragma: no cover - fastapi optional in some envs
        pytest.skip("fastapi/starlette not installed")

    from hermes_cli.web_server import app, _SESSION_HEADER_NAME, _SESSION_TOKEN

    conn = kb.connect()
    try:
        tid = _make_working(conn, title="via-http", assignee="http_worker")
    finally:
        conn.close()

    client = TestClient(app)
    client.headers[_SESSION_HEADER_NAME] = _SESSION_TOKEN
    resp = client.get("/api/profiles/work-status")
    assert resp.status_code == 200
    body = resp.json()
    assert body["profiles"]["http_worker"]["status"] == "working"
    assert body["profiles"]["http_worker"]["task"]["id"] == tid
