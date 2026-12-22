"""Enrichment layer for the bundled starter questions.

Each entry E(...) adds depth to an existing internal/questions/starter/<id>.json: a concept explanation
(deepDive), a hands-on walkthrough with expected output, progressive hints, a model interview answer, common
mistakes, follow-ups and question-specific "why" text for the good and bad approach.

Walkthrough demos use the namespace `kl-lab` and an explicit cleanup, so everything can be reproduced and removed.
apply.py merges the entries into the JSON files; run it after editing a batch:  python3 scripts/k8s_enrich/apply.py
"""
ENRICH = {}

NS = "kl-lab"
CLEAN = [f"kubectl delete namespace {NS} --wait=false"]


def step(title, why, cmds, expect):
    return {"title": title, "why": why, "commands": list(cmds), "expect": expect}


def E(id, *, dive, steps, answer, hints, mistakes, follow, opt_why, bad_why, cleanup=None, symptoms=None):
    assert id not in ENRICH, id
    assert len(dive) >= 3 and len(steps) >= 4 and len(hints) >= 3 and len(mistakes) >= 3 and len(follow) >= 3, id
    ENRICH[id] = dict(dive=dive, steps=steps, answer=answer, hints=hints, mistakes=mistakes, follow=follow,
                      opt_why=opt_why, bad_why=bad_why, cleanup=cleanup, symptoms=symptoms)
