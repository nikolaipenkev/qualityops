# Architecture and decisions

## Scope

The MVP is a loopback-only single-user application. It processes supplied execution reports; it does not execute tests, verify defect tracker data, or grant release approval. Synthetic data is explicitly labeled. Mixed outcomes are candidate signals, not causality. A skipped case is excluded from executed pass rate but visible in totals and risk evidence.

## API

- `GET /api/health`: health check.
- `GET /api/overview`: recent execution history, latest normalized cases and derived metrics.
- `POST /api/runs`: normalized JSON report.
- `POST /api/junit`: `{label, xml, criticalDefects}`; no risk classification inferred.
- `PUT /api/gates`: `{minPassRate, maxFlaky, maxCriticalDefects}`.

The SQLite database enforces unique case IDs per execution and atomic report ingestion. Reports are size-bounded; XML parsing rejects DTDs/entities. Browser output is escaped. No external network calls are made. No secrets are stored by design. On a shared network, the lack of authentication is unacceptable; do not bind publicly.

## Docker

```
docker build -t qualityops .
docker volume create qualityops-data
docker run --rm -p 127.0.0.1:3000:3000 -v qualityops-data:/app/data qualityops
```

The image installs Python and uses a non-root node user. The Docker configuration is supplied but not claimed tested unless verified on a host with Docker.

## Decision log

- **SQLite + built-in Node HTTP:** no package install required; allows a portable prototype. Move to a proper database and authenticated service only when multi-user requirements are established.
- **Risk evidence rather than coverage scores:** test mapping alone cannot prove business risk coverage; present known evidence and gaps instead.
- **No automatic release decisions:** thresholds indicate known evidence and missing inputs, not authority to ship.
- **No AI in v0.1:** focus on genuine report ingestion and deterministic analytics first.
