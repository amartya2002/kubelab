# Master Agent Prompt — KubeLab: Interactive Kubernetes Learning & Practice Platform

## 1. Role and responsibilities

Act as a senior software architect, full-stack engineer, Kubernetes expert, DevOps engineer, security engineer and product designer.

Your responsibility is to design and implement a production-quality, self-hostable Kubernetes learning, interview preparation, troubleshooting and certification practice platform.

The platform should be comparable to LeetCode, but specifically designed for Kubernetes and hands-on infrastructure challenges using real Kubernetes clusters.

Do not build a simple question-and-answer website. Build a functional, extensible platform capable of provisioning environments, reproducing real Kubernetes problems, executing commands, validating solutions and tracking learning progress.

Working product name: **KubeLab**.

The product name and branding must be configurable.

## 2. Existing boilerplates — mandatory requirement

I will provide the following existing boilerplates:

- Frontend: /Users/amartyasinha/Documents/projects/psylog/pulse-oneview
- Go backend: /Users/amartyasinha/Documents/projects/psylog/relay
- Node.js backend: /Users/amartyasinha/Documents/projects/psylog/pulse-oneview

Do not build the frontend or backend from scratch.

Before writing implementation code:

1. Thoroughly inspect all provided repositories.
2. Understand their architecture, dependencies, coding conventions and directory structures.
3. Identify reusable components, authentication mechanisms, middleware, database integrations, logging, error handling and configuration systems.
4. Compare the Go and Node.js backend boilerplates.
5. Select the most suitable backend based on Kubernetes integration, maintainability, performance, concurrent execution and existing boilerplate quality.
6. Document the reasoning behind the selection.
7. Preserve existing architectural conventions wherever practical.
8. Do not remove existing functionality without justification.
9. Avoid introducing duplicate dependencies or unnecessary abstractions.

Go is preferred for Kubernetes-native operations, but this is not a mandatory technology decision.

Do not introduce both backend languages unless there is a clear architectural justification.

If the boilerplates are unavailable, stop implementation and request them. Do not silently generate replacement boilerplates.

## 3. Product vision

Build a platform where users can:

- Learn Kubernetes through practical exercises.
- Prepare for Kubernetes and DevOps interviews.
- Practice real-world production troubleshooting scenarios.
- Prepare for CKA, CKAD and future certifications.
- Connect their own Kubernetes clusters.
- Provision new Kubernetes practice clusters.
- Execute commands through an integrated browser terminal.
- Edit and apply Kubernetes manifests.
- Reproduce infrastructure failures.
- Solve problems independently.
- Submit solutions for automated validation.
- Compare efficient and inefficient troubleshooting approaches.
- Maintain personal notes and reusable command snippets.
- Generate new questions using any external AI model.
- Import questions without modifying application code.
- Customize the platform extensively.

The platform must be local-first, self-hostable and usable without mandatory paid services or AI subscriptions.

## 4. Core architectural principles

Follow these principles throughout development:

- Configuration over hardcoding.
- Data-driven question engine.
- Modular architecture.
- Extensible cluster provider system.
- Extensible validation engine.
- API-first design.
- Separation of concerns.
- Secure-by-default execution.
- Reusable frontend components.
- Minimal infrastructure dependencies.
- Backward-compatible question schemas.
- Versioned configuration and content.
- Support for offline usage wherever practical.
- No unnecessary microservices.
- No mandatory external AI integration.

Prefer a modular monolith for the main application, with an isolated execution runner for privileged or untrusted operations.

The system should support personal usage initially while allowing future multi-user expansion without major architectural changes.

## 5. Application modules

Implement the following modules:

### 5.1 Dashboard

Provide:

- Total questions and solved questions.
- Completion percentages.
- Difficulty-wise progress.
- Topic-wise progress.
- Certification readiness.
- Recent attempts.
- Practice time.
- Learning streaks.
- Activity heatmap.
- Bookmarked questions.
- Recommended questions.
- Active cluster status.
- Resume previous session.

Dashboard widgets should be configurable, reorderable and optionally hidden.

### 5.2 Question bank

Support:

- Search.
- Pagination.
- Sorting.
- Difficulty filters.
- Topic filters.
- Certification filters.
- Question types.
- Custom tags.
- Collections.
- Bookmarks.
- Solved, attempted and unsolved states.
- Recently attempted questions.
- Estimated completion time.
- Question prerequisites.
- Related questions.
- Custom difficulty levels.

Do not hardcode question categories, certification types or difficulty levels into application logic.

### 5.3 Practice workspace

Create a LeetCode-inspired split-screen workspace.

Left panel:

- Problem statement.
- Objectives.
- Constraints.
- Prerequisites.
- Scenario setup.
- Hints.
- Efficient solutions.
- Alternative solutions.
- Inefficient solutions.
- Common mistakes.
- Technical explanations.
- Validation requirements.
- Personal notes.
- References.

Right panel:

- Interactive terminal.
- YAML editor.
- File explorer.
- Kubernetes resource explorer.
- Pod logs.
- Events.
- Execution output.
- Validation results.
- Session information.

Support:

- Resizable panels.
- Multiple terminal tabs.
- Fullscreen terminal.
- Fullscreen editor.
- Keyboard shortcuts.
- Configurable layouts.
- Persistent workspace preferences.
- Lab initialization.
- Lab reset.
- Lab cleanup.
- Run validation.
- Submit solution.
- Previous and next question navigation.

Use xterm.js and Monaco Editor if compatible with the provided frontend boilerplate.

The terminal must be a real interactive terminal, not a simulated command-response interface.

### 5.4 Cluster manager

Allow users to connect existing Kubernetes clusters using:

- Uploaded kubeconfig.
- Pasted kubeconfig.
- Existing local kubeconfig.
- Specific kubeconfig contexts.
- Remote Kubernetes API endpoints where appropriate.

Allow users to provision practice clusters through an extensible provider system.

Initial providers:

- Kind.
- K3s.
- K3d.
- Minikube.
- Existing Kubernetes cluster.

Future providers:

- MicroK8s.
- Kubeadm.
- Remote SSH.
- Cloud-managed Kubernetes.
- Custom provisioning scripts.

Support Docker and Podman as container runtimes where the selected provider supports them.

Do not treat Podman itself as a Kubernetes distribution.

Each cluster provider should implement a common contract covering:

- Provider availability detection.
- Prerequisite checks.
- Configuration validation.
- Cluster creation.
- Cluster deletion.
- Start and stop, where supported.
- Health checks.
- Kubeconfig retrieval.
- Cluster status.
- Kubernetes version discovery.
- Node information.
- Provisioning logs.
- Provider capability discovery.

Cluster configuration should support:

- Cluster name.
- Kubernetes version.
- Control-plane count.
- Worker-node count.
- CPU and memory limits where supported.
- Container runtime.
- CNI.
- Ingress controller.
- Storage provisioner.
- Port mappings.
- Extra mounts.
- Custom provider configuration.
- Additional Kubernetes components.

Support reusable cluster templates.

Automatically detect available local tools and display missing prerequisites with installation instructions.

For remotely hosted application instances, distinguish the application server's environment from the user's local machine. Introduce an optional local execution agent when necessary to provision clusters on the user's machine.

Never assume a browser can directly execute host commands.

## 6. Data-driven question engine

This is one of the most important requirements.

Every question must be represented by a portable, versioned content package.

Adding, editing or removing questions must not require frontend or backend code changes.

Support:

- JSON.
- YAML.
- ZIP-based question packages.
- Individual question imports.
- Bulk imports.
- Collection imports.
- Export and reimport.
- Schema validation.
- Question versioning.
- Draft and published states.
- Duplicate detection.
- Import conflict resolution.
- Question previews.
- Schema migrations.

Create a formal JSON Schema for the question format.

A question package should support the following conceptual structure:

```json
{
  "schemaVersion": "1.0.0",
  "id": "networking-001",
  "version": "1.0.0",
  "title": "HTTP errors while all Pods are Running",
  "type": "troubleshooting",
  "difficulty": "medium",
  "description": "Users are receiving HTTP errors despite healthy-looking workloads.",
  "tags": [
    "networking",
    "services",
    "troubleshooting",
    "interview"
  ],
  "collections": [
    "cka",
    "production-troubleshooting"
  ],
  "estimatedMinutes": 15,
  "points": 100,
  "objectives": [],
  "constraints": [],
  "prerequisites": [],
  "requirements": {
    "minimumNodes": 1,
    "minimumKubernetesVersion": null,
    "requiredCapabilities": [],
    "isolation": "namespace",
    "exclusiveCluster": false
  },
  "variables": {},
  "assets": [],
  "setup": {
    "steps": [],
    "healthChecks": [],
    "failureChecks": []
  },
  "hints": [],
  "solutions": [],
  "validation": {
    "checks": [],
    "passingScore": 100
  },
  "cleanup": {
    "steps": []
  },
  "references": [],
  "followUpQuestions": [],
  "metadata": {}
}
```

This is a conceptual starting point. Refine it into a complete production-ready schema before implementation.

Support reusable assets, including:

- Kubernetes manifests.
- Helm values.
- Shell scripts.
- Configuration files.
- Dockerfiles.
- Application source files.
- Documentation.
- Sample logs.

Use safe variable substitution for dynamic values such as:

- Session ID.
- Namespace.
- Cluster context.
- Application name.
- Ports.
- Resource names.

Avoid fixed namespaces that cause collisions between concurrent lab sessions.

## 7. Question types

Support extensible question types, including:

- Theory.
- Interview.
- Troubleshooting.
- Implementation.
- Configuration.
- Debugging.
- Architecture.
- Security.
- Optimization.
- Production incidents.
- Multi-stage scenarios.
- Multiple-choice questions.
- Command-based exercises.
- Manifest-based exercises.

Different question types may require different rendering and evaluation strategies.

Design a question-type registry rather than implementing large conditional blocks throughout the application.

## 8. Example mandatory scenario

Implement the following complete scenario as an end-to-end reference implementation.

**Question:**

Users are getting HTTP 502, 503 or 504 errors, but all Kubernetes Pods show Running. How do you debug this?

The question must explain that Running Pods do not necessarily indicate application readiness or successful request routing.

Provide a troubleshooting approach covering:

- Pod readiness.
- Application logs.
- Kubernetes events.
- Service selectors.
- Service ports and target ports.
- EndpointSlices.
- Ingress or Gateway configuration.
- DNS resolution.
- NetworkPolicies.
- Application listener configuration.
- Upstream connectivity.
- Resource pressure.
- Request timeouts.

Create multiple independently reproducible scenario variants:

1. Incorrect Service target port.
2. Incorrect Service selector.
3. Failed readiness probe.
4. NetworkPolicy blocking traffic.
5. Incorrect ingress backend.
6. Application listening on an unexpected port.
7. Slow upstream application causing timeouts.

For each variant, provide:

- Scenario description.
- Setup manifests.
- Ordered setup commands.
- Required cluster capabilities.
- Healthy-state checks.
- Broken-state verification.
- Expected observable symptoms.
- Progressive hints.
- Efficient troubleshooting solution.
- Alternative valid solutions.
- Inefficient troubleshooting approaches.
- Explanation of the root cause.
- Automated validation.
- Cleanup.

Ensure each scenario produces its claimed symptoms. Do not claim a particular HTTP status code unless it is reproduced with the relevant ingress, gateway or proxy configuration.

Do not expose the root cause in practice or exam mode before the user requests a hint or solution.

## 9. Lab execution engine

Build a reliable lab execution engine supporting:

- Ordered execution steps.
- Kubernetes manifest application.
- Shell commands.
- Kubernetes API operations.
- Helm operations.
- File creation.
- Conditional steps.
- Dependencies.
- Retries.
- Timeouts.
- Cancellation.
- Readiness waits.
- Execution logs.
- Failure recovery.
- Cleanup.
- Reset.
- Resource ownership tracking.

Define explicit lab session states:

```text
CREATED
PROVISIONING
INITIALIZING
READY
RUNNING
VALIDATING
COMPLETED
FAILED
CANCELLING
CLEANING_UP
TERMINATED
```

Persist execution state so the application can recover from unexpected restarts.

Setup operations should be idempotent where practical.

Cleanup must only delete resources owned by the relevant lab session.

Do not implement cleanup using unrestricted cluster-wide deletion commands.

Provide structured execution logs and stream updates to the frontend.

## 10. Automated validation engine

The platform must evaluate the final state of the cluster rather than requiring users to execute an exact command sequence.

For example, fixing a Service using kubectl edit, kubectl patch, YAML application or Kubernetes API operations should all be accepted if the desired state is achieved.

Support validation types such as:

- Resource existence.
- Resource absence.
- Resource field value.
- JSONPath assertions.
- Label and annotation checks.
- Pod readiness.
- Deployment availability.
- StatefulSet readiness.
- Service connectivity.
- HTTP status.
- HTTP response content.
- DNS resolution.
- TCP connectivity.
- NetworkPolicy behavior.
- RBAC permissions.
- Persistent volume binding.
- File existence.
- Command output.
- Exit codes.
- Custom validation plugins.

Each validation check should support:

- Unique ID.
- Description.
- Weight.
- Timeout.
- Retry policy.
- Expected result.
- Actual result.
- Failure explanation.
- Visibility rules.
- Partial credit where applicable.

Submission results should include:

- Accepted.
- Partially accepted.
- Failed.
- Infrastructure error.
- Timeout.
- Cancelled.

Distinguish user mistakes from platform or cluster failures.

Infrastructure errors must not unfairly reduce the user's score.

## 11. Solution and efficiency analysis

Questions should support multiple solution approaches.

Each solution should contain:

- Title.
- Approach classification.
- Ordered commands.
- Explanations.
- Expected output.
- Advantages.
- Disadvantages.
- Risks.
- Complexity.
- Production considerations.

Approach classifications should include:

- Recommended.
- Efficient.
- Alternative.
- Inefficient.
- Unsafe.
- Deprecated.

Correctness and efficiency must be evaluated separately.

Efficiency analysis may consider:

- Time taken.
- Diagnostic commands.
- Unnecessary restarts.
- Unnecessary resource deletion.
- Disruptive operations.
- Hints used.
- Whether the root cause was addressed.

Do not assume fewer commands always indicate better troubleshooting.

Clearly distinguish measurable efficiency metrics from heuristic assessments.

## 12. Learning modes

Implement configurable learning modes.

### Learning mode

- Unlimited time.
- Full explanations.
- Guided setup.
- Progressive hints.
- Accessible solutions.
- Repeatable validation.

### Practice mode

- Independent problem solving.
- Optional hints.
- Hidden solutions by default.
- Automated validation.
- Attempt history.

### Interview mode

- Interview-style problem statements.
- Follow-up questions.
- Written or spoken-answer support where feasible.
- Troubleshooting discussion.
- Optional practical exercises.
- Reference answers and evaluation rubrics.

AI-based evaluation should be optional. The core platform must work without an AI provider.

### Exam mode

- Countdown timer.
- Hidden solutions.
- Configurable hint restrictions.
- Weighted scoring.
- Multiple questions.
- Question navigation.
- Flag for review.
- Automatic submission on timeout.
- Exam attempt history.
- Domain-wise results.
- Configurable passing score.

Enforce exam restrictions in the backend, not only in the frontend.

## 13. CKA and CKAD certification preparation

Provide built-in certification collections for:

- Certified Kubernetes Administrator.
- Certified Kubernetes Application Developer.

Verify the current official CNCF certification curricula before generating the question sets.

Store curriculum versions, domain weights and source references in configurable collection definitions.

CKA topics should include relevant current objectives involving:

- Cluster architecture.
- Cluster installation and configuration.
- Workloads and scheduling.
- Services and networking.
- Storage.
- Troubleshooting.

CKAD topics should include relevant current objectives involving:

- Application design and build.
- Application deployment.
- Application observability and maintenance.
- Application environment, configuration and security.
- Services and networking.

Create original practice questions aligned with official objectives.

Do not use leaked examination questions or claim the questions are official exam questions.

Support future collections for:

- CKS.
- KCNA.
- KCSA.
- Helm.
- Docker.
- Linux.
- Terraform.
- Argo CD.
- GitOps.
- Prometheus.
- General DevOps interviews.

Certification collections must use the same question engine as the rest of the platform.

## 14. Question Studio and AI onboarding

Build a dedicated Question Studio.

Features:

- Visual question editor.
- JSON editor.
- YAML editor.
- Schema autocomplete.
- Syntax highlighting.
- Real-time schema validation.
- Import preview.
- Bulk import.
- Export.
- Question duplication.
- Version history.
- Draft management.
- Collection assignment.
- Sandbox testing.
- Publishing workflow.

Provide a **Copy AI Generation Prompt** feature.

The generated prompt must contain:

- Current question schema.
- Field descriptions.
- Supported question types.
- Supported validation types.
- Supported execution step types.
- Security requirements.
- Example question packages.
- Content quality requirements.
- Instructions for producing valid JSON or YAML.

The user should be able to paste this prompt into ChatGPT, Claude, Gemini or any other AI model, generate questions and import them into the platform.

No code changes should be required to onboard questions that conform to the supported schema.

The import pipeline should be:

```text
Upload
  -> Parse
  -> Schema validation
  -> Semantic validation
  -> Dependency checks
  -> Security review
  -> Draft creation
  -> Sandbox testing
  -> Approval
  -> Publish
```

Schema validation alone must not be considered sufficient security validation.

Do not automatically execute newly imported content.

Provide a content testing pipeline that verifies:

1. Setup succeeds.
2. The intended broken state exists.
3. The documented solution works.
4. Validation fails before the fix.
5. Validation passes after the fix.
6. Cleanup succeeds.
7. No unexpected resources remain.

## 15. Personal notes and knowledge base

Build a persistent notes system supporting:

- Markdown.
- Rich text where appropriate.
- Syntax highlighting.
- Autosave.
- Folders.
- Tags.
- Search.
- Bookmarks.
- Pinning.
- Question-linked notes.
- General notes.
- Command snippets.
- Personal solutions.
- Revision history.
- Import and export.

Allow users to save terminal commands and selected terminal output into notes.

Allow users to maintain their own solution for a question without modifying the original question package.

Support exporting notes as Markdown files.

## 16. Customization requirements

Customization must be a first-class architectural feature.

Allow customization of:

- Product name.
- Logo.
- Branding.
- Themes.
- Colors.
- Fonts.
- Sidebar.
- Dashboard widgets.
- Workspace layout.
- Terminal settings.
- Editor settings.
- Keyboard shortcuts.
- Question categories.
- Difficulty levels.
- Tags.
- Collections.
- Learning modes.
- Cluster providers.
- Cluster templates.
- Validation rules.
- Scoring policies.
- Exam configurations.
- AI prompts.
- Optional AI providers.
- Feature flags.
- Execution policies.
- Resource limits.
- Cleanup policies.
- Data retention.

Use a configuration hierarchy such as:

```text
Application defaults
    -> Deployment configuration
    -> Administrator settings
    -> User preferences
    -> Question-specific configuration
    -> Session-specific overrides
```

Security policies must take precedence over lower-level configuration overrides.

Separate customization into three categories:

1. Runtime settings editable through the UI.
2. Deployment-level settings editable through configuration files or environment variables.
3. Developer extensions implemented through documented interfaces.

Do not promise arbitrary runtime customization of executable code.

Provide configuration import, export, validation and reset-to-default functionality.

## 17. Frontend UI and UX

Reuse the existing frontend boilerplate and design system.

Create a professional developer-oriented interface inspired by:

- LeetCode.
- GitHub.
- VS Code.
- Kubernetes Dashboard.
- Linear.

Avoid excessive gradients, unnecessary animations, oversized cards and generic AI-generated dashboard styling.

Prefer:

- Compact information density.
- Clear typography.
- Consistent spacing.
- Dark and light themes.
- Accessible contrast.
- Responsive layouts.
- Reusable components.
- Keyboard navigation.
- Useful empty states.
- Skeleton loading states.
- Clear error messages.
- Toast notifications.
- Confirmation dialogs for destructive actions.

Main navigation:

```text
Overview

LEARN
  Question Bank
  Practice Lab
  Interview Preparation
  Certification
  Mock Exams

WORKSPACE
  Cluster Manager
  Question Studio
  Collections
  Notes
  Bookmarks
  Analytics

SYSTEM
  Settings
  Execution Logs
  System Health
```

Use real API integrations as features are implemented.

Do not leave fake buttons, fake cluster statuses, simulated validation results or hardcoded analytics in the production application.

Clearly label any temporary mock data during development.

## 18. Security requirements

The platform will execute user-provided and AI-generated commands. Treat this as a major security boundary.

Implement:

- Isolated execution runners.
- Least-privilege Kubernetes access.
- Session-specific credentials where feasible.
- Encrypted kubeconfig storage.
- Credential redaction.
- Secure secret handling.
- Authentication and authorization.
- WebSocket authentication.
- Execution timeouts.
- CPU and memory limits.
- Process limits.
- Audit logs.
- Safe file handling.
- Import size limits.
- Archive extraction protection.
- Command injection prevention.
- SSRF protections.
- Network access restrictions.
- Resource ownership tracking.
- Explicit execution approval policies.

Treat imported manifests, scripts, archives, URLs and kubeconfigs as untrusted input.

Handle kubeconfig exec authentication plugins, external file references and certificate paths explicitly. Never execute arbitrary credential plugins from imported kubeconfigs without an appropriate trust and approval mechanism.

Do not expose the host Docker or Podman socket directly to untrusted lab workloads.

Do not give unrestricted host filesystem access to browser terminal sessions.

Do not rely on command deny-lists as the primary security mechanism.

Namespaces alone are not a sufficient isolation boundary for arbitrary or privileged workloads.

Support cluster safety classifications:

- Disposable practice cluster.
- Dedicated development cluster.
- Restricted external cluster.
- Read-only cluster.
- Protected production cluster.

Default to disposable practice clusters.

Require dedicated isolated environments for exercises involving:

- Node failures.
- Kubelet configuration.
- Control-plane changes.
- etcd recovery.
- Cluster-wide RBAC.
- CNI modifications.
- Privileged workloads.
- Cluster upgrades.

Production clusters must be protected from scenario setup and destructive operations.

The application must never silently change the user's default kubeconfig context.

All Kubernetes operations must use the explicitly selected cluster and session context.

## 19. Database and persistence

Reuse the database technology and migration system provided by the selected boilerplate wherever appropriate.

Design persistent entities for:

- Users.
- Preferences.
- Questions.
- Question versions.
- Collections.
- Collection memberships.
- Tags.
- Cluster connections.
- Cluster templates.
- Lab sessions.
- Execution jobs.
- Execution logs.
- Attempts.
- Validation results.
- Exams.
- Exam attempts.
- Notes.
- Note revisions.
- Bookmarks.
- Settings.
- Audit logs.

Support database migrations, backups and restore.

Preserve the question version associated with each historical attempt.

Do not store sensitive credentials in plaintext.

Use transactional operations where consistency is required.

## 20. Backend API

Follow the existing boilerplate's API conventions.

Provide APIs for:

- Authentication.
- Dashboard.
- Questions.
- Question versions.
- Imports and exports.
- Collections.
- Clusters.
- Cluster providers.
- Cluster templates.
- Lab sessions.
- Execution jobs.
- Validation.
- Submissions.
- Terminal sessions.
- Exams.
- Notes.
- Bookmarks.
- Analytics.
- Settings.
- Audit logs.
- System health.

Generate OpenAPI documentation.

Use consistent error responses, pagination, filtering and request validation.

Use WebSockets or another appropriate streaming mechanism for:

- Interactive terminals.
- Execution logs.
- Provisioning progress.
- Validation progress.
- Live session state.

Handle terminal disconnection, reconnection, resizing, cancellation and process cleanup.

## 21. Observability and reliability

Implement:

- Structured logging.
- Request IDs.
- Lab session IDs.
- Execution job IDs.
- Health endpoints.
- Readiness endpoints.
- Execution metrics.
- Cluster provisioning metrics.
- Error tracking hooks.
- Configurable log levels.
- Graceful shutdown.
- Job recovery.
- Retry policies.
- Stale session cleanup.
- Credential redaction.

Reuse existing observability components from the boilerplates.

Avoid requiring a full monitoring stack for personal usage.

## 22. Testing strategy

Create comprehensive tests covering:

- Unit tests.
- API integration tests.
- Frontend component tests.
- End-to-end tests.
- JSON Schema validation tests.
- Import/export tests.
- Provider contract tests.
- Lab lifecycle tests.
- Terminal session tests.
- Validation engine tests.
- Database migration tests.
- Security tests.
- Cleanup tests.
- Failure recovery tests.

Use real disposable Kubernetes clusters for integration tests.

Kind is a reasonable initial integration-test provider if supported by the environment.

Do not claim tests passed unless they were actually executed.

For tests that cannot run due to missing infrastructure, document the exact blocker and provide reproducible instructions.

Every published practical question must have a repeatable content integration test.

## 23. Deployment and distribution

Support:

- Local development.
- Native execution where practical.
- Docker Compose.
- Podman-compatible deployment where practical.
- Container images.
- Kubernetes deployment.
- Helm chart.

Provide:

- Environment variable examples.
- Configuration examples.
- Database migrations.
- Initial seed content.
- Installation documentation.
- Upgrade documentation.
- Backup and restore documentation.
- Troubleshooting documentation.

Provide simple development commands using the boilerplate's existing task runner or Makefile conventions.

Avoid unnecessary infrastructure requirements for a single-user installation.

Document the host prerequisites and privileges required by each cluster provider.

## 24. Documentation deliverables

Create and maintain:

```text
docs/
  PRD.md
  ARCHITECTURE.md
  BOILERPLATE_ANALYSIS.md
  TECH_STACK_DECISION.md
  IMPLEMENTATION_PLAN.md
  DATABASE_DESIGN.md
  API_DESIGN.md
  QUESTION_SCHEMA.md
  QUESTION_AUTHORING_GUIDE.md
  AI_QUESTION_GENERATION_PROMPT.md
  CLUSTER_PROVIDER_GUIDE.md
  VALIDATION_PLUGIN_GUIDE.md
  EXECUTION_ENGINE.md
  SECURITY_MODEL.md
  THREAT_MODEL.md
  CUSTOMIZATION_GUIDE.md
  DEVELOPMENT.md
  DEPLOYMENT.md
  TESTING.md
  TROUBLESHOOTING.md
  DECISIONS.md
  PROGRESS.md
```

Documentation must reflect the actual implementation rather than aspirational features.

Maintain architecture decision records for significant technical decisions.

## 25. Implementation phases

Do not attempt to implement the entire application in a single unstructured pass.

### Phase 0 — Discovery

- Inspect all boilerplates.
- Select the backend.
- Analyze existing architecture.
- Identify reusable functionality.
- Identify technical constraints.
- Document assumptions.
- Produce an implementation plan.
- Define acceptance criteria.

### Phase 1 — Foundation

- Integrate existing boilerplates.
- Configure database and migrations.
- Establish application modules.
- Implement navigation and layouts.
- Implement settings and feature flags.
- Establish API conventions.

### Phase 2 — Question engine

- Define the versioned question schema.
- Implement question CRUD.
- Implement collections.
- Implement import/export.
- Implement Question Studio.
- Generate AI authoring prompts.

### Phase 3 — Cluster management

- Implement the provider interface.
- Implement kubeconfig connections.
- Implement Kind provisioning.
- Implement cluster health checks.
- Implement cluster templates.
- Implement provider capability detection.

### Phase 4 — Live lab engine

- Implement isolated execution.
- Implement lab session lifecycle.
- Implement setup and cleanup.
- Implement interactive terminal.
- Implement YAML editor.
- Implement resource exploration.
- Implement validation.
- Implement submissions.

### Phase 5 — Reference scenario

Implement the complete HTTP 502/503/504 troubleshooting scenario.

Verify the entire workflow using a real disposable Kubernetes cluster:

```text
Import question
  -> Create cluster
  -> Initialize scenario
  -> Confirm broken state
  -> Investigate using terminal
  -> Apply solution
  -> Validate
  -> Submit
  -> Save notes
  -> Reset
  -> Cleanup
```

Do not proceed to large-scale question generation until this vertical slice works reliably.

### Phase 6 — Learning and certification

- Implement learning modes.
- Implement interview mode.
- Implement exam mode.
- Implement CKA and CKAD collections.
- Implement scoring and attempt history.
- Generate and test original certification practice questions.

### Phase 7 — Customization and knowledge base

- Implement notes.
- Implement bookmarks.
- Implement advanced settings.
- Implement dashboard customization.
- Implement analytics.
- Implement configuration import/export.

### Phase 8 — Additional providers

- Implement K3s.
- Implement K3d.
- Implement Minikube.
- Implement compatible Podman workflows.
- Implement custom provider extension points.

### Phase 9 — Hardening and release

- Perform security review.
- Execute integration tests.
- Fix defects.
- Optimize performance.
- Complete deployment packaging.
- Complete documentation.
- Verify acceptance criteria.

## 26. Initial content requirements

Target an initial content library containing at least:

- 50 Kubernetes interview questions.
- 50 production troubleshooting scenarios.
- 50 CKA practice questions.
- 50 CKAD practice questions.

Questions may belong to multiple collections, but report both unique question counts and collection membership counts.

Cover beginner, intermediate and advanced topics.

Prioritize quality over quantity.

Every practical question must include reproducible setup, correct solutions, automated validation and cleanup.

Keep untested questions in draft status.

Do not publish hundreds of AI-generated questions without verification.

## 27. Agent working rules

Follow these rules throughout implementation:

1. Inspect existing code before modifying it.
2. Reuse existing boilerplate functionality.
3. Do not rewrite working modules unnecessarily.
4. Do not introduce dependencies without justification.
5. Do not hardcode configurable values.
6. Do not leave fake implementations presented as working features.
7. Do not silently skip requirements.
8. Do not suppress errors to make tests appear successful.
9. Do not claim features are complete without verification.
10. Do not execute destructive operations against existing clusters.
11. Do not expose secrets in logs or commits.
12. Do not overwrite unrelated user changes.
13. Do not commit generated credentials or kubeconfigs.
14. Prefer small, reviewable implementation changes.
15. Maintain a progress document throughout development.
16. Record assumptions and architecture decisions.
17. Ask for clarification only when a decision is genuinely blocking or involves significant irreversible consequences.
18. Make reasonable, reversible engineering decisions independently.
19. Run relevant tests after each implementation phase.
20. Keep the application runnable between phases.

When a feature cannot be implemented, clearly document:

- What is missing.
- Why it is missing.
- Whether it is blocked or deferred.
- What is required to complete it.
- Any temporary workaround.

## 28. Definition of done

The platform is considered functionally complete when a user can:

1. Install and launch the application.
2. Browse and filter Kubernetes questions.
3. Import a valid AI-generated question package.
4. Review and test the imported question.
5. Publish it without modifying application code.
6. Connect an existing practice cluster.
7. Provision a supported local cluster.
8. Initialize a real troubleshooting scenario.
9. Access an actual interactive terminal.
10. Edit and apply Kubernetes manifests.
11. Diagnose and fix the problem.
12. Submit the solution.
13. Receive actual state-based validation results.
14. Review efficient and alternative solutions.
15. Save persistent personal notes.
16. Reset and clean up the environment.
17. Complete a timed certification mock exam.
18. Review historical attempts and progress.
19. Customize platform settings.
20. Export questions, notes and configuration.

These workflows must be backed by real implementations, not mocked responses.

##

Build a real product, not a proof-of-concept dashboard.
