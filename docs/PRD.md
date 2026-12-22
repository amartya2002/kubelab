# KubeLab PRD — initial scope

## Product

KubeLab is a self-hostable Kubernetes learning and practice platform for hands-on labs, troubleshooting, interview preparation and certification practice. It is local-first and does not require a paid AI provider.

## Primary user

A Kubernetes learner or practitioner who wants realistic, reproducible environments, a real terminal and objective validation of the resulting cluster state.

## Initial release promise

The initial release proves one reliable workflow end to end: import a versioned practical question, provision a disposable Kind cluster, initialize a broken scenario, investigate through a real terminal/editor, fix the cluster, validate the final state, save notes and clean up safely.

## Non-goals for the first milestone

- Hundreds of unverified generated questions.
- Cloud provisioning.
- Arbitrary privileged production-cluster exercises.
- Mandatory AI evaluation.
- A microservice deployment footprint.

## Product principles

Real state over fake dashboards; safe defaults over convenience; portable content over hardcoded questions; measurable validation over command matching; progressive disclosure over leaking solutions; and an installable product at every phase.

