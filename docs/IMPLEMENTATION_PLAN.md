# KubeLab implementation plan

## Current implementation state

Discovery is complete. Question-package import/list/detail, basic cluster management, namespace-backed lab sessions, manifest initialization, namespace resource inspection, a Question Bank route fix, and server-backed package validation are implemented. The lab execution vertical slice is not complete; the checklist below remains the target plan.

## Phase 0 — discovery and decisions (complete)

- Read the complete master prompt.
- Inspect both supplied boilerplates.
- Select Relay/Go as the base.
- Record architecture, security posture, data model direction and acceptance criteria.

Exit criteria: decision documents exist and no implementation depends on an unverified boilerplate assumption.

## Phase 1 — foundation

1. Create the KubeLab application structure from Relay’s conventions while keeping the source product domain out.
2. Add product configuration, feature flags, KubeLab navigation and settings shell.
3. Add core migrations for users/preferences, questions/versions/collections, clusters/templates, lab sessions/jobs/logs, attempts, notes and audit records.
4. Establish API envelopes, pagination/filtering, request IDs and OpenAPI generation.
5. Keep the app runnable with a real health endpoint and setup/login flow.

## Phase 2 — question engine

1. Define JSON Schema and semantic validation rules.
2. Implement package parsing, duplicate/version conflict handling, draft/publish status and export.
3. Implement question bank search/filtering and collections.
4. Implement Question Studio with JSON/YAML editing, validation and copyable AI authoring prompt.
5. Keep imported executable content inert until sandbox approval.

## Phase 3 — cluster manager

1. Define provider contract and capability model.
2. Implement explicit kubeconfig import/paste/local selection with encrypted storage and redaction.
3. Implement Kind availability checks, create/delete, kubeconfig retrieval, health/version/node discovery and logs.
4. Add cluster templates and prerequisite UX.

## Phase 4 — live lab engine

1. Implement durable lab state transitions and recovery.
2. Implement safe variable substitution and session ownership tracking.
3. Implement setup steps for manifests, files, bounded commands and readiness waits.
4. Implement real terminal transport, resize/reconnect/cancel and streamed logs.
5. Implement YAML editor, resource explorer, logs and events.
6. Implement validation plugins and submission scoring.

## Phase 5 — reference scenario

Implement all seven HTTP 502/503/504 variants from the prompt as versioned scenario packages. Run the content test pipeline against a disposable Kind cluster: setup, broken-state assertion, solution, pre/post validation and cleanup.

## Phase 6 — learning and certification

Add learning/practice/interview/exam modes, timed mock exams, scoring, attempt history and configurable CKA/CKAD curriculum collections based on verified current official objectives.

## Phase 7 — notes, customization and analytics

Add notes/snippets/revisions/export, bookmarks, dashboard widgets, preferences, settings import/export and progress analytics.

## Phase 8 — providers and distribution

Add K3s, K3d, Minikube and compatible Podman workflows behind the same provider contract. Add Docker Compose, Podman-compatible deployment, Kubernetes manifests and Helm packaging.

## Phase 9 — hardening

Run security review, integration/e2e suites, cleanup/failure-recovery tests, performance checks and documentation reconciliation. Only verified content is publishable.

## Acceptance criteria for the first milestone

- User can sign in and see a real KubeLab shell.
- User can import a valid question package without code changes.
- User can provision a disposable Kind cluster or receive an explicit prerequisite error.
- User can initialize a real scenario and access a real interactive terminal.
- User can apply a fix and receive state-based validation results.
- User can submit, save a note, reset and clean up.
- No cluster-wide destructive cleanup, fake status or unverified success claim exists in the slice.

