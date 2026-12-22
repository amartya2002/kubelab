import type { DsaProblem } from "./problem-types";

const P = "Trees" as const;
const NODE = `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right`;

export const TREES: DsaProblem[] = [
  {
    id: "invert-binary-tree", n: 226, title: "Invert Binary Tree", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], viz: "invert-tree", setup: NODE,
    statement: "Mirror a binary tree: swap the left and right child of every node. Return the root.",
    examples: [["root = [4,2,7,1,3,6,9]", "[4,7,2,9,6,3,1]"], ["root = []", "[]"]],
    constraints: ["0 <= nodes <= 100"],
    hints: ["What does inverting a single node mean?", "Invert both subtrees recursively, or swap and push children on a stack/queue."],
    approach: ["Recursive DFS: invert(left), invert(right), swap them.", "Iterative: BFS with a queue, swapping children of each popped node."],
    insight: "A tree problem is almost always 'do something at this node, trust recursion for the children'.",
    time: "O(n)", space: "O(h) recursion",
    code: `def invert_tree(root):
    if not root:
        return None
    root.left, root.right = invert_tree(root.right), invert_tree(root.left)
    return root`,
    tests: [["toT(invert_tree(T([4,2,7,1,3,6,9])))", "[4,7,2,9,6,3,1]"], ["toT(invert_tree(T([2,1,3])))", "[2,3,1]"], ["toT(invert_tree(T([])))", "[]"]],
    pitfalls: ["Swap the already-inverted subtrees, or invert first and swap after: do not lose a reference.", "Return the root so the caller can use the result."],
    followUps: ["Symmetric Tree.", "Flip Equivalent Binary Trees."],
  },
  {
    id: "maximum-depth-of-binary-tree", n: 104, title: "Maximum Depth of Binary Tree", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], viz: "tree-traversals", setup: NODE,
    statement: "Return the number of nodes along the longest path from the root down to a leaf.",
    examples: [["root = [3,9,20,null,null,15,7]", "3"], ["root = [1,null,2]", "2"]],
    constraints: ["0 <= nodes <= 10^4"],
    hints: ["The depth of a node is 1 + the larger depth of its children.", "An empty tree has depth 0."],
    approach: ["Recursion: 0 for None, else 1 + max(depth(left), depth(right)).", "Iterative BFS: count levels."],
    insight: "Height is the simplest post-order computation: combine the children's answers on the way back up.",
    time: "O(n)", space: "O(h)",
    code: `def max_depth(root):
    if not root:
        return 0
    return 1 + max(max_depth(root.left), max_depth(root.right))`,
    tests: [["max_depth(T([3,9,20,None,None,15,7]))", "3"], ["max_depth(T([1,None,2]))", "2"], ["max_depth(T([]))", "0"]],
    pitfalls: ["Depth counts nodes here, not edges (check the definition in an interview).", "Python recursion depth is ~1000: a skewed tree of 10^4 nodes needs an iterative solution."],
    followUps: ["Minimum Depth (leaf rule!).", "Diameter of Binary Tree.", "Balanced Binary Tree."],
  },
  {
    id: "diameter-of-binary-tree", n: 543, title: "Diameter of Binary Tree", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "The diameter is the number of edges on the longest path between any two nodes (it need not pass through the root). Return it.",
    examples: [["root = [1,2,3,4,5]", "3", "Path 4 → 2 → 1 → 3."]],
    constraints: ["1 <= nodes <= 10^4"],
    hints: ["The longest path through a node uses its left height plus its right height.", "Compute heights bottom-up and update a global best on the way."],
    approach: ["DFS returns the height of each subtree.", "At every node the candidate diameter is left_height + right_height; keep the max."],
    insight: "One traversal can return one thing (height) while recording another (best diameter) as a side effect.",
    time: "O(n)", space: "O(h)",
    code: `def diameter_of_binary_tree(root):
    best = 0
    def height(node):
        nonlocal best
        if not node:
            return 0
        l, r = height(node.left), height(node.right)
        best = max(best, l + r)       # path bending at this node
        return 1 + max(l, r)
    height(root)
    return best`,
    tests: [["diameter_of_binary_tree(T([1,2,3,4,5]))", "3"], ["diameter_of_binary_tree(T([1,2]))", "1"], ["diameter_of_binary_tree(T([1]))", "0"]],
    pitfalls: ["Diameter in edges = l + r (heights counted in nodes below).", "Do not assume the path passes through the root."],
    followUps: ["Binary Tree Maximum Path Sum (same pattern with values).", "Longest Univalue Path."],
  },
  {
    id: "balanced-binary-tree", n: 110, title: "Balanced Binary Tree", difficulty: "easy", pattern: P, lists: ["neetcode150"], setup: NODE,
    statement: "A tree is height-balanced if, for every node, the heights of its two subtrees differ by at most 1. Decide whether a tree is balanced.",
    examples: [["root = [3,9,20,null,null,15,7]", "true"], ["root = [1,2,2,3,3,null,null,4,4]", "false"]],
    constraints: ["0 <= nodes <= 5000"],
    hints: ["Recomputing the height at every node is O(n²).", "Return a sentinel (like -1) from the height function when a subtree is already unbalanced."],
    approach: ["Single post-order pass returning height or -1 if unbalanced.", "If either child returns -1 or the heights differ by more than 1 return -1."],
    insight: "Piggy-back the 'is it balanced' check on the height computation so each node is visited once.",
    time: "O(n)", space: "O(h)",
    code: `def is_balanced(root):
    def height(node):
        if not node:
            return 0
        l = height(node.left)
        if l < 0:
            return -1
        r = height(node.right)
        if r < 0 or abs(l - r) > 1:
            return -1
        return 1 + max(l, r)
    return height(root) >= 0`,
    tests: [["is_balanced(T([3,9,20,None,None,15,7]))", "True"], ["is_balanced(T([1,2,2,3,3,None,None,4,4]))", "False"], ["is_balanced(T([]))", "True"]],
    pitfalls: ["Checking only the root's two subtrees is not enough; every node must be balanced."],
    followUps: ["Convert Sorted Array to Balanced BST."],
  },
  {
    id: "same-tree", n: 100, title: "Same Tree", difficulty: "easy", pattern: P, lists: ["neetcode150"], setup: NODE,
    statement: "Return true if two binary trees have the same structure and the same node values.",
    examples: [["p = [1,2,3], q = [1,2,3]", "true"], ["p = [1,2], q = [1,null,2]", "false"]],
    constraints: ["0 <= nodes <= 100"],
    hints: ["Two empty trees are the same; one empty and one not are different.", "Compare the roots, then the left subtrees and the right subtrees."],
    approach: ["Recursive comparison with three cases: both None, one None, values differ.", "Otherwise recurse on both sides."],
    insight: "Equality of recursive structures is recursive equality of their parts.",
    time: "O(n)", space: "O(h)",
    code: `def is_same_tree(p, q):
    if not p and not q:
        return True
    if not p or not q or p.val != q.val:
        return False
    return is_same_tree(p.left, q.left) and is_same_tree(p.right, q.right)`,
    tests: [["is_same_tree(T([1,2,3]),T([1,2,3]))", "True"], ["is_same_tree(T([1,2]),T([1,None,2]))", "False"], ["is_same_tree(T([1,2,1]),T([1,1,2]))", "False"]],
    pitfalls: ["Structure matters, not just the multiset of values."],
    followUps: ["Subtree of Another Tree.", "Symmetric Tree."],
  },
  {
    id: "subtree-of-another-tree", n: 572, title: "Subtree of Another Tree", difficulty: "easy", pattern: P, lists: ["neetcode150"], setup: NODE,
    statement: "Return true if some subtree of root has exactly the same structure and values as subRoot.",
    examples: [["root = [3,4,5,1,2], subRoot = [4,1,2]", "true"], ["root = [3,4,5,1,2,null,null,null,null,0], subRoot = [4,1,2]", "false"]],
    constraints: ["1 <= nodes(root) <= 2000", "1 <= nodes(subRoot) <= 1000"],
    hints: ["Reuse Same Tree.", "Try the check at every node of root."],
    approach: ["At each node of root test is_same_tree(node, subRoot).", "O(m·n) simple; serialising both trees and doing substring search gives O(m + n)."],
    insight: "Compose a known primitive (Same Tree) with a traversal that tries every candidate root.",
    time: "O(m · n)", space: "O(h)",
    code: `def is_subtree(root, sub):
    def same(a, b):
        if not a and not b:
            return True
        if not a or not b or a.val != b.val:
            return False
        return same(a.left, b.left) and same(a.right, b.right)
    if not sub:
        return True
    if not root:
        return False
    return same(root, sub) or is_subtree(root.left, sub) or is_subtree(root.right, sub)`,
    tests: [["is_subtree(T([3,4,5,1,2]),T([4,1,2]))", "True"], ["is_subtree(T([3,4,5,1,2,None,None,None,None,0]),T([4,1,2]))", "False"]],
    pitfalls: ["A subtree must include ALL descendants: matching only the top node is not enough."],
    followUps: ["Tree hashing / serialization to get O(n)."],
  },
  {
    id: "lowest-common-ancestor-bst", n: 235, title: "Lowest Common Ancestor of a Binary Search Tree", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "In a BST, find the lowest node that has both p and q as descendants (a node counts as its own descendant).",
    examples: [["root = [6,2,8,0,4,7,9,null,null,3,5], p = 2, q = 8", "6"], ["same tree, p = 2, q = 4", "2"]],
    constraints: ["2 <= nodes <= 10^5", "All values unique, p and q exist"],
    hints: ["Use the BST ordering instead of searching the whole tree.", "If both targets are smaller go left; both larger go right; otherwise you are at the split point."],
    approach: ["Generic tree: search both subtrees, O(n). That ignores the BST ordering.", "Use the ordering: walk from the root; p, q < node → left; p, q > node → right; otherwise the current node is the LCA."],
    insight: "The LCA is the first node where p and q fall on different sides (or equal the node).",
    time: "O(h)", space: "O(1)",
    code: `def lowest_common_ancestor(root, p, q):
    # p and q are node values here for simplicity
    node = root
    while node:
        if p < node.val and q < node.val:
            node = node.left
        elif p > node.val and q > node.val:
            node = node.right
        else:
            return node.val
    return None`,
    tests: [["lowest_common_ancestor(T([6,2,8,0,4,7,9,None,None,3,5]),2,8)", "6"], ["lowest_common_ancestor(T([6,2,8,0,4,7,9,None,None,3,5]),2,4)", "2"], ["lowest_common_ancestor(T([2,1]),2,1)", "2"]],
    pitfalls: ["This relies on BST order; for a general tree use the recursive version (LCA of Binary Tree).", "LeetCode passes TreeNodes; compare p.val and q.val."],
    followUps: ["Lowest Common Ancestor of a Binary Tree.", "Distance between two nodes."],
  },
  {
    id: "binary-tree-level-order-traversal", n: 102, title: "Binary Tree Level Order Traversal", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], viz: "tree-bfs", setup: NODE,
    statement: "Return the values of a binary tree level by level, from left to right.",
    examples: [["root = [3,9,20,null,null,15,7]", "[[3],[9,20],[15,7]]"]],
    constraints: ["0 <= nodes <= 2000"],
    hints: ["Breadth-first search uses a queue.", "Process exactly len(queue) nodes per round to isolate each level."],
    approach: ["Queue starts with the root.", "Each round snapshot the queue size, pop that many nodes, collect values and enqueue children."],
    insight: "Snapshotting the queue length at the start of a round is the standard trick to separate levels in BFS.",
    time: "O(n)", space: "O(w)",
    code: `from collections import deque

def level_order(root):
    if not root:
        return []
    q, res = deque([root]), []
    while q:
        level = []
        for _ in range(len(q)):
            node = q.popleft()
            level.append(node.val)
            if node.left:
                q.append(node.left)
            if node.right:
                q.append(node.right)
        res.append(level)
    return res`,
    tests: [["level_order(T([3,9,20,None,None,15,7]))", "[[3],[9,20],[15,7]]"], ["level_order(T([1]))", "[[1]]"], ["level_order(T([]))", "[]"]],
    pitfalls: ["Use len(q) captured before the loop; the queue grows while iterating.", "Pop from the left of a deque, not a list (O(n))."],
    followUps: ["Zigzag Level Order.", "Average of Levels.", "Binary Tree Right Side View."],
  },
  {
    id: "binary-tree-right-side-view", n: 199, title: "Binary Tree Right Side View", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Imagine standing on the right side of a binary tree. Return the values of the nodes you can see, top to bottom.",
    examples: [["root = [1,2,3,null,5,null,4]", "[1,3,4]"]],
    constraints: ["0 <= nodes <= 100"],
    hints: ["You see the last node of every level.", "BFS by level and keep the final element."],
    approach: ["Level-order BFS; after processing each level append the last node's value.", "DFS alternative: visit right child first and record the first node seen at each depth."],
    insight: "'Visible from the right' is simply 'rightmost on each level'.",
    time: "O(n)", space: "O(w)",
    code: `from collections import deque

def right_side_view(root):
    if not root:
        return []
    q, out = deque([root]), []
    while q:
        for _ in range(len(q)):
            node = q.popleft()
            last = node.val           # the final assignment is the rightmost node
            if node.left:
                q.append(node.left)
            if node.right:
                q.append(node.right)
        out.append(last)          # rightmost node processed this round
    return out`,
    tests: [["right_side_view(T([1,2,3,None,5,None,4]))", "[1,3,4]"], ["right_side_view(T([1,None,3]))", "[1,3]"], ["right_side_view(T([]))", "[]"], ["right_side_view(T([1,2]))", "[1,2]"]],
    pitfalls: ["A left subtree can be visible if the right side is shorter ([1,2] → [1,2]).", "Enqueue left before right so the last node popped per level is the rightmost."],
    followUps: ["Left side view.", "Boundary of Binary Tree."],
  },
  {
    id: "count-good-nodes-in-binary-tree", n: 1448, title: "Count Good Nodes in Binary Tree", difficulty: "medium", pattern: P, lists: ["neetcode150"], setup: NODE,
    statement: "A node is good if no node on the path from the root to it has a larger value. Count the good nodes.",
    examples: [["root = [3,1,4,3,null,1,5]", "4"], ["root = [3,3,null,4,2]", "3"]],
    constraints: ["1 <= nodes <= 10^5"],
    hints: ["Carry the maximum value seen on the path as a parameter.", "A node is good when node.val >= max_so_far."],
    approach: ["Brute force: for every node walk back up to the root checking the path (needs parent pointers or a path list): O(n·h).", "DFS(node, max_so_far): count 1 if node.val >= max_so_far, then recurse into both children with the updated max. One visit per node."],
    insight: "State that flows downward the tree (like a running max) is passed as an argument; results that flow upward are returned.",
    time: "O(n)", space: "O(h)",
    code: `def good_nodes(root):
    def dfs(node, best):
        if not node:
            return 0
        good = 1 if node.val >= best else 0
        best = max(best, node.val)
        return good + dfs(node.left, best) + dfs(node.right, best)
    return dfs(root, float('-inf'))`,
    tests: [["good_nodes(T([3,1,4,3,None,1,5]))", "4"], ["good_nodes(T([3,3,None,4,2]))", "3"], ["good_nodes(T([1]))", "1"]],
    pitfalls: ["Use >= (equal counts as good).", "Start with -infinity so the root is always good."],
    followUps: ["Path Sum I/II/III.", "Longest Univalue Path."],
  },
  {
    id: "validate-binary-search-tree", n: 98, title: "Validate Binary Search Tree", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], viz: "tree-traversals", setup: NODE,
    statement: "Decide whether a binary tree is a valid BST: for every node all values in its left subtree are smaller and all values in its right subtree are larger.",
    examples: [["root = [2,1,3]", "true"], ["root = [5,1,4,null,null,3,6]", "false", "3 is in the right subtree of 5 but is smaller."]],
    constraints: ["1 <= nodes <= 10^4", "-2^31 <= val <= 2^31 - 1"],
    hints: ["Checking only parent vs child is not enough.", "Pass down the valid range (low, high) for each node."],
    approach: ["DFS with bounds: left child must be in (low, node.val); right child in (node.val, high).", "Alternative: an in-order traversal must be strictly increasing."],
    insight: "Each node inherits constraints from ALL its ancestors, which is exactly an open interval.",
    time: "O(n)", space: "O(h)",
    code: `def is_valid_bst(root):
    def ok(node, low, high):
        if not node:
            return True
        if not (low < node.val < high):
            return False
        return ok(node.left, low, node.val) and ok(node.right, node.val, high)
    return ok(root, float('-inf'), float('inf'))`,
    tests: [["is_valid_bst(T([2,1,3]))", "True"], ["is_valid_bst(T([5,1,4,None,None,3,6]))", "False"], ["is_valid_bst(T([2,2,2]))", "False"], ["is_valid_bst(T([5,4,6,None,None,3,7]))", "False"]],
    pitfalls: ["Duplicates are invalid in the standard definition (strict inequalities).", "Using int min/max sentinels fails when the tree contains those values; use infinity."],
    followUps: ["Recover Binary Search Tree.", "Kth Smallest Element in a BST."],
  },
  {
    id: "kth-smallest-element-in-a-bst", n: 230, title: "Kth Smallest Element in a BST", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Return the kth smallest value (1-indexed) in a BST.",
    examples: [["root = [3,1,4,null,2], k = 1", "1"], ["root = [5,3,6,2,4,null,null,1], k = 3", "3"]],
    constraints: ["1 <= k <= n <= 10^4"],
    hints: ["In-order traversal of a BST yields sorted values.", "Stop as soon as you have visited k nodes."],
    approach: ["Simple: collect the whole in-order list and index it, O(n) time and space.", "Iterative in-order with an explicit stack; decrement k each time a node is visited and return when it hits 0, so you stop early."],
    insight: "A BST's in-order walk is the sorted order for free, so 'kth smallest' is 'stop at the kth step'.",
    time: "O(h + k)", space: "O(h)",
    code: `def kth_smallest(root, k):
    stack, node = [], root
    while stack or node:
        while node:
            stack.append(node)
            node = node.left          # go as far left as possible
        node = stack.pop()
        k -= 1
        if k == 0:
            return node.val
        node = node.right
    return None`,
    tests: [["kth_smallest(T([3,1,4,None,2]),1)", "1"], ["kth_smallest(T([5,3,6,2,4,None,None,1]),3)", "3"], ["kth_smallest(T([2,1]),2)", "2"]],
    pitfalls: ["Do not build the full sorted list unless you need to.", "If the tree is modified frequently, augment nodes with subtree sizes for O(h) queries."],
    followUps: ["Kth Largest (reverse in-order).", "Inorder Successor in BST."],
  },
  {
    id: "construct-binary-tree-from-preorder-and-inorder", n: 105, title: "Construct Binary Tree from Preorder and Inorder Traversal", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Given the preorder and inorder traversals of a binary tree with unique values, rebuild the tree.",
    examples: [["preorder = [3,9,20,15,7], inorder = [9,3,15,20,7]", "[3,9,20,null,null,15,7]"]],
    constraints: ["1 <= n <= 3000", "Unique values"],
    hints: ["The first preorder element is the root.", "Find the root in inorder: everything to its left is the left subtree."],
    approach: ["Map value → inorder index for O(1) lookup.", "Recursive build(lo, hi) consuming preorder left to right: root = preorder[i]; left subtree size comes from the inorder index."],
    insight: "Preorder tells you WHO is the root, inorder tells you HOW the remaining nodes split between left and right.",
    time: "O(n)", space: "O(n)",
    code: `def build_tree(preorder, inorder):
    pos = {v: i for i, v in enumerate(inorder)}
    it = iter(preorder)
    def build(lo, hi):                     # inorder slice [lo, hi]
        if lo > hi:
            return None
        root = TreeNode(next(it))
        mid = pos[root.val]
        root.left = build(lo, mid - 1)     # left first: preorder order
        root.right = build(mid + 1, hi)
        return root
    return build(0, len(inorder) - 1)`,
    tests: [["toT(build_tree([3,9,20,15,7],[9,3,15,20,7]))", "[3,9,20,None,None,15,7]"], ["toT(build_tree([1],[1]))", "[1]"], ["toT(build_tree([1,2],[2,1]))", "[1,2]"]],
    pitfalls: ["Build the LEFT subtree before the right so the preorder iterator is consumed in order.", "Slicing arrays at each level makes it O(n²); use indexes."],
    followUps: ["Construct from Inorder and Postorder.", "Serialize and Deserialize Binary Tree."],
  },
  {
    id: "binary-tree-maximum-path-sum", n: 124, title: "Binary Tree Maximum Path Sum", difficulty: "hard", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "A path is any sequence of connected nodes where each node appears at most once; it need not pass through the root. Return the maximum sum of node values over all paths.",
    examples: [["root = [1,2,3]", "6"], ["root = [-10,9,20,null,null,15,7]", "42", "15 + 20 + 7."]],
    constraints: ["1 <= nodes <= 3 * 10^4", "Values can be negative"],
    hints: ["For each node, the best path that bends there is node + best left gain + best right gain.", "A negative child gain should be treated as 0 (skip that branch)."],
    approach: ["DFS returns the best downward path starting at the node: node.val + max(0, left, right).", "While returning, update the global best with node.val + max(0, left) + max(0, right)."],
    insight: "A path that 'bends' at a node uses both children, but a path extending upward to the parent can only use one.",
    time: "O(n)", space: "O(h)",
    code: `def max_path_sum(root):
    best = float('-inf')
    def gain(node):
        nonlocal best
        if not node:
            return 0
        l = max(gain(node.left), 0)
        r = max(gain(node.right), 0)
        best = max(best, node.val + l + r)      # path bending at node
        return node.val + max(l, r)             # path continuing upward
    gain(root)
    return best`,
    tests: [["max_path_sum(T([1,2,3]))", "6"], ["max_path_sum(T([-10,9,20,None,None,15,7]))", "42"], ["max_path_sum(T([-3]))", "-3"], ["max_path_sum(T([2,-1]))", "2"]],
    pitfalls: ["Initialise best to -inf: all values may be negative.", "Return only one branch upward, never l + r."],
    followUps: ["Diameter of Binary Tree.", "Longest Path With Different Adjacent Characters."],
  },
  {
    id: "serialize-and-deserialize-binary-tree", n: 297, title: "Serialize and Deserialize Binary Tree", difficulty: "hard", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Design an algorithm to convert a binary tree to a string and back so that deserialize(serialize(root)) reproduces the same tree.",
    examples: [["root = [1,2,3,null,null,4,5]", "serialize → '1,2,N,N,3,4,N,N,5,N,N' (any format works)"]],
    constraints: ["0 <= nodes <= 10^4", "Values in [-1000, 1000]"],
    hints: ["Preorder with explicit markers for empty children is enough to rebuild uniquely.", "Deserialize by consuming tokens in the same order."],
    approach: ["serialize: preorder, write 'N' for None.", "deserialize: read tokens through an iterator; 'N' → None, else create a node and recursively build left then right."],
    insight: "A traversal that also records the empty positions is a complete description of the tree.",
    time: "O(n)", space: "O(n)",
    code: `def serialize(root):
    out = []
    def dfs(node):
        if not node:
            out.append('N')
            return
        out.append(str(node.val))
        dfs(node.left)
        dfs(node.right)
    dfs(root)
    return ','.join(out)

def deserialize(data):
    tokens = iter(data.split(','))
    def build():
        t = next(tokens)
        if t == 'N':
            return None
        node = TreeNode(int(t))
        node.left = build()
        node.right = build()
        return node
    return build()`,
    tests: [["toT(deserialize(serialize(T([1,2,3,None,None,4,5]))))", "[1,2,3,None,None,4,5]"], ["serialize(None)", "'N'"], ["toT(deserialize(serialize(T([1,None,2,None,3]))))", "[1,None,2,None,3]"]],
    pitfalls: ["Without null markers, preorder alone is ambiguous.", "Negative numbers and multi-digit values need a delimiter."],
    followUps: ["Serialize and Deserialize BST (no markers needed).", "Encode N-ary Tree to Binary Tree."],
  },
  {
    id: "lowest-common-ancestor-binary-tree", n: 236, title: "Lowest Common Ancestor of a Binary Tree", difficulty: "medium", pattern: P, lists: ["classic"], setup: NODE,
    statement: "For a general binary tree (not a BST), find the lowest common ancestor of two nodes p and q.",
    examples: [["root = [3,5,1,6,2,0,8,null,null,7,4], p = 5, q = 1", "3"], ["same tree, p = 5, q = 4", "5"]],
    constraints: ["2 <= nodes <= 10^5", "p and q exist and are distinct"],
    hints: ["Search both subtrees for p and q.", "If p is found in one side and q in the other, the current node is the LCA."],
    approach: ["DFS returns the node if it is p or q, else combines the children's results.", "If both children return non-None, the current node is the LCA; otherwise pass up whichever side is non-None."],
    insight: "Each call reports 'what did I find below me?'; the first node with answers from two different sides is where the paths meet.",
    time: "O(n)", space: "O(h)",
    code: `def lca(root, p, q):
    # p and q are values for simplicity; returns the value of the LCA
    def dfs(node):
        if not node:
            return None
        if node.val == p or node.val == q:
            return node
        left, right = dfs(node.left), dfs(node.right)
        if left and right:
            return node
        return left or right
    res = dfs(root)
    return res.val if res else None`,
    tests: [["lca(T([3,5,1,6,2,0,8,None,None,7,4]),5,1)", "3"], ["lca(T([3,5,1,6,2,0,8,None,None,7,4]),5,4)", "5"], ["lca(T([1,2]),1,2)", "1"]],
    pitfalls: ["When one node is an ancestor of the other, returning early at that node is correct.", "This assumes both nodes are in the tree."],
    followUps: ["LCA of Deepest Leaves.", "Distance Between Two Nodes."],
  },
];
