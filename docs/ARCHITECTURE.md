# KubeLab architecture

## System shape

```text
React/Vite web app
        |
        | HTTP + authenticated WebSocket
        v
Go application (Relay-derived modular monolith)
  auth / question import / cluster provisioning / namespace sessions
        |
        +--> SQLite + migrations + durable app events and session metadata
        |
        +--> explicit provider CLI operations (Kind through kubectl)
```

The current application owns identity, question-package persistence, cluster provisioning, namespace creation and user-facing APIs. Lab initialization now accepts a constrained list of namespaced workload manifests and applies them through the selected Kind context. Arbitrary shell commands remain inert. A separate least-privilege runner is still required before broader untrusted execution is added.

## Backend modules

- `auth`: implemented through Relay's users, sessions, CSRF, authorization and audit context.
- `content`: supports inert JSON import, metadata validation, draft persistence, listing and retrieval. Publishing, collections, export and full package validation remain future work.
- `clusters`: detects local Kind/Docker/Podman prerequisites and provisions/deletes Kind clusters with explicit contexts. Remote connection import, encrypted kubeconfig storage, templates and broad lifecycle support remain future work.
- `labs`: persists question-linked sessions, creates/deletes an owned namespace, applies supported question manifests with enforced namespace and ownership labels, and lists selected namespace resources without Secrets. It has no terminal, resource ledger, readiness engine or restart recovery.
- `execution`, `validation`, `attempts`, and `notes`: planned modules; no lab terminal, state-based submission, attempt history or notes implementation exists yet.
- `settings` and `system`: inherited Relay configuration and health surfaces; KubeLab-specific customization and execution metrics remain future work.

## Core ownership model

Every lab-created Kubernetes object must carry a KubeLab session ownership marker. Cleanup is derived from the recorded ownership set and marker, never from an unrestricted cluster-wide delete. Namespace isolation is a useful default, but not the sole security boundary for privileged or node/control-plane exercises.

## Content lifecycle

```text
Upload -> parse -> JSON Schema -> semantic checks -> dependency/security review
       -> draft -> sandbox test -> approval -> publish -> immutable version
```

Attempts store the exact question version. Published content is immutable; corrections create a new version.

## State machines

The database allows the target states `CREATED`, `PROVISIONING`, `INITIALIZING`, `READY`, `RUNNING`, `VALIDATING`, `COMPLETED`, `FAILED`, `CANCELLING`, `CLEANING_UP`, and `TERMINATED`. Namespace creation ends in `CREATED`; explicit manifest initialization transitions through `INITIALIZING` and returns to `CREATED` with a persisted `setup_applied_at` timestamp, or becomes `FAILED`. Applying manifests alone never marks a session `READY`; no readiness evaluator exists yet. Failed manifest applies can be retried because Kubernetes apply is declarative. There are no persisted execution jobs or restart recovery transitions yet.

## First vertical slice

The current vertical slice includes 281 bundled question packages (107 with setup manifests), one Kind provider, one disposable cluster, one namespace-scoped lab session, a WebSocket-backed terminal into a selected lab Pod, constrained manifest application, resource inspection, and namespace cleanup. Terminal access has frontend and backend implementation but still needs end-to-end runtime verification. State-based validation, readiness, attempts and reset remain outstanding.

