"""Replay labs on a live cluster: apply -> broken check -> fix -> fixed check -> cleanup.

usage: python3 verify_labs.py CONTEXT starter_dir [id-prefix ...]
Stamps contentStatus "live-verified" on labs that pass.
"""
import json, os, subprocess, sys, tempfile, time, glob

ctx, d = sys.argv[1], sys.argv[2]
only = sys.argv[3:]
NS = "kl-verify"


def sh(cmd, env, timeout=120):
    r = subprocess.run(cmd, shell=True, env=env, capture_output=True, text=True, timeout=timeout)
    return (r.stdout + r.stderr).strip()


def kc():
    f = tempfile.NamedTemporaryFile("w", suffix=".kubeconfig", delete=False)
    f.close()
    out = subprocess.run(["kubectl", "config", "view", "--minify", "--flatten", "--context", ctx], capture_output=True, text=True).stdout
    open(f.name, "w").write(out)
    env = dict(os.environ, KUBECONFIG=f.name)
    return env


env = kc()
ok = bad = 0
for path in sorted(glob.glob(os.path.join(d, "*.json"))):
    pkg = json.load(open(path))
    if "labCheck" not in pkg or (only and not any(pkg["id"].startswith(o) for o in only)):
        continue
    lc = pkg["labCheck"]
    sh(f"kubectl delete namespace {NS} --ignore-not-found --wait=true", env, 180)
    sh(f"kubectl create namespace {NS} && kubectl config set-context --current --namespace {NS}", env)
    log = []
    good = False
    try:
        docs = "\n---\n".join(m["content"] for m in pkg["setup"]["manifests"])
        out = subprocess.run("kubectl apply -f -", shell=True, input=docs, env=env, capture_output=True, text=True)
        if out.returncode:
            raise RuntimeError("apply: " + out.stderr)
        for cmd in pkg.get("labPrepare", []):
            sh(cmd, env)
        deadline = time.time() + lc["wait"] + 60
        seen = ""
        while time.time() < deadline:
            seen = sh(lc["broken"]["command"], env)
            if lc["broken"]["contains"] in seen:
                break
            time.sleep(3)
        else:
            raise RuntimeError(f"broken state not observed; wanted {lc['broken']['contains']!r}, got: {seen[-300:]}")
        for cmd in pkg["fixCommands"]:
            if cmd.lstrip().startswith("#"):
                continue
            o = sh(cmd, env)
        deadline = time.time() + 150
        while time.time() < deadline:
            seen = sh(lc["fixed"]["command"], env)
            if lc["fixed"]["contains"] in seen:
                good = True
                break
            time.sleep(3)
        if not good:
            raise RuntimeError(f"fixed state not observed; wanted {lc['fixed']['contains']!r}, got: {seen[-300:]}")
    except Exception as e:  # noqa
        print("FAIL", pkg["id"], str(e)[:600])
        bad += 1
    finally:
        sh(f"kubectl delete namespace {NS} --wait=true --timeout=120s", env, 200)
    if good:
        pkg["contentStatus"] = "live-verified"
        json.dump(pkg, open(path, "w"), indent=2, ensure_ascii=False)
        open(path, "a").write("\n")
        print("ok  ", pkg["id"])
        ok += 1
print(f"{ok} passed, {bad} failed")
