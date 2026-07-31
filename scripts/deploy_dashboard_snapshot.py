#!/usr/bin/env python3
"""Publish a Vite dashboard build as an immutable local release snapshot."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import shutil
import uuid


_DEPLOYMENT_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
_SHA = re.compile(r"^[0-9a-f]{40}$")


def publish_snapshot(
    source_dist: Path,
    release_root: Path,
    deployment_id: str,
    source_sha: str,
) -> Path:
    if not _DEPLOYMENT_ID.fullmatch(deployment_id):
        raise ValueError("deployment ID must contain only letters, digits, '.', '_' or '-'")
    if not _SHA.fullmatch(source_sha):
        raise ValueError("source SHA must be exactly 40 lowercase hexadecimal characters")
    if not (source_dist / "index.html").is_file():
        raise ValueError(f"source dist has no index.html: {source_dist}")

    release_root.mkdir(parents=True, exist_ok=True)
    release = release_root / deployment_id
    if release.exists():
        raise FileExistsError(f"release already exists: {release}")

    staging = release_root / f".{deployment_id}.staging-{uuid.uuid4().hex}"
    shutil.copytree(source_dist, staging)
    metadata = {
        "artifact_path": str(release.resolve()),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "deployed_sha": source_sha,
        "deployment_id": deployment_id,
        "docroot": str(release.resolve()),
        "runtime_sha": source_sha,
        "source_sha": source_sha,
    }
    (staging / "deployment.json").write_text(
        json.dumps(metadata, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    staging.rename(release)
    return release


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dist", required=True, type=Path)
    parser.add_argument("--release-root", required=True, type=Path)
    parser.add_argument("--deployment-id", required=True)
    parser.add_argument("--source-sha", required=True)
    args = parser.parse_args()

    release = publish_snapshot(
        args.source_dist.resolve(),
        args.release_root.resolve(),
        args.deployment_id,
        args.source_sha,
    )
    print(release)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
