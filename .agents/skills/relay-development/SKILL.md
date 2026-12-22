---
name: relay-development
description: Use for Relay feature work, API changes, Go service changes, React/Vite changes, shared UI primitives, or full-project verification. Follow the repository's Go-plus-embedded-web boundaries and run focused proof before broad tests.
---

# Relay development

CLI and TUI development is paused. Reopening that scope requires a full architecture change first. Keep current work outside those surfaces.

1. Trace the change across its owner: Go API, service, store, OpenAPI schema, and web client as applicable.
2. Reuse existing `internal/` services and generated clients. Keep business rules out of handlers and React components.
3. For web work, keep feature code in `apps/web/src`; change reusable controls in `apps/web/packages/ui`. Inspect affected look styles in `apps/web/packages/ui/src/styles` before changing component markup or state classes.
4. For shared interactive UI, identify each component's positioning root, selection state, and stacking context. Keep persistent selection separate from transient hover state. A selectable container owns one pointer-events-none animated hover layer; item content stays above it. Measure item bounds in that container's coordinate space, including borders and scroll offsets, and observe resize, scroll, and content changes. Preserve reduced-motion behavior.
5. Run the narrowest proof first. For web changes: `pnpm --dir apps/web check-types`, `pnpm --dir apps/web lint`, and `pnpm --dir apps/web test`. Build with `pnpm --dir apps/web build` after CSS, Tailwind classes, shared UI, or Vite changes. Run `make test` when a change crosses Go and web boundaries.
6. Run `make build` when embedding, startup, migrations, or generated assets changed.

Done means changed behavior has focused proof, reusable UI has one correctly scoped interaction owner, relevant generated files are current, and required verification commands pass.
