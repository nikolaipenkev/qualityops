# QualityOps

**Release intelligence for quality engineering teams.** QualityOps is an independent, AI-assisted open-source MVP that turns test report evidence into an advisory release assessment. It is not affiliated with any employer and uses synthetic demo data only.

## Quick start

Requires Node.js 24+ and Python 3 (for JUnit imports). No npm packages or external services are required to run the app. On Windows, ensure `python` is on PATH (or set the `PYTHON` environment variable).

```sh
npm test                    # execute the test suite
npm run demo                # optional: seed a new local database with synthetic runs
npm start                   # http://127.0.0.1:3000
```

Start with an empty database by skipping the demo command. Set `QUALITYOPS_DB` to a separate file for isolated evidence. The demo seeder refuses to write into a non-empty existing database.

### Try it

1. Open the dashboard and select **Import report**.
2. Import `examples/report.json` or `examples/junit.xml`. For XML enter a release label and optionally the number of open critical defects (blank means unknown).
3. Inspect the release assessment, risk evidence, reliability candidates and run history.
4. Configure quality thresholds and export the JSON summary.

## Features implemented

- Persistent SQLite execution history; newest 50 runs visible.
- Normalized JSON import with explicit risk categories, stable test IDs and critical defect counts.
- Common JUnit XML import via Python's standard-library XML parser; result status and duration normalized. XML includes no risk mapping; imported cases remain unmapped. Duplicate identifiers and XML entity declarations are rejected.
- Latest pass rate based on executed cases (passed / (passed + failed)); skipped cases separately reported.
- Mixed pass/fail outcomes across up to 10 latest runs flagged as **candidates**, not proven flaky tests. Test scope, code changes and environment must be investigated.
- Risk evidence per declared category, including categories with no mapped tests. This is not a claim of overall business coverage.
- Configurable pass-rate, mixed-outcome and critical-defect advisory gates. Unknown inputs never count as a pass; final release approval remains human-owned.
- Accessible dashboard and JSON export.

## Report contract

```json
{
  "label": "Release 2.4 smoke",
  "source": "playwright",
  "criticalDefects": 0,
  "risks": ["Authentication", "Payments"],
  "tests": [
    {"id":"auth-login", "title":"Valid login", "status":"passed", "durationMs":230, "risk":"Authentication"}
  ]
}
```

`created` optionally accepts a timestamp; `criticalDefects` may be null (unknown). `status` is `passed`, `failed`, or `skipped`. IDs must be unique within a run and stable across comparable runs. Reports are assumed to belong to one comparable project/environment; use separate databases for unrelated scopes. Report files are limited to approximately 2 MB in the UI and 10,000 test cases.

## Architecture

```mermaid
flowchart LR
  J[JUnit XML] --> N[Normalize]
  R[JSON test report] --> V[Validate]
  N --> V
  V --> S[(SQLite)]
  S --> M[Evidence aggregation]
  M --> G[Advisory quality gates]
  M --> D[Dashboard]
  G --> D
  D --> E[JSON export]
```

Node.js HTTP API, SQLite and vanilla browser JavaScript keep the first prototype lightweight and reproducible. JUnit adapter uses Python. The API listens on loopback by default. This is a local single-workspace MVP, **not an authenticated multi-tenant service**: never expose it to untrusted networks or import credentials, customer data or confidential reports. Docker instructions in [architecture notes](docs/architecture.md).

## Tests and verification

Run `npm test` locally. CI also installs an isolated Playwright test dependency and Chromium to exercise the dashboard, report import, threshold edits, export, and a mobile viewport. A CI configuration is not proof of a hosted pass; inspect GitHub Actions for the live result once published.

## Roadmap

- Test evidence provenance, project and environment scoping, run comparison.
- CI integrations and standardized adapters for specific frameworks.
- Authentication/RBAC and multi-project support before hosted deployment.
- Explicit risk-to-requirement traceability, defect links and release sign-off history.

MIT licensed. Feedback and contributions welcome.
