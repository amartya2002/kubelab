# Architecture decisions

## ADR-001: Use Relay/Go as the base

Status: accepted.

Relay already provides the closest fit to KubeLab’s hard requirements: local-first single-binary packaging, secure authentication, durable SQLite migrations, authenticated WebSockets and process/execution orchestration. Pulse/OneView contributes useful UI patterns but would require rebuilding the Kubernetes execution boundary in Node and separating substantial ERP domain code.

## ADR-002: Start with a modular monolith

Status: accepted.

KubeLab is initially personal/self-hosted. A modular monolith minimizes deployment burden and keeps transactions and lifecycle state coherent. The execution runner remains a separate security boundary in the design so it can be split out when trust or scale requires it.

## ADR-003: Kind is the first provisioning provider

Status: accepted.

Kind gives a disposable, reproducible local cluster suitable for the first end-to-end scenario and integration tests. Other providers implement the same interface later; Podman is treated as a runtime capability, not a Kubernetes distribution.

## ADR-004: State-based validation

Status: accepted.

Validation inspects desired cluster/resource state and observable behavior, not the exact command sequence. This accepts equivalent fixes and makes the platform educational rather than command memorization.

