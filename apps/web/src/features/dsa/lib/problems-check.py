import ast, json, sys

HARNESS = """
from collections import deque, defaultdict, Counter
import heapq, bisect, math, itertools, functools, collections

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def L(vals):
    head = None
    for v in reversed(vals):
        head = ListNode(v, head)
    return head

def toL(head, limit=1000):
    out = []
    while head and len(out) < limit:
        out.append(head.val)
        head = head.next
    return out

def T(level):
    if not level or level[0] is None:
        return None
    root = TreeNode(level[0])
    q = deque([root])
    i = 1
    while q and i < len(level):
        node = q.popleft()
        if i < len(level) and level[i] is not None:
            node.left = TreeNode(level[i]); q.append(node.left)
        i += 1
        if i < len(level) and level[i] is not None:
            node.right = TreeNode(level[i]); q.append(node.right)
        i += 1
    return root

def toT(root):
    if not root:
        return []
    out, q = [], deque([root])
    while q:
        n = q.popleft()
        if n is None:
            out.append(None)
        else:
            out.append(n.val); q.append(n.left); q.append(n.right)
    while out and out[-1] is None:
        out.pop()
    return out
"""

problems = json.load(sys.stdin)
failed = 0
for p in problems:
    ns = {}
    try:
        exec(HARNESS, ns)
        if p.get("setup"):
            exec(p["setup"], ns)
        exec(p["code"], ns)
    except Exception as e:
        print(f"FAIL {p['id']}: solution does not load: {e!r}")
        failed += 1
        continue
    brute_ns = {}
    if p.get("brute"):
        try:
            exec(HARNESS, brute_ns)
            if p.get("setup"):
                exec(p["setup"], brute_ns)
            exec(p["brute"]["code"], brute_ns)
        except Exception as e:
            print(f"FAIL {p['id']}: brute does not load: {e!r}")
            failed += 1
    for expr, expected in p["tests"]:
        try:
            got = eval(expr, ns)
            want = ast.literal_eval(expected)
            if got != want:
                print(f"FAIL {p['id']}: {expr} -> {got!r}, expected {want!r}")
                failed += 1
        except Exception as e:
            print(f"FAIL {p['id']}: {expr} raised {e!r}")
            failed += 1
print(f"checked {len(problems)} problems, {failed} failure(s)")
sys.exit(1 if failed else 0)
