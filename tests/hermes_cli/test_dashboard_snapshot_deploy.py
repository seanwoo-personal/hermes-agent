import json
import subprocess
import sys
from pathlib import Path


def test_dashboard_snapshot_survives_source_build_cleanup(tmp_path: Path) -> None:
    source_dist = tmp_path / "worktree" / "hermes_cli" / "web_dist"
    (source_dist / "assets").mkdir(parents=True)
    (source_dist / "index.html").write_text("immutable-ui", encoding="utf-8")
    (source_dist / "assets" / "app.js").write_text("console.log('ok')", encoding="utf-8")

    release_root = tmp_path / "releases"
    deployment_id = "local-hermes-dashboard-test-deadbeef"
    source_sha = "deadbeef" * 5
    script = Path(__file__).parents[2] / "scripts" / "deploy_dashboard_snapshot.py"

    result = subprocess.run(
        [
            sys.executable,
            str(script),
            "--source-dist",
            str(source_dist),
            "--release-root",
            str(release_root),
            "--deployment-id",
            deployment_id,
            "--source-sha",
            source_sha,
        ],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr
    release = release_root / deployment_id
    metadata_bytes = (release / "deployment.json").read_bytes()
    metadata = json.loads(metadata_bytes)
    assert metadata["deployment_id"] == deployment_id
    assert metadata["source_sha"] == source_sha
    assert metadata["docroot"] == str(release)
    assert (release / "index.html").read_text(encoding="utf-8") == "immutable-ui"

    # Simulate Vite's clean build replacing the mutable source output.
    for path in sorted(source_dist.rglob("*"), reverse=True):
        path.unlink() if path.is_file() else path.rmdir()
    source_dist.rmdir()
    source_dist.mkdir()
    (source_dist / "index.html").write_text("rebuilt-ui", encoding="utf-8")

    assert (release / "index.html").read_text(encoding="utf-8") == "immutable-ui"
    assert (release / "deployment.json").read_bytes() == metadata_bytes
