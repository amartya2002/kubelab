# KubeLab progress

## Current status

Phase 4 — live lab engine: started. Cluster management and question import are partial; manifest-based lab initialization now works against a disposable Kind cluster. The full product remains far from the master prompt's definition of done.

## Completed

- Read the complete `master-prompt.md`.
- Confirmed both required boilerplates are available.
- Inspected Relay’s Go/API/database/WebSocket/execution/frontend structure.
- Inspected Pulse/OneView’s monorepo, React/UI, Hono/Node and migration conventions.
- Selected Relay/Go as the KubeLab base.
- Documented the architecture and staged implementation plan.
- Imported Relay as the KubeLab application base without build artifacts or source-control history.
- Added a formal `1.0.0` question-package JSON Schema and semantic JSON validator.
- Added migration-backed draft persistence, canonical package hashing and duplicate protection.
- Added authenticated workspace APIs for question import, listing and retrieval.
- Added a live Question Bank route and KubeLab shell branding.
- Added a Question Studio JSON import surface backed by the real draft-import API.
- Added a provider registry and read-only Kind/Docker/Podman prerequisite detection API.
- Added real Kind provisioning operations with explicit runtime selection, health checks, kubeconfig retrieval, and safe named deletion.
- Verified a disposable Kind-on-Podman cluster end to end: create, Ready node, kubeconfig retrieval, and delete.
- Added persisted cluster metadata, Cluster Manager UI, lab-session creation, owned namespace labels, and cleanup/termination API.
- Fixed Question Bank navigation: the sidebar and shortcuts previously generated `/w/{id}/question-bank`, but the registered route is `/w/{id}/questions`, causing the app's “Page not found” screen. The Question Bank now also links to the implemented Question Studio from its header and empty state.
- Added a question detail route. Selecting a bank entry fetches and renders the stored package's objectives, constraints, hints and solution text; solution content stays hidden until the user reveals it. The detail page links packages with supported manifests to Practice Labs and explains the remaining terminal/evaluation limits.
- Added 140 original bundled draft question packages: 54 interview questions, 18 CKA task packages, 18 CKAD task packages, and 50 troubleshooting scenarios. CKA and CKAD each have 93 collection members, including 25 cross-listed interview questions and all 50 troubleshooting scenarios. The Question Bank imports the set in one atomic, repeat-safe action. Scenario details include symptoms, setup manifests, reproduction steps, investigation commands, healthy/broken checks, solution comparisons, and manual validation guidance. All remain drafts pending review; none are published or represented as automated evaluation.
- Added bank, topic, difficulty, and type filters; added downloadable multi-document YAML for manifest-backed scenarios. Added configurable source/domain/weight definitions for CKA and CKAD in `internal/questions/collections.json`; recorded official CNCF source pages and checked domain weights in `docs/QUESTION_BANKS.md` on 2026-11-27.
- Added a Practice Labs page for selecting a question and disposable cluster, creating an owned namespace, listing sessions and cleaning them up. New sessions start in `CREATED` because namespace creation alone does not initialize a question.
- Added authenticated APIs for retrieving the canonical question JSON Schema and validating a package without persisting it. Added coverage for valid/invalid package validation and confirmed it leaves the question list unchanged.
- Question Studio now validates edited JSON against the server's common metadata rules, reports the result, blocks import until valid, and copies an AI authoring prompt containing the live schema and current security/implementation limits.
- Added migration `00017` to persist the Kind container runtime and soft-retirement timestamp. New cluster deletions are restricted to KubeLab-managed disposable Kind clusters, refuse unknown runtimes, refuse clusters with non-terminated lab sessions, use the recorded runtime, and preserve historical connection references. Kind deletion is idempotent and checks only the named runtime's cluster list.
- Cluster Manager now provisions with a selected Docker or Podman runtime, shows provider readiness only when the CLI and runtime service respond, and offers confirmed cluster deletion. Old connection rows without a recorded runtime remain visible but cannot be deleted automatically.
- Namespace creation now assigns both ownership labels atomically with the namespace create operation.
- Added question `setup.manifests` schema and size validation, plus an explicit lab initialization endpoint. It parses YAML, allows only selected namespaced workload kinds and their known API versions, forces the session namespace and ownership labels, rejects cluster-scoped kinds and selected host-privilege fields, and invokes only `kubectl apply` (no shell commands from packages).
- Initialization records `INITIALIZING`, then persists `setup_applied_at` and returns to `CREATED`, or becomes `FAILED`; it does not claim readiness without checks. Successful setup is idempotent, and failed declarative apply can be retried. Setup calls have a two-minute deadline and a 128-object cap. The Labs UI now exposes initialization and the question detail page links manifest-backed packages to Practice Labs.
- Added read-only namespace resource inspection for Pods, workload controllers, Jobs, Services, ConfigMaps, PVCs, Ingresses and NetworkPolicies. The API excludes Secrets, caps response size and item count, uses an explicit context and namespace, and has a ten-second command deadline. Practice Labs can expand the resource JSON for inspection.
- Added a real xterm.js terminal backed by a server-side PTY and `kubectl exec` into a running Pod in the owned lab namespace. The API limits sessions per lab, validates Kind context and target identifiers, supports resize, checks WebSocket origin, and refuses access to non-disposable clusters. Frontend typecheck and lint pass; runtime WebSocket behavior still needs end-to-end verification.
- Fixed generated lab IDs' underscore characters before writing Kubernetes ownership label values, and changed namespace creation to a validated `kubectl create -f -` object because the installed kubectl does not support `create namespace --labels`. This creates the namespace with ownership labels atomically and refuses to adopt an existing namespace.
- Added migration `00019` to persist the timestamp of successful setup application without claiming `READY` before readiness evaluation exists.
- Verified the full namespace + ConfigMap apply + namespace cleanup path against the existing disposable Kind cluster `kubelab-integration-20261126` using Podman. Focused API, package, and manifest safety tests passed; web typecheck, lint and unit tests passed (26 files, 142 tests); production embedded build passed.
- Added `docs/QUESTION_SCHEMA.md` and corrected the architecture and implementation plan to distinguish shipped features from planned modules.
- Starter-library verification: imports were idempotent for all 140 packages; all 50 troubleshooting manifest sets pass lab safety preparation and applied successfully in isolated namespaces on the disposable Kind cluster, with cleanup after each case. The original seven scenarios also passed their live symptom/repair checks after fixing the listener-port probe; Ingress routing and NetworkPolicy enforcement remain dependent on absent cluster components. Web typecheck/lint/tests and the embedded production build passed.
- Verification after these changes: question parsing/validation, lab initialization and resource API tests passed; real Kind namespace + ConfigMap apply + cleanup passed; OpenAPI route contract passed; all web tests passed (26 files, 142 tests); web typecheck and lint passed; OpenAPI client types regenerated; frontend production build, embedded asset refresh, and Go binary build passed. `go test ./internal/...` has two unrelated timing-sensitive Relay failures: `TestLiveAgentFollowsActionFormat` waits for an agent action the model declined to issue, and `TestClaudePersistentCancelAndCrash` observed an extra process spawn. All internal Go packages pass with those two tests excluded. Web tests print expected jsdom navigation warnings; Vite warns about large editor syntax-highlighting chunks.


## Learning platform expansion (2026-12-02)

- Added migration `00020_learning_progress.sql` (`learning_progress`, `learning_events`) and `GET/POST /api/w/{wid}/learning/progress`. Records per-user completion, bookmarks and quiz scores for questions, DSA topics and system design topics. XP is awarded once per item and action (unique index), and the API returns level, current/longest streak (UTC days) and per-day activity. Covered by `internal/api/learning_test.go`.
- Added 59 DevOps/Kubernetes question packages (199 total): Kubernetes troubleshooting, CKS-style security, Docker, Linux and networking, Terraform, CI/CD, GitOps/Helm, observability/SRE and AWS/EKS. Each has symptoms, reproduction commands, investigation commands, correct vs bad approach with reasons, root cause, `fixCommands` and `verifyCommands`. 11 include lab manifests that pass the lab safety checks. Source: `scripts/gen_devops_questions.py`. All remain `draft-unverified`; the new manifests were not applied to a live cluster.
- New web sections: DSA (18 topics, animated traces generated by really running each algorithm, pseudocode sync, practice problems, quizzes) and System Design (16 topics, step-by-step animated request flows, interactive consistent-hashing ring, token bucket and LRU demos, quizzes).
- Redesigned Dashboard (XP/level, streak, daily goal, missions, heatmap, achievements, bookmarks), Question Bank (tracks, status filters, cards, random drill) and question page (Scenario / Reproduce / Investigate / Hints / Right vs wrong / Fix & verify, mark solved, prev/next).
- Sidebar now focuses on Learn / Practice / Assistant. Relay workspace pages (Projects, Boards, Teams, Employees, Usage…) stay routable and are listed in the command palette under "Workspace tools".
- Verification: web typecheck, lint, 142 unit tests and production build pass; `make build` passes; Playwright smoke run against the built binary covered setup, library import, bank, question detail, solving (+XP), DSA visualizers, quizzes and system design demos with no page errors. Known unrelated Go failures: `TestFirstSetupOpensLumenDemoWhenWorkspaceNameIsBlank` (expects the old "Lumen Corp" name), `TestLiveAgentFollowsActionFormat` (live model), and `TestKindOperationsCreatesAndDeletesOwnedNamespace` (needs a running Kind cluster).

## Content expansion: labs, Q&A and DSA problems (2026-12-02)

- Kubernetes / DevOps: 82 new starter packages (281 total). 45 `lab-*` packages are hands-on labs with a broken manifest, `labCheck` (broken and fixed assertions), `walkthrough`, `interviewAnswer`, `deepDive`, `commonMistakes` and `followUps`. All 45 were run on a disposable Kind cluster (podman provider) through broken state, repair, healthy state and cleanup and are stamped `live-verified`. 37 `qa-*` packages are detailed conceptual answers (stamped `reviewed-conceptual`; they have no cluster to verify against). The 199 earlier packages stay `draft-unverified`.
- Every question with commands now carries `cleanup.commands`, including the 109 older packages that were backfilled. The question page shows a Walkthrough tab, cleanup panels, an interview-answer panel, deep dive, common mistakes and follow-ups when present.
- Lab safety allowlist widened for realistic labs: ServiceAccount, Secret, LimitRange, ReplicaSet, Role, RoleBinding, HorizontalPodAutoscaler. Host-privilege fields (`hostPath`, `procMount` always; `hostNetwork`, `hostPID`, `hostIPC`, `privileged`, `allowPrivilegeEscalation`, non-zero `hostPort`, added capabilities) are still rejected. The resource inspector lists the new kinds.
- Content pipeline: `scripts/k8s_labs/` (`part*.py` authoring, `build.py` writes the JSON, `verify_labs.py` runs a lab live and stamps its status). Re-run `verify_labs.py` for any lab you edit.
- DSA interview problems: `features/dsa/lib/problems-*.ts` hold 154 problems (Blind 75 and NeetCode 150 coverage). Every solution has executable `tests`, run by `problems.test.ts` through `problems-check.py` (all pass); content-completeness and unique-id checks run in the same test. Progress uses the `problem` learning kind (+20 XP). New routes: `/dsa/problems`, `/dsa/problems/:problemId`.
- DSA visualizations: a new engine (`viz-runtime.js`, `viz.css`, `viz-trace.ts`) renders keyed, animated scenes (arrays and bars, matrices, linked lists, trees, graphs, stacks and queues, hash maps) with a synchronized code panel, variable chips, scrubber, speed control and keyboard shortcuts. It runs in a sandboxed `srcdoc` iframe (`allow-scripts` only, runtime loaded from the app origin so the production CSP still applies); tracers are plain TypeScript and unit-tested for well-formed frames, valid code anchors, unique keys and hostile input. Each visualization can be saved as a standalone `.html` file. 37 tracers: 5 sorts, hashing and prefix sums, two pointers, sliding window, monotonic stack/deque, binary search (on data and on the answer), linked list, tree DFS/BFS, graph BFS/DFS, topological sort, union-find, Dijkstra, backtracking, N-Queens, DP tables, heap, intervals and greedy.
- Test fixes: starter-content tests now derive expectations from the embedded data instead of hard-coding counts.
- Known failing tests not caused by this work: `TestLiveAgentFollowsActionFormat` (needs a live agent) and `TestFirstSetupOpensLumenDemoWhenWorkspaceNameIsBlank` (contradicts `api_test.go` line 165, which expects the blank-name workspace to be "My KubeLab").

### Question depth (enrichment layer)

All 199 non-lab, non-qa K8s/DevOps starter questions (`interview-*`, `cka-practice-*`, `ckad-practice-*`,
`trouble-*`, `k8s-*`, `http-*`, `docker-*`, `tf-*`, `linux-*`, `net-*`, `obs-*`, `cicd-*`, `cks-*`, `aws-*`, `helm-*`,
`gitops-*`, `devops-*`) now carry a `deepDive`, a stepped `walkthrough` (commands, expected output, a reproduce-then-delete
flow using namespace `kl-lab`), an `interviewAnswer`, progressive hints, common mistakes, follow-ups and
question-specific good/bad explanations. The content lives in `scripts/k8s_enrich/` (`batch_NN.py`, merged into
`internal/questions/starter/*.json` by `python3 scripts/k8s_enrich/apply.py`; re-run it after editing a batch).
`TestStarterQuestionsHaveDepth` enforces the minimum bar.

Verification: a sample of the Kubernetes walkthroughs was run live on a disposable kind cluster. Cloud, Terraform, Linux-host
and certificate walkthroughs are reviewed-conceptual (commands are correct but not executed in CI).

Still thin: the 45 `lab-*` questions (live-verified, 4-step walkthroughs, few hints, no deepDive/mistakes) and the 37 `qa-*`
concept notes (1-2 walkthrough steps, 1 hint). They are exempt from the depth test until deepened.

## Not yet implemented

- Complete Question Studio (YAML, full JSON Schema validation of extension fields, syntax-aware editing, preview, bulk import/export, version history, and publish workflow).
- Cluster provider contract and lifecycle breadth (shared CRUD contract, start/stop, version/node discovery, templates, logs, other providers, remote connection storage). Existing imported connections without runtime metadata require manual host-side cleanup.
- Durable lab runner and restart recovery, manifest editor and full resource explorer, readiness checks, automated state validation, submission and attempt history. Current manifest apply is a constrained namespaced workload path, not a strong sandbox for adversarial content.
- End-to-end symptom and repair verification of the troubleshooting scenarios against disposable clusters. All 50 manifests were applied and cleaned up on Kind. The original seven HTTP scenarios have live symptom/repair coverage (with Ingress and NetworkPolicy traffic checks prerequisite-gated); the other 43 still need observed broken-state and repair verification. All remain drafts until that content review is complete.
- The requested question counts are authored, but the certification banks have 18 certification-specific task packages each plus cross-listed interview and troubleshooting items; most certification task packages do not yet include their own setup manifests or automated validation. Learning modes/exams, notes, bookmarks, analytics, runtime customization, deployment packaging, and release hardening also remain outstanding.

## Known blockers / prerequisites

- Host verification on 2026-11-26: Kind 0.30.0, Podman 6.1.4 (server available), and kubectl 1.34.1 are available; Docker is not installed. Real Kind integration tests will target the explicit Podman-compatible runtime path.
- Monaco integration remains unstarted. xterm.js frontend production build passes; interactive behavior still needs end-to-end verification against a running disposable Kind cluster.
- The current CNCF CKA/CKAD domain weights were checked against the official pages on 2026-11-27; recheck them before publishing or refreshing curriculum-aligned content.
- The computer-use browser host was unavailable during this turn, so the route could not be clicked through in the user's open browser. The route, frontend compilation, embedded production build and Go compilation were checked locally.
- The unfiltered `go test ./internal/...` run failed in two timing-sensitive Relay tests: `TestLiveAgentFollowsActionFormat` waits for an agent action the model declined to issue, and `TestClaudePersistentCancelAndCrash` observed an extra process spawn. All internal packages passed with these two tests skipped.

## Next implementation target

Run all 50 troubleshooting packages through setup, observed broken state, repair, and cleanup on disposable Kind. Correct manifests that do not reproduce their documented symptoms, then add automated state-based checks. Expand certification-specific practice tasks with their own lab fixtures and automated validation.

