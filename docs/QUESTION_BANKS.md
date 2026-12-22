# Built-in question banks

Certification scope and exam domain weights were checked against the CNCF certification pages on 2026-11-27. These are original KubeLab practice questions, not official or recalled exam tasks. Recheck the source when refreshing the banks.

## CKA

Source: [CNCF Certified Kubernetes Administrator](https://www.cncf.io/training/certification/cka/)

| Domain | Exam weight |
|---|---:|
| Cluster Architecture, Installation & Configuration | 25% |
| Workloads & Scheduling | 15% |
| Services & Networking | 20% |
| Storage | 10% |
| Troubleshooting | 30% |

Built-in membership: 93 packages (18 certification task packages, 25 cross-listed interview questions, and 50 cross-listed troubleshooting scenarios). Task packages include kubectl or host commands, a goal, an efficient approach, and a slower/riskier approach. All are drafts pending hands-on verification.

## CKAD

Source: [CNCF Certified Kubernetes Application Developer](https://www.cncf.io/training/certification/ckad/)

| Domain | Exam weight |
|---|---:|
| Application Design and Build | 20% |
| Application Deployment | 20% |
| Application Observability and Maintenance | 15% |
| Application Environment, Configuration and Security | 25% |
| Services and Networking | 20% |

Built-in membership: 93 packages (18 certification task packages, 25 cross-listed interview questions, and 50 cross-listed troubleshooting scenarios). Task packages include kubectl commands, a goal, an efficient approach, and a slower/riskier approach. All are drafts pending hands-on verification.

## Interview and troubleshooting

The interview bank contains 54 original Kubernetes interview questions. The production troubleshooting collection contains 50 HTTP 502/503/504 and workload failure scenarios with Kubernetes manifests, reproduction steps, investigation commands, repair guidance, verification checks, and cleanup notes. The NetworkPolicy cases need a policy-enforcing CNI; Ingress cases need a compatible controller.

## Package totals

There are 140 unique built-in question packages: 54 interview packages, 36 certification-specific task packages, and 50 troubleshooting scenarios. Cross-listing means CKA and CKAD each have 93 members, including 25 interview packages. All starter imports are saved as drafts. All 50 manifest sets were applied and cleaned up in isolated namespaces on Kind. The original seven scenarios also have live symptom/repair checks (Ingress routing and NetworkPolicy enforcement are prerequisite-gated); the other 43 still need observed broken-state and repair verification.
