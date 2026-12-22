"""Shared helpers for the KubeLab hands-on question generators.

Every lab entry declares: a broken-state manifest set, step-by-step walkthrough, fix, verification and
cleanup. verify_labs.py replays setup -> broken check -> fix -> fixed check -> cleanup on a live Kind
cluster; only labs that pass are stamped contentStatus "live-verified".
"""
import json
import os

LAB_NS = "kl-lab"
ENTRIES = []


def j(obj):
    return json.dumps(obj, separators=(",", ":"))


def meta(name, labels=None, **kw):
    d = {"name": name}
    if labels:
        d["labels"] = labels
    d.update(kw)
    return d


def container(name, image, **kw):
    c = {"name": name, "image": image}
    c.update(kw)
    return c


def pod(name, image="busybox:1.36", labels=None, cmd=None, spec=None, **cx):
    c = container("main", image, **cx)
    if cmd:
        c["command"] = ["sh", "-c", cmd]
    s = {"containers": [c], "terminationGracePeriodSeconds": 1}
    s.update(spec or {})
    return j({"apiVersion": "v1", "kind": "Pod", "metadata": meta(name, labels or {"app": name}), "spec": s})


def deploy(name, image="nginx:1.27-alpine", replicas=1, labels=None, cmd=None, pod_spec=None, port=None, **cx):
    labels = labels or {"app": name}
    c = container(name, image, **cx)
    if cmd:
        c["command"] = ["sh", "-c", cmd]
    if port:
        c["ports"] = [{"containerPort": port}]
    s = {"containers": [c], "terminationGracePeriodSeconds": 1}
    s.update(pod_spec or {})
    return j({"apiVersion": "apps/v1", "kind": "Deployment", "metadata": meta(name, labels),
              "spec": {"replicas": replicas, "selector": {"matchLabels": labels},
                       "template": {"metadata": {"labels": labels}, "spec": s}}})


def svc(name, selector, port=80, target=80, **spec):
    d = {"selector": selector, "ports": [{"port": port, "targetPort": target}]}
    d.update(spec)
    return j({"apiVersion": "v1", "kind": "Service", "metadata": meta(name), "spec": d})


def obj(api, kind, name, **top):
    d = {"apiVersion": api, "kind": kind, "metadata": meta(name)}
    d.update(top)
    return j(d)


def lab(id, title, diff, colls, tags, desc, *, kind="troubleshooting", symptoms, manifests,
        steps, root, good, good_why, bad, bad_why, fix, verify, hints, broken, fixed,
        answer, mistakes=None, investigate=None, domains=None, minutes=20, wait=8, extra_repro=None, prepare=None):
    """Hands-on lab. broken/fixed are (command, expected substring) pairs run in the lab namespace.

    steps: list of (title, why, [commands], expected-output text).
    """
    ENTRIES.append(dict(id=id, title=title, diff=diff, colls=colls, tags=tags, desc=desc, kind=kind, symptoms=symptoms,
                        manifests=manifests, steps=steps, root=root, good=good, good_why=good_why, bad=bad,
                        bad_why=bad_why, fix=fix, verify=verify, hints=hints, broken=broken, fixed=fixed,
                        answer=answer, mistakes=mistakes or [], investigate=investigate or [], domains=domains or {},
                        minutes=minutes, wait=wait, extra_repro=extra_repro or [], prepare=prepare or []))


def build(e):
    inv = e["investigate"] or [c for s in e["steps"] for c in s[2]]
    repro = [
        f"kubectl create namespace {LAB_NS}",
        f"Download the scenario YAML below (scenario.yaml) and apply it: `kubectl apply -n {LAB_NS} -f scenario.yaml`",
        *e["extra_repro"],
        *[f"`{c}`" for c in e["prepare"]],
        f"Wait ~{e['wait']}s, then confirm the broken state: `{e['broken'][0]}`",
    ]
    cleanup_cmds = [f"kubectl delete namespace {LAB_NS} --wait=false", f"kubectl get namespace {LAB_NS}   # NotFound once finished"]
    pkg = {
        "schemaVersion": "1.0.0", "id": e["id"], "version": "1.1.0", "title": e["title"], "type": e["kind"],
        "difficulty": e["diff"], "description": e["desc"], "collections": sorted(set(e["colls"])),
        "tags": sorted(set(e["tags"])), "estimatedMinutes": e["minutes"],
        "points": {"beginner": 50, "intermediate": 100, "advanced": 150}[e["diff"]],
        "objectives": ["Reproduce the failure on a disposable cluster.", "Investigate with kubectl and name the root cause.",
                       "Apply the minimal fix, verify recovery, then delete everything you created."],
        "prerequisites": ["A disposable cluster (kind) and kubectl. Never run these labs on production."],
        "setup": {"manifests": [{"content": c} for c in e["manifests"]]},
        "expectedSymptoms": e["symptoms"],
        "reproductionSteps": repro,
        "setupCommands": inv,
        "walkthrough": [{"title": t, "why": w, "commands": c, "expect": x} for t, w, c, x in e["steps"]],
        "hints": e["hints"],
        "solution": {"efficientApproach": e["good"], "inefficientApproaches": e["bad"], "rootCause": e["root"]},
        "solutionAnalysis": {"optimized": "\n".join(e["good"]), "optimizedWhy": e["good_why"],
                             "unoptimized": "\n".join(e["bad"]), "unoptimizedWhy": e["bad_why"]},
        "solutions": ["Root cause: " + e["root"], "Correct approach: " + " ".join(e["good"])],
        "fixCommands": e["fix"], "verifyCommands": e["verify"],
        "interviewAnswer": e["answer"],
        "commonMistakes": e["mistakes"],
        "healthyStateChecks": [e["fixed"][0] + "   # expect: " + e["fixed"][1]],
        "brokenStateVerification": [e["broken"][0] + "   # expect: " + e["broken"][1]],
        "validation": {"mode": "manual", "automated": False, "checks": [e["fixed"][0]]},
        "cleanup": {"mode": "namespace", "commands": cleanup_cmds,
                    "instructions": f"Delete the whole lab namespace; every resource from this scenario lives in it: kubectl delete namespace {LAB_NS}"},
        "labCheck": {"wait": e["wait"], "broken": {"command": e["broken"][0], "contains": e["broken"][1]},
                     "fixed": {"command": e["fixed"][0], "contains": e["fixed"][1]}},
        "contentStatus": "draft-unverified",
    }
    if e["prepare"]:
        pkg["labPrepare"] = e["prepare"]
    if e["domains"]:
        pkg["certificationDomains"] = e["domains"]
    return pkg


def write_all(out):
    os.makedirs(out, exist_ok=True)
    seen = set()
    for e in ENTRIES:
        assert e["id"] not in seen, e["id"]
        seen.add(e["id"])
        path = os.path.join(out, e["id"] + ".json")
        status = None
        if os.path.exists(path):  # keep a previous live-verified stamp if the lab content is unchanged
            old = json.load(open(path))
            status = old.get("contentStatus")
            new = build(e)
            old_cmp = {k: v for k, v in old.items() if k != "contentStatus"}
            new_cmp = {k: v for k, v in new.items() if k != "contentStatus"}
            if old_cmp == new_cmp and status:
                continue
        with open(path, "w") as f:
            json.dump(build(e), f, indent=2, ensure_ascii=False)
            f.write("\n")
    return len(ENTRIES)


QA = []


def qa(id, title, diff, colls, tags, question, *, answer, explain, good, bad, bad_why, demo=None, follow_ups=None,
       mistakes=None, domains=None, minutes=10, cleanup=None, kind="interview", hints=None, extra=None):
    """Detailed interview/concept answer with an optional hands-on demo.

    explain: list of paragraphs (the deep dive). demo: list of (title, why, [commands], expected) steps.
    cleanup: commands that remove everything the demo created (defaults to deleting the lab namespace
    when the demo uses it).
    """
    QA.append(dict(id=id, title=title, diff=diff, colls=colls, tags=tags, question=question, answer=answer, explain=explain,
                   good=good, bad=bad, bad_why=bad_why, demo=demo or [], follow_ups=follow_ups or [], mistakes=mistakes or [],
                   domains=domains or {}, minutes=minutes, cleanup=cleanup, kind=kind, hints=hints or [], extra=extra or {}))


def build_qa(e):
    uses_cluster = any("kubectl" in c for s in e["demo"] for c in s[2])
    cleanup = e["cleanup"]
    if cleanup is None and uses_cluster:
        cleanup = [f"kubectl delete namespace {LAB_NS} --wait=false"]
    pkg = {
        "schemaVersion": "1.0.0", "id": e["id"], "version": "1.1.0", "title": e["title"], "type": e["kind"],
        "difficulty": e["diff"], "description": e["question"], "collections": sorted(set(e["colls"])),
        "tags": sorted(set(e["tags"])), "estimatedMinutes": e["minutes"],
        "points": {"beginner": 50, "intermediate": 100, "advanced": 150}[e["diff"]],
        "objectives": ["Answer the question in your own words before opening the answer.", "Walk through the demo so the behaviour is something you have seen, not just read.",
                       "Be ready for the follow-up questions."],
        "hints": e["hints"] or ["Start from the definition, then explain why it exists, then give a failure mode."],
        "solution": {"efficientApproach": e["good"], "inefficientApproaches": e["bad"]},
        "solutionAnalysis": {"optimized": "\n".join(e["good"]), "optimizedWhy": e["answer"], "unoptimized": "\n".join(e["bad"]), "unoptimizedWhy": e["bad_why"]},
        "solutions": [e["answer"]],
        "interviewAnswer": e["answer"],
        "deepDive": e["explain"],
        "followUps": e["follow_ups"],
        "commonMistakes": e["mistakes"],
        "contentStatus": "reviewed-conceptual",
    }
    if e["demo"]:
        pkg["walkthrough"] = [{"title": t, "why": w, "commands": c, "expect": x} for t, w, c, x in e["demo"]]
        pkg["setupCommands"] = [c for s in e["demo"] for c in s[2]]
        pkg["reproductionSteps"] = [f"kubectl create namespace {LAB_NS}   # skip if you already created it"] + [f"{s[0]}: `{s[2][0]}`" for s in e["demo"] if s[2]] if uses_cluster else [f"{s[0]}: `{s[2][0]}`" for s in e["demo"] if s[2]]
    if cleanup:
        pkg["cleanup"] = {"mode": "commands", "commands": cleanup, "instructions": "Run these to remove everything the demo created."}
    if e["domains"]:
        pkg["certificationDomains"] = e["domains"]
    pkg.update(e["extra"])
    return pkg


def write_qa(out):
    for e in QA:
        path = os.path.join(out, e["id"] + ".json")
        with open(path, "w") as f:
            json.dump(build_qa(e), f, indent=2, ensure_ascii=False)
            f.write("\n")
    return len(QA)
