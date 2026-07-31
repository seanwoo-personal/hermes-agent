import json
import subprocess
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen


def test_dashboard_snapshot_http_metadata_survives_source_build_cleanup(tmp_path: Path) -> None:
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
    handler = partial(SimpleHTTPRequestHandler, directory=str(release))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        url = f"http://127.0.0.1:{server.server_port}/deployment.json"
        with urlopen(url) as response:
            metadata_before = response.read()
        metadata = json.loads(metadata_before)
        assert metadata["deployment_id"] == deployment_id
        assert metadata["source_sha"] == source_sha
        assert metadata["runtime_sha"] == source_sha
        assert metadata["deployed_sha"] == source_sha
        assert metadata["docroot"] == str(release)
        assert (release / "index.html").read_text(encoding="utf-8") == "immutable-ui"

        # Simulate Vite's clean production build replacing the mutable source output.
        for path in sorted(source_dist.rglob("*"), reverse=True):
            path.unlink() if path.is_file() else path.rmdir()
        source_dist.rmdir()
        source_dist.mkdir()
        (source_dist / "index.html").write_text("rebuilt-ui", encoding="utf-8")

        with urlopen(url) as response:
            metadata_after = response.read()
        assert metadata_after == metadata_before
        assert (release / "index.html").read_text(encoding="utf-8") == "immutable-ui"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
