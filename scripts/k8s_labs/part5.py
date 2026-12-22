from core import *

INT = "interview"
CI, GO, OB, LX, AWS = "devops-cicd", "devops-gitops", "devops-observability", "devops-linux", "aws"

qa("qa-cicd-pipeline-design", "Design a CI/CD pipeline for a microservice from commit to production", "intermediate", [CI, INT],
   ["cicd", "pipeline", "devops"],
   "Walk through the stages of a good CI/CD pipeline for a containerised service on Kubernetes. What runs on pull request, what on merge, and how do you promote and roll back?",
   answer="Pull request: lint, unit tests, build image, scan (SAST, dependency, image, IaC), integration tests against ephemeral dependencies, preview environment. Merge to main: build once, tag immutably (git SHA), sign, generate SBOM, push to registry, deploy to dev automatically. Promotion: the same artifact moves dev -> staging -> prod via GitOps PR or approved pipeline job, with smoke tests, progressive delivery (canary/blue-green) and automated rollback on SLO burn. Keep pipelines as code, cache dependencies, run steps in parallel, and use short-lived OIDC credentials.",
   explain=[
       "Build once, deploy many: never rebuild per environment; environment differences are configuration only (12-factor). Immutable tags (SHA/digest) make rollbacks a redeploy of an old digest.",
       "Pipeline quality attributes: fast feedback (<10 min for PR), deterministic, observable (DORA metrics: deployment frequency, lead time, change failure rate, MTTR), secure (least-privilege tokens, pinned actions, no secrets in logs).",
       "Rollback strategy: Helm/Argo revision rollback, kubectl rollout undo, feature flags to disable without redeploy, database migrations that are backward compatible (expand/contract).",
   ],
   good=["Separates PR checks from release pipeline.", "Build once and promote the same artifact.", "Mentions security scanning, signing, progressive delivery and rollback.", "Mentions DORA metrics."],
   bad=["Rebuilding the image for each environment.", "Manual kubectl apply from laptops."],
   bad_why="The tested artifact is not what ships, and manual changes are unaudited.",
   demo=[("Write a minimal GitHub Actions workflow skeleton", "Shows the stage structure; no cluster needed.", ["mkdir -p /tmp/kl-ci/.github/workflows && cd /tmp/kl-ci", "printf 'name: ci\\non: [pull_request]\\njobs:\\n  test:\\n    runs-on: ubuntu-latest\\n    steps:\\n      - uses: actions/checkout@v4\\n      - run: make test\\n  build:\\n    needs: test\\n    runs-on: ubuntu-latest\\n    steps:\\n      - uses: actions/checkout@v4\\n      - run: docker build -t app:${{ github.sha }} .\\n' > .github/workflows/ci.yaml", "cat .github/workflows/ci.yaml"], "test -> build chain")],
   cleanup=["rm -rf /tmp/kl-ci"],
   follow_ups=["Trunk-based vs gitflow?", "How do you handle database migrations in a pipeline?", "How do you stop a bad deploy automatically?"], minutes=15)

qa("qa-cicd-deployment-strategies-compared", "Rolling, blue/green, canary, shadow and recreate: when to use each", "intermediate", [CI, "ckad", INT],
   ["cicd", "deployment", "canary", "blue-green"],
   "Compare deployment strategies by risk, cost and rollback speed, and say how you would implement each on Kubernetes.",
   answer="Recreate: stop old, start new (downtime, simplest, fine for dev or incompatible schema). Rolling: replace Pods gradually (default Deployment, no extra infra, rollback by undo, versions mix during rollout so both must be compatible). Blue/green: run full new stack beside old, switch traffic atomically (Service selector/Ingress/LB), instant rollback but double capacity. Canary: send a small percentage to the new version and increase while watching metrics (Argo Rollouts, Flagger, Gateway API weights, service mesh), lowest blast radius. Shadow/mirror: copy production traffic to the new version without returning its responses to validate behaviour.",
   explain=[
       "Backward compatibility is the real constraint: with rolling/canary two versions serve simultaneously, so APIs and DB schemas must be compatible (expand, migrate, contract).",
       "Canary needs automated analysis: error rate, latency percentiles and business metrics compared against baseline with automatic abort. Weighted traffic needs an L7 router or mesh; replica-ratio canaries via two Deployments behind one Service are coarse (1 of 10 Pods = 10%).",
       "Readiness probes and preStop hooks/ terminationGracePeriod prevent dropped requests in all strategies.",
   ],
   good=["Compares risk/cost/rollback for each.", "Mentions compatibility, metrics-based promotion, and tools."],
   bad=["Saying blue/green and canary are the same."],
   bad_why="Blue/green flips everything at once; canary shifts traffic gradually with analysis.",
   demo=[("Blue/green with a Service selector switch", "Two Deployments, one Service, flip the selector.", ["kubectl create namespace kl-lab", "kubectl create deployment blue --image=nginx:1.26-alpine -n kl-lab && kubectl create deployment green --image=nginx:1.27-alpine -n kl-lab", "kubectl label deployment blue -n kl-lab color=blue --overwrite", "kubectl expose deployment blue -n kl-lab --name=web --port=80", "kubectl get endpoints web -n kl-lab", "kubectl patch service web -n kl-lab -p '{\"spec\":{\"selector\":{\"app\":\"green\"}}}'", "kubectl get endpoints web -n kl-lab"], "Endpoints switch from the blue Pod IP to the green Pod IP instantly")],
   follow_ups=["How would you do a canary without a service mesh?", "What breaks with blue/green and a database schema change?"], minutes=12)

qa("qa-gitops-argocd-flux-principles", "GitOps: principles, Argo CD vs Flux, and drift handling", "intermediate", [GO, CI, INT],
   ["gitops", "argocd", "flux"],
   "Explain GitOps, how it differs from push-based CI/CD, and how Argo CD / Flux detect and correct drift. How do you manage secrets and multi-environment promotion?",
   answer="GitOps keeps the desired state of the system declaratively in Git; an in-cluster agent (Argo CD, Flux) continuously pulls it and reconciles the cluster to match, so deployments are pull requests, history is the audit log, rollback is git revert, and the cluster does not need inbound credentials from CI. Drift (manual kubectl edits) is detected as OutOfSync and either alerted on or auto-healed (selfHeal / prune). Secrets are never stored in plain text: use Sealed Secrets, SOPS, or External Secrets Operator pulling from a vault. Promote environments by PR between directories/branches (or image-updater automation), keeping one source of truth per environment.",
   explain=[
       "Argo CD: Application CRD (source repo/path/chart, destination cluster/namespace, syncPolicy). UI, SSO, ApplicationSet for generating many apps, sync waves and hooks for ordering. Flux: Source Controller, Kustomize/Helm controllers, image automation; more toolkit-style and CLI/Git centric.",
       "Common problems: perpetual OutOfSync caused by controllers mutating fields (use ignoreDifferences), CRDs not installed before resources (sync waves), Helm hooks, large repos, resource pruning accidents (use prune with care and finalizers).",
       "Separate app code repo from deployment config repo to avoid CI loops and allow different approval flows.",
   ],
   good=["Pull-based reconciliation, Git as source of truth.", "Describes drift handling.", "Secrets strategy and environment promotion."],
   bad=["Storing plaintext Secret manifests in Git.", "CI doing kubectl apply with cluster-admin kubeconfig."],
   bad_why="Git history is forever, and CI compromise becomes cluster compromise.",
   demo=[("See the reconcile concept without installing Argo", "A manual edit gets reverted by kubectl apply from the 'repo' file.", ["kubectl create namespace kl-lab", "printf 'apiVersion: apps/v1\\nkind: Deployment\\nmetadata: {name: web, namespace: kl-lab}\\nspec:\\n  replicas: 1\\n  selector: {matchLabels: {app: web}}\\n  template:\\n    metadata: {labels: {app: web}}\\n    spec:\\n      terminationGracePeriodSeconds: 1\\n      containers: [{name: web, image: nginx:1.27-alpine}]\\n' > /tmp/kl-desired.yaml", "kubectl apply -f /tmp/kl-desired.yaml", "kubectl scale deploy web -n kl-lab --replicas=3   # manual drift", "kubectl diff -f /tmp/kl-desired.yaml | head -15", "kubectl apply -f /tmp/kl-desired.yaml && kubectl get deploy web -n kl-lab"], "diff shows replicas 3 -> 1; after apply READY 1/1 (that loop, automated, is GitOps)")],
   cleanup=["kubectl delete namespace kl-lab --wait=false", "rm -f /tmp/kl-desired.yaml"],
   follow_ups=["How do you stop Argo from fighting an HPA? (ignoreDifferences on replicas)", "How do you bootstrap a cluster with Argo CD itself? (app-of-apps)"], minutes=15)

qa("qa-cicd-secrets-management", "Secrets in CI/CD and Kubernetes: where they live and how they leak", "advanced", [CI, "cks", INT],
   ["secrets", "security", "cicd", "vault"],
   "A developer pushed an API key to a repo and another job printed a token in logs. Describe the incident response and the long-term design to manage secrets.",
   answer="Incident: revoke/rotate the credential immediately (assume compromised), check audit logs for use, then remove from history only as a secondary step (git history rewrite does not un-leak). Long-term: no long-lived static credentials; use workload identity/OIDC federation (GitHub OIDC to cloud roles, IRSA/Workload Identity for Pods), a secret manager (Vault, AWS Secrets Manager) delivered via External Secrets Operator or CSI driver, encrypted-at-rest etcd (KMS provider), RBAC limiting who can read Secrets, secret scanning in pre-commit/CI (gitleaks, trufflehog, GitHub push protection), masked variables in CI, and short TTL dynamic credentials where possible.",
   explain=[
       "Kubernetes Secrets are base64 encoded, not encrypted; anyone with get on secrets in a namespace can read them and mounted env vars show up in /proc and crash dumps. Prefer volume mounts with restrictive modes and avoid logging environment.",
       "CI log masking only hides exact matches of registered secrets; transformations (base64, partial) bypass it. Treat PR builds from forks as untrusted (no secrets).",
       "Rotation: design apps to reload credentials or restart via rollout on secret change (Reloader).",
   ],
   good=["Rotate first, rewrite history second.", "Uses OIDC/workload identity and secret manager.", "Knows Secrets are not encrypted by default."],
   bad=["Deleting the commit and calling it fixed.", "Storing cloud keys as long-lived CI variables."],
   bad_why="Leaked keys are scraped within minutes; static keys have wide blast radius and no expiry.",
   demo=[("Prove base64 is not encryption", "Anyone with get secrets can decode.", ["kubectl create namespace kl-lab", "kubectl create secret generic db -n kl-lab --from-literal=password=$(openssl rand -hex 12)", "kubectl get secret db -n kl-lab -o jsonpath='{.data.password}' | base64 -d; echo", "kubectl auth can-i get secrets -n kl-lab"], "Decoded value equals the password you set.")],
   cleanup=["kubectl delete namespace kl-lab --wait=false"],
   follow_ups=["How does External Secrets Operator work?", "How do you enable etcd encryption at rest?", "What is Vault dynamic secrets?"], minutes=15)

qa("qa-obs-golden-signals-slo-error-budget", "SLIs, SLOs and error budgets: defining and alerting on reliability", "advanced", [OB, INT],
   ["sre", "slo", "observability", "alerting"],
   "Define SLI, SLO and error budget. Pick SLIs for an HTTP API, compute the allowed downtime for 99.9%, and explain burn-rate alerting.",
   answer="An SLI is a measured indicator of service quality (e.g. fraction of requests with status < 500 and latency < 300ms), an SLO is the target for it over a window (99.9% over 30 days), the error budget is 100% minus the SLO (0.1% = about 43 minutes per 30 days) that you may spend on failures and risky releases. Alert on burn rate rather than raw errors: a 14.4x burn over 1h (and confirmed over 5m) consumes 2% of the 30-day budget and pages; slower burns (6x over 6h, 1x over 3d) create tickets. When the budget is exhausted, freeze risky changes and focus on reliability.",
   explain=[
       "Golden signals: latency (success vs error separately), traffic, errors, saturation. RED for services (rate, errors, duration), USE for resources (utilisation, saturation, errors).",
       "99.9% over 30 days = 43.2 min; 99.95% = 21.6 min; 99.99% = 4.3 min. Each extra nine costs disproportionately more; internal dependencies need higher SLOs than the service built on them.",
       "Multi-window multi-burn-rate alerts reduce noise and detect both fast outages and slow leaks. Symptoms (user-visible) page, causes (CPU high) generally do not.",
   ],
   good=["Gives definitions and arithmetic.", "Uses user-centric SLIs.", "Explains burn-rate alerts and error budget policy."],
   bad=["Alerting on CPU > 80%.", "Targeting 100% availability."],
   bad_why="High CPU may be harmless; 100% is impossible and prevents change.",
   demo=[("Compute budgets", "Pure arithmetic you can do in a shell.", ["python3 -c \"for s in (99.0,99.9,99.95,99.99): print(s, round((100-s)/100*30*24*60,1), 'min/30d')\""], "99.9 -> 43.2 min")],
   cleanup=[],
   follow_ups=["How do you choose a latency SLI threshold?", "What is an error budget policy?", "How do you write the Prometheus burn-rate alert?"], minutes=15)

qa("qa-obs-prometheus-promql-essentials", "Prometheus and PromQL essentials: rate, histograms, labels and cardinality", "intermediate", [OB, INT],
   ["prometheus", "promql", "metrics"],
   "Explain Prometheus' pull model, metric types, and write queries for request rate, error ratio and p99 latency. What is cardinality and why can it kill Prometheus?",
   answer="Prometheus scrapes /metrics endpoints on a schedule and stores time series (name + label set). Types: counter (only increases; use rate()), gauge, histogram (cumulative buckets; use histogram_quantile on rate of buckets), summary. Queries: rate: sum(rate(http_requests_total[5m])) by (service); error ratio: sum(rate(http_requests_total{code=~\"5..\"}[5m])) / sum(rate(http_requests_total[5m])); p99: histogram_quantile(0.99, sum(rate(http_request_duration_seconds_bucket[5m])) by (le)). Cardinality is the number of distinct label combinations; unbounded labels (user_id, URL path with IDs, pod UID churn) create millions of series and exhaust memory, so keep labels bounded and use recording rules and relabeling to drop dimensions.",
   explain=[
       "rate() handles counter resets and needs at least two samples within the range (use window >= 4x scrape interval). increase() = rate * window. Never graph raw counters or take rate of a gauge.",
       "Aggregation without 'by (le)' breaks histogram_quantile. Quantiles of quantiles are meaningless; averages of averages mislead.",
       "Long-term storage and HA: Thanos/Cortex/Mimir/VictoriaMetrics; Alertmanager groups, routes, silences and inhibits alerts.",
   ],
   good=["Describes counter/histogram usage correctly.", "Writes error ratio and p99 queries.", "Explains cardinality risk."],
   bad=["Using user IDs as labels."],
   bad_why="Each unique value is a new series; memory grows without bound.",
   demo=[("Try PromQL syntax offline with promtool", "Parse an expression (install: brew install prometheus).", ["printf 'sum(rate(http_requests_total{code=~\"5..\"}[5m])) / sum(rate(http_requests_total[5m]))' > /tmp/kl-q.promql", "cat /tmp/kl-q.promql", "promtool query instant --help >/dev/null 2>&1 && echo 'promtool available' || echo 'promtool not installed: skip'"], "Expression shown")],
   cleanup=["rm -f /tmp/kl-q.promql"],
   follow_ups=["Recording rules vs alert rules?", "Why is histogram_quantile approximate?", "How do you federate or scale Prometheus?"], minutes=12)

qa("qa-obs-logs-metrics-traces", "Logs, metrics and traces: when to use which and how to correlate them", "beginner", [OB, INT],
   ["observability", "logging", "tracing", "opentelemetry"],
   "Explain the three pillars of observability, what question each answers best, and how you correlate them during an incident.",
   answer="Metrics (cheap aggregates) tell you that something is wrong and how big it is (alerts, dashboards). Logs (high-detail events) tell you what happened for a specific event. Traces (request paths across services with timing) tell you where time or errors originate in a distributed call. Correlate with a shared trace ID in logs, exemplars linking metric buckets to traces, consistent labels (service, version, environment), and a workflow: alert -> dashboard (which service/region/version) -> trace of a slow request -> logs for that trace ID -> deploy/event timeline.",
   explain=[
       "Structured JSON logs with fields (level, trace_id, user-safe identifiers) beat free-text; avoid logging secrets/PII. Sampling controls trace cost (head vs tail sampling).",
       "OpenTelemetry is the vendor-neutral standard for instrumentation and the collector pipeline (receivers, processors, exporters) feeding Prometheus, Loki/Elastic, Tempo/Jaeger.",
       "Kubernetes: container logs go to stdout/stderr, a node agent (Fluent Bit, Promtail, Vector) ships them; kubectl logs only shows what the node still retains and rotates.",
   ],
   good=["Maps each pillar to a question.", "Explains correlation via IDs.", "Mentions OpenTelemetry/structured logs."],
   bad=["Logging everything at debug in production."],
   bad_why="Cost and noise explode; signal gets lost.",
   demo=[("See where Kubernetes keeps container logs", "kubectl logs reads from the node's log files.", ["kubectl create namespace kl-lab", "kubectl run logger -n kl-lab --image=busybox:1.36 -- sh -c 'while true; do echo \"{\\\"level\\\":\\\"info\\\",\\\"msg\\\":\\\"tick\\\"}\"; sleep 2; done'", "sleep 6", "kubectl logs logger -n kl-lab --tail=3"], "JSON log lines")],
   follow_ups=["What is tail-based sampling?", "How do you keep logging costs under control?"], minutes=10)

qa("qa-linux-troubleshooting-method", "Linux performance triage: the first 60 seconds on a slow server", "intermediate", [LX, OB, INT],
   ["linux", "performance", "troubleshooting"],
   "A server is slow. List the commands you run in the first minutes and how you interpret CPU, memory, disk and network signals.",
   answer="uptime (load averages, trend), dmesg -T | tail (OOM kills, disk errors), vmstat 1 (run queue r, swap si/so, cpu us/sy/wa/id), mpstat -P ALL 1 (per-core), pidstat 1 (which process), iostat -xz 1 (await, %util, queue), free -m (available, not free), sar -n DEV 1 (network throughput), ss -s and ss -tnp (sockets/TIME_WAIT), top/htop. Interpretation: high load with low CPU and high wa means IO wait; high sy suggests syscalls/context switches; swapping or OOM kills mean memory pressure (check available, slab, cgroup limits); high retransmits point to network.",
   explain=[
       "Load average counts runnable plus uninterruptible (D state) tasks, so it can be high with idle CPU when processes wait on slow storage or NFS.",
       "Use the USE method per resource: Utilisation, Saturation, Errors. Check saturation first (run queue, swap, iowait, drops), it signals problems earlier than utilisation.",
       "Deeper tools: strace -p, perf top, bpftrace/bcc (execsnoop, biolatency), lsof, pidstat -d, iotop, /proc/PID/status and cgroup files for containers.",
   ],
   good=["Gives an ordered tool list.", "Explains load vs CPU vs iowait.", "Mentions USE method."],
   bad=["Restarting the server before collecting evidence."],
   bad_why="Evidence is lost and the problem returns.",
   demo=[("Run the first-minute commands on your machine", "Linux flags shown; macOS has alternatives (vm_stat, iostat, top).", ["uptime", "vmstat 1 3 2>/dev/null || vm_stat 1 3", "ps aux --sort=-%cpu 2>/dev/null | head -5 || ps aux -r | head -5"], "Load and top processes")],
   follow_ups=["What does the D state mean?", "How do you find which process is doing disk IO?", "How do containers change this analysis?"], minutes=12)

qa("qa-linux-signals-processes-zombies", "Processes, signals and zombies: SIGTERM vs SIGKILL, orphan and zombie processes", "intermediate", [LX, "devops-docker", INT],
   ["linux", "processes", "signals"],
   "What is the difference between SIGTERM, SIGKILL and SIGINT, what is a zombie process, and why do zombies accumulate in containers?",
   answer="SIGTERM (15) politely asks a process to terminate and can be caught for cleanup; SIGINT (2) is Ctrl-C; SIGKILL (9) cannot be caught or ignored and the kernel terminates the process immediately (no cleanup). A zombie is a terminated child whose parent has not yet called wait(), so its exit status entry remains in the process table; it uses no CPU/memory but holds a PID. An orphan (parent died) is re-parented to PID 1 which reaps it. In containers, if PID 1 is an application that never reaps children, zombies accumulate; use an init (tini, docker --init, Kubernetes shareProcessNamespace with pause, or dumb-init).",
   explain=[
       "You cannot kill a zombie with kill -9; fix the parent (make it wait on children) or terminate the parent so init adopts and reaps them.",
       "Graceful shutdown: handle SIGTERM, stop accepting new work, drain in-flight requests, close connections, exit 0 before the grace period ends; Kubernetes sends SIGTERM then SIGKILL after terminationGracePeriodSeconds.",
       "Uninterruptible sleep (D) processes ignore signals until the IO completes, which is why a hung NFS mount can make processes unkillable.",
   ],
   good=["Distinguishes catchable vs uncatchable signals.", "Defines zombie vs orphan correctly.", "Mentions PID 1 reaping in containers."],
   bad=["Always using kill -9."],
   bad_why="Skips cleanup: data may be corrupted and locks left behind.",
   demo=[("Create and observe a zombie", "Parent that does not wait.", ["python3 - <<'EOF'\nimport os, time\npid = os.fork()\nif pid == 0:\n    os._exit(0)\nprint('child', pid)\ntime.sleep(3)\nEOF", "ps -eo pid,ppid,stat,comm | awk '$3 ~ /Z/' | head -3 || true"], "The child shows state Z while the parent sleeps (run the ps in another terminal during the sleep)")],
   follow_ups=["Why does docker stop sometimes take 10 seconds?", "What does SIGHUP typically do?"], minutes=10)

qa("qa-aws-vpc-networking-for-eks", "AWS VPC fundamentals for EKS: subnets, routing, NAT, security groups and NACLs", "intermediate", [AWS, "cka", INT],
   ["aws", "vpc", "networking", "eks"],
   "Explain public vs private subnets, route tables, internet/NAT gateways, security groups vs NACLs, and how they apply to an EKS cluster and its load balancers.",
   answer="A VPC is an isolated IP range split into subnets per AZ. A subnet is public if its route table has 0.0.0.0/0 to an Internet Gateway (and resources have public IPs); private subnets route outbound through a NAT gateway in a public subnet and are not reachable from the internet. Security groups are stateful, allow-only firewalls attached to ENIs/instances; NACLs are stateless, ordered allow/deny rules at the subnet level. For EKS: worker nodes and Pods (AWS VPC CNI gives each Pod a VPC IP) live in private subnets across at least two AZs; internet-facing load balancers sit in public subnets tagged kubernetes.io/role/elb=1 and internal ones in private subnets tagged kubernetes.io/role/internal-elb=1; the control plane ENIs need security group rules to nodes; use VPC endpoints (ECR, S3, STS) to avoid NAT costs and keep traffic private.",
   explain=[
       "Pod IP exhaustion: the VPC CNI consumes IPs from subnets; plan large CIDRs (/19+ per AZ), enable prefix delegation or custom networking with secondary CIDR (100.64.0.0/10) when needed.",
       "NAT gateway cost and AZ-affinity: one NAT per AZ avoids cross-AZ charges and single-AZ failure. Security groups for Pods let you apply SGs to individual Pods.",
       "Debugging: VPC Flow Logs, Reachability Analyzer, route table check, SG rules (inbound/outbound), NACL ephemeral ports (1024-65535) for stateless return traffic.",
   ],
   good=["Defines public/private by routing.", "Contrasts stateful SG vs stateless NACL.", "Ties subnet tags and CNI IP use to EKS."],
   bad=["Placing nodes in public subnets with open security groups."],
   bad_why="Exposes node ports and kubelet to the internet.",
   demo=[("Inspect routing from the CLI (read-only)", "Requires AWS credentials; skip if you have none.", ["aws ec2 describe-route-tables --query 'RouteTables[].Routes[].[DestinationCidrBlock,GatewayId,NatGatewayId]' --output text | head -10"], "Routes with igw-/nat- targets")],
   cleanup=[],
   follow_ups=["Why does the AWS VPC CNI run out of IPs?", "How do VPC endpoints reduce cost?", "What is the difference between an ALB and an NLB?"], minutes=15)

qa("qa-aws-eks-iam-irsa-pod-identity", "IAM for EKS workloads: node role vs IRSA vs EKS Pod Identity", "advanced", [AWS, "cks", INT],
   ["aws", "eks", "iam", "irsa"],
   "How do Pods get AWS permissions safely? Compare instance profiles, IRSA and EKS Pod Identity and explain the trust policy mechanics.",
   answer="Giving permissions to the node's instance role means every Pod on the node inherits them (too broad). IRSA (IAM Roles for Service Accounts) uses the cluster's OIDC provider: a ServiceAccount is annotated with a role ARN, the pod identity webhook injects a projected service account token and AWS_ROLE_ARN/AWS_WEB_IDENTITY_TOKEN_FILE; the SDK calls sts:AssumeRoleWithWebIdentity and the role's trust policy restricts it to system:serviceaccount:NAMESPACE:NAME via the sub claim (and aud sts.amazonaws.com). EKS Pod Identity is the newer mechanism: an agent on nodes serves credentials, you create a pod identity association (cluster, namespace, ServiceAccount, role) without per-cluster OIDC trust policies, easier to reuse roles across clusters. Both give least-privilege per workload.",
   explain=[
       "Always scope trust policies with the sub condition; a missing condition lets any ServiceAccount in the cluster assume the role.",
       "Block IMDS access for Pods (hop limit 1 / IMDSv2 required) so Pods cannot steal the node role. Keep node roles minimal (ECR pull, CNI).",
       "Debug: kubectl describe pod (env vars/mounts), aws sts get-caller-identity from inside the Pod, CloudTrail for AssumeRoleWithWebIdentity AccessDenied, check OIDC provider thumbprint/URL.",
   ],
   good=["Explains the three options and why node role is bad.", "Describes the trust policy sub/aud conditions.", "Mentions IMDS hardening."],
   bad=["Putting access keys in Kubernetes Secrets."],
   bad_why="Static keys do not expire and are readable by anyone with secret access.",
   demo=[("Inspect a ServiceAccount annotated for IRSA (shape only)", "The annotation is the link.", ["kubectl create namespace kl-lab", "kubectl create serviceaccount s3-reader -n kl-lab", "kubectl annotate serviceaccount s3-reader -n kl-lab eks.amazonaws.com/role-arn=arn:aws:iam::111122223333:role/s3-reader", "kubectl get sa s3-reader -n kl-lab -o yaml"], "Annotation shown (no effect outside EKS)")],
   cleanup=["kubectl delete namespace kl-lab --wait=false"],
   follow_ups=["How would you debug AccessDenied from a Pod?", "What is the difference between IRSA and Pod Identity?"], minutes=15)

qa("qa-sre-incident-response-process", "Run an incident: roles, communication, mitigation first, blameless postmortem", "intermediate", [OB, INT],
   ["sre", "incident-response", "postmortem"],
   "You are the incident commander for a production outage. Describe the process from detection to postmortem.",
   answer="Declare the incident and set severity; assign roles (incident commander coordinates, ops lead investigates, communications lead updates stakeholders, scribe keeps a timeline). Mitigate before root-causing: roll back the last change, fail over, shed load, disable a feature flag. Keep a single channel and regular status updates. After recovery, verify with SLIs, then write a blameless postmortem within days: timeline, impact (users, duration, error budget), contributing factors (not a single root cause), what went well/badly, action items with owners and dates, and detection/prevention improvements. Track follow-through.",
   explain=[
       "Most outages follow a change: 'what changed?' (deploys, config, flags, infra, traffic) is the first question; keep a change log and deploy markers on dashboards.",
       "Blameless does not mean accountability-free: it focuses on systems and incentives, asking how the system allowed a reasonable person to make that error.",
       "Metrics: MTTD, MTTA, MTTR, incident frequency, error budget consumption. Practise with game days and chaos experiments.",
   ],
   good=["Separates mitigation from root cause analysis.", "Defines roles and comms.", "Describes blameless postmortem with action items."],
   bad=["Everyone debugging in DMs.", "Hunting root cause while users are down."],
   bad_why="Uncoordinated effort slows recovery and duplicates work.",
   demo=[],
   cleanup=[],
   follow_ups=["How do you decide severity?", "How do you prevent alert fatigue?", "What makes an action item good?"], minutes=10)
