"""Usage: python3 scripts/gen_devops_questions.py internal/questions/starter

Generate KubeLab v1.0.0 question packages for the expanded DevOps/Kubernetes library.

Each entry captures: the scenario, how to reproduce it with real commands, how to investigate,
the correct approach (and why), the bad approach (and why), the root cause, fix commands and
verification commands. Output goes to internal/questions/starter/<id>.json.
"""
import json
import os
import sys

OUT = sys.argv[1]
Q = []


def q(id, title, type, diff, colls, tags, desc, symptoms, repro, investigate, good, good_why, bad, bad_why, root, fix, verify, hints, manifests=None, minutes=15, domains=None, source="interview"):
    Q.append(dict(id=id, title=title, type=type, diff=diff, colls=colls, tags=tags, desc=desc, symptoms=symptoms, repro=repro,
                  investigate=investigate, good=good, good_why=good_why, bad=bad, bad_why=bad_why, root=root, fix=fix,
                  verify=verify, hints=hints, manifests=manifests or [], minutes=minutes, domains=domains or {}, source=source))


def m(obj):
    return json.dumps(obj, separators=(",", ":"))


def deploy(name, image, port=None, extra=None, replicas=1, labels=None, container_extra=None):
    labels = labels or {"app": name}
    c = {"name": name, "image": image}
    if port:
        c["ports"] = [{"containerPort": port}]
    if container_extra:
        c.update(container_extra)
    spec = {"containers": [c], "terminationGracePeriodSeconds": 1}
    if extra:
        spec.update(extra)
    return m({"apiVersion": "apps/v1", "kind": "Deployment", "metadata": {"name": name},
              "spec": {"replicas": replicas, "selector": {"matchLabels": labels}, "template": {"metadata": {"labels": labels}, "spec": spec}}})


def svc(name, selector, port, target):
    return m({"apiVersion": "v1", "kind": "Service", "metadata": {"name": name}, "spec": {"selector": selector, "ports": [{"port": port, "targetPort": target}]}})


NS = "kubectl create namespace kl-lab && kubectl config set-context --current --namespace kl-lab"

# ---------------------------------------------------------------- Kubernetes: workloads & scheduling
q("k8s-crashloop-missing-configmap-key", "Pod stuck in CreateContainerConfigError after a config change", "troubleshooting", "beginner",
  ["cka", "ckad", "production-troubleshooting"], ["kubernetes", "configmap", "troubleshooting"],
  "A Deployment that reads an environment variable from a ConfigMap key stopped starting after someone renamed the key. Pods never reach Running. Find the cause and fix it without deleting the Deployment.",
  ["Pod status CreateContainerConfigError.", "Events say: couldn't find key LOG_LEVEL in ConfigMap."],
  [NS, "kubectl create configmap app-config --from-literal=log_level=debug",
   "kubectl create deployment api --image=busybox:1.36 -- sh -c 'echo $LOG_LEVEL; sleep 3600'",
   "kubectl set env deployment/api --from=configmap/app-config --keys=LOG_LEVEL 2>/dev/null || kubectl patch deployment api --type=json -p '[{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/env\",\"value\":[{\"name\":\"LOG_LEVEL\",\"valueFrom\":{\"configMapKeyRef\":{\"name\":\"app-config\",\"key\":\"LOG_LEVEL\"}}}]}]'"],
  ["kubectl get pods", "kubectl describe pod -l app=api | sed -n '/Events/,$p'", "kubectl get configmap app-config -o yaml"],
  ["Read the Pod events first: they name the missing key.", "Compare the key referenced in the Pod spec with keys in the ConfigMap.", "Fix whichever side is wrong (add the key or correct the reference) and let the Deployment roll."],
  "Events point at the exact missing key, so you change one object and the controller recovers on its own.",
  ["Delete the Pod repeatedly hoping it starts.", "Mark the reference optional: true to make the error disappear."],
  "Deleting Pods recreates the same broken spec. Making the key optional hides a real misconfiguration: the app starts with an empty value and fails later in a harder-to-debug way.",
  "ConfigMap keys are case-sensitive. The Pod references LOG_LEVEL, but the ConfigMap only has log_level, so the kubelet cannot build the container environment.",
  ["kubectl patch configmap app-config --type merge -p '{\"data\":{\"LOG_LEVEL\":\"debug\"}}'", "kubectl rollout restart deployment/api"],
  ["kubectl rollout status deployment/api", "kubectl logs deploy/api | head -1   # prints: debug"],
  ["CreateContainerConfigError is about building the container config, not the image.", "kubectl describe pod shows the missing key name."],
  domains={"cka": "Troubleshooting", "ckad": "Application Environment, Configuration and Security"})

q("k8s-oomkilled-memory-limit", "Container restarts with OOMKilled under load", "troubleshooting", "intermediate",
  ["cka", "ckad", "production-troubleshooting", "interview"], ["kubernetes", "resources", "oom", "troubleshooting"],
  "A worker Pod restarts every few minutes. Logs end abruptly with no stack trace. Prove the cause and choose a correct fix.",
  ["RESTARTS counter keeps increasing.", "Last State: Terminated, Reason: OOMKilled, Exit Code: 137."],
  [NS, "kubectl apply -f scenario.yaml   # the manifest below allocates more memory than its limit", "kubectl get pods -w"],
  ["kubectl get pod -l app=hog -o jsonpath='{.items[0].status.containerStatuses[0].lastState}'", "kubectl describe pod -l app=hog | grep -A5 'Last State'", "kubectl top pod   # needs metrics-server"],
  ["Confirm OOMKilled (exit 137) in lastState.", "Measure real usage (kubectl top, or app metrics) under normal load.", "Set memory request close to steady-state use and limit with headroom; or fix the leak if usage grows without bound."],
  "Exit code 137 plus OOMKilled is definitive evidence. Sizing from measurements keeps scheduling accurate and avoids wasting node memory.",
  ["Remove the memory limit entirely.", "Raise the limit to a huge value like 8Gi without measuring.", "Add more replicas."],
  "Without a limit a leaking Pod can starve the node and trigger node-level eviction of unrelated Pods. Oversized limits hide leaks. More replicas each OOM the same way.",
  "The container allocates ~150Mi while its memory limit is 64Mi. The kernel cgroup OOM killer terminates the process (SIGKILL, exit 137).",
  ["kubectl set resources deployment/hog --requests=memory=160Mi --limits=memory=256Mi"],
  ["kubectl rollout status deployment/hog", "kubectl get pods -l app=hog   # RESTARTS stays 0"],
  ["Exit code 137 = 128 + 9 (SIGKILL).", "Requests are for scheduling, limits are enforced by the kernel."],
  manifests=[deploy("hog", "polinux/stress:1.0.4", container_extra={"command": ["stress"], "args": ["--vm", "1", "--vm-bytes", "150M", "--vm-hang", "1"], "resources": {"requests": {"memory": "32Mi"}, "limits": {"memory": "64Mi"}}})],
  domains={"cka": "Troubleshooting", "ckad": "Application Environment, Configuration and Security"})

q("k8s-imagepullbackoff-private-registry", "ImagePullBackOff for an image in a private registry", "troubleshooting", "beginner",
  ["cka", "ckad", "interview"], ["kubernetes", "images", "secrets", "troubleshooting"],
  "A new Deployment points at an image in a private registry. Pods show ImagePullBackOff. Explain how you diagnose and fix this safely.",
  ["Pod status ErrImagePull then ImagePullBackOff.", "Events: pull access denied / unauthorized / manifest unknown."],
  [NS, "kubectl create deployment private --image=ghcr.io/example/does-not-exist:1.0", "kubectl get pods -w"],
  ["kubectl describe pod -l app=private | sed -n '/Events/,$p'", "kubectl get deploy private -o jsonpath='{.spec.template.spec.imagePullSecrets}'"],
  ["Read the exact pull error: 'not found' means wrong name/tag, 'unauthorized' means credentials.", "For credentials: create a docker-registry Secret and reference it via imagePullSecrets (or attach it to the ServiceAccount).", "Pin images by tag or digest; never rely on :latest."],
  "The event message separates typo problems from auth problems, so you fix the right thing the first time.",
  ["Make the registry repository public.", "Log in with docker on each node manually.", "Set imagePullPolicy: Never."],
  "Making images public leaks code. Node-level docker login does not survive node replacement and is invisible to Kubernetes. Never requires the image to be pre-loaded and fails on every new node.",
  "The kubelet cannot pull the image: either the reference is wrong or no imagePullSecret grants access to the registry.",
  ["kubectl create secret docker-registry regcred --docker-server=ghcr.io --docker-username=USER --docker-password=TOKEN",
   "kubectl patch serviceaccount default -p '{\"imagePullSecrets\":[{\"name\":\"regcred\"}]}'",
   "kubectl set image deployment/private does-not-exist=ghcr.io/ORG/IMAGE:TAG"],
  ["kubectl rollout status deployment/private", "kubectl get pods -l app=private"],
  ["ErrImagePull is the first failure, ImagePullBackOff the retry delay.", "imagePullSecrets can live on the ServiceAccount."],
  domains={"cka": "Troubleshooting", "ckad": "Application Environment, Configuration and Security"})

q("k8s-pending-insufficient-cpu", "Pods Pending with 'Insufficient cpu'", "troubleshooting", "intermediate",
  ["cka", "production-troubleshooting", "interview"], ["kubernetes", "scheduling", "resources"],
  "After a release, half the replicas stay Pending. Nodes look mostly idle in monitoring. Why can the scheduler not place them?",
  ["Pods Pending.", "Event: 0/3 nodes are available: 3 Insufficient cpu."],
  [NS, "kubectl create deployment big --image=nginx:1.27-alpine --replicas=4", "kubectl set resources deployment/big --requests=cpu=3", "kubectl get pods"],
  ["kubectl describe pod -l app=big | grep -A3 Events", "kubectl describe nodes | grep -A8 'Allocated resources'", "kubectl get pods -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,CPU:.spec.containers[*].resources.requests.cpu"],
  ["Compare requested CPU to node allocatable (not to actual usage).", "Right-size requests from real usage, or add capacity / enable cluster-autoscaler."],
  "The scheduler places by requests, not live usage. Looking at 'Allocated resources' explains why idle-looking nodes are full.",
  ["Remove all requests so Pods schedule.", "Delete other teams' Pods to make space."],
  "No requests means BestEffort QoS: first to be evicted and no scheduling guarantees, causing noisy-neighbour outages. Deleting others' Pods causes incidents elsewhere.",
  "Each Pod requests 3 CPU. Allocatable minus already-requested CPU on every node is below 3, so the Pod does not fit, even though actual CPU usage is low.",
  ["kubectl set resources deployment/big --requests=cpu=100m --limits=cpu=500m"],
  ["kubectl get pods -l app=big   # all Running"],
  ["Monitoring shows usage; the scheduler uses requests.", "Check kubectl describe node -> Allocated resources."],
  domains={"cka": "Workloads & Scheduling"})

q("k8s-readiness-vs-liveness-restart-loop", "Liveness probe kills a slow-starting app", "troubleshooting", "intermediate",
  ["ckad", "production-troubleshooting", "interview"], ["kubernetes", "probes", "troubleshooting"],
  "A Java service takes ~60s to start. After adding a liveness probe, it never becomes ready and restarts forever. Fix it the right way.",
  ["Restart count climbs every ~30s.", "Events: Liveness probe failed: connection refused; Container will be restarted."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl get pods -w"],
  ["kubectl describe pod -l app=slow | sed -n '/Liveness/,/Events/p'", "kubectl get events --field-selector reason=Unhealthy"],
  ["Add a startupProbe with failureThreshold * periodSeconds above worst-case startup time.", "Keep liveness cheap and only for deadlock detection; use readiness for traffic gating."],
  "startupProbe disables liveness until the app has started once, so slow starts are tolerated without weakening deadlock detection later.",
  ["Remove the liveness probe.", "Set initialDelaySeconds: 300 on liveness."],
  "Removing liveness loses deadlock recovery. A huge initialDelay delays detection of real hangs after every restart and still breaks if startup gets slower.",
  "Liveness starts checking after 5s with failureThreshold 3 and period 5s: the kubelet kills the container at ~20s, before the app (sleeping 45s) listens.",
  ["kubectl patch deployment slow --type=json -p '[{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/startupProbe\",\"value\":{\"tcpSocket\":{\"port\":80},\"periodSeconds\":5,\"failureThreshold\":24}}]'"],
  ["kubectl rollout status deployment/slow --timeout=180s", "kubectl get pods -l app=slow   # RESTARTS 0"],
  ["startupProbe exists exactly for this case.", "failureThreshold x periodSeconds = startup budget."],
  manifests=[deploy("slow", "nginx:1.27-alpine", 80, container_extra={"command": ["sh", "-c", "sleep 45; exec nginx -g 'daemon off;'"], "livenessProbe": {"tcpSocket": {"port": 80}, "initialDelaySeconds": 5, "periodSeconds": 5, "failureThreshold": 3}})],
  domains={"ckad": "Application Observability and Maintenance"})

q("k8s-selector-label-mismatch-no-endpoints", "Service has no endpoints after a label refactor", "troubleshooting", "beginner",
  ["cka", "ckad", "http-errors-502-503-504"], ["kubernetes", "services", "labels", "503"],
  "Ingress returns 503 for a service. Pods are Running and Ready. Find out why the Service routes nowhere.",
  ["kubectl get endpoints shows <none>.", "Ingress controller logs: no endpoints for service."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl get endpoints shop"],
  ["kubectl get svc shop -o jsonpath='{.spec.selector}'", "kubectl get pods --show-labels", "kubectl get endpointslices -l kubernetes.io/service-name=shop"],
  ["Compare Service selector with Pod labels.", "Change the Service selector (cheap, no Pod restart) to match the Pods' labels."],
  "Selector mismatch is the #1 cause of empty endpoints; comparing two label sets proves it in seconds.",
  ["Restart the ingress controller.", "Recreate the Deployment."],
  "Neither changes the selector, so endpoints stay empty. Restarting shared ingress affects every app.",
  "The Service selects app=shop but Pods were relabeled to app.kubernetes.io/name=shop.",
  ["kubectl patch svc shop --type merge -p '{\"spec\":{\"selector\":{\"app\":null,\"app.kubernetes.io/name\":\"shop\"}}}'"],
  ["kubectl get endpoints shop   # shows Pod IP:80"],
  ["Empty endpoints = selector or readiness problem.", "kubectl get pods -l <selector> must return the Pods."],
  manifests=[deploy("shop", "nginx:1.27-alpine", 80, labels={"app.kubernetes.io/name": "shop"}), svc("shop", {"app": "shop"}, 80, 80)],
  domains={"cka": "Services & Networking", "ckad": "Services and Networking"})

q("k8s-dns-ndots-latency", "Slow external DNS lookups from Pods (ndots:5)", "interview", "advanced",
  ["cka", "interview", "production-troubleshooting"], ["kubernetes", "dns", "coredns", "performance"],
  "An app calling api.stripe.com sees 50-100 ms extra latency per request, and CoreDNS QPS is 5x higher than expected. Explain the cause and the fix.",
  ["CoreDNS logs show NXDOMAIN for api.stripe.com.<ns>.svc.cluster.local, api.stripe.com.svc.cluster.local, ...", "High CoreDNS CPU."],
  [NS, "kubectl run dnsutil --image=registry.k8s.io/e2e-test-images/jessie-dnsutils:1.3 --command -- sleep 3600", "kubectl exec dnsutil -- cat /etc/resolv.conf"],
  ["kubectl exec dnsutil -- cat /etc/resolv.conf   # options ndots:5", "kubectl -n kube-system logs -l k8s-app=kube-dns | grep NXDOMAIN | head"],
  ["Names with fewer than 5 dots are first tried with every search domain. Use FQDN with trailing dot (api.stripe.com.) or set dnsConfig ndots: 2 for that workload.", "Consider NodeLocal DNSCache for cluster-wide relief."],
  "Targets the real multiplier (search-list expansion) and keeps cluster-internal short names working.",
  ["Scale CoreDNS to 20 replicas.", "Hardcode IPs in /etc/hosts."],
  "Scaling treats the symptom: every lookup still makes 4-5 wasted queries. Hardcoded IPs break when providers rotate addresses.",
  "Kubernetes sets ndots:5 and 3+ search domains, so each external lookup triggers multiple NXDOMAIN queries before the absolute query.",
  ["kubectl patch deployment APP -p '{\"spec\":{\"template\":{\"spec\":{\"dnsConfig\":{\"options\":[{\"name\":\"ndots\",\"value\":\"2\"}]}}}}}'"],
  ["kubectl exec POD -- cat /etc/resolv.conf   # ndots:2", "Watch CoreDNS NXDOMAIN rate drop."],
  ["Look at /etc/resolv.conf inside a Pod.", "A trailing dot makes a name fully qualified."],
  domains={"cka": "Services & Networking"})

q("k8s-pvc-pending-wrong-accessmode", "PVC Pending: ReadWriteMany on a block storage class", "troubleshooting", "intermediate",
  ["cka", "interview"], ["kubernetes", "storage", "pvc"],
  "A team asks for a shared volume for 3 replicas. Their PVC requests ReadWriteMany on the default (EBS/disk) StorageClass and stays Pending. Explain and fix.",
  ["PVC Pending.", "Events: failed to provision volume ... access mode RWX not supported."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl get pvc shared"],
  ["kubectl describe pvc shared", "kubectl get storageclass", "kubectl get csidrivers"],
  ["Block devices (EBS, PD, local-path) support RWO only. Use a file-based class (EFS, Filestore, NFS, CephFS) for RWX, or redesign: object storage, or a StatefulSet with one RWO PVC per replica."],
  "Matches access mode to what the storage backend can actually do.",
  ["Change to RWO and keep 3 replicas sharing it.", "Use hostPath."],
  "RWO mounts on one node only: replicas on other nodes get stuck ContainerCreating (Multi-Attach error). hostPath ties data to one node and is a security risk.",
  "The provisioner cannot create an RWX volume on a block storage backend.",
  ["kubectl delete pvc shared", "# recreate with storageClassName: efs-sc (RWX) or switch to a StatefulSet volumeClaimTemplate (RWO per replica)"],
  ["kubectl get pvc   # Bound"],
  ["Check storage class provisioner capabilities.", "RWO = one node, not one Pod."],
  manifests=[m({"apiVersion": "v1", "kind": "PersistentVolumeClaim", "metadata": {"name": "shared"}, "spec": {"accessModes": ["ReadWriteMany"], "resources": {"requests": {"storage": "1Gi"}}}})],
  domains={"cka": "Storage"})

q("k8s-rolling-update-zero-downtime", "Rolling update drops requests (no preStop, no readiness)", "interview", "advanced",
  ["ckad", "interview", "production-troubleshooting"], ["kubernetes", "deployments", "rollout", "502"],
  "During every deploy, clients see a burst of 502s for a few seconds. How do you make rolling updates truly zero-downtime?",
  ["502/connection reset spikes exactly during rollouts.", "Pods terminate while still listed as endpoints."],
  [NS, "kubectl create deployment web --image=nginx:1.26-alpine --replicas=3 --port=80", "kubectl expose deployment web --port=80",
   "kubectl run load --image=curlimages/curl:8.12.1 --command -- sh -c 'while true; do curl -s -o /dev/null -w \"%{http_code}\\n\" http://web; done'",
   "kubectl set image deployment/web nginx=nginx:1.27-alpine && kubectl logs -f load | grep -v 200"],
  ["kubectl get deploy web -o jsonpath='{.spec.strategy}'", "kubectl get deploy web -o jsonpath='{.spec.template.spec.containers[0].readinessProbe}'"],
  ["Add a readinessProbe so new Pods only get traffic when ready.", "Add preStop: sleep 5-10 so the Pod keeps serving while endpoints/kube-proxy/LB deregister it.", "Set maxUnavailable: 0, maxSurge: 1; make the app handle SIGTERM gracefully; add a PDB."],
  "Endpoint removal is asynchronous to SIGTERM. A short preStop delay closes that race; readiness closes the startup race.",
  ["Use strategy Recreate.", "Deploy at night."],
  "Recreate guarantees downtime. Night deploys hide the bug instead of fixing it.",
  "Without readiness, Pods receive traffic before listening; without preStop, kube-proxy and load balancers still route to Pods that already received SIGTERM.",
  ["kubectl patch deployment web --type=json -p '[{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/readinessProbe\",\"value\":{\"httpGet\":{\"path\":\"/\",\"port\":80},\"periodSeconds\":2}},{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/lifecycle\",\"value\":{\"preStop\":{\"exec\":{\"command\":[\"sleep\",\"5\"]}}}}]'",
   "kubectl patch deployment web -p '{\"spec\":{\"strategy\":{\"rollingUpdate\":{\"maxUnavailable\":0,\"maxSurge\":1}}}}'"],
  ["kubectl set image deployment/web nginx=nginx:1.26-alpine; kubectl logs load --since=60s | grep -vc 200   # 0"],
  ["Termination and endpoint removal happen in parallel.", "terminationGracePeriodSeconds must exceed preStop + shutdown time."],
  domains={"ckad": "Application Deployment"})

q("k8s-hpa-unknown-metrics", "HPA shows <unknown> targets and never scales", "troubleshooting", "intermediate",
  ["cka", "ckad", "interview"], ["kubernetes", "hpa", "autoscaling", "metrics"],
  "An HPA targeting 70% CPU never scales. kubectl get hpa shows TARGETS <unknown>/70%. Fix it.",
  ["TARGETS <unknown>/70%.", "Events: failed to get cpu utilization: missing request for cpu."],
  [NS, "kubectl create deployment cpu --image=nginx:1.27-alpine", "kubectl autoscale deployment cpu --cpu-percent=70 --min=1 --max=5", "kubectl get hpa"],
  ["kubectl describe hpa cpu", "kubectl get apiservice v1beta1.metrics.k8s.io", "kubectl top pods"],
  ["Check metrics-server is installed and the APIService is Available.", "Set CPU requests on the target containers: utilization is computed as usage/request."],
  "These are the two prerequisites for resource-based HPA; describe hpa tells you which one is missing.",
  ["Switch to a fixed replica count of 10.", "Restart the HPA object."],
  "Fixed over-provisioning wastes money and still fails at peak. Recreating the HPA changes nothing about missing metrics or requests.",
  "Utilization percent needs a CPU request as the denominator, and metrics-server as the data source.",
  ["kubectl set resources deployment/cpu --requests=cpu=100m", "# if metrics API is missing: kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml"],
  ["kubectl get hpa cpu   # TARGETS 0%/70%"],
  ["Utilization = usage / request.", "kubectl top must work first."],
  domains={"cka": "Workloads & Scheduling", "ckad": "Application Deployment"})

q("k8s-pdb-blocks-drain", "kubectl drain hangs forever because of a PodDisruptionBudget", "troubleshooting", "intermediate",
  ["cka", "production-troubleshooting"], ["kubernetes", "pdb", "maintenance"],
  "Node maintenance is blocked: drain loops with 'Cannot evict pod as it would violate the pod's disruption budget'. Resolve it safely.",
  ["drain repeatedly retries eviction.", "PDB ALLOWED DISRUPTIONS = 0."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl get pdb"],
  ["kubectl get pdb db -o wide", "kubectl get deploy db"],
  ["A PDB with minAvailable equal to replicas (here 1 of 1) can never allow eviction. Scale the workload to 2+ replicas (spread across nodes) so one can move, or adjust the PDB to a value that tolerates one disruption."],
  "Keeps the availability guarantee meaningful while making maintenance possible.",
  ["kubectl drain --disable-eviction / delete the PDB / force-delete Pods."],
  "Bypassing the PDB defeats its purpose and can take the only replica of a critical service down mid-traffic.",
  "minAvailable: 1 with replicas: 1 leaves zero allowed disruptions.",
  ["kubectl scale deployment db --replicas=2", "kubectl get pdb db   # ALLOWED DISRUPTIONS 1"],
  ["kubectl drain NODE --ignore-daemonsets --delete-emptydir-data   # completes"],
  ["ALLOWED DISRUPTIONS column tells you everything.", "Single-replica + PDB = undrainable."],
  manifests=[deploy("db", "nginx:1.27-alpine", 80), m({"apiVersion": "policy/v1", "kind": "PodDisruptionBudget", "metadata": {"name": "db"}, "spec": {"minAvailable": 1, "selector": {"matchLabels": {"app": "db"}}}})],
  domains={"cka": "Cluster Architecture, Installation & Configuration"})

q("k8s-networkpolicy-default-deny-dns", "Default-deny egress NetworkPolicy breaks DNS", "troubleshooting", "advanced",
  ["cka", "cks", "production-troubleshooting"], ["kubernetes", "networkpolicy", "dns", "security"],
  "After applying a default-deny egress policy plus an allow rule to the database, the app cannot connect to db:5432 by name, though the IP works.",
  ["nslookup db times out.", "Connecting by Pod IP on 5432 works."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl exec deploy/app -- nslookup db"],
  ["kubectl get networkpolicy -o yaml", "kubectl exec deploy/app -- cat /etc/resolv.conf"],
  ["Egress default-deny also blocks DNS to kube-dns. Add an egress rule to kube-system Pods labeled k8s-app=kube-dns on UDP and TCP 53."],
  "Explicit, minimal allow keeps the zero-trust posture while restoring name resolution.",
  ["Delete the default-deny policy.", "Allow all egress to 0.0.0.0/0."],
  "Both throw away the security control instead of completing it.",
  "Name resolution is egress traffic to CoreDNS; the policy does not allow port 53.",
  ["kubectl apply -f - <<'EOF'\napiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata: {name: allow-dns}\nspec:\n  podSelector: {}\n  policyTypes: [Egress]\n  egress:\n  - to:\n    - namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: kube-system}}\n      podSelector: {matchLabels: {k8s-app: kube-dns}}\n    ports: [{protocol: UDP, port: 53}, {protocol: TCP, port: 53}]\nEOF"],
  ["kubectl exec deploy/app -- nslookup db"],
  ["Requires a CNI that enforces NetworkPolicy (Calico, Cilium).", "DNS uses UDP and TCP 53."],
  manifests=[deploy("app", "busybox:1.36", container_extra={"command": ["sleep", "3600"]}),
             m({"apiVersion": "networking.k8s.io/v1", "kind": "NetworkPolicy", "metadata": {"name": "default-deny-egress"}, "spec": {"podSelector": {}, "policyTypes": ["Egress"]}})],
  domains={"cka": "Services & Networking"})

q("k8s-statefulset-headless-service", "StatefulSet Pods cannot resolve each other's stable names", "troubleshooting", "intermediate",
  ["cka", "ckad", "interview"], ["kubernetes", "statefulset", "dns"],
  "A 3-node database StatefulSet needs peers to reach db-0.db, db-1.db... but lookups fail. The Service exists.",
  ["nslookup db-0.db fails.", "Service has a ClusterIP."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl exec db-0 -- nslookup db-1.db"],
  ["kubectl get svc db -o jsonpath='{.spec.clusterIP}'", "kubectl get sts db -o jsonpath='{.spec.serviceName}'"],
  ["Per-Pod DNS records exist only for a headless Service (clusterIP: None) named in spec.serviceName. clusterIP is immutable: delete and recreate the Service as headless."],
  "This is the documented contract for StatefulSet network identity.",
  ["Use Pod IPs in config.", "Switch to a Deployment."],
  "Pod IPs change on reschedule. Deployments have no stable identity or ordered storage.",
  "The governing Service is a normal ClusterIP Service, so CoreDNS publishes no per-Pod A records.",
  ["kubectl delete svc db", "kubectl create service clusterip db --clusterip=None --tcp=80:80"],
  ["kubectl exec db-0 -- nslookup db-1.db"],
  ["Look for clusterIP: None.", "serviceName must match the Service name."],
  manifests=[svc("db", {"app": "db"}, 80, 80),
             m({"apiVersion": "apps/v1", "kind": "StatefulSet", "metadata": {"name": "db"}, "spec": {"serviceName": "db", "replicas": 2, "selector": {"matchLabels": {"app": "db"}}, "template": {"metadata": {"labels": {"app": "db"}}, "spec": {"terminationGracePeriodSeconds": 1, "containers": [{"name": "db", "image": "busybox:1.36", "command": ["sleep", "3600"]}]}}}})],
  domains={"cka": "Workloads & Scheduling", "ckad": "Application Design and Build"})

q("k8s-cronjob-overlapping-runs", "CronJob runs pile up and overload the database", "troubleshooting", "intermediate",
  ["ckad", "production-troubleshooting"], ["kubernetes", "cronjob", "jobs"],
  "A report CronJob runs every minute but sometimes takes 3 minutes. Dozens of Jobs accumulate and the DB is overloaded.",
  ["Many concurrent Jobs from the same CronJob.", "Completed Pods never cleaned up."],
  [NS, "kubectl apply -f scenario.yaml", "sleep 180; kubectl get jobs"],
  ["kubectl get cronjob report -o jsonpath='{.spec.concurrencyPolicy}'", "kubectl get jobs -l app=report"],
  ["Set concurrencyPolicy: Forbid (or Replace), startingDeadlineSeconds, activeDeadlineSeconds on the Job, and history limits / ttlSecondsAfterFinished."],
  "Controls concurrency at the scheduler level and bounds runaway jobs.",
  ["Add a lock file inside the container.", "Increase DB resources."],
  "A container-local lock is not shared between Pods. Scaling the DB pays for a scheduling bug.",
  "Default concurrencyPolicy Allow starts a new Job each minute regardless of running ones.",
  ["kubectl patch cronjob report -p '{\"spec\":{\"concurrencyPolicy\":\"Forbid\",\"successfulJobsHistoryLimit\":2,\"failedJobsHistoryLimit\":2}}'"],
  ["kubectl get jobs -w   # at most one active"],
  ["concurrencyPolicy: Allow | Forbid | Replace."],
  manifests=[m({"apiVersion": "batch/v1", "kind": "CronJob", "metadata": {"name": "report"}, "spec": {"schedule": "*/1 * * * *", "jobTemplate": {"metadata": {"labels": {"app": "report"}}, "spec": {"template": {"spec": {"restartPolicy": "Never", "containers": [{"name": "r", "image": "busybox:1.36", "command": ["sleep", "180"]}]}}}}}})],
  domains={"ckad": "Application Design and Build"})

q("k8s-resourcequota-blocks-pods", "Deployment creates no Pods: ResourceQuota requires limits", "troubleshooting", "intermediate",
  ["cka", "ckad"], ["kubernetes", "resourcequota", "admission"],
  "kubectl get deploy shows 0/2 ready, and there are no Pods at all. No Pod events exist. Where do you look?",
  ["Deployment READY 0/2, no Pods.", "ReplicaSet events: forbidden: failed quota: must specify limits.cpu"],
  [NS, "kubectl apply -f scenario.yaml", "kubectl get pods"],
  ["kubectl describe rs -l app=api", "kubectl describe resourcequota"],
  ["No Pods means admission rejected them: check ReplicaSet events. Add requests/limits (or a LimitRange with defaults)."],
  "The ReplicaSet is the object creating Pods, so its events contain the admission error.",
  ["Delete the ResourceQuota.", "Look only at Pod events."],
  "Deleting quotas removes tenant guardrails. There are no Pod events because the Pods were never created.",
  "A ResourceQuota on cpu/memory forces every Pod to declare them; the template has none.",
  ["kubectl set resources deployment/api --requests=cpu=50m,memory=32Mi --limits=cpu=200m,memory=64Mi"],
  ["kubectl get pods -l app=api"],
  ["Missing Pods? Go one level up: ReplicaSet."],
  manifests=[m({"apiVersion": "v1", "kind": "ResourceQuota", "metadata": {"name": "compute"}, "spec": {"hard": {"limits.cpu": "2", "limits.memory": "1Gi", "requests.cpu": "1", "requests.memory": "512Mi"}}}),
             deploy("api", "nginx:1.27-alpine", 80, replicas=2)],
  domains={"cka": "Workloads & Scheduling", "ckad": "Application Environment, Configuration and Security"})

q("k8s-taint-toleration-vs-affinity", "Tolerations do not pin Pods to a node pool", "interview", "intermediate",
  ["cka", "interview"], ["kubernetes", "scheduling", "taints", "affinity"],
  "GPU nodes are tainted gpu=true:NoSchedule. The ML team added a toleration but their Pods still land on CPU nodes. Explain.",
  ["ML Pods scheduled on non-GPU nodes."],
  ["kubectl taint nodes NODE gpu=true:NoSchedule", "kubectl label nodes NODE pool=gpu", "# deploy Pods with only a toleration and observe placement: kubectl get pods -o wide"],
  ["kubectl get pods -o wide", "kubectl get nodes --show-labels"],
  ["Taints repel; tolerations only permit. To attract, add nodeSelector/nodeAffinity pool=gpu. Use both: taint keeps others off, affinity keeps ML on."],
  "Two separate mechanisms solve two separate problems; using both gives dedicated nodes.",
  ["Add more tolerations.", "Taint all CPU nodes too."],
  "Tolerations never attract. Tainting everything forces every workload to carry tolerations.",
  "A toleration allows scheduling on tainted nodes but does not require it.",
  ["kubectl patch deployment ml -p '{\"spec\":{\"template\":{\"spec\":{\"nodeSelector\":{\"pool\":\"gpu\"}}}}}'"],
  ["kubectl get pods -l app=ml -o wide   # only GPU nodes"],
  ["Repel vs attract."], domains={"cka": "Workloads & Scheduling"})

q("k8s-init-container-blocking", "Pod stuck in Init:0/1 waiting for a dependency", "troubleshooting", "beginner",
  ["ckad", "cka"], ["kubernetes", "init-containers"],
  "A Pod is stuck at Init:0/1 for 10 minutes. The main container has no logs. Diagnose.",
  ["STATUS Init:0/1.", "kubectl logs POD shows: container is waiting to start."],
  [NS, "kubectl apply -f scenario.yaml", "kubectl get pods"],
  ["kubectl logs POD -c wait-db", "kubectl get svc"],
  ["Read the init container logs with -c. Here it waits for Service 'postgres' that doesn't exist; create it or fix the name."],
  "Init containers run sequentially; their logs tell you what they're waiting for.",
  ["Delete the init container.", "Increase timeouts."],
  "Removing the dependency check lets the app crash on start. Timeouts don't create the missing service.",
  "The init container loops on nslookup postgres, but the Service is named db.",
  ["kubectl create service clusterip postgres --tcp=5432:5432"],
  ["kubectl get pods -w   # Running"],
  ["kubectl logs POD -c INIT_CONTAINER_NAME"],
  manifests=[deploy("app", "busybox:1.36", extra={"initContainers": [{"name": "wait-db", "image": "busybox:1.36", "command": ["sh", "-c", "until nslookup postgres; do echo waiting for postgres; sleep 2; done"]}]}, container_extra={"command": ["sleep", "3600"]})],
  domains={"ckad": "Application Design and Build"})

q("k8s-rbac-forbidden-serviceaccount", "App gets 403 listing Pods via the Kubernetes API", "troubleshooting", "intermediate",
  ["cka", "cks", "interview"], ["kubernetes", "rbac", "security"],
  "A controller Pod logs: pods is forbidden: User \"system:serviceaccount:team:default\" cannot list resource \"pods\". Fix with least privilege.",
  ["403 Forbidden from the API server."],
  [NS, "kubectl create deployment ctl --image=bitnami/kubectl:1.31 -- sh -c 'kubectl get pods; sleep 3600'", "kubectl logs deploy/ctl"],
  ["kubectl auth can-i list pods --as=system:serviceaccount:kl-lab:default", "kubectl get rolebindings,clusterrolebindings -A | grep kl-lab"],
  ["Create a dedicated ServiceAccount, a Role with get/list/watch on pods, a RoleBinding in that namespace; set serviceAccountName.", "Verify with kubectl auth can-i --as."],
  "Namespaced, verb-scoped permission bound to a dedicated identity.",
  ["Bind cluster-admin to the default ServiceAccount."],
  "Any Pod in the namespace (default SA) becomes cluster admin: a container compromise becomes a cluster compromise.",
  "The ServiceAccount has no RBAC grant for list on pods.",
  ["kubectl create serviceaccount ctl", "kubectl create role pod-reader --verb=get,list,watch --resource=pods", "kubectl create rolebinding ctl-pod-reader --role=pod-reader --serviceaccount=kl-lab:ctl", "kubectl set serviceaccount deployment ctl ctl"],
  ["kubectl auth can-i list pods --as=system:serviceaccount:kl-lab:ctl   # yes", "kubectl auth can-i delete pods --as=system:serviceaccount:kl-lab:ctl   # no"],
  ["kubectl auth can-i ... --as=system:serviceaccount:NS:NAME"], domains={"cka": "Cluster Architecture, Installation & Configuration"})

q("k8s-ingress-pathtype-rewrite", "Ingress returns 404 for /api/* routes", "troubleshooting", "intermediate",
  ["ckad", "http-errors-502-503-504"], ["kubernetes", "ingress", "404"],
  "/api works but /api/users returns 404 from the ingress controller (not the app).",
  ["404 page served by the ingress controller.", "Ingress path /api with pathType Exact."],
  [NS, "kubectl apply -f scenario.yaml", "curl -H 'Host: shop.local' http://INGRESS_IP/api/users"],
  ["kubectl get ingress shop -o yaml", "kubectl -n ingress-nginx logs deploy/ingress-nginx-controller | tail"],
  ["Use pathType: Prefix for subtree routing. If the backend expects '/', add a rewrite annotation explicitly."],
  "pathType semantics decide matching; fixing it is a one-field change.",
  ["Add one Ingress rule per URL.", "Use ImplementationSpecific everywhere."],
  "Per-URL rules don't scale. ImplementationSpecific behaviour varies by controller and breaks on migration.",
  "pathType Exact matches only /api literally.",
  ["kubectl patch ingress shop --type=json -p '[{\"op\":\"replace\",\"path\":\"/spec/rules/0/http/paths/0/pathType\",\"value\":\"Prefix\"}]'"],
  ["curl -H 'Host: shop.local' http://INGRESS_IP/api/users   # reaches backend"],
  ["Exact vs Prefix."],
  manifests=[deploy("shop", "nginx:1.27-alpine", 80), svc("shop", {"app": "shop"}, 80, 80),
             m({"apiVersion": "networking.k8s.io/v1", "kind": "Ingress", "metadata": {"name": "shop"}, "spec": {"rules": [{"host": "shop.local", "http": {"paths": [{"path": "/api", "pathType": "Exact", "backend": {"service": {"name": "shop", "port": {"number": 80}}}}]}}]}})],
  domains={"ckad": "Services and Networking"})

q("k8s-etcd-backup-interview", "How do you back up and restore etcd?", "interview", "advanced",
  ["cka", "interview"], ["kubernetes", "etcd", "backup", "control-plane"],
  "Walk through backing up etcd on a kubeadm cluster and restoring it. What are the common mistakes?",
  [], ["# on a control-plane node of a disposable kubeadm cluster", "sudo ls /etc/kubernetes/pki/etcd"],
  ["sudo cat /etc/kubernetes/manifests/etcd.yaml | grep -E 'cert|key|data-dir|listen-client'"],
  ["Snapshot with etcdctl using endpoints + CA/cert/key from the etcd static Pod manifest; verify with etcdutl snapshot status.", "Restore to a NEW data dir with etcdutl snapshot restore, then point the etcd manifest hostPath at it; kubelet restarts etcd."],
  "Restoring into a fresh directory is atomic and reversible; certificates come from the authoritative manifest.",
  ["Copy /var/lib/etcd while etcd is running.", "Restore over the existing data dir."],
  "A live file copy can be inconsistent. Overwriting the live dir destroys your rollback path.",
  "etcd is the only stateful control-plane component; all cluster state lives there.",
  ["ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot save /opt/etcd-backup.db",
   "etcdutl snapshot restore /opt/etcd-backup.db --data-dir /var/lib/etcd-restore",
   "sudo sed -i 's#/var/lib/etcd#/var/lib/etcd-restore#' /etc/kubernetes/manifests/etcd.yaml"],
  ["etcdutl snapshot status /opt/etcd-backup.db -w table", "kubectl get pods -A"],
  ["Certificates paths are in /etc/kubernetes/manifests/etcd.yaml."], minutes=20, domains={"cka": "Cluster Architecture, Installation & Configuration"}, source="certification")

q("k8s-node-notready-kubelet", "Node NotReady: kubelet stopped", "troubleshooting", "intermediate",
  ["cka", "production-troubleshooting"], ["kubernetes", "nodes", "kubelet"],
  "A worker node shows NotReady. Pods on it are being evicted after 5 minutes. Diagnose from the node.",
  ["kubectl get nodes: NotReady.", "Node conditions: Kubelet stopped posting node status."],
  ["# on a disposable kubeadm/kind worker", "sudo systemctl stop kubelet", "kubectl get nodes -w"],
  ["kubectl describe node NODE | sed -n '/Conditions/,/Addresses/p'", "ssh NODE sudo systemctl status kubelet", "ssh NODE sudo journalctl -u kubelet -n 50 --no-pager"],
  ["Check kubelet service and logs on the node; common causes: stopped service, expired certs, swap on, containerd down, disk pressure. Fix the root cause, then systemctl enable --now kubelet."],
  "The kubelet posts node status; NotReady means its heartbeat stopped, so the node is where evidence lives.",
  ["Delete the node object and hope it rejoins.", "Reboot every node."],
  "Deleting the Node object removes its labels/taints and doesn't fix kubelet. Reboots without diagnosis may recur.",
  "kubelet process is not running, so the Lease and NodeStatus stop updating.",
  ["sudo systemctl enable --now kubelet"],
  ["kubectl get nodes   # Ready"],
  ["journalctl -u kubelet is the first stop."], domains={"cka": "Troubleshooting"}, source="certification")

# ---------------------------------------------------------------- Security (CKS-style)
q("cks-privileged-container", "Container runs as root with privileged: true", "interview", "intermediate",
  ["cks", "interview"], ["kubernetes", "security", "pod-security"],
  "A security scan flags a Deployment running privileged as root. Harden it and enforce the policy cluster-wide.",
  ["Pod spec has securityContext.privileged: true and runAsUser 0."],
  [NS, "kubectl label ns kl-lab pod-security.kubernetes.io/enforce=restricted --overwrite", "kubectl run root --image=nginx:1.27-alpine --overrides='{\"spec\":{\"containers\":[{\"name\":\"root\",\"image\":\"nginx:1.27-alpine\",\"securityContext\":{\"privileged\":true}}]}}'"],
  ["kubectl get pods -A -o json | jq -r '.items[] | select(.spec.containers[].securityContext.privileged==true) | .metadata.namespace+\"/\"+.metadata.name'"],
  ["Set runAsNonRoot, allowPrivilegeEscalation: false, capabilities drop ALL, readOnlyRootFilesystem, seccompProfile RuntimeDefault.", "Enforce with Pod Security Admission labels (restricted) per namespace."],
  "Removes the escape primitives and makes the cluster reject regressions automatically.",
  ["Fix this one manifest only.", "Use PodSecurityPolicy."],
  "Without enforcement the next deploy reintroduces it. PSP was removed in Kubernetes 1.25.",
  "privileged grants all host capabilities and device access; a container escape becomes node root.",
  ["kubectl label ns kl-lab pod-security.kubernetes.io/enforce=restricted --overwrite",
   "# securityContext: {runAsNonRoot: true, runAsUser: 101, allowPrivilegeEscalation: false, capabilities: {drop: [ALL]}, seccompProfile: {type: RuntimeDefault}}"],
  ["kubectl run test --image=nginx:1.27-alpine --privileged   # rejected by PodSecurity"],
  ["PSA levels: privileged, baseline, restricted."], source="certification")

q("cks-secrets-base64-not-encryption", "Are Kubernetes Secrets encrypted?", "interview", "intermediate",
  ["cks", "interview"], ["kubernetes", "secrets", "security", "etcd"],
  "A developer says 'our passwords are safe, they are in Secrets'. Evaluate the claim and describe a defensible setup.",
  [], [NS, "kubectl create secret generic db --from-literal=password=$(openssl rand -hex 12)", "kubectl get secret db -o jsonpath='{.data.password}' | base64 -d"],
  ["kubectl get secret db -o yaml", "# on control plane: grep encryption-provider-config /etc/kubernetes/manifests/kube-apiserver.yaml"],
  ["Secrets are base64-encoded, not encrypted. Enable encryption at rest (EncryptionConfiguration with KMS), restrict RBAC get/list on secrets, avoid secrets in env vars where possible, and use external secret managers (Vault, AWS Secrets Manager via External Secrets / CSI)."],
  "Defense in depth: storage encryption, access control, and rotation via a dedicated manager.",
  ["Commit Secret YAML to git.", "Rely on base64."],
  "Base64 is reversible by anyone with read access; git history keeps secrets forever.",
  "Default etcd storage of Secrets is plaintext (base64) unless encryption at rest is configured.",
  ["# kube-apiserver --encryption-provider-config=/etc/kubernetes/enc.yaml (aescbc or kms v2 provider)", "kubectl get secrets -A -o json | kubectl replace -f -   # rewrite to encrypt existing secrets"],
  ["ETCDCTL_API=3 etcdctl get /registry/secrets/kl-lab/db | hexdump -C | head   # shows k8s:enc: prefix"],
  ["list on secrets = read all values."], source="certification")

q("cks-image-scanning-supply-chain", "Securing the container image supply chain", "interview", "advanced",
  ["cks", "interview", "devops-cicd"], ["security", "supply-chain", "images", "ci-cd"],
  "How do you prevent vulnerable or untrusted images from reaching production clusters?",
  [], ["trivy image nginx:1.19   # shows many CVEs", "cosign verify --key cosign.pub ghcr.io/ORG/APP:1.0"],
  ["trivy image --severity HIGH,CRITICAL IMAGE", "kubectl get pods -A -o jsonpath='{..image}' | tr ' ' '\\n' | sort -u"],
  ["Build minimal images (distroless), scan in CI (Trivy/Grype) with fail thresholds, sign images (cosign/Sigstore), generate SBOMs, pin by digest, and enforce at admission (Kyverno/Gatekeeper: allowed registries + signature verification)."],
  "Controls at build, registry and admission time; admission is the gate that cannot be skipped.",
  ["Scan images once a quarter.", "Trust :latest from Docker Hub."],
  "Periodic manual scans miss new deploys. Mutable tags let a compromised upstream swap content.",
  "Without admission control, any image reference that kubelet can pull will run.",
  ["# Kyverno policy: verifyImages for ghcr.io/ORG/* with cosign public key", "# CI: trivy image --exit-code 1 --severity CRITICAL $IMAGE"],
  ["kubectl run bad --image=docker.io/library/nginx:latest   # denied by policy"],
  ["Shift left + enforce at admission."], source="certification")

q("cks-audit-logging", "Who deleted the production Deployment?", "interview", "advanced",
  ["cks", "interview"], ["kubernetes", "audit", "security"],
  "A Deployment vanished overnight. How do you find who did it, and how should the cluster be configured so you always can?",
  [], ["# kube-apiserver flags: --audit-policy-file=/etc/kubernetes/audit-policy.yaml --audit-log-path=/var/log/kubernetes/audit.log"],
  ["sudo jq 'select(.verb==\"delete\" and .objectRef.resource==\"deployments\") | {user:.user.username, name:.objectRef.name, time:.stageTimestamp}' /var/log/kubernetes/audit.log"],
  ["Enable API server audit logging with a policy: Metadata level for most resources, RequestResponse for sensitive writes, None for noisy reads. Ship logs to a SIEM. Investigate with jq on verb/objectRef/user."],
  "Audit logs are the authoritative record of every API request with identity.",
  ["Check kubectl get events.", "Ask in Slack."],
  "Events expire after ~1 hour and don't record who issued API calls.",
  "Without an audit policy the API server records no request history.",
  ["# audit-policy.yaml: rules: [{level: RequestResponse, resources: [{group: apps, resources: [deployments]}], verbs: [delete, patch, update]}, {level: Metadata}]"],
  ["kubectl delete deploy test && sudo tail -1 /var/log/kubernetes/audit.log | jq .user"],
  ["Events != audit."], source="certification")

# ---------------------------------------------------------------- Docker / containers
q("docker-image-size-multistage", "Docker image is 1.2 GB for a Go binary", "interview", "beginner",
  ["devops-docker", "interview"], ["docker", "images", "optimization"],
  "A Go service image is 1.2 GB and takes minutes to pull on autoscaling. Reduce it.",
  ["docker images shows ~1.2GB.", "Slow node scale-up due to image pull time."],
  ["mkdir demo && cd demo && printf 'package main\\nfunc main(){println(\"hi\")}\\n' > main.go && go mod init demo",
   "printf 'FROM golang:1.23\\nWORKDIR /src\\nCOPY . .\\nRUN go build -o app .\\nCMD [\"./app\"]\\n' > Dockerfile && docker build -t fat ."],
  ["docker images fat", "docker history fat"],
  ["Multi-stage build: compile in golang image, copy only the static binary into distroless/static or scratch. Add .dockerignore."],
  "Runtime image contains only what runs: smaller pull, smaller attack surface.",
  ["Use alpine golang image as the runtime.", "docker export | import to flatten."],
  "Still ships the whole toolchain. Flattening loses layer caching and metadata.",
  "The final image is the build image, including the Go toolchain and module cache.",
  ["printf 'FROM golang:1.23 AS build\\nWORKDIR /src\\nCOPY . .\\nRUN CGO_ENABLED=0 go build -o /app .\\nFROM gcr.io/distroless/static\\nCOPY --from=build /app /app\\nUSER nonroot\\nENTRYPOINT [\"/app\"]\\n' > Dockerfile", "docker build -t slim ."],
  ["docker images slim   # ~5-10MB", "docker run --rm slim"],
  ["Only the last stage ships."])

q("docker-layer-cache-busting", "Every Docker build reinstalls all dependencies", "troubleshooting", "beginner",
  ["devops-docker", "devops-cicd"], ["docker", "build-cache", "ci-cd"],
  "CI builds take 8 minutes because npm install runs every time, even for a one-line code change.",
  ["Build log shows 'RUN npm ci' not CACHED after source edits."],
  ["printf 'FROM node:20-alpine\\nWORKDIR /app\\nCOPY . .\\nRUN npm ci\\nCMD [\"node\",\"index.js\"]\\n' > Dockerfile", "docker build -t app . && touch index.js && docker build -t app ."],
  ["docker build --progress=plain -t app . 2>&1 | grep -E 'CACHED|RUN'"],
  ["Copy dependency manifests first (package.json, package-lock.json), install, then COPY source. Use BuildKit cache mounts and registry cache in CI."],
  "Layers are invalidated by changes to their inputs; ordering by change frequency maximizes cache hits.",
  ["Use --no-cache.", "Commit node_modules."],
  "--no-cache forces full rebuilds. Committed node_modules bloat the repo and break native modules across platforms.",
  "COPY . . precedes npm ci, so any source change invalidates the install layer.",
  ["printf 'FROM node:20-alpine\\nWORKDIR /app\\nCOPY package*.json ./\\nRUN --mount=type=cache,target=/root/.npm npm ci\\nCOPY . .\\nCMD [\"node\",\"index.js\"]\\n' > Dockerfile"],
  ["touch index.js && docker build --progress=plain -t app . 2>&1 | grep 'npm ci'   # CACHED"],
  ["Order layers from least to most frequently changing."])

q("docker-pid1-signal-handling", "Container takes 30s to stop and loses in-flight work", "troubleshooting", "intermediate",
  ["devops-docker", "ckad", "interview"], ["docker", "signals", "kubernetes", "graceful-shutdown"],
  "docker stop (or a Kubernetes rollout) always waits the full grace period, then SIGKILLs the app. Why?",
  ["Stop takes exactly 10s (docker) or 30s (k8s).", "Exit code 137."],
  ["printf 'FROM python:3.12-slim\\nCMD python -c \"import time\\nwhile True: time.sleep(1)\"\\n' > Dockerfile && docker build -t sig .", "docker run -d --name sig sig && time docker stop sig"],
  ["docker exec sig ps -ef   # PID 1 is /bin/sh -c", "docker inspect sig --format '{{.State.ExitCode}}'"],
  ["Use exec-form CMD/ENTRYPOINT so the app is PID 1, or add an init (tini / docker run --init) and handle SIGTERM in the app."],
  "SIGTERM reaches the application, which can drain and exit quickly.",
  ["Lower the grace period to 1s.", "Use SIGKILL directly."],
  "Faster kill just loses more in-flight work.",
  "Shell-form CMD runs /bin/sh -c as PID 1; sh does not forward SIGTERM to the child, and PID 1 ignores signals without handlers.",
  ["# Dockerfile: CMD [\"python\", \"app.py\"]   (exec form) or ENTRYPOINT [\"tini\", \"--\"]", "docker run -d --init --name sig2 sig"],
  ["time docker stop sig2   # < 1s"],
  ["Shell form vs exec form.", "PID 1 has no default signal handlers."])

q("docker-container-cannot-reach-host-port", "App in container cannot connect to database on localhost", "troubleshooting", "beginner",
  ["devops-docker", "interview"], ["docker", "networking"],
  "A containerized app is configured with DB_HOST=localhost and fails with connection refused, although Postgres runs on the host.",
  ["ECONNREFUSED 127.0.0.1:5432."],
  ["docker run -d --name pg -e POSTGRES_PASSWORD=x -p 5432:5432 postgres:16", "docker run --rm -e PGPASSWORD=x postgres:16 psql -h localhost -U postgres -c 'select 1'"],
  ["docker network inspect bridge", "docker run --rm busybox ip addr"],
  ["Each container has its own network namespace; localhost is the container itself. Put both containers on a user-defined network and use the container name as host (Docker DNS)."],
  "User-defined networks give automatic DNS and isolation.",
  ["--network host everywhere.", "Hardcode the docker0 IP."],
  "Host networking removes isolation and causes port clashes. Bridge IPs change.",
  "localhost inside a container refers to the container's own loopback.",
  ["docker network create appnet", "docker network connect appnet pg", "docker run --rm --network appnet -e PGPASSWORD=x postgres:16 psql -h pg -U postgres -c 'select 1'"],
  ["# returns 1 row"],
  ["Network namespaces.", "Default bridge has no DNS; user-defined networks do."])

q("docker-disk-full-node", "Node disk full: images, logs and volumes", "troubleshooting", "intermediate",
  ["devops-docker", "devops-linux", "production-troubleshooting"], ["docker", "linux", "disk"],
  "A CI runner / node reports 'no space left on device'. Find what is using disk and recover safely.",
  ["Builds fail with no space left on device.", "Kubelet DiskPressure taint on k8s nodes."],
  ["docker system df", "df -h /var/lib/docker"],
  ["docker system df -v", "sudo du -xh --max-depth=1 /var/lib/docker | sort -h", "sudo find /var/lib/docker/containers -name '*-json.log' -size +100M"],
  ["Measure first (system df, du). Prune dangling images/build cache, configure log rotation (max-size, max-file) in daemon.json, and set image GC thresholds on kubelet."],
  "Targets the actual consumers and prevents recurrence.",
  ["rm -rf /var/lib/docker/*", "docker system prune -a --volumes on a shared host blindly."],
  "Deleting the data dir corrupts the daemon state. Pruning volumes can delete databases.",
  "Unbounded json-file logs and accumulated build cache/images fill the disk.",
  ["docker builder prune --filter until=72h -f", "docker image prune -f",
   "echo '{\"log-driver\":\"json-file\",\"log-opts\":{\"max-size\":\"50m\",\"max-file\":\"3\"}}' | sudo tee /etc/docker/daemon.json && sudo systemctl restart docker"],
  ["docker system df", "df -h /var/lib/docker"],
  ["Logs are often the hidden culprit."])

# ---------------------------------------------------------------- Linux & networking
q("linux-high-load-iowait", "Load average 40 but CPU mostly idle", "interview", "intermediate",
  ["devops-linux", "interview"], ["linux", "performance", "io"],
  "A server shows load average 40 on 8 cores, yet top shows ~10% user CPU. What is going on and how do you find the culprit?",
  ["High load, low CPU%.", "High %wa in top."],
  ["# simulate: sudo apt-get install -y stress-ng && stress-ng --io 8 --hdd 4 --timeout 120s &", "uptime"],
  ["top   # look at %wa", "vmstat 1 5   # b column = blocked procs", "iostat -xz 1 3", "sudo iotop -oPa", "ps -eo state,pid,cmd | awk '$1==\"D\"'"],
  ["Load counts runnable AND uninterruptible (D state) tasks. High iowait means processes wait on disk/NFS. Use iostat/iotop to find device and process, then fix (slow disk, saturated EBS IOPS, NFS hang, swap)."],
  "Distinguishes CPU saturation from I/O saturation before acting.",
  ["Add more CPUs.", "Reboot."],
  "More CPU doesn't help I/O-bound waits. Reboot loses evidence and the cause returns.",
  "Linux load average includes processes in uninterruptible sleep waiting on I/O.",
  ["# e.g. raise EBS volume IOPS / move workload to faster disk / fix stuck NFS mount (umount -l)"],
  ["iostat -xz 1 3   # %util and await normalize"],
  ["Linux load != CPU usage."])

q("linux-deleted-file-still-using-disk", "df says disk full but du can't find the files", "troubleshooting", "intermediate",
  ["devops-linux", "interview"], ["linux", "disk", "files"],
  "df -h shows / at 100%, but du -sh /* adds up to far less. Someone already deleted the large log file.",
  ["df and du disagree by many GB."],
  ["python3 -c 'import time; f=open(\"/tmp/big.log\",\"w\"); f.write(\"x\"*500_000_000); f.flush(); time.sleep(3600)' &", "rm /tmp/big.log && df -h /tmp"],
  ["sudo lsof +L1", "sudo lsof | grep deleted"],
  ["A deleted file still held open by a process keeps its blocks allocated. Find it with lsof +L1, then restart/reload the process (or truncate via /proc/PID/fd/N)."],
  "Releases the space without killing unrelated services.",
  ["Delete more files.", "Reboot the server."],
  "Deleting more doesn't release held blocks. Reboot works but causes avoidable downtime.",
  "The inode is unlinked but its open file descriptor keeps the data alive.",
  [": > /proc/PID/fd/FD   # truncate the held file", "# or: systemctl reload/restart the service; configure logrotate copytruncate or postrotate HUP"],
  ["df -h /"],
  ["lsof +L1 lists unlinked open files."])

q("linux-tcp-time-wait-port-exhaustion", "Outbound connections fail: cannot assign requested address", "troubleshooting", "advanced",
  ["devops-linux", "production-troubleshooting", "interview"], ["linux", "networking", "tcp"],
  "A service making many short HTTP calls to one upstream starts failing with EADDRNOTAVAIL under load.",
  ["connect: cannot assign requested address.", "ss shows ~28k sockets in TIME-WAIT to one destination."],
  ["for i in $(seq 1 30000); do curl -s -o /dev/null http://127.0.0.1:8080/ & done   # against a local server"],
  ["ss -s", "ss -tan state time-wait | wc -l", "sysctl net.ipv4.ip_local_port_range"],
  ["Reuse connections (HTTP keep-alive, connection pooling) in the client. Secondary: widen ip_local_port_range and enable net.ipv4.tcp_tw_reuse."],
  "Fixes the cause (connection churn) instead of only enlarging the pool.",
  ["Set tcp_tw_recycle=1.", "Restart the service on failure."],
  "tcp_tw_recycle broke clients behind NAT and was removed in Linux 4.12. Restarts mask the problem.",
  "Each new connection to the same (dst ip, dst port) consumes an ephemeral port that sits in TIME-WAIT for 60s.",
  ["sudo sysctl -w net.ipv4.ip_local_port_range='15000 65000'", "sudo sysctl -w net.ipv4.tcp_tw_reuse=1", "# app: enable keep-alive/pooling"],
  ["ss -s   # TIME-WAIT count drops after enabling keep-alive"],
  ["Ephemeral ports are per destination tuple."])

q("linux-systemd-service-crash-loop", "systemd service fails: start request repeated too quickly", "troubleshooting", "beginner",
  ["devops-linux"], ["linux", "systemd"],
  "A service keeps failing and systemd stops restarting it with 'Start request repeated too quickly'. Debug it.",
  ["systemctl status shows failed (Result: start-limit-hit)."],
  ["printf '[Service]\\nExecStart=/usr/bin/false\\nRestart=always\\n' | sudo tee /etc/systemd/system/demo.service", "sudo systemctl daemon-reload && sudo systemctl start demo"],
  ["systemctl status demo", "journalctl -u demo -n 50 --no-pager", "systemd-analyze verify /etc/systemd/system/demo.service"],
  ["Read journalctl for the real error (bad path, permissions, missing env, port in use). Fix it, then systemctl reset-failed and start."],
  "start-limit-hit is a consequence; the journal shows the cause.",
  ["Raise StartLimitBurst to 1000."],
  "Hides a crashing service behind endless restarts.",
  "The process exits non-zero immediately; Restart=always plus the default start rate limit trips start-limit-hit.",
  ["sudo systemctl reset-failed demo", "sudo systemctl restart demo"],
  ["systemctl is-active demo"],
  ["journalctl -u UNIT -e"])

q("net-tls-certificate-chain", "curl works on laptop but fails in container: certificate verify failed", "troubleshooting", "intermediate",
  ["devops-linux", "interview"], ["tls", "networking", "certificates"],
  "A service's TLS endpoint works in browsers but some clients (curl in Alpine, Java) fail with 'unable to get local issuer certificate'.",
  ["SSL certificate problem: unable to get local issuer certificate."],
  ["openssl s_client -connect HOST:443 -servername HOST </dev/null 2>/dev/null | grep -E 'Certificate chain|s:|i:'"],
  ["openssl s_client -connect HOST:443 -servername HOST -showcerts </dev/null", "# check if intermediate certs are sent"],
  ["Serve the full chain (leaf + intermediates) from the server/ingress (fullchain.pem). Ensure clients have CA bundles (apk add ca-certificates)."],
  "Browsers cache/fetch intermediates (AIA) so they hide the misconfiguration; fixing the server fixes every client.",
  ["curl -k / disable verification.", "Add the leaf cert to client trust stores."],
  "Disabling verification enables MITM. Pinning leaves breaks on renewal.",
  "The server sends only the leaf certificate, omitting the intermediate CA.",
  ["kubectl create secret tls site --cert=fullchain.pem --key=privkey.pem --dry-run=client -o yaml | kubectl apply -f -"],
  ["openssl s_client -connect HOST:443 -servername HOST </dev/null | grep 'Verify return code: 0'"],
  ["Browsers are forgiving; curl is not."])

q("net-dns-ttl-cutover", "DNS cutover: half the traffic still hits the old server", "interview", "intermediate",
  ["devops-linux", "interview"], ["dns", "networking", "migrations"],
  "You changed an A record to the new load balancer. Hours later, some clients still hit the old one. Explain and plan a proper cutover.",
  [], ["dig +noall +answer example.com", "dig @8.8.8.8 example.com +ttlunits"],
  ["dig example.com +trace", "dig example.com | grep -A1 'ANSWER SECTION'"],
  ["Lower TTL (e.g. 60s) at least one old-TTL period before the cutover, switch, keep the old target serving until traffic drains, then raise TTL. Use weighted records for gradual shift."],
  "Respecting caches makes cutover predictable and reversible.",
  ["Change the record and shut down the old server immediately."],
  "Resolvers and JVMs cache for the old TTL (sometimes longer), causing outages for those clients.",
  "Recursive resolvers cache records for their TTL; the old TTL was 86400s.",
  ["# Route53: aws route53 change-resource-record-sets ... TTL 60 (a day before)"],
  ["dig example.com   # TTL counts down, new IP"],
  ["Plan TTL changes ahead."])

# ---------------------------------------------------------------- Terraform / IaC
q("tf-state-lock-stuck", "Terraform: Error acquiring the state lock", "troubleshooting", "beginner",
  ["devops-terraform", "interview"], ["terraform", "state", "iac"],
  "A CI job was cancelled mid-apply. Now every plan fails with 'Error acquiring the state lock'. Recover safely.",
  ["Error: Error acquiring the state lock ... Lock Info: ID: <uuid>"],
  ["# with an S3+DynamoDB backend: start terraform apply, then kill -9 the process", "terraform plan"],
  ["terraform plan   # note Lock ID, Who, Created", "aws dynamodb get-item --table-name tf-locks --key '{\"LockID\":{\"S\":\"BUCKET/path/terraform.tfstate\"}}'"],
  ["Confirm no other run is active (CI, colleagues). Then terraform force-unlock LOCK_ID. Run plan to check state matches reality; import or fix any half-created resources."],
  "The lock protects against concurrent writes; you only remove it after proving no writer exists.",
  ["Delete the DynamoDB lock table.", "Use -lock=false permanently."],
  "Removing locking allows concurrent applies that corrupt state.",
  "The killed process never released its lock entry.",
  ["terraform force-unlock LOCK_ID"],
  ["terraform plan   # runs; review drift"],
  ["force-unlock needs the lock ID."])

q("tf-drift-manual-change", "Someone changed infrastructure in the console", "interview", "intermediate",
  ["devops-terraform", "interview"], ["terraform", "drift", "iac"],
  "A security group was edited manually in the AWS console. The next terraform plan wants to revert it, which may break production. What do you do?",
  ["plan shows ~ update in-place reverting a rule."],
  ["terraform apply", "aws ec2 authorize-security-group-ingress --group-id SG --protocol tcp --port 8443 --cidr 10.0.0.0/8", "terraform plan"],
  ["terraform plan -refresh-only", "terraform state show aws_security_group.app"],
  ["Find out why the change was made. If it's needed, codify it in HCL and plan to zero diff; otherwise let Terraform revert it. Prevent with read-only console IAM, drift detection in CI (scheduled plan -detailed-exitcode)."],
  "Code remains the source of truth and the needed change is preserved.",
  ["Run apply blindly.", "Add lifecycle ignore_changes to everything."],
  "Blind apply removes a rule production may depend on. ignore_changes hides all future drift.",
  "Real infrastructure diverged from state/config outside Terraform.",
  ["# add the ingress rule to the aws_security_group resource", "terraform plan   # No changes"],
  ["terraform plan -detailed-exitcode; echo $?   # 0"],
  ["-refresh-only shows drift without proposing changes."])

q("tf-count-vs-for-each", "Removing one item from a list recreates many resources", "interview", "intermediate",
  ["devops-terraform", "interview"], ["terraform", "iac"],
  "Users are created with count over a list. Removing 'bob' (index 1) makes Terraform destroy and recreate every user after him. Why, and how to fix without downtime?",
  ["plan: aws_iam_user.u[1] must be replaced, u[2] ... destroyed/created."],
  ["cat > main.tf <<'EOF'\nvariable \"users\" { default = [\"alice\",\"bob\",\"carol\"] }\nresource \"null_resource\" \"u\" {\n  count = length(var.users)\n  triggers = { name = var.users[count.index] }\n}\nEOF", "terraform init && terraform apply -auto-approve", "terraform plan -var='users=[\"alice\",\"carol\"]'"],
  ["terraform state list"],
  ["Use for_each over a set/map so addresses are keyed by name. Migrate existing state with moved blocks or terraform state mv."],
  "Stable keys mean removing one item affects only that item.",
  ["Never remove items from the list.", "Accept the recreation."],
  "Leaving dead users is a security issue; recreating IAM users rotates keys and breaks access.",
  "count addresses resources by index; shifting the list changes which object each index refers to.",
  ["# resource \"null_resource\" \"u\" { for_each = toset(var.users) triggers = { name = each.key } }", "terraform state mv 'null_resource.u[0]' 'null_resource.u[\"alice\"]'"],
  ["terraform plan   # only bob destroyed"],
  ["Index vs key addressing.", "moved {} blocks in TF >= 1.1."])

q("tf-secrets-in-state", "Database password visible in Terraform state", "interview", "intermediate",
  ["devops-terraform", "interview"], ["terraform", "security", "secrets"],
  "You marked a variable sensitive = true, yet the password is readable in terraform.tfstate. Explain and secure it.",
  [], ["terraform apply && grep -i password terraform.tfstate"],
  ["terraform state pull | jq '.resources[] | select(.type==\"aws_db_instance\") | .instances[0].attributes.password'"],
  ["sensitive only redacts CLI output; state stores plain values. Use a remote backend with encryption + strict IAM (S3 SSE-KMS, versioning), never commit state, and prefer generated secrets in a secret manager (manage_master_user_password for RDS)."],
  "Treats state as a secret artifact and removes secrets from it where the provider allows.",
  ["Commit tfstate to git.", "Rely on sensitive = true."],
  "Git history exposes secrets forever.",
  "Terraform must store attribute values to compute diffs.",
  ["# backend \"s3\" { bucket = ... encrypt = true kms_key_id = ... dynamodb_table = \"tf-locks\" }", "terraform init -migrate-state"],
  ["aws s3api get-bucket-encryption --bucket BUCKET"],
  ["State is sensitive data."])

# ---------------------------------------------------------------- CI/CD & GitOps
q("cicd-flaky-pipeline-cache", "CI pipeline is slow and flaky", "interview", "intermediate",
  ["devops-cicd", "interview"], ["ci-cd", "github-actions", "performance"],
  "Your GitHub Actions pipeline takes 25 minutes and fails randomly ~10% of the time. How do you systematically improve it?",
  [], ["gh run list --limit 50 --json conclusion,durationMs,name"],
  ["gh run view RUN_ID --log-failed", "# group failures by step to find the flaky ones"],
  ["Measure per-step durations and failure causes. Cache dependencies (actions/cache, setup-* cache), parallelize/shard tests, use path filters, quarantine flaky tests with tracking, pin action versions by SHA, add retries only for known-transient network steps."],
  "Data-driven: fixes the biggest time sinks and the actual flake sources.",
  ["Add retry: 3 to the whole workflow.", "Buy bigger runners only."],
  "Blanket retries hide real bugs and triple cost. Bigger runners don't fix serial or network-bound steps.",
  "Uncached installs, serial test suites and non-deterministic tests.",
  ["# - uses: actions/setup-node@v4 with: {node-version: 20, cache: npm}", "# strategy: matrix: shard: [1,2,3,4]"],
  ["gh run list --limit 20 --json durationMs"],
  ["Measure before optimizing."])

q("cicd-secrets-in-logs", "Secret leaked in CI logs", "interview", "intermediate",
  ["devops-cicd", "interview"], ["ci-cd", "security", "secrets"],
  "A deploy key showed up in a public CI log via `set -x`. What is the incident response and how do you prevent it?",
  [], ["# a step running: set -x; curl -H \"Authorization: Bearer $TOKEN\" ..."],
  ["gh run view RUN_ID --log | grep -i bearer"],
  ["Respond: revoke/rotate the secret first, delete the log, check audit logs for misuse. Prevent: OIDC federation (no long-lived keys), masked secrets, no set -x around secrets, secret scanning, least-privilege tokens, protected environments."],
  "Rotation is the only reliable remediation; OIDC removes the static secret entirely.",
  ["Just delete the log."],
  "Logs may already be cached/scraped; the credential remains valid.",
  "Shell tracing prints expanded variables, bypassing masking when values are transformed.",
  ["# permissions: id-token: write  + aws-actions/configure-aws-credentials with role-to-assume"],
  ["# verify old key revoked: aws iam list-access-keys --user-name deploy"],
  ["Rotate first, investigate second."])

q("gitops-argocd-outofsync-loop", "Argo CD app permanently OutOfSync", "troubleshooting", "intermediate",
  ["devops-gitops", "interview"], ["gitops", "argocd", "kubernetes"],
  "An Argo CD Application flips to OutOfSync seconds after each sync. Diff shows replicas changing.",
  ["Sync status oscillates.", "Diff: spec.replicas 3 vs 7."],
  ["# Deployment in git has replicas: 3 and an HPA scales it", "argocd app diff APP"],
  ["argocd app diff APP", "kubectl get hpa"],
  ["Remove spec.replicas from the Deployment manifest when an HPA owns it, or add ignoreDifferences for /spec/replicas. Use server-side diff/apply where needed."],
  "One owner per field: HPA owns replicas, Git owns the rest.",
  ["Disable self-heal.", "Delete the HPA."],
  "Disabling self-heal hides all drift. Deleting HPA removes autoscaling.",
  "Two controllers (Argo CD and HPA) fight over spec.replicas.",
  ["# Application spec: ignoreDifferences: [{group: apps, kind: Deployment, jsonPointers: [/spec/replicas]}]"],
  ["argocd app get APP   # Synced"],
  ["Field ownership."])

q("cicd-deployment-strategies", "Blue/green vs canary vs rolling", "interview", "intermediate",
  ["devops-cicd", "interview", "ckad"], ["deployments", "release", "kubernetes"],
  "Compare rolling, blue/green and canary deployments. When would you pick each, and how do you implement them on Kubernetes?",
  [], [NS, "kubectl create deployment v1 --image=nginx:1.26-alpine", "kubectl create deployment v2 --image=nginx:1.27-alpine", "kubectl create service clusterip web --tcp=80:80"],
  ["kubectl get endpoints web"],
  ["Rolling: default, cheap, mixed versions briefly. Blue/green: two full stacks, switch Service selector/LB atomically, instant rollback, 2x cost. Canary: small % to new version with metrics-based promotion (Argo Rollouts/Flagger, Ingress weights, service mesh)."],
  "Choice depends on risk, cost, and need for real-traffic validation.",
  ["Always do big-bang Recreate.", "Canary without metrics."],
  "Recreate has downtime. A canary without automated analysis is just a slower rollout.",
  "Each strategy trades cost, speed and blast radius differently.",
  ["kubectl patch svc web -p '{\"spec\":{\"selector\":{\"app\":\"v2\"}}}'   # blue/green switch"],
  ["kubectl get endpoints web"],
  ["Rollback speed vs cost."])

q("helm-upgrade-failed-pending", "Helm release stuck in pending-upgrade", "troubleshooting", "intermediate",
  ["devops-gitops", "interview"], ["helm", "kubernetes"],
  "helm upgrade fails with 'another operation (install/upgrade/rollback) is in progress'. The previous CI job timed out.",
  ["helm status shows pending-upgrade."],
  ["helm install demo bitnami/nginx && helm upgrade demo bitnami/nginx --set image.tag=doesnotexist --wait --timeout 10s & sleep 3; kill %1"],
  ["helm history demo", "kubectl get secrets -l owner=helm,name=demo"],
  ["Check history, then helm rollback demo LAST_DEPLOYED_REVISION (clears pending). Use --atomic in CI so failures roll back automatically."],
  "Rollback is the supported way to exit a pending state.",
  ["helm uninstall and reinstall.", "Delete random helm secrets."],
  "Uninstall deletes resources (and possibly PVCs) causing downtime.",
  "The release record (Secret) is left in pending-upgrade status after the client was killed.",
  ["helm rollback demo REVISION", "# CI: helm upgrade --install --atomic --timeout 5m"],
  ["helm status demo   # deployed"],
  ["Release state lives in Secrets."])

# ---------------------------------------------------------------- Observability & SRE
q("obs-prometheus-high-cardinality", "Prometheus OOMs after a new metric", "troubleshooting", "advanced",
  ["devops-observability", "interview"], ["prometheus", "observability", "cardinality"],
  "After a release, Prometheus memory doubles and it gets OOMKilled. A new metric has a user_id label.",
  ["Prometheus restarts.", "prometheus_tsdb_head_series spikes."],
  ["# app exports http_requests_total{user_id=...}"],
  ["topk(10, count by (__name__)({__name__=~\".+\"}))", "count(count by (user_id)(http_requests_total))", "# TSDB status page: /tsdb-status"],
  ["Remove unbounded labels (user_id, request_id, raw path). Use metric_relabel_configs to drop them immediately; put per-user data in logs/traces."],
  "Each label value combination is a new time series; bounding labels bounds memory.",
  ["Give Prometheus more RAM.", "Reduce retention."],
  "Cardinality keeps growing; retention doesn't affect head-block series count.",
  "Unbounded label values create millions of series in the TSDB head.",
  ["# scrape_config: metric_relabel_configs: [{action: labeldrop, regex: user_id}]"],
  ["prometheus_tsdb_head_series   # back to baseline"],
  ["Series = metric x label combinations."])

q("obs-golden-signals-alerting", "Design alerting that doesn't page for noise", "interview", "intermediate",
  ["devops-observability", "interview"], ["sre", "alerting", "slo"],
  "The on-call gets 200 alerts/week, mostly CPU > 80%. How do you redesign alerting?",
  [], [],
  ["# count alerts by name over 30 days in Alertmanager / PagerDuty analytics"],
  ["Alert on symptoms users feel (SLO burn rate on latency/errors), not causes. Use multi-window burn-rate alerts; route causes (CPU, disk) to tickets/dashboards. Every page must be actionable with a runbook."],
  "Burn-rate alerts are tied to user impact and have low false-positive rates.",
  ["Raise all thresholds.", "Mute noisy alerts."],
  "Threshold tweaking misses real incidents; muting creates blind spots.",
  "Cause-based static thresholds don't correlate with user pain.",
  ["# (sum(rate(http_requests_total{code=~\"5..\"}[1h])) / sum(rate(http_requests_total[1h]))) > 14.4 * 0.001"],
  ["Pages/week trend down while incident detection stays."],
  ["Four golden signals: latency, traffic, errors, saturation."])

q("obs-incident-response-502-spike", "Production 502 spike: first 15 minutes", "interview", "advanced",
  ["devops-observability", "production-troubleshooting", "interview", "http-errors-502-503-504"], ["incident", "sre", "kubernetes"],
  "You're paged: 30% 502s on checkout. Walk through your first 15 minutes.",
  ["5xx rate jumped at 14:02."],
  ["kubectl get events -A --sort-by=.lastTimestamp | tail -30", "kubectl rollout history deploy/checkout"],
  ["kubectl get pods -l app=checkout", "kubectl logs -l app=checkout --since=15m | grep -i error | tail", "kubectl -n ingress-nginx logs deploy/ingress-nginx-controller --since=15m | grep ' 502 '"],
  ["Acknowledge and declare roles (IC, comms). Check what changed (deploys, config, infra) around 14:02. Mitigate first: rollback the recent change. Then diagnose root cause with logs/metrics/traces. Communicate status regularly. Blameless postmortem."],
  "Mitigation before root-cause minimizes user impact; change correlation finds most causes quickly.",
  ["Start debugging code in prod immediately.", "Restart everything."],
  "Long debugging keeps users impacted. Mass restarts destroy evidence and may worsen load.",
  "Most incidents are caused by recent changes.",
  ["kubectl rollout undo deploy/checkout"],
  ["Error rate returns to baseline on dashboards."],
  ["What changed?", "Mitigate, then investigate."])

# ---------------------------------------------------------------- Cloud
q("aws-eks-pods-cannot-get-ips", "EKS: new Pods stuck ContainerCreating — no IPs", "troubleshooting", "advanced",
  ["aws", "production-troubleshooting", "interview"], ["aws", "eks", "networking", "vpc-cni"],
  "On EKS, new Pods hang in ContainerCreating with 'failed to assign an IP address to container'. Nodes have spare CPU.",
  ["Events: failed to assign an IP address to container.", "Subnet available IPs near 0."],
  ["# scale a deployment past the node's ENI/IP limit: kubectl scale deploy web --replicas=200"],
  ["aws ec2 describe-subnets --subnet-ids SUBNET --query 'Subnets[].AvailableIpAddressCount'", "kubectl -n kube-system logs -l k8s-app=aws-node | tail", "kubectl get node NODE -o jsonpath='{.status.allocatable.pods}'"],
  ["VPC CNI assigns real VPC IPs per Pod, limited by ENIs per instance and subnet size. Enable prefix delegation (ENABLE_PREFIX_DELEGATION=true), add larger/secondary CIDR subnets (custom networking), or use larger instance types."],
  "Addresses the IP budget, which is the actual constraint.",
  ["Add more nodes in the same exhausted subnet."],
  "New nodes need IPs from the same exhausted subnet.",
  "Subnet IP exhaustion or per-instance ENI/IP limits.",
  ["kubectl -n kube-system set env daemonset aws-node ENABLE_PREFIX_DELEGATION=true WARM_PREFIX_TARGET=1"],
  ["kubectl get pods -o wide   # Pods get IPs"],
  ["Each Pod consumes a VPC IP with VPC CNI."])

q("aws-iam-irsa", "Give a Pod S3 access without static keys", "interview", "intermediate",
  ["aws", "interview", "cks"], ["aws", "eks", "iam", "security"],
  "A Pod needs read access to one S3 bucket. The team proposes putting AWS keys in a Secret. What do you do instead?",
  [], ["eksctl utils associate-iam-oidc-provider --cluster CLUSTER --approve"],
  ["kubectl get sa app -o jsonpath='{.metadata.annotations}'", "kubectl exec deploy/app -- aws sts get-caller-identity"],
  ["Use IRSA or EKS Pod Identity: an IAM role with a least-privilege policy (s3:GetObject on that bucket), trusted for exactly that ServiceAccount; the SDK gets short-lived credentials automatically."],
  "No long-lived secret to leak or rotate; scoped to one workload.",
  ["Static access keys in a Secret.", "Attach S3 full access to the node role."],
  "Static keys leak and rarely rotate. Node role access is granted to every Pod on the node.",
  "Workload identity federation replaces static credentials.",
  ["eksctl create iamserviceaccount --cluster CLUSTER --namespace NS --name app --attach-policy-arn arn:aws:iam::ACCOUNT:policy/read-bucket --approve"],
  ["kubectl exec deploy/app -- aws s3 ls s3://BUCKET"],
  ["Least privilege + short-lived creds."])

q("devops-12factor-config", "Same image for dev, staging and prod?", "interview", "beginner",
  ["devops-cicd", "interview"], ["devops", "configuration", "12-factor"],
  "Should you build a separate Docker image per environment? Explain the right pattern.",
  [], ["docker build -t app:1.4.2 .", "kubectl create configmap app --from-env-file=prod.env"],
  ["# compare image digests across environments"],
  ["Build once, promote the same immutable image (by digest) through environments. Inject environment-specific config via env vars/ConfigMaps/Secrets at deploy time."],
  "What you tested is exactly what you ship; config differences are explicit and auditable.",
  ["Rebuild per environment with baked-in config."],
  "Rebuilds can pull different dependency versions; staging no longer proves prod.",
  "Config belongs to the environment, not the artifact.",
  ["kubectl set image deploy/app app=registry/app@sha256:DIGEST"],
  ["kubectl get deploy app -o jsonpath='{..image}'   # same digest everywhere"],
  ["Build once, deploy many."])

q("k8s-requests-limits-qos", "Explain Kubernetes QoS classes and eviction order", "interview", "intermediate",
  ["cka", "ckad", "interview"], ["kubernetes", "resources", "qos"],
  "What are Guaranteed, Burstable and BestEffort? Which Pods are evicted first under node memory pressure?",
  [], [NS, "kubectl run be --image=nginx:1.27-alpine", "kubectl run g --image=nginx:1.27-alpine --overrides='{\"spec\":{\"containers\":[{\"name\":\"g\",\"image\":\"nginx:1.27-alpine\",\"resources\":{\"requests\":{\"cpu\":\"100m\",\"memory\":\"64Mi\"},\"limits\":{\"cpu\":\"100m\",\"memory\":\"64Mi\"}}}]}}'"],
  ["kubectl get pods -o custom-columns=NAME:.metadata.name,QOS:.status.qosClass"],
  ["Guaranteed: requests == limits for all containers (cpu+memory). Burstable: some requests set. BestEffort: none. Under pressure kubelet evicts BestEffort first, then Burstable exceeding requests, Guaranteed last. CPU limits throttle; memory limits OOM-kill."],
  "Explains both scheduling and runtime behaviour.",
  ["'Limits are what the scheduler uses.'"],
  "The scheduler uses requests; limits are runtime caps.",
  "QoS class derives from requests/limits.",
  [], ["kubectl get pod g -o jsonpath='{.status.qosClass}'   # Guaranteed"],
  ["Look at status.qosClass."], domains={"cka": "Workloads & Scheduling", "ckad": "Application Environment, Configuration and Security"})

q("k8s-service-types-interview", "ClusterIP vs NodePort vs LoadBalancer vs Ingress", "interview", "beginner",
  ["cka", "ckad", "interview"], ["kubernetes", "services", "networking"],
  "Explain the Service types and when you would use an Ingress or Gateway API instead.",
  [], [NS, "kubectl create deployment web --image=nginx:1.27-alpine", "kubectl expose deploy web --port=80 --type=NodePort", "kubectl get svc web"],
  ["kubectl get svc web -o yaml"],
  ["ClusterIP: internal virtual IP. NodePort: opens a port (30000-32767) on every node, builds on ClusterIP. LoadBalancer: provisions a cloud LB, builds on NodePort. Ingress/Gateway: L7 routing (host/path, TLS) for many services behind one LB."],
  "Each type layers on the previous; L7 consolidates costs and TLS.",
  ["One LoadBalancer Service per microservice for HTTP."],
  "Dozens of cloud LBs cost money and duplicate TLS management.",
  "Different exposure levels solve different access needs.",
  [], ["kubectl get svc"], ["Types are layered."], domains={"cka": "Services & Networking", "ckad": "Services and Networking"})

q("k8s-pod-lifecycle-interview", "What happens when you run kubectl apply on a Deployment?", "interview", "intermediate",
  ["cka", "interview"], ["kubernetes", "architecture", "control-plane"],
  "Trace the full path from kubectl apply to a running container.",
  [], [NS, "kubectl create deployment trace --image=nginx:1.27-alpine", "kubectl get events --sort-by=.lastTimestamp"],
  ["kubectl get events --sort-by=.lastTimestamp", "kubectl get rs,pods -l app=trace"],
  ["kubectl -> API server (authn, authz, admission mutating/validating, schema) -> etcd. Deployment controller creates ReplicaSet; RS controller creates Pods. Scheduler binds Pods to nodes (filter + score). Kubelet sees the binding, calls CRI (containerd) to pull image and create sandbox; CNI sets up networking; CSI mounts volumes; probes start; endpoints controller adds ready Pods to EndpointSlices; kube-proxy programs rules."],
  "Shows the reconciliation model: every component watches the API server.",
  ["'kubectl talks to the kubelet directly.'"],
  "Only the API server talks to etcd; components coordinate via watches.",
  "Kubernetes is a set of controllers reconciling desired state stored in etcd.",
  [], ["kubectl get events shows Scheduled, Pulling, Pulled, Created, Started"],
  ["Follow the events."], domains={"cka": "Cluster Architecture, Installation & Configuration"})

q("k8s-debug-distroless-ephemeral", "Debug a distroless container with no shell", "troubleshooting", "intermediate",
  ["ckad", "cka", "interview"], ["kubernetes", "debugging", "ephemeral-containers"],
  "kubectl exec fails because the image has no shell. How do you inspect the running process's network and filesystem?",
  ["exec: \"sh\": executable file not found in $PATH"],
  [NS, "kubectl run app --image=gcr.io/distroless/static:nonroot --command -- /pause 2>/dev/null || kubectl run app --image=registry.k8s.io/pause:3.10", "kubectl exec -it app -- sh"],
  ["kubectl debug -it app --image=busybox:1.36 --target=app -- sh", "# inside: ps; ls /proc/1/root; netstat -tlnp"],
  ["Use an ephemeral debug container with --target to share the process namespace; or kubectl debug --copy-to with a debug image; or kubectl debug node/NODE for host-level issues."],
  "No image rebuild, no restart of the original Pod.",
  ["Rebuild the image with bash and redeploy."],
  "Changes what you're debugging and loses the current state.",
  "Distroless images intentionally ship no shell.",
  ["kubectl debug -it app --image=nicolaka/netshoot --target=app"],
  ["kubectl get pod app -o jsonpath='{.spec.ephemeralContainers[*].name}'"],
  ["--target shares the PID namespace."], domains={"ckad": "Application Observability and Maintenance", "cka": "Troubleshooting"})

q("k8s-configmap-update-not-reloaded", "ConfigMap updated but app still uses old config", "troubleshooting", "beginner",
  ["ckad", "interview"], ["kubernetes", "configmap"],
  "You edited a ConfigMap but the app behaves as before. Why, and how do you roll config changes reliably?",
  ["App reads old values."],
  [NS, "kubectl create configmap cfg --from-literal=COLOR=blue", "kubectl create deployment c --image=busybox:1.36 -- sh -c 'while true; do echo $COLOR; sleep 5; done'", "kubectl set env deploy/c --from=configmap/cfg", "kubectl create configmap cfg --from-literal=COLOR=green -o yaml --dry-run=client | kubectl apply -f -", "kubectl logs deploy/c --tail=2"],
  ["kubectl logs deploy/c --tail=2"],
  ["Env vars are read once at container start; mounted files update eventually (not with subPath) but the app must re-read them. Trigger a rollout: kubectl rollout restart, or hash the config into a Pod annotation (Helm/Kustomize configMapGenerator)."],
  "Makes config changes versioned and rolled out like code, with rollback.",
  ["Wait for it to update."],
  "Environment variables never update in a running container.",
  "Env from ConfigMap is resolved only at container creation.",
  ["kubectl rollout restart deploy/c"],
  ["kubectl logs deploy/c --tail=1   # green"],
  ["Env = start time only."], domains={"ckad": "Application Environment, Configuration and Security"})

q("k8s-pod-anti-affinity-ha", "All replicas land on the same node", "troubleshooting", "intermediate",
  ["cka", "ckad", "interview"], ["kubernetes", "scheduling", "high-availability"],
  "A 3-replica API went fully down when one node died: all replicas were on that node. Prevent this.",
  ["kubectl get pods -o wide shows the same NODE for all replicas."],
  [NS, "kubectl create deployment api --image=nginx:1.27-alpine --replicas=3", "kubectl get pods -o wide"],
  ["kubectl get pods -l app=api -o wide"],
  ["Add topologySpreadConstraints (maxSkew 1, topologyKey kubernetes.io/hostname and topology.kubernetes.io/zone) or preferred podAntiAffinity; add a PDB."],
  "Spreads replicas across failure domains so one node/zone failure is survivable.",
  ["Use required anti-affinity with more replicas than nodes."],
  "Extra replicas stay Pending forever.",
  "Default scheduling scores spread but does not guarantee it.",
  ["kubectl patch deploy api -p '{\"spec\":{\"template\":{\"spec\":{\"topologySpreadConstraints\":[{\"maxSkew\":1,\"topologyKey\":\"kubernetes.io/hostname\",\"whenUnsatisfiable\":\"ScheduleAnyway\",\"labelSelector\":{\"matchLabels\":{\"app\":\"api\"}}}]}}}}'"],
  ["kubectl get pods -l app=api -o wide"],
  ["Failure domains: node, zone."], domains={"cka": "Workloads & Scheduling"})

q("k8s-job-backofflimit", "Job keeps failing silently and stops retrying", "troubleshooting", "beginner",
  ["ckad"], ["kubernetes", "jobs"],
  "A migration Job shows 0/1 completions and condition BackoffLimitExceeded. Find out why it failed.",
  ["Job Failed: BackoffLimitExceeded."],
  [NS, "kubectl create job migrate --image=busybox:1.36 -- sh -c 'echo connecting; exit 3'", "kubectl get jobs -w"],
  ["kubectl describe job migrate", "kubectl get pods -l job-name=migrate", "kubectl logs -l job-name=migrate --tail=20"],
  ["Read logs of the failed Pods (they're kept unless ttl removes them). Fix the cause, then delete and recreate the Job (Jobs are immutable in template)."],
  "Pod logs show the real error; recreate runs a clean attempt.",
  ["Set backoffLimit: 1000."],
  "Retrying a deterministic failure just burns resources.",
  "The container exits non-zero every time; after backoffLimit (6) retries the Job is marked failed.",
  ["kubectl delete job migrate", "kubectl create job migrate --image=busybox:1.36 -- sh -c 'echo ok'"],
  ["kubectl wait --for=condition=complete job/migrate --timeout=60s"],
  ["Logs are on the Pods, use -l job-name=NAME."], domains={"ckad": "Application Design and Build"})

q("k8s-kustomize-overlays", "Manage dev/prod differences without copy-paste YAML", "interview", "beginner",
  ["ckad", "devops-gitops", "interview"], ["kubernetes", "kustomize", "helm"],
  "Your team copies whole manifest folders per environment and they drift. Propose a structure.",
  [], ["mkdir -p base overlays/prod && kubectl create deployment web --image=nginx:1.27-alpine --dry-run=client -o yaml > base/deploy.yaml", "printf 'resources: [deploy.yaml]\\n' > base/kustomization.yaml", "printf 'resources: [../../base]\\nreplicas: [{name: web, count: 5}]\\n' > overlays/prod/kustomization.yaml"],
  ["kubectl kustomize overlays/prod"],
  ["Kustomize base + overlays (patches, replicas, images, configMapGenerator), or a Helm chart with per-env values. Render in CI and diff."],
  "Single source of truth, explicit per-env deltas.",
  ["Copy folders per env."],
  "Fixes applied to one copy don't reach others; drift becomes incidents.",
  "Duplication without a shared base.",
  ["kubectl apply -k overlays/prod"],
  ["kubectl get deploy web -o jsonpath='{.spec.replicas}'   # 5"],
  ["kubectl kustomize renders without applying."], domains={"ckad": "Application Deployment"})

# ------------------------------------------------------------------------------------ build

def build(e):
    pkg = {
        "schemaVersion": "1.0.0", "id": e["id"], "version": "1.0.0", "title": e["title"], "type": e["type"],
        "difficulty": e["diff"], "description": e["desc"], "collections": sorted(set(e["colls"])),
        "tags": sorted(set(e["tags"])), "estimatedMinutes": e["minutes"], "points": {"beginner": 50, "intermediate": 100, "advanced": 150}[e["diff"]],
        "source": e["source"],
        "objectives": ["Reproduce or reason about the failure with real commands.", "Pick the correct approach and explain why the bad approach is risky.", "Apply the fix and verify it."],
    }
    if e["manifests"]:
        pkg["setup"] = {"manifests": [{"content": c} for c in e["manifests"]]}
    if e["symptoms"]:
        pkg["expectedSymptoms"] = e["symptoms"]
    if e["repro"]:
        pkg["reproductionSteps"] = e["repro"]
    pkg["setupCommands"] = e["investigate"]
    pkg["hints"] = e["hints"]
    pkg["solution"] = {"efficientApproach": e["good"], "inefficientApproaches": e["bad"], "rootCause": e["root"]}
    pkg["solutionAnalysis"] = {"optimized": "\n".join(e["good"]), "optimizedWhy": e["good_why"], "unoptimized": "\n".join(e["bad"]), "unoptimizedWhy": e["bad_why"]}
    pkg["solutions"] = ["Root cause: " + e["root"], "Correct approach: " + " ".join(e["good"])]
    if e["fix"]:
        pkg["fixCommands"] = e["fix"]
    if e["verify"]:
        pkg["verifyCommands"] = e["verify"]
    if e["domains"]:
        pkg["certificationDomains"] = e["domains"]
    pkg["contentStatus"] = "draft-unverified"
    return pkg


os.makedirs(OUT, exist_ok=True)
ids = set()
for e in Q:
    assert e["id"] not in ids, e["id"]
    ids.add(e["id"])
    with open(os.path.join(OUT, e["id"] + ".json"), "w") as f:
        json.dump(build(e), f, indent=2, ensure_ascii=False)
        f.write("\n")
print(len(Q), "packages written")
