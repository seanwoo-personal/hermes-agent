# History-preserving rollback runbook

Do not use `git reset`, `git clean`, force-push, or delete existing deployments/artifacts.

1. In a fresh clean worktree, fetch the exact approved ref without rewriting history:
   `git fetch seanwoo refs/heads/remediation/t_094c900a:refs/remotes/seanwoo/remediation/t_094c900a`
2. Set `BASE=c6a41e78e4dc7336b283caa88c51dca2b7a82c5b` and `FINAL=$(git rev-parse refs/remotes/seanwoo/remediation/t_094c900a)`. Record `git rev-list --reverse "$BASE..$FINAL"`.
3. Create a new rollback branch from `FINAL`: `git switch -c rollback/t_094c900a "$FINAL"`.
4. Revert newest to oldest while preserving history: `git revert --no-edit $(git rev-list "$BASE..$FINAL")`. Stop on conflict; do not reset.
5. Run the focused regression test, complete JS/Python gates, lint/typecheck, production build, and `git diff --check`.
6. Push only the new safe rollback ref: `git push seanwoo HEAD:refs/heads/rollback/t_094c900a`; verify with `git ls-remote`.
7. Build a new local production directory from the rollback commit. Write a new immutable `deployment.json`; start it on a different loopback port before switching any consumer. Verify file and HTTP metadata SHA equal the rollback commit, `/profiles` and exact `/kanban?board=agent-system&task=t_094c900a`, then retire the newer runtime only through the documented owner process.
8. Repo-external live profile restoration is guarded by `contract-manifest.json`: verify the current live SHA equals the recorded `after_sha256`; only then restore the exact preserved `*.before` bytes, validate SHA equals `before_sha256`, parse `profile.yaml`, and start a fresh profile session. If the guard differs, stop because a concurrent writer changed the contract.

Residual risks: reverts can conflict with later commits; old dependency/lint/chunk/polling residuals remain; local runtime lifecycle depends on the owning process; restoring live profile bytes affects future sessions but not the already-running session; board state can transition during browser verification.
