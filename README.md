# KubeLab

KubeLab is a self-hosted Kubernetes learning and practice platform built on the Relay Go service and React/Vite app. It is in active development; see [`docs/PROGRESS.md`](docs/PROGRESS.md) for implemented and outstanding work.

## Requirements

- Go 1.26 (see `go.mod`)
- Node.js 20+ and pnpm
- For local disposable labs: Kind, kubectl, and a working Docker or Podman service
- Air for Go hot reload: `go install github.com/air-verse/air@latest`

## Run with the deploy scripts

From the repository root:

```bash
# Development with hot reload (Go API via Air on :4402, web via Vite on :4401)
./deploy/dev.sh
# open http://localhost:4401 — Ctrl+C stops both

# Production: build the web app, embed it, build bin/relay, run the service
./deploy/prod.sh                 # build and (re)start in the background on 127.0.0.1:4402
./deploy/prod.sh --open          # same, then open the browser
./deploy/prod.sh --foreground    # run in this terminal instead
./deploy/prod.sh status
./deploy/prod.sh stop

# Local release: test, copy the tree to a separate prod folder, build there, restart
./deploy/release.sh              # prod folder: $KUBELAB_PROD_DIR (default ~/apps/kubelab-prod)
./deploy/release.sh --skip-tests # skip make test
./deploy/release.sh rollback     # restore the previous binary and restart
```

Requirements: Go, pnpm, and Air (`go install github.com/air-verse/air@latest`) for dev. Data lives in `KUBELAB_HOME` (default: the OS app data directory); scripts never copy or delete it.

## Run in development

From the repository root:

```bash
make dev
```

Open <http://localhost:4401>. The first visit prompts you to create the owner account. Air serves the Go API on `127.0.0.1:4402`; Vite proxies API and WebSocket requests to it. SQLite migrations run automatically. Stop the dev server with Ctrl+C.

After signing in, open **Question Bank** from the sidebar, or go to `/w/<workspace-id>/questions`. Click **Add starter questions** to load the bundled draft library, or import a package in Question Studio. Filter by bank, topic, difficulty, or question type. Open a package to review its answer; scenario packages include downloadable YAML and real `kubectl` reproduction commands. See [`docs/QUESTION_SCHEMA.md`](docs/QUESTION_SCHEMA.md) and [`docs/QUESTION_BANKS.md`](docs/QUESTION_BANKS.md).

## Build and run the standalone app

```bash
make build
./bin/relay start
./bin/relay web
```

The built Go binary includes the web app and does not need Node at runtime. The local service binds to loopback by default. KubeLab stores its database in its own OS application data directory, separate from Relay. Set `KUBELAB_HOME` to choose a different data root. Existing Relay data is left in place and is not copied into KubeLab.

## Useful commands

```bash
make test       # Go tests, web typecheck, lint, and unit tests
make build      # build frontend, embed assets, and build Go binary
make generate   # regenerate sqlc and typed OpenAPI client
make e2e        # Playwright against the built binary
```

For web-only development, `pnpm --dir apps/web dev` serves Vite on port 4401 and expects the Go API on port 4402. `make dev` starts both services together.

## Current lab execution boundary

Question imports are drafts and do not run content. The Question Bank can add a bundled starter library of 281 original practice questions covering CKA/CKAD/CKS, interviews, reproducible troubleshooting scenarios, Docker, Linux, Terraform, CI/CD, GitOps, observability and AWS. 107 of them ship setup manifests; each reproducible question lists the commands that delete everything it created. 45 hands-on labs were run end to end on a disposable Kind cluster (broken state observed, fix applied, healthy state observed, cleanup) and are marked `live-verified`. The DSA section has 18 topics with animations plus an interview-problem catalog of 154 LeetCode-style problems (hints, approach, commented Python solutions that are executed in CI, pitfalls) with 37 step-through algorithm visualizations you can run on your own input. System Design teaches with animations, practice problems and quizzes; progress, XP and streaks are stored in SQLite per user. Explicit initialization applies only an allowlisted set of namespaced Kubernetes workload manifests to a KubeLab-managed disposable Kind cluster. The session namespace is forced and resources receive ownership labels. Practice Labs can inspect supported namespaced resources and open a real terminal in a running container; Secrets are excluded from inspection. Automated readiness checks, solution validation, submissions, reset, and exam workflows are not implemented yet. Namespace scoping and the manifest checks are not a complete security sandbox for hostile workloads.

## Project docs

- [`master-prompt.md`](master-prompt.md): product requirements and definition of done
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): current architecture and boundaries
- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md): staged product plan
- [`docs/PROGRESS.md`](docs/PROGRESS.md): current implementation status
- [`docs/QUESTION_SCHEMA.md`](docs/QUESTION_SCHEMA.md): question package format
- [`docs/DECISIONS.md`](docs/DECISIONS.md): architecture decisions
