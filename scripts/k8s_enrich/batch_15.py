from core import E, step

E("docker-container-cannot-reach-host-port",
  dive=[
    "Inside a container, `localhost` is the container's own network namespace, not the host and not other containers. So `DB_HOST=localhost` points at the app container itself, where nothing listens on 5432, giving `connection refused` even though Postgres runs fine elsewhere.",
    "Fix by addressing the database by a reachable name: another container on a user-defined network by container/service name (Docker DNS works only on user-defined networks, not the default bridge); the host via `host.docker.internal` (Docker Desktop, or `--add-host=host.docker.internal:host-gateway` on Linux) or the bridge gateway IP; or run with `--network host` on Linux (loses isolation). Postgres on the host must also listen beyond localhost (`listen_addresses`) and allow the client in `pg_hba.conf`.",
    "In Compose, put both services in the same network and use the service name; use healthchecks and `depends_on: condition: service_healthy` for startup ordering.",
  ],
  steps=[
    step("Start Postgres in a container and publish it", "A DB that is reachable from the host.", ["docker run -d --name pg -e POSTGRES_PASSWORD=\"$(head -c 12 /dev/urandom | base64 | tr -d '/+=')\" -p 5433:5432 postgres:16-alpine", "docker ps --filter name=pg"], "Container Up, port 5433 published."),
    step("Reproduce the failure with localhost", "The client container sees only its own loopback.", ["docker run --rm busybox:1.36 sh -c 'nc -zv -w 2 localhost 5432; echo rc=$?'"], "`Connection refused` (rc=1)."),
    step("See why: the container's network namespace", "Compare addresses.", ["docker run --rm busybox:1.36 ip addr | grep -E 'inet |lo|eth0'", "docker network inspect bridge --format '{{range .IPAM.Config}}{{.Gateway}}{{end}}'"], "Its own loopback and an eth0 on the bridge subnet; the host is at the bridge gateway."),
    step("Fix 1: user-defined network and container name", "Docker DNS resolves names on user-defined networks.", ["docker network create appnet", "docker network connect appnet pg", "docker run --rm --network appnet busybox:1.36 sh -c 'nc -zv -w 2 pg 5432; echo rc=$?'"], "`pg (172.x.x.x:5432) open`, rc=0."),
    step("Fix 2: reach a host service from a container", "host.docker.internal (Linux needs the host-gateway mapping).", ["docker run --rm --add-host=host.docker.internal:host-gateway busybox:1.36 sh -c 'nc -zv -w 2 host.docker.internal 5433; echo rc=$?'"], "Open, because Postgres is published on the host port 5433."),
    step("Clean up", "Remove the containers and network.", ["docker rm -f pg", "docker network rm appnet"], "Clean."),
  ],
  answer="localhost inside a container is the container itself, so the app cannot reach a database elsewhere through it. I use the service or container name on a user-defined network (Docker DNS), or host.docker.internal / the gateway for a host service, making sure the database listens on non-loopback addresses and allows the client; in Compose I use service names with healthchecks.",
  hints=["localhost means the container.", "Name resolution works only on user-defined networks.", "host.docker.internal for host services."],
  mistakes=["Using localhost.", "Default bridge and names.", "Postgres listening only on 127.0.0.1."],
  follow=["host network mode trade-offs?", "Compose networks?", "pg_hba.conf?"],
  opt_why="Addressing by name on a shared network is portable and explicit.",
  bad_why="Host networking or hard-coded IPs break isolation and portability.")

E("docker-disk-full-node",
  dive=[
    "Disk exhaustion on Docker hosts comes from images (old layers), stopped containers, unused volumes, build cache and container logs (json-file logs grow without rotation). Measure before deleting: `docker system df -v` and `du` on `/var/lib/docker`.",
    "Safe order: remove what is certainly unused (`docker container prune`, `docker image prune -a` for unused images, `docker builder prune`), truncate runaway logs, configure log rotation (`max-size`, `max-file` in daemon.json) and only then consider volumes: `docker volume prune` deletes data of volumes not attached to any container; confirm what they hold first.",
    "Prevent recurrence with log rotation, scheduled pruning, CI cleanup and disk alerts at 80%.",
  ],
  steps=[
    step("Measure usage", "Find the biggest consumers first.", ["df -h /var/lib/docker /", "docker system df", "docker system df -v | head -30", "sudo du -xh --max-depth=1 /var/lib/docker | sort -h | tail"], "Breakdown of images, containers, volumes and build cache; largest directories."),
    step("Find oversized container logs", "json-file logs have no default limit.", ["sudo find /var/lib/docker/containers -name '*-json.log' -size +100M -exec ls -lh {} +"], "Any huge log files and their container IDs."),
    step("Prune safely, least risky first", "Stopped containers, dangling images and cache.", ["docker container prune -f", "docker image prune -f", "docker builder prune -f"], "Reclaimed space reported."),
    step("Remove unused images and review volumes before deleting", "Volumes can hold data.", ["docker image prune -a -f --filter 'until=168h'", "docker volume ls -f dangling=true", "# inspect before: docker run --rm -v VOL:/v busybox ls -la /v"], "Old images removed; dangling volume list reviewed, not blindly deleted."),
    step("Stop a runaway log without restarting its container", "Truncate in place.", ["sudo truncate -s 0 /var/lib/docker/containers/<id>/<id>-json.log"], "Space reclaimed immediately."),
    step("Prevent recurrence", "Rotation and alerts.", ["# /etc/docker/daemon.json: {\"log-driver\":\"json-file\",\"log-opts\":{\"max-size\":\"50m\",\"max-file\":\"3\"}}", "sudo systemctl restart docker   # applies to new containers", "# cron: docker system prune -f --filter until=168h; alert at 80% disk"], "Bounded logs and scheduled cleanup."),
  ],
  answer="I measure first with docker system df and du on /var/lib/docker, then reclaim in order of risk: stopped containers, dangling images, build cache, old unused images, and runaway container logs by truncation; volumes only after checking their contents. I then add log rotation in daemon.json, scheduled pruning and disk alerts.",
  hints=["Measure before deleting.", "Logs are a common culprit.", "Be careful with volumes."],
  mistakes=["docker system prune -a --volumes blindly.", "Deleting files under /var/lib/docker manually.", "No log rotation."],
  follow=["overlay2 internals?", "Log drivers?", "Kubernetes node image GC?"],
  opt_why="Measured, least-risk cleanup recovers space without data loss.",
  bad_why="Blind prunes delete volumes and data.")

E("docker-image-size-multistage",
  dive=[
    "A Go service image of 1.2 GB usually ships the whole toolchain (golang base ~800MB), source, module cache and build artifacts. Multi-stage builds compile in a builder stage and copy only the binary into a minimal runtime stage (`scratch`, `distroless/static`, `alpine`).",
    "For Go: `CGO_ENABLED=0` yields a static binary; add `-ldflags='-s -w'` to strip symbols; copy CA certificates and timezone data if needed; run as non-root. Final images of 10-30 MB pull in seconds. Check layers with `docker history` and `dive`.",
    "Also use `.dockerignore`, pin base images by digest, and order layers for cache efficiency; scan the final image.",
  ],
  steps=[
    step("Build the fat image and inspect it", "Baseline.", ["mkdir -p /tmp/gosvc && cd /tmp/gosvc && printf 'package main\\nimport (\"fmt\";\"net/http\")\\nfunc main(){http.HandleFunc(\"/\",func(w http.ResponseWriter,r *http.Request){fmt.Fprint(w,\"ok\")});http.ListenAndServe(\":8080\",nil)}\\n' > main.go && printf 'module svc\\ngo 1.22\\n' > go.mod", "cd /tmp/gosvc && printf 'FROM golang:1.22\\nWORKDIR /src\\nCOPY . .\\nRUN go build -o /app .\\nCMD [\"/app\"]\\n' > Dockerfile.fat && docker build -f Dockerfile.fat -t fat .", "docker images fat", "docker history fat | head -8"], "An image around 800MB-1GB; large golang base layers."),
    step("Write the multi-stage Dockerfile", "Build stage plus minimal runtime.", ["cd /tmp/gosvc && cat > Dockerfile <<'EOF'\nFROM golang:1.22 AS build\nWORKDIR /src\nCOPY go.mod ./\nRUN go mod download\nCOPY . .\nRUN CGO_ENABLED=0 go build -ldflags='-s -w' -o /app .\n\nFROM gcr.io/distroless/static-debian12:nonroot\nCOPY --from=build /app /app\nUSER nonroot\nEXPOSE 8080\nENTRYPOINT [\"/app\"]\nEOF", "docker build -t slim ."], "Build succeeds."),
    step("Compare sizes and layers", "Prove the reduction.", ["docker images | grep -E '^(fat|slim) '", "docker history slim"], "slim is a few MB to ~15MB."),
    step("Run and verify", "Functionality unchanged.", ["docker run -d --name svc -p 18080:8080 slim", "sleep 2; curl -s localhost:18080; echo", "docker exec svc /app 2>&1 | head -1 || true"], "`ok`; no shell exists in the image (hence the exec failure is expected)."),
    step("Add .dockerignore and scan", "Smaller context, fewer CVEs.", ["cd /tmp/gosvc && printf '.git\\n*.md\\nDockerfile*\\n' > .dockerignore", "trivy image --severity HIGH,CRITICAL slim 2>/dev/null | tail -5 || echo 'trivy not installed'"], "Few or no findings on a minimal base."),
    step("Clean up", "Remove containers, images and files.", ["docker rm -f svc; docker rmi fat slim; rm -rf /tmp/gosvc"], "Clean."),
  ],
  answer="The image is large because it ships the Go toolchain and sources. I use a multi-stage build: compile a static binary with CGO_ENABLED=0 and stripped symbols in a builder stage, and copy only the binary into a distroless or scratch final stage, run as non-root, add .dockerignore, order layers for caching, pin base digests and scan. Typical sizes drop from about 1GB to 10-30MB, making pulls and autoscaling much faster.",
  hints=["docker history shows layers.", "Static binary for scratch/distroless.", "Copy only artifacts."],
  mistakes=["Missing CA certificates.", "CGO dependencies in scratch.", "No .dockerignore."],
  follow=["distroless vs alpine?", "BuildKit cache mounts?", "Image signing?"],
  opt_why="Multi-stage separates build from runtime, shrinking size and attack surface.",
  bad_why="Shipping toolchains inflates pulls and CVE exposure.")

E("docker-layer-cache-busting",
  dive=[
    "Docker caches each instruction layer; a layer is reused only if the instruction and all its input files (for COPY/ADD) are unchanged and every earlier layer was cached. Copying the whole source before `npm install` invalidates the install layer on any code change.",
    "Fix ordering: copy only dependency manifests (`package.json`, lockfile) first, install, then copy the source. Use `npm ci`, a `.dockerignore` to keep volatile files out of the context, BuildKit cache mounts (`RUN --mount=type=cache,target=/root/.npm`), and in CI persist the cache (`--cache-from/--cache-to`, registry or GitHub Actions cache).",
    "Verify with `docker build --progress=plain` and look for `CACHED`.",
  ],
  steps=[
    step("Create the slow Dockerfile", "Source copied before install.", ["mkdir -p /tmp/node && cd /tmp/node && printf '{\"name\":\"app\",\"version\":\"1.0.0\",\"dependencies\":{\"left-pad\":\"1.3.0\"}}' > package.json && echo 'console.log(1)' > index.js", "cd /tmp/node && printf 'FROM node:20-alpine\\nWORKDIR /app\\nCOPY . .\\nRUN npm install\\nCMD [\"node\",\"index.js\"]\\n' > Dockerfile.slow", "cd /tmp/node && docker build -f Dockerfile.slow -t slow . 2>&1 | tail -3"], "First build installs dependencies."),
    step("Change one source line and rebuild", "The install layer reruns.", ["cd /tmp/node && echo 'console.log(2)' > index.js && docker build --progress=plain -f Dockerfile.slow -t slow . 2>&1 | grep -E 'CACHED|RUN|COPY'"], "`COPY . .` and `RUN npm install` are not CACHED."),
    step("Reorder the Dockerfile", "Manifests first.", ["cd /tmp/node && printf 'FROM node:20-alpine\\nWORKDIR /app\\nCOPY package*.json ./\\nRUN npm install\\nCOPY . .\\nCMD [\"node\",\"index.js\"]\\n' > Dockerfile && docker build -t fast . 2>&1 | tail -2"], "Built."),
    step("Change source again and rebuild", "Dependencies stay cached.", ["cd /tmp/node && echo 'console.log(3)' > index.js && docker build --progress=plain -t fast . 2>&1 | grep -E 'CACHED|RUN|COPY'"], "`RUN npm install` shows CACHED; only the last COPY reruns."),
    step("Add a cache mount and .dockerignore", "Faster even when dependencies change.", ["cd /tmp/node && printf 'node_modules\\n.git\\n' > .dockerignore", "# RUN --mount=type=cache,target=/root/.npm npm install", "# CI: docker buildx build --cache-from type=gha --cache-to type=gha,mode=max ."], "Cache survives across CI runs."),
    step("Clean up", "Remove images and files.", ["docker rmi slow fast; rm -rf /tmp/node"], "Clean."),
  ],
  answer="Layers are cached only if inputs are unchanged, so copying all source before npm install invalidates the install layer on every change. I copy the dependency manifests and install first, then the source, use .dockerignore and npm ci, add BuildKit cache mounts and persistent CI cache with cache-from/cache-to, and verify with progress=plain that the install step is CACHED.",
  hints=["Order from least to most volatile.", "COPY manifests first.", "Look for CACHED."],
  mistakes=["COPY . . early.", "No .dockerignore.", "No CI cache."],
  follow=["BuildKit cache mounts?", "Multi-stage caching?", "Registry cache?"],
  opt_why="Stable layers first maximize cache hits.",
  bad_why="Volatile inputs early rebuild everything every time.")

E("docker-pid1-signal-handling",
  dive=[
    "`docker stop` (and Kubernetes termination) sends SIGTERM to PID 1 in the container and SIGKILLs after the grace period (10s Docker default, 30s Kubernetes). If PID 1 is `/bin/sh -c 'app'` (shell form CMD), the shell does not forward signals and does not exit, so the app never sees SIGTERM and waits for SIGKILL, dropping in-flight work.",
    "Fixes: use exec form (`CMD [\"app\"]`), or `exec app` at the end of a shell script entrypoint, so the app is PID 1; handle SIGTERM in the app (drain connections, flush); use a tiny init (`docker run --init`, tini, dumb-init) when the app spawns children or does not reap zombies. PID 1 has special signal semantics (no default handlers), so the app must install handlers.",
    "In Kubernetes tune `terminationGracePeriodSeconds`, add a preStop delay and verify exit code (0 or 143 vs 137).",
  ],
  steps=[
    step("Create an app that handles SIGTERM, run it in shell form", "The shell swallows the signal.", ["mkdir -p /tmp/sig && cd /tmp/sig && printf '#!/bin/sh\\ntrap \"echo got SIGTERM; exit 0\" TERM\\necho started\\nwhile true; do sleep 1; done\\n' > app.sh && chmod +x app.sh", "cd /tmp/sig && printf 'FROM alpine:3.20\\nCOPY app.sh /app.sh\\nCMD /app.sh\\n' > Dockerfile.shell && docker build -f Dockerfile.shell -t sig-shell .", "docker run -d --name sig sig-shell", "docker exec sig ps -ef"], "PID 1 is `/bin/sh -c /app.sh`."),
    step("Stop it and measure", "Takes the full timeout, then SIGKILL.", ["time docker stop sig", "docker inspect sig --format '{{.State.ExitCode}}'", "docker logs sig | tail -2"], "About 10 seconds, exit code 137, no `got SIGTERM`."),
    step("Use exec form", "The script becomes PID 1.", ["cd /tmp/sig && printf 'FROM alpine:3.20\\nCOPY app.sh /app.sh\\nCMD [\"/app.sh\"]\\n' > Dockerfile && docker build -t sig-exec .", "docker rm sig; docker run -d --name sig sig-exec", "docker exec sig ps -ef", "time docker stop sig", "docker inspect sig --format '{{.State.ExitCode}}'", "docker logs sig | tail -2"], "Stops in about 1 second, exit 0, `got SIGTERM`."),
    step("Use an init process for apps that spawn children", "Reaps zombies and forwards signals.", ["docker rm sig; docker run -d --init --name sig sig-shell", "docker exec sig ps -ef", "time docker stop sig"], "tini as PID 1 forwards the signal to the process tree."),
    step("Kubernetes equivalent", "Grace period and preStop.", ["# spec.terminationGracePeriodSeconds: 30", "# lifecycle.preStop.exec.command: [sh, -c, 'sleep 5']  # let endpoints drain", "# verify: kubectl get pod -o jsonpath='{.status.containerStatuses[0].lastState.terminated.exitCode}'"], "Exit 0/143 means graceful; 137 means SIGKILL after timeout."),
    step("Clean up", "Remove containers and images.", ["docker rm -f sig; docker rmi sig-shell sig-exec; rm -rf /tmp/sig"], "Clean."),
  ],
  answer="The shell-form CMD makes /bin/sh PID 1, which does not forward SIGTERM, so the app is SIGKILLed after the grace period. I use exec form or exec in the entrypoint so the app is PID 1 and handles SIGTERM to drain and exit, or run a tiny init like tini with --init when children exist, and in Kubernetes set an appropriate terminationGracePeriodSeconds and preStop delay, verifying exit codes 0/143 rather than 137.",
  hints=["Check PID 1.", "Exec form.", "Exit code 137 means killed."],
  mistakes=["Shell-form CMD.", "No signal handler.", "Grace period shorter than drain time."],
  follow=["tini?", "Zombie reaping?", "preStop hooks?"],
  opt_why="The app receives SIGTERM directly and can shut down gracefully.",
  bad_why="Lost signals mean forced kills and dropped work.")

E("devops-12factor-config",
  dive=[
    "Build once, deploy many: the same immutable image (identified by digest) is promoted through dev, staging and prod; only configuration differs. Rebuilding per environment means you test a different artifact than you ship, invites drift and slows delivery.",
    "Inject configuration at runtime: environment variables, ConfigMaps, Secrets (ideally from an external manager), feature flags, per-environment values files (Helm) or overlays (Kustomize). Keep config out of the image and out of code; keep secrets out of Git.",
    "Verify by comparing image digests across environments; promotion should change pointers (tags/digests in GitOps), not rebuild. Sign images and use SBOMs, and test config validity at startup.",
  ],
  steps=[
    step("Build one image and record the digest", "The artifact identity.", ["docker build -t registry.example.com/app:1.4.2 .", "docker push registry.example.com/app:1.4.2", "docker inspect --format '{{index .RepoDigests 0}}' registry.example.com/app:1.4.2"], "An immutable `sha256:` digest."),
    step("Run the same image with different config", "Environment variables per environment.", ["docker run --rm -e APP_ENV=dev -e DB_URL=postgres://dev-db/app registry.example.com/app@sha256:<digest>", "docker run --rm -e APP_ENV=prod -e DB_URL=postgres://prod-db/app registry.example.com/app@sha256:<digest>"], "Same artifact, different behavior from config only."),
    step("On Kubernetes use ConfigMaps and Secrets per environment", "Kustomize overlays or Helm values.", ["kubectl kustomize overlays/staging | grep -E 'image:|configMap'", "kubectl kustomize overlays/prod | grep -E 'image:|configMap'"], "Same image digest; different config objects."),
    step("Prove promotion does not rebuild", "Compare what runs in each environment.", ["kubectl --context staging get deploy app -o jsonpath='{.spec.template.spec.containers[0].image}{\"\\n\"}'", "kubectl --context prod get deploy app -o jsonpath='{.spec.template.spec.containers[0].image}{\"\\n\"}'"], "Identical digests."),
    step("Keep secrets out of images and Git", "Use a secret manager.", ["# External Secrets Operator / Vault / cloud secret manager syncs into Secrets at runtime", "docker history --no-trunc registry.example.com/app:1.4.2 | grep -i -E 'password|secret' || echo clean"], "No secrets in layers."),
  ],
  answer="No: build once and promote the same immutable image, identified by digest, through every environment, and inject configuration at runtime through environment variables, ConfigMaps, Secrets from a secret manager, feature flags and per-environment values or overlays. Rebuilding per environment means testing a different artifact from what ships and causes drift. I verify by comparing digests across environments, and keep secrets out of images and Git.",
  hints=["One artifact, many configs.", "Compare digests.", "Config outside the image."],
  mistakes=["Per-environment Dockerfiles.", "Baking secrets.", "Mutable tags like latest."],
  follow=["Digest pinning?", "Feature flags?", "Config validation at startup?"],
  opt_why="Promoting one tested artifact removes a class of environment drift.",
  bad_why="Per-environment builds ship untested artifacts.")

E("gitops-argocd-outofsync-loop",
  dive=[
    "Argo CD compares the live object with the manifest rendered from Git. If another controller keeps changing a field Git also defines, the app flips OutOfSync after each sync. A classic case: an HPA changes `spec.replicas` while the Deployment manifest in Git sets `replicas: 3`; each sync resets it and the HPA changes it again.",
    "Fix by making one owner: remove `replicas` from the manifest when an HPA manages it, or tell Argo to ignore the field with `ignoreDifferences` (and `RespectIgnoreDifferences=true` sync option) for that jsonPointer. The same pattern applies to mutating webhooks (injected sidecars), defaulted fields, and operators that rewrite status/annotations.",
    "Diagnose with `argocd app diff`, `kubectl get hpa`, and `kubectl get -o yaml` managedFields to see who writes the field. Avoid disabling auto-sync/self-heal as a fix.",
  ],
  steps=[
    step("See the diff and who owns the field", "The diff names the field and values.", ["argocd app diff web", "kubectl get hpa web -o wide", "kubectl get deploy web -o jsonpath='{.metadata.managedFields[*].manager}{\"\\n\"}'"], "Diff on `spec.replicas`; an HPA exists; two managers write the Deployment."),
    step("Confirm the flip-flop", "Watch replicas change.", ["kubectl get deploy web -w --request-timeout=60s", "argocd app get web | grep -E 'Sync Status|Health'"], "Replicas change between Git's value and the HPA's; app OutOfSync."),
    step("Fix option 1: remove replicas from the manifest", "The HPA owns it.", ["# in Git: delete spec.replicas from deployment.yaml (keep the HPA)", "git commit -am 'let HPA own replicas' && git push", "argocd app sync web"], "Sync stays Synced."),
    step("Fix option 2: ignoreDifferences", "When you cannot change the manifest.", ["kubectl -n argocd patch app web --type=merge -p '{\"spec\":{\"ignoreDifferences\":[{\"group\":\"apps\",\"kind\":\"Deployment\",\"jsonPointers\":[\"/spec/replicas\"]}],\"syncPolicy\":{\"syncOptions\":[\"RespectIgnoreDifferences=true\"]}}}'", "argocd app get web | grep 'Sync Status'"], "Synced, with the field ignored."),
    step("Verify stability", "No further flips.", ["sleep 120; argocd app get web | grep -E 'Sync Status|Health'", "kubectl get hpa web"], "Synced/Healthy and the HPA scales freely."),
  ],
  answer="Something else is mutating a field that Git also defines, here an HPA changing replicas. I use argocd app diff and managedFields to identify the competing writer, then give the field a single owner: remove replicas from the manifest when an HPA manages it, or configure ignoreDifferences with RespectIgnoreDifferences for fields owned by controllers or webhooks, rather than turning off auto-sync or self-heal, and verify the app stays Synced.",
  hints=["Read the diff.", "Who else writes it?", "One owner per field."],
  mistakes=["Disabling self-heal.", "Hard-coding replicas with an HPA.", "Ignoring whole resources."],
  follow=["Server-side apply in Argo?", "Webhook-injected fields?", "Resource tracking methods?"],
  opt_why="Single ownership of each field ends the flip-flop while keeping GitOps enforcement.",
  bad_why="Disabling self-heal hides drift and loses GitOps guarantees.")

E("helm-upgrade-failed-pending",
  dive=[
    "Helm stores release state in Secrets (`sh.helm.release.v1.<name>.vN`) with status. If an upgrade is killed (CI timeout), the latest revision stays `pending-upgrade`, and later operations fail with `another operation (install/upgrade/rollback) is in progress` because Helm treats it as locked.",
    "Safe recovery: confirm no Helm process is still running; inspect `helm history`; first try `helm rollback <release> <last-good-revision>`. If the stuck revision blocks rollback, delete only the pending revision's Secret (`kubectl delete secret sh.helm.release.v1.<name>.v<N>`) after checking it is the pending one, then re-run upgrade. Understand what the interrupted upgrade already changed in the cluster.",
    "Prevent recurrence with `--atomic --timeout`, CI job timeouts longer than the Helm timeout, single concurrency per release, and `helm upgrade --install`.",
  ],
  steps=[
    step("Inspect history and the lock", "Find the pending revision.", ["helm history demo", "kubectl get secrets -l owner=helm,name=demo --sort-by=.metadata.creationTimestamp", "helm status demo"], "A latest revision with status `pending-upgrade`."),
    step("Make sure nothing is still running", "Do not remove state under a live operation.", ["ps aux | grep '[h]elm'", "kubectl get pods -A | grep -i helm"], "No running Helm process or hook Pod for this release."),
    step("Try the supported fix first: rollback", "Rollback to the last deployed revision.", ["helm rollback demo <last-good-revision> --wait --timeout 5m", "helm history demo | tail -3"], "A new revision `deployed` (rollback)."),
    step("If rollback is blocked, remove only the pending revision record", "Check the status label before deleting.", ["kubectl get secret sh.helm.release.v1.demo.v<N> -o jsonpath='{.metadata.labels.status}{\"\\n\"}'", "kubectl delete secret sh.helm.release.v1.demo.v<N>", "helm history demo | tail -3"], "Label `pending-upgrade`; after deleting, history shows the previous revision as latest."),
    step("Re-run the upgrade safely", "Atomic with a timeout.", ["helm upgrade --install demo ./chart --atomic --timeout 5m --wait", "helm status demo"], "`deployed`; failures roll back automatically."),
    step("Prevent recurrence in CI", "Avoid orphaned operations.", ["# CI job timeout > helm --timeout", "# serialize deployments per release (concurrency group)", "# alert on releases stuck in pending-*"], "No more locked releases."),
  ],
  answer="A killed upgrade leaves the release revision in pending-upgrade, which Helm treats as an operation in progress. I verify no Helm process is running, read helm history, try helm rollback to the last good revision, and only if that is blocked delete the pending revision's release Secret after checking its status label, then re-run upgrade --install with --atomic and a timeout. In CI I align job timeouts, serialize deployments per release and alert on pending releases.",
  hints=["helm history.", "Rollback first.", "Delete only the pending Secret."],
  mistakes=["Deleting all release Secrets.", "Running while an operation is live.", "No --atomic."],
  follow=["Helm release storage?", "Hooks and failures?", "helm diff plugin?"],
  opt_why="Supported rollback first and minimal state surgery second keeps history and safety.",
  bad_why="Deleting release state indiscriminately orphans resources.")
