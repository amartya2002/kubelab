import glob, importlib, json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import core
for f in sorted(glob.glob(os.path.join(here, "batch_*.py"))):
    importlib.import_module(os.path.basename(f)[:-3])
root = os.path.abspath(os.path.join(here, "..", "..", "internal", "questions", "starter"))
done = 0
for qid, e in core.ENRICH.items():
    path = os.path.join(root, qid + ".json")
    d = json.load(open(path))
    d["deepDive"] = e["dive"]
    d["walkthrough"] = e["steps"]
    d["interviewAnswer"] = e["answer"]
    d["hints"] = e["hints"]
    d["commonMistakes"] = e["mistakes"]
    d["followUps"] = e["follow"]
    sa = d.setdefault("solutionAnalysis", {})
    sa["optimizedWhy"] = e["opt_why"]
    sa["unoptimizedWhy"] = e["bad_why"]
    if e["symptoms"]:
        d["expectedSymptoms"] = e["symptoms"]
    if e["cleanup"] is not None or "cleanup" not in d:
        c = d.setdefault("cleanup", {})
        c["mode"] = "namespace"
        c["commands"] = e["cleanup"] or core.CLEAN
        c.setdefault("instructions", "Delete the kl-lab namespace; it removes every object this walkthrough created.")
    json.dump(d, open(path, "w"), indent=2, ensure_ascii=False)
    open(path, "a").write("\n")
    done += 1
print(done, "questions enriched")
