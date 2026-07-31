# AC10 known-finding matrix

| Finding | Relevance | Baseline | Severity | Disposition / rationale |
|---|---|---|---|---|
| `npm audit`: 1 critical / 8 high / 1 low | Indirect: dependency supply-chain risk, not introduced by this drawer/audit diff | Yes; reproduced by clean root `npm ci` before implementation | High residual | Accepted residual for this toy remediation. Remediation would require broad dependency upgrades and potentially breaking/security-boundary changes outside the exact deep-link/profile evidence scope. No `npm audit fix` or force upgrade was run. |
| Web lint 24 warnings | Indirect code-quality debt | Yes; attempt-1 baseline was 24 and fresh lint is captured in task logs | Low residual | Accepted residual. They are warnings in unrelated paths; this change must keep 0 errors and introduce no new warning. |
| Vite large-chunk advisory | Indirect performance/deploy-size risk | Yes; attempt-1 baseline and fresh production build output are preserved | Medium residual | Accepted residual. Bundle splitting is a broad architecture change outside the minimal deep-link accessibility fix; runtime functional E2E is required instead. |
| Browser harness is not CI-enforced | Direct evidence durability risk | Yes | Medium residual | Accepted residual with mitigation: fresh desktop and 360px mobile E2E artifacts, console/error checks, and deterministic jsdom regression test are preserved for Reviewer rerun. Adding CI infrastructure is outside this bounded remediation. |
| Board/WebSocket polling and refresh cost | Indirect runtime performance risk | Yes; existing 250ms coalescing plus board reload behavior predates this diff | Medium residual | Accepted residual. This change adds no polling/fetch loop; measurement and protocol redesign are outside scope. Fresh runtime checks must show no console/JS errors and successful drawer fetch. |

No row is classified as “no problem”. No child task was created because every item is a pre-existing, broader dependency/quality/performance/CI concern rather than a routine defect introduced by this bounded change.
