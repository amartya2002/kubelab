# Boilerplate analysis

## Scope

The master prompt requires inspection of these supplied codebases before implementation:

- `/Users/amartyasinha/Documents/projects/psylog/pulse-oneview`
- `/Users/amartyasinha/Documents/projects/psylog/relay`

Both are present. KubeLab itself initially contains only `master-prompt.md`, so no existing KubeLab code or user changes need to be preserved yet.

## Relay

Relay is a Go modular monolith with an embedded React/Vite frontend.

Relevant capabilities already present:

- Go HTTP API using Chi.
- SQLite persistence using `modernc.org/sqlite` and Goose migrations.
- SQL-first persistence with sqlc-generated store code.
- Argon2id authentication, server-side sessions, HttpOnly SameSite cookies and CSRF protection.
- Origin/Host checks and authenticated WebSockets.
- Durable event bus that persists before broadcasting.
- Execution/orchestration abstractions with cancellation, retries, process cleanup and metrics.
- Structured API errors, OpenAPI source and generated TypeScript client types.
- React/Vite frontend with reusable shell, settings, command palette, keyboard shortcuts, markdown, editor-like UI patterns, React Query, testing and Playwright.
- Single-binary packaging with embedded frontend and loopback-first local deployment.

Important constraints:

- Current domain model is Relay’s workspace/agent product and must not be copied wholesale.
- The current executor is designed around local CLI processes and project directories; KubeLab needs a separate Kubernetes-aware execution boundary.
- The existing embedded web build is useful for packaging, but KubeLab should replace the navigation and domain pages rather than retaining Relay’s product routes.

## OneView / Pulse

Pulse/OneView is a large pnpm monorepo containing React/TanStack Router applications, Hono/Node APIs, shared contracts, database packages and a UI/design system.

Relevant reusable material:

- Mature React component and design-system packages.
- TanStack Router and React Query patterns.
- Form validation, authentication pages and reusable data-table/detail/form components.
- Node/Hono API conventions, migrations, tenancy and authorization examples.
- Deployment and configuration examples for Docker/Compose and Postgres.

Important constraints:

- Much of the visible application is ERP-specific, including org-scoped business modules and inventory/procurement workflows.
- The frontend path named in the prompt is largely marked deprecated; the repository contains several applications, making extraction more expensive than using Relay’s already cohesive single-binary structure.
- A Node backend would require re-creating or importing the Kubernetes execution, process isolation and durable job primitives that Relay already has.

## Decision

Use Relay as the implementation base and preserve its conventions where they fit:

- Go backend and modular monolith.
- SQLite-first persistence with migrations; add Postgres only when a concrete multi-user deployment need justifies it.
- Chi HTTP routing, OpenAPI contract, consistent error envelopes and authenticated WebSockets.
- React/Vite frontend and shared UI package where compatible.
- Durable execution jobs/events and explicit lifecycle state machines.

Use Pulse/OneView selectively as a reference or source for isolated UI primitives. Do not introduce both backend languages. Do not copy either product’s domain entities into KubeLab.

