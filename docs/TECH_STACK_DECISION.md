# KubeLab technology decision

## Selected stack

| Area | Decision | Reason |
|---|---|---|
| Application shape | Go modular monolith plus isolated execution runner boundary | Keeps personal installation simple while separating privileged/untrusted work |
| Backend | Go, based on Relay | Strong Kubernetes client ecosystem, concurrency, process control, single binary and existing security/runtime primitives |
| API | Chi HTTP API, OpenAPI, authenticated WebSockets | Matches supplied backend conventions and supports terminal/log streaming |
| Frontend | React + Vite, based on Relay web shell and shared UI package | Existing developer-oriented shell, keyboard navigation, React Query and test setup |
| Database | SQLite first, migration-backed; PostgreSQL-compatible design where practical | Local-first and self-hostable without mandatory services |
| Kubernetes API | `client-go` with explicit context and session-scoped credentials | Native resource/watch/exec behavior and version compatibility |
| Terminal | WebSocket transport to a real PTY/process or Kubernetes exec stream | Satisfies the real interactive terminal requirement |
| Editor | Monaco Editor if compatible with the inherited frontend build | YAML editing, diagnostics and familiar developer workflow |
| Content format | Versioned JSON/YAML packages plus ZIP transport | Import/export without code changes and portable question content |
| Schema validation | Formal JSON Schema plus semantic/security validation | Separates shape validation from safe executable-content review |
| Cluster provisioning | Provider interface; Kind first | Disposable local clusters are the safest initial vertical slice |
| Observability | Structured logs, request/job/session IDs, health/readiness endpoints and metrics hooks | Reuses Relay patterns without requiring a monitoring stack |
| Packaging | Embedded web app, Docker/Podman and Kubernetes/Helm later | Local single-binary path first, deployment options after the slice is stable |

## Deliberate non-decisions

- No mandatory AI provider. AI is an authoring aid and optional evaluator only.
- No microservice split for content, analytics or exams in the first release.
- No direct host Docker/Podman socket exposure to untrusted lab workloads.
- No browser-side host command execution assumption. A local agent is a later explicit product component for remote deployments.
- No “deny-list” command security model. Execution policies, isolation, resource limits and explicit trust boundaries are primary.

## Initial security posture

The default cluster classification is disposable practice cluster. Imported content is inert until reviewed and sandbox-tested. Kubeconfigs are encrypted at rest, redacted from logs, and never allowed to silently alter the user’s default context. Cluster operations always carry an explicit selected cluster and lab-session identity.

