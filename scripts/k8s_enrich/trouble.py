"""Compact builder for break -> observe -> diagnose -> fix -> verify -> clean-up troubleshooting walkthroughs."""
from core import E, step

NSC = "kubectl create namespace kl-lab"
DEL = "kubectl delete namespace kl-lab --wait=false"


def T(id, *, dive, broken, broken_note, observe, diagnose, fix, verify, answer, hints, mistakes, follow, good, bad, extra=None, cleanup_cmds=None):
    """observe/diagnose/fix/verify are (commands, expect) tuples. broken is a list of commands."""
    steps = [
        step("Reproduce the fault in a disposable namespace", broken_note, [NSC] + broken, observe[1]),
        step("Observe the symptom", "Start from what Kubernetes reports before changing anything.", observe[0], observe[1]),
        step("Find the cause with evidence", "Read the object, its events and the related resources.", diagnose[0], diagnose[1]),
        step("Apply the smallest correct fix", "Change only the object that is actually wrong.", fix[0], fix[1]),
        step("Verify recovery end to end", "Check state, endpoints and a real request or log, not only the Pod phase.", verify[0], verify[1]),
    ]
    if extra:
        steps.insert(4, step(extra[0], extra[1], extra[2], extra[3]))
    steps.append(step("Clean up", "Remove everything the lab created.", (cleanup_cmds or []) + [DEL], "Lab removed."))
    # first step's expectation should describe the setup, not the symptom
    steps[0]["expect"] = "Objects are created; the fault is in place and visible in the next step."
    E(id, dive=dive, steps=steps, answer=answer, hints=hints, mistakes=mistakes, follow=follow, opt_why=good, bad_why=bad)
