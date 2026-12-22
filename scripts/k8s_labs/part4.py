from core import *

INT = "interview"
DK, TF, CI, GO, OB, LX, AWS = "devops-docker", "devops-terraform", "devops-cicd", "devops-gitops", "devops-observability", "devops-linux", "aws"

# ---------------------------------------------------------------- Docker
qa("qa-docker-image-layers-cache", "How do Docker image layers and the build cache work?", "beginner", [DK, INT],
   ["docker", "images", "build-cache"],
   "Explain image layers, copy-on-write, and why the order of Dockerfile instructions changes build time. Show how you would restructure a Dockerfile that reinstalls dependencies on every code change.",
   answer="An image is a stack of read-only layers, one per filesystem-changing instruction (RUN, COPY, ADD), identified by content digest; a container adds a thin writable copy-on-write layer on top. The builder caches a layer if the instruction and its inputs are unchanged, but once one layer is invalidated every later layer is rebuilt. So put rarely-changing steps (base image, OS packages, dependency manifests + install) first and frequently-changing steps (application source) last.",
   explain=[
       "COPY invalidation is by file content checksum. If you COPY . . before installing dependencies, any source edit invalidates the dependency layer. Copy only package.json/requirements.txt/go.mod first, install, then copy the rest.",
       "Layers are shared between images (same base layers are stored once) and between containers. Deleting a file in a later layer does not shrink the image; the data stays in the earlier layer. Combine steps (install and remove caches in one RUN) or use multi-stage builds.",
       "BuildKit adds cache mounts (RUN --mount=type=cache,target=/root/.cache/pip), secret mounts (never baked into layers), and parallel stage execution. In CI export/import cache (--cache-to/--cache-from type=registry) because runners are ephemeral.",
       ".dockerignore keeps node_modules, .git and local env files out of the build context, which speeds up context upload and prevents secrets leaking into layers.",
   ],
   good=["Explains read-only layers + writable layer.", "Knows cache invalidation cascades.", "Describes dependency-first ordering and .dockerignore.", "Mentions multi-stage builds and BuildKit cache mounts."],
   bad=["COPY . . as the first instruction.", "Using rm in a later RUN to 'shrink' the image."],
   bad_why="Any source change reinstalls dependencies; deleted files remain in earlier layers and still count toward image size.",
   demo=[("Write a bad and a good Dockerfile", "Same app, different ordering.", ["mkdir -p /tmp/kl-docker && cd /tmp/kl-docker", "printf 'flask==3.0.3\\n' > requirements.txt && printf 'print(1)\\n' > app.py", "printf 'FROM python:3.12-slim\\nCOPY . /app\\nWORKDIR /app\\nRUN pip install -r requirements.txt\\n' > Dockerfile.bad", "printf 'FROM python:3.12-slim\\nWORKDIR /app\\nCOPY requirements.txt .\\nRUN pip install -r requirements.txt\\nCOPY . .\\n' > Dockerfile.good"], "Two Dockerfiles"),
         ("Build, change code, rebuild", "Watch which steps say CACHED.", ["docker build -q -f Dockerfile.good -t kl-good . && echo 'print(2)' > app.py && docker build -f Dockerfile.good -t kl-good . 2>&1 | grep -E 'CACHED|pip install'", "docker build -q -f Dockerfile.bad -t kl-bad . && echo 'print(3)' > app.py && docker build -f Dockerfile.bad -t kl-bad . 2>&1 | grep -E 'CACHED|pip install'"], "good: pip install CACHED; bad: pip install runs again"),
         ("Inspect layers", "Each instruction is a layer with a size.", ["docker history kl-good"], "Layers with sizes")],
   cleanup=["docker rmi -f kl-good kl-bad", "rm -rf /tmp/kl-docker"],
   follow_ups=["How do multi-stage builds reduce size and attack surface?", "How do you pass a private token to a build without leaving it in the image? (--mount=type=secret)", "What is the difference between ADD and COPY?"],
   mistakes=["Using ADD for local files.", "Baking secrets via ARG/ENV (they remain in image metadata/history)."], minutes=15)

qa("qa-docker-cmd-vs-entrypoint", "ENTRYPOINT vs CMD, shell form vs exec form, and signal handling", "intermediate", [DK, "ckad", INT],
   ["docker", "entrypoint", "cmd", "signals"],
   "What is the difference between ENTRYPOINT and CMD? Why does `docker stop` take 10 seconds for some images and how do Kubernetes command/args map onto this?",
   answer="ENTRYPOINT is the executable that always runs; CMD supplies default arguments (or the default command if there is no ENTRYPOINT) and is replaced by anything after the image name in docker run. Exec form (JSON array) runs the process directly as PID 1; shell form (a string) runs /bin/sh -c, so the shell is PID 1 and does not forward SIGTERM, which is why docker stop waits the full timeout and then sends SIGKILL. In Kubernetes, command overrides ENTRYPOINT and args overrides CMD.",
   explain=[
       "PID 1 in a container has special signal semantics: the kernel does not apply default signal actions to PID 1, so a process that has not installed a SIGTERM handler ignores it. Use exec form, `exec` in wrapper scripts (exec \"$@\"), or an init like tini (--init / ENTRYPOINT [\"/sbin/tini\", \"--\"]).",
       "A common pattern: ENTRYPOINT [\"app\"] and CMD [\"--port=8080\"], so users can override only arguments. Wrapper entrypoint scripts must end with exec \"$@\" to hand over PID 1.",
       "Kubernetes terminationGracePeriodSeconds (default 30) is how long kubelet waits between SIGTERM and SIGKILL; apps should handle SIGTERM by finishing in-flight requests.",
   ],
   good=["Explains the override rules.", "Explains exec vs shell form and PID 1.", "Maps to Kubernetes command/args."],
   bad=["Believing CMD and ENTRYPOINT are interchangeable."],
   bad_why="Overriding behaves differently, and shell-form ENTRYPOINT ignores CMD arguments.",
   demo=[("Compare shell and exec form", "Measure the stop time.", ["mkdir -p /tmp/kl-entry && cd /tmp/kl-entry", "printf 'FROM alpine:3.20\\nCMD sleep 300\\n' > Dockerfile.shell", "printf 'FROM alpine:3.20\\nCMD [\"sleep\",\"300\"]\\n' > Dockerfile.exec", "docker build -q -f Dockerfile.shell -t kl-shell . && docker build -q -f Dockerfile.exec -t kl-exec .", "docker run -d --name kl-s kl-shell && docker run -d --name kl-e kl-exec", "time docker stop kl-e; time docker stop kl-s"], "exec form stops in ~0s; shell form takes ~10s (SIGKILL after timeout)")],
   cleanup=["docker rm -f kl-s kl-e", "docker rmi -f kl-shell kl-exec", "rm -rf /tmp/kl-entry"],
   follow_ups=["What does tini do?", "How do you trap SIGTERM in a shell script?"], minutes=12)

qa("qa-docker-multistage-distroless", "Shrink and harden a container image: multi-stage builds, distroless, non-root", "intermediate", [DK, "cks", INT],
   ["docker", "security", "multi-stage", "distroless"],
   "A Go service image is 900 MB and runs as root. Describe, with a Dockerfile, how you reduce size and attack surface, and the trade-offs of distroless/scratch.",
   answer="Use a multi-stage build: compile in a full SDK stage, copy only the static binary into a minimal runtime stage (scratch, distroless/static, or alpine), run as a numeric non-root USER, drop capabilities and use a read-only root filesystem at runtime. Pin base images by digest, scan with Trivy/Grype in CI and generate an SBOM. Trade-off: distroless/scratch have no shell or package manager, so debugging uses ephemeral containers (kubectl debug) and you must copy CA certificates and timezone data explicitly.",
   explain=[
       "Size matters for pull time (autoscaling latency), registry cost and attack surface (fewer packages = fewer CVEs). Multi-stage keeps compilers and build caches out of the final image.",
       "Use numeric UID (USER 65532:65532) so Kubernetes runAsNonRoot can verify it. Set CGO_ENABLED=0 for static Go binaries on scratch, copy /etc/ssl/certs/ca-certificates.crt.",
       "Reproducibility: tag + digest pinning, renovate/dependabot to bump, multi-arch builds with buildx, and signing images (cosign) and verifying in admission (Kyverno/Sigstore policy-controller).",
   ],
   good=["Shows a two-stage Dockerfile.", "Mentions non-root numeric UID.", "Discusses debugging trade-off.", "Mentions scanning/SBOM/signing."],
   bad=["Running as root in the final image.", "Using :latest base images."],
   bad_why="Root in container plus a kernel/runtime bug is a path to node compromise; floating tags break reproducibility.",
   demo=[("Build both variants of a tiny Go program", "Compare image sizes.", ["mkdir -p /tmp/kl-go && cd /tmp/kl-go", "printf 'package main\\nimport \"fmt\"\\nfunc main(){fmt.Println(\"hello\")}\\n' > main.go && printf 'module demo\\ngo 1.22\\n' > go.mod", "printf 'FROM golang:1.22\\nWORKDIR /src\\nCOPY . .\\nRUN go build -o /app .\\nCMD [\"/app\"]\\n' > Dockerfile.fat", "printf 'FROM golang:1.22 AS build\\nWORKDIR /src\\nCOPY . .\\nRUN CGO_ENABLED=0 go build -o /app .\\nFROM gcr.io/distroless/static:nonroot\\nCOPY --from=build /app /app\\nUSER 65532:65532\\nENTRYPOINT [\"/app\"]\\n' > Dockerfile.slim", "docker build -q -f Dockerfile.fat -t kl-fat . && docker build -q -f Dockerfile.slim -t kl-slim .", "docker images | grep -E 'kl-fat|kl-slim'"], "kl-fat ~800MB vs kl-slim ~2-5MB")],
   cleanup=["docker rmi -f kl-fat kl-slim", "rm -rf /tmp/kl-go"],
   follow_ups=["How do you debug a distroless container?", "What is the difference between scratch and distroless?", "How do you enforce signed images in a cluster?"], minutes=15)

qa("qa-docker-networking-modes", "Docker networking: bridge, host, none and container DNS", "intermediate", [DK, INT],
   ["docker", "networking"],
   "Explain Docker's network drivers and why two containers on the default bridge cannot resolve each other by name but can on a user-defined bridge. Why can't a container reach a service on the host's localhost?",
   answer="The default bridge (docker0) gives containers private IPs with NAT to the outside and no automatic name resolution; a user-defined bridge adds an embedded DNS server (127.0.0.11) so containers resolve each other by name or alias. host shares the host's network namespace (no isolation, no port mapping), none disables networking, overlay spans hosts (Swarm). localhost inside a container is the container itself; to reach the host use host.docker.internal (Docker Desktop) or the bridge gateway IP, or --network host on Linux.",
   explain=[
       "Published ports (-p 8080:80) install iptables DNAT rules from the host to the container. Binding 127.0.0.1:8080:80 limits exposure to the host only; plain -p 8080:80 listens on all interfaces and bypasses typical host firewalls (ufw) because Docker inserts its own rules.",
       "Compose creates a user-defined network per project so services reach each other by service name. Kubernetes replaces all this with CNI + Services.",
   ],
   good=["Differentiates default vs user-defined bridge.", "Explains localhost semantics.", "Mentions -p/DNAT and binding to 127.0.0.1."],
   bad=["Using --link or hard-coded IPs."],
   bad_why="Links are legacy and IPs change on restart.",
   demo=[("Default bridge cannot resolve names", "Name lookup fails.", ["docker run -d --name kl-a alpine sleep 300", "docker run --rm alpine ping -c1 -W1 kl-a 2>&1 | tail -1"], "bad address 'kl-a'"),
         ("User-defined bridge resolves names", "Embedded DNS.", ["docker network create kl-net", "docker run -d --name kl-b --network kl-net alpine sleep 300", "docker run --rm --network kl-net alpine ping -c1 kl-b | head -2"], "64 bytes from ...")],
   cleanup=["docker rm -f kl-a kl-b", "docker network rm kl-net"],
   follow_ups=["How does Docker publish a port under the hood?", "Why might -p 5432:5432 expose your database to the internet?"], minutes=12)

qa("qa-docker-volumes-bind-tmpfs", "Volumes vs bind mounts vs tmpfs: where does container data live?", "beginner", [DK, INT],
   ["docker", "storage", "volumes"],
   "A container's data disappears when it is removed. Compare volumes, bind mounts and tmpfs, and explain how Kubernetes concepts map onto them.",
   answer="The container's writable layer is deleted with the container. A named volume is managed by Docker, lives under /var/lib/docker/volumes and survives container removal; a bind mount maps a host path into the container (good for dev source code, but tied to host layout and permissions); tmpfs is memory-backed and disappears at stop (good for secrets/scratch). In Kubernetes: emptyDir ~ per-Pod scratch (optionally tmpfs with medium: Memory), PersistentVolumeClaim ~ named volume, hostPath ~ bind mount (avoid in production).",
   explain=[
       "Permissions are the usual pain: a bind mount keeps host UID/GID, so a non-root container user may not write. Fix with matching UID or init chown. Docker Desktop on macOS adds a file-sharing layer that is slower.",
       "Backups: docker run --rm -v vol:/data -v $PWD:/backup alpine tar czf /backup/vol.tgz -C /data .  Do not rely on the writable layer for state.",
   ],
   good=["Describes all three plus writable layer.", "Maps to Kubernetes."],
   bad=["Storing database files in the container filesystem."],
   bad_why="docker rm loses the data.",
   demo=[("Prove a volume outlives a container", "Write, remove, re-attach.", ["docker volume create kl-vol", "docker run --rm -v kl-vol:/data alpine sh -c 'echo persisted > /data/f'", "docker run --rm -v kl-vol:/data alpine cat /data/f"], "persisted")],
   cleanup=["docker volume rm kl-vol"],
   follow_ups=["How do you back up a volume?", "What is a volume driver?"], minutes=8)

qa("qa-docker-container-vs-vm-namespaces-cgroups", "What is a container really? Namespaces, cgroups and union filesystems", "intermediate", [DK, LX, INT],
   ["docker", "linux", "namespaces", "cgroups"],
   "Explain how a container is implemented on Linux without saying 'lightweight VM'. What do namespaces and cgroups do, and what does a container not isolate?",
   answer="A container is an ordinary Linux process (tree) started with namespaces that restrict what it can see (pid, net, mnt, uts, ipc, user, cgroup), cgroups that limit and account for what it can use (CPU, memory, pids, IO), a root filesystem from a layered image (overlayfs), plus security layers (capabilities, seccomp, AppArmor/SELinux). It shares the host kernel, so a kernel exploit affects every container, unlike VMs which have separate kernels behind a hypervisor.",
   explain=[
       "Namespaces: PID (own process tree with PID 1), NET (own interfaces/routes/iptables), MNT (own mount table), UTS (hostname), IPC, USER (UID mapping, enabling rootless), CGROUP, TIME. Tools: lsns, nsenter, unshare.",
       "cgroups v2: memory.max triggers the OOM killer, cpu.max throttles (CFS quota) which causes latency when limits are too tight, pids.max stops fork bombs. In Kubernetes limits map to these files.",
       "What is not isolated: the kernel, the system clock (before time ns), /proc and /sys parts unless masked, device access if privileged. Hence gVisor/Kata/Firecracker for stronger isolation.",
   ],
   good=["Names at least pid/net/mnt namespaces and cgroups.", "States the shared kernel.", "Mentions capabilities/seccomp."],
   bad=["'A container is a small VM.'"],
   bad_why="Misunderstanding the isolation boundary leads to wrong security assumptions.",
   demo=[("See namespaces from the host's view", "A container process shows up on the host.", ["docker run -d --name kl-ns alpine sleep 300", "docker exec kl-ns ps", "docker top kl-ns", "docker exec kl-ns cat /proc/1/cgroup", "docker run --rm --memory=20m alpine sh -c 'cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes'"], "PID 1 inside, different PID on host; memory.max = 20971520")],
   cleanup=["docker rm -f kl-ns"],
   follow_ups=["What is rootless Docker/Podman?", "What does a privileged container add?", "How does Kubernetes use cgroups for QoS?"], minutes=12)

# ---------------------------------------------------------------- Terraform
qa("qa-tf-state-and-remote-backends", "Terraform state: what it is, why remote backends and locking matter", "intermediate", [TF, INT],
   ["terraform", "state", "backend"],
   "What does Terraform store in state, why must teams use a remote backend with locking, and how do you handle secrets that end up in state?",
   answer="State maps each resource address in your configuration to a real object ID plus its attributes; Terraform diffs desired config, state and the real world (refresh) to build a plan. Local state breaks collaboration, so teams use a remote backend (S3 + DynamoDB lock or native S3 locking, GCS, Azure Blob, Terraform Cloud) with encryption, versioning and access control. Locking prevents two applies from corrupting state. State contains secrets in plain text (passwords, keys), so encrypt the backend, restrict access, avoid secrets in resources where possible (use data sources/secret managers, ephemeral resources/write-only attributes in recent versions) and never commit state to git.",
   explain=[
       "Useful state commands: terraform state list/show/mv/rm, terraform import (or import blocks), moved blocks for refactors, terraform plan -refresh-only to detect drift, force-unlock for a stuck lock after confirming no apply is running.",
       "Split state by blast radius and lifecycle (network, data, apps per environment) to keep plans fast and limit damage; cross-state sharing via outputs/remote state data sources or a registry/parameter store.",
       "Locks: a stale lock appears after a crashed run or CI cancel. Verify the lock ID owner, then terraform force-unlock LOCK_ID.",
   ],
   good=["States what state maps.", "Explains locking and encryption.", "Addresses secrets-in-state.", "Mentions splitting state."],
   bad=["Committing terraform.tfstate to git.", "One giant state for everything."],
   bad_why="Leaks secrets and makes every plan slow and risky.",
   demo=[("Create a local-only config and see state", "No cloud account needed: terraform_data is built in.", ["mkdir -p /tmp/kl-tf && cd /tmp/kl-tf", "printf 'resource \"terraform_data\" \"demo\" {\\n  input = \"hello\"\\n}\\n' > main.tf", "terraform init -no-color >/dev/null && terraform apply -auto-approve -no-color | tail -3", "terraform state list", "terraform state show terraform_data.demo"], "terraform_data.demo with input = hello"),
         ("Simulate drift-free refactor with a moved block", "Rename without destroy/recreate.", ["printf 'resource \"terraform_data\" \"renamed\" {\\n  input = \"hello\"\\n}\\nmoved {\\n  from = terraform_data.demo\\n  to   = terraform_data.renamed\\n}\\n' > main.tf", "terraform plan -no-color | tail -5"], "Plan shows resource moved, 0 to add/destroy")],
   cleanup=["cd /tmp/kl-tf && terraform destroy -auto-approve -no-color", "rm -rf /tmp/kl-tf"],
   follow_ups=["What does terraform import do?", "Workspaces vs separate state per environment?", "How do you recover from a corrupted state?"], minutes=15)

qa("qa-tf-count-for-each-lifecycle", "count vs for_each and lifecycle rules: prevent surprise destroys", "intermediate", [TF, INT],
   ["terraform", "for_each", "lifecycle"],
   "Why can removing an item from a list recreate many resources with count? When do you use for_each, create_before_destroy, prevent_destroy and ignore_changes?",
   answer="count addresses resources by index (aws_instance.web[2]); removing an element shifts the indexes and Terraform destroys/recreates everything after it. for_each keys resources by a stable string (map key or set element) so adding/removing one entry only affects that entry. lifecycle: create_before_destroy builds the replacement first (zero-downtime swaps, needs unique names), prevent_destroy errors on plans that would destroy (guard databases), ignore_changes ignores attributes changed outside Terraform (autoscaling desired_count, tags added by other tools), replace_triggered_by and precondition/postcondition validate or force replacement.",
   explain=[
       "Use count for a simple on/off switch (count = var.enabled ? 1 : 0). Use for_each with toset() or maps for collections. for_each keys must be known at plan time.",
       "Refactoring from count to for_each requires moved blocks (or state mv) to avoid destroy.",
       "prevent_destroy is not a security control: removing the lifecycle block and applying still destroys; combine with backend permissions, deletion protection on the resource, and policy as code.",
   ],
   good=["Explains index shift.", "Gives uses of each lifecycle option.", "Knows prevent_destroy limits."],
   bad=["Using count over a list of unique objects."],
   bad_why="List order changes cause destructive plans.",
   demo=[("See the index shift", "Create three resources with count, drop the first.", ["mkdir -p /tmp/kl-tf2 && cd /tmp/kl-tf2", "printf 'variable \"names\" {\n  type    = list(string)\n  default = [\"a\",\"b\",\"c\"]\n}\\nresource \"terraform_data\" \"x\" {\\n  count = length(var.names)\\n  input = var.names[count.index]\\n}\\n' > main.tf", "terraform init -no-color >/dev/null && terraform apply -auto-approve -no-color | tail -1", "terraform plan -no-color -var='names=[\"b\",\"c\"]' | grep -E 'Plan:|must be replaced|will be destroyed|will be updated'"], "Plan: 0 to add, 2 to change, 1 to destroy: b and c are rewritten because their indexes moved, not because they changed"),
         ("Same with for_each", "Only the removed key goes away.", ["printf 'variable \"names\" {\n  type    = list(string)\n  default = [\"a\",\"b\",\"c\"]\n}\\nresource \"terraform_data\" \"y\" {\\n  for_each = toset(var.names)\\n  input    = each.key\\n}\\n' > main.tf", "terraform apply -auto-approve -no-color | tail -1", "terraform plan -no-color -var='names=[\"b\",\"c\"]' | grep -E 'Plan:'"], "Plan: 0 to add, 0 to change, 1 to destroy")],
   cleanup=["cd /tmp/kl-tf2 && terraform destroy -auto-approve -no-color", "rm -rf /tmp/kl-tf2"],
   follow_ups=["How do you migrate count to for_each safely?", "What happens with create_before_destroy and unique-name resources?"], minutes=15)

qa("qa-tf-modules-and-environments", "Structuring Terraform: modules, environments and versioning", "advanced", [TF, INT],
   ["terraform", "modules", "environments", "iac"],
   "How would you structure Terraform for dev/stage/prod across several teams? Modules vs workspaces vs directories, versioning and testing.",
   answer="Write small, opinionated, versioned modules (network, cluster, database) with clear inputs/outputs and pin them (registry or git tag). Compose them in separate root configurations per environment (directories or repos) each with its own backend and state, rather than one workspace-per-environment in a single folder which hides differences and shares credentials. Pin provider and module versions, commit .terraform.lock.hcl, run fmt/validate/tflint/checkov and plan in CI with human approval for apply, and test modules with terraform test, terratest or native tests. Use a registry or monorepo with CODEOWNERS.",
   explain=[
       "Workspaces share one backend config and code; they suit ephemeral copies (feature branches), not long-lived prod separation where permissions and blast radius differ.",
       "Avoid overly generic 'do everything' modules; avoid provider blocks inside child modules; expose only needed variables; document with terraform-docs.",
       "Promote changes dev -> stage -> prod by bumping module versions; keep environment-specific values in tfvars. Use OIDC federated credentials from CI instead of long-lived keys.",
   ],
   good=["Distinguishes modules, workspaces and directories.", "Pins versions and uses lock file.", "Mentions CI plan/apply gates and testing."],
   bad=["Copy-pasting resources between environments.", "Using workspaces for prod vs dev with one set of credentials."],
   bad_why="Copy-paste drifts, and one credential set lets a dev apply affect prod.",
   demo=[("Create and call a module locally", "Module with an input and an output.", ["mkdir -p /tmp/kl-tf3/modules/greet && cd /tmp/kl-tf3", "printf 'variable \"who\" { type = string }\\nresource \"terraform_data\" \"g\" { input = \"hello ${var.who}\" }\\noutput \"msg\" { value = terraform_data.g.output }\\n' > modules/greet/main.tf", "printf 'module \"dev\" {\\n  source = \"./modules/greet\"\\n  who    = \"dev\"\\n}\\nmodule \"prod\" {\\n  source = \"./modules/greet\"\\n  who    = \"prod\"\\n}\\noutput \"all\" { value = [module.dev.msg, module.prod.msg] }\\n' > main.tf", "terraform init -no-color >/dev/null && terraform apply -auto-approve -no-color | tail -6"], "all = [\"hello dev\", \"hello prod\"]")],
   cleanup=["cd /tmp/kl-tf3 && terraform destroy -auto-approve -no-color", "rm -rf /tmp/kl-tf3"],
   follow_ups=["How do you test Terraform modules?", "How do you roll out a module change across 50 stacks?", "Terragrunt: why and why not?"], minutes=15)

qa("qa-tf-plan-apply-ci-pipeline", "Design a safe Terraform CI/CD pipeline", "advanced", [TF, CI, INT],
   ["terraform", "cicd", "gitops", "security"],
   "Design the pipeline that takes a Terraform pull request to production. What gates, credentials and safeguards do you add?",
   answer="On pull request: fmt -check, validate, tflint, security scan (checkov/tfsec/trivy config), terraform plan with a saved plan file posted as a PR comment (and cost estimate with infracost). Require code review and, for prod, a protected environment approval. On merge: apply the exact saved plan (terraform apply planfile) so what was reviewed is what runs, with a state lock, and run post-apply smoke tests. Use short-lived OIDC credentials with least-privilege roles per environment, separate plan (read-only) and apply roles, state bucket encryption/versioning, and drift detection on a schedule.",
   explain=[
       "Never run apply from laptops against prod. Serialize runs per state (concurrency groups). Use policy as code (OPA/Sentinel) to block public buckets, open security groups or missing tags.",
       "Plan files can contain secrets: store them as encrypted artifacts with short retention. Destroy plans need extra approval. Use -lock-timeout in CI.",
       "Tools: Atlantis, Spacelift, Terraform Cloud, GitHub Actions with environments + OIDC (aws-actions/configure-aws-credentials).",
   ],
   good=["Includes static checks, plan review, saved plan apply, approvals.", "Mentions OIDC short-lived credentials and role separation.", "Mentions drift detection and policy as code."],
   bad=["Running terraform apply -auto-approve on every merge with admin keys."],
   bad_why="A bad merge or compromised pipeline can destroy production with no review.",
   demo=[("Run the local checks a pipeline would run", "Format and validate on a tiny config.", ["mkdir -p /tmp/kl-tf4 && cd /tmp/kl-tf4", "printf 'resource \"terraform_data\" \"x\" {\\ninput=\"a\"\\n}\\n' > main.tf", "terraform fmt -check -diff -no-color; terraform init -no-color >/dev/null; terraform validate -no-color", "terraform plan -out=tfplan -no-color | tail -3", "terraform apply -no-color tfplan | tail -2"], "fmt shows a diff, validate Success, apply uses the saved plan")],
   cleanup=["cd /tmp/kl-tf4 && terraform destroy -auto-approve -no-color", "rm -rf /tmp/kl-tf4"],
   follow_ups=["How do you handle a failed apply mid-way?", "How would you detect and remediate drift?", "How do you manage secrets for providers in CI?"], minutes=15)
