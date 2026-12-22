# KubeLab question package schema

## Current contract

The current schema is [`internal/questions/question.schema.json`](../internal/questions/question.schema.json), version `1.0.0`. Authenticated workspace clients can retrieve it from `GET /api/w/{wid}/questions/schema`.

The common required fields are:

- `schemaVersion`: must be `1.0.0`.
- `id`: 2–100 lowercase kebab-case characters.
- `version`: three-part numeric semantic version.
- `title`: 3–200 characters.
- `type`: 2–64 characters.
- `difficulty`: 1–64 characters.
- `description`: 1–20,000 characters.

Optional common fields are `tags`, `collections`, `estimatedMinutes`, and `points`, with the size and uniqueness constraints in the JSON Schema. `setup.manifests` accepts up to 32 `{ "content": "...yaml..." }` entries, each at most 256 KiB and 1 MiB total. Additional properties are accepted for forward-compatible storage; this does not mean every extension field has a runtime implementation.

## Validation and import

- `POST /api/w/{wid}/questions/validate` accepts `{ "package": { ... } }`, applies the current JSON parsing and common metadata checks, and does not persist the package.
- `POST /api/w/{wid}/questions/import` applies the same checks and stores a canonicalized package as a `draft`.
- Import does not execute setup instructions, manifests, scripts, URLs, or other package content.
- Explicit lab initialization applies `setup.manifests` only. It accepts namespaced ConfigMap, Service, Pod, ResourceQuota, PodDisruptionBudget, Deployment, StatefulSet, DaemonSet, Job, CronJob, Ingress, NetworkPolicy, and PersistentVolumeClaim objects; it forces the session namespace, adds ownership labels, and rejects cluster-scoped kinds and selected host-privilege fields. Scripts and other setup steps remain unsupported.
- The Question Studio uses the non-persisting validation endpoint while the author edits and enables import only after validation succeeds.

Validation currently does **not** apply a complete JSON Schema engine to every extra field, check dependencies or capabilities, assess malicious package behavior, or run content in a sandbox. Manifest syntax and Kubernetes admission are checked when the user initializes a lab, not when importing. A successful validation is not a security approval, a publication decision, or proof that an exercise can run.

## Authoring guidance

Use original, technically reviewed content. Keep required common fields accurate and avoid embedding credentials or secrets. Imported manifests remain inert until the user explicitly initializes a lab on a KubeLab-managed disposable Kind cluster. Namespace scoping is not a full security boundary; the current manifest allowlist is a narrow workload runner, not a hardened sandbox.

The Question Studio's **Copy AI prompt** includes the live schema, current validation limits, supported question-type labels from the product requirements, and inert-content security instructions.

The Question Bank can import 140 bundled packages: 54 original Kubernetes interview questions, 18 CKA practice tasks, 18 CKAD practice tasks, and 50 HTTP routing/workload troubleshooting scenarios. Collection membership overlaps: 25 interview questions are also aligned to CKA and 25 to CKAD, and the troubleshooting set is cross-listed in both certifications. See [`QUESTION_BANKS.md`](QUESTION_BANKS.md) for source curricula and domain weights. Imports are repeat-safe and remain drafts until reviewed and verified. All 50 troubleshooting packages contain setup manifests and manual validation guidance; the app does not execute those checks or certify that every scenario reproduces on every cluster. The Ingress variants require a compatible ingress controller, and the NetworkPolicy variants require a policy-enforcing CNI. Certification task commands are guidance for the described task; the 36 task packages do not yet all provision their own practice environment.

## Planned schema work

The master prompt calls for typed objectives, requirements, assets, setup steps, hints, multiple solution classifications, validation checks, cleanup, references, version conflicts, bulk import/export, dependency checks, and a security review pipeline. Those are not fully defined or enforced by the current schema or backend yet; see [`PROGRESS.md`](PROGRESS.md).


## Optional authoring fields (additive, schema 1.0.0 allows extra properties)

| Field | Purpose |
| --- | --- |
| `walkthrough[]` | Ordered steps `{title, why, commands[], expect}` shown on the Walkthrough tab. |
| `interviewAnswer` | A model answer to give in an interview. |
| `deepDive[]`, `followUps[]`, `commonMistakes[]` | Extra reading, likely follow-up questions and typical errors. |
| `cleanup.commands[]` | Commands that delete everything the scenario created. Required for any question that creates cluster objects. |
| `labCheck` | `{wait, broken{command, contains}, fixed{command, contains}}` assertions used by `scripts/k8s_labs/verify_labs.py`. |
| `labPrepare[]` | Commands run before `labCheck` (for example creating a ConfigMap the lab needs). |
| `contentStatus` | `draft-unverified`, `live-verified` (run end to end on a real cluster) or `reviewed-conceptual` (no cluster to verify against). |
