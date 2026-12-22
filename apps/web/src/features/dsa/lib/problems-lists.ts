import type { DsaProblem } from "./problem-types";

const P = "Linked List" as const;
const NODE = `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next`;

export const LISTS: DsaProblem[] = [
  {
    id: "reverse-linked-list", n: 206, title: "Reverse Linked List", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], viz: "reverse-linked-list", setup: NODE,
    statement: "Reverse a singly linked list and return the new head.",
    examples: [["head = [1,2,3,4,5]", "[5,4,3,2,1]"], ["head = [1,2]", "[2,1]"], ["head = []", "[]"]],
    constraints: ["0 <= number of nodes <= 5000"],
    hints: ["You need to remember the next node before you overwrite cur.next.", "Keep a prev pointer that becomes the new tail-to-head chain."],
    approach: ["Recursive: reverse the rest, then make head.next.next = head. Uses O(n) stack.", "Iterative: prev = None; for each cur save nxt, point cur.next at prev, then advance both pointers."],
    insight: "Reversing a list is just flipping each arrow while carrying a pointer to the part you have already reversed.",
    time: "O(n)", space: "O(1)",
    code: `def reverse_list(head):
    prev, cur = None, head
    while cur:
        nxt = cur.next      # remember the rest
        cur.next = prev     # flip the arrow
        prev, cur = cur, nxt
    return prev`,
    brute: { code: `def reverse_list(head):
    vals = []
    while head:
        vals.append(head.val)
        head = head.next
    dummy = tail = ListNode()
    for v in reversed(vals):
        tail.next = ListNode(v)
        tail = tail.next
    return dummy.next`, why: "Works but allocates a whole new list: O(n) extra space and loses the in-place requirement." },
    tests: [["toL(reverse_list(L([1,2,3,4,5])))", "[5,4,3,2,1]"], ["toL(reverse_list(L([1,2])))", "[2,1]"], ["toL(reverse_list(L([])))", "[]"]],
    pitfalls: ["Save cur.next BEFORE reassigning it.", "Return prev (the new head), not cur (None at the end)."],
    followUps: ["Reverse Linked List II (sublist).", "Reverse Nodes in k-Group.", "Palindrome Linked List."],
  },
  {
    id: "merge-two-sorted-lists", n: 21, title: "Merge Two Sorted Lists", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Merge two sorted linked lists into one sorted list by splicing together their nodes, and return its head.",
    examples: [["list1 = [1,2,4], list2 = [1,3,4]", "[1,1,2,3,4,4]"], ["list1 = [], list2 = [0]", "[0]"]],
    constraints: ["0 <= nodes per list <= 50", "Both lists sorted ascending"],
    hints: ["A dummy head node removes the 'which list starts' special case.", "Always append the smaller of the two current heads."],
    approach: ["Create dummy and a tail pointer.", "While both lists are non-empty append the smaller node and advance that list.", "Attach whichever list still has nodes."],
    insight: "A dummy sentinel node removes edge cases at the head of the output, a trick that appears in nearly every list problem.",
    time: "O(m + n)", space: "O(1)",
    code: `def merge_two_lists(a, b):
    dummy = tail = ListNode()
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b          # one of them is exhausted
    return dummy.next`,
    tests: [["toL(merge_two_lists(L([1,2,4]),L([1,3,4])))", "[1,1,2,3,4,4]"], ["toL(merge_two_lists(L([]),L([0])))", "[0]"], ["toL(merge_two_lists(L([]),L([])))", "[]"]],
    pitfalls: ["Do not forget to attach the leftover tail.", "Use <= so the merge is stable."],
    followUps: ["Merge k Sorted Lists.", "Sort List (merge sort on a linked list)."],
  },
  {
    id: "linked-list-cycle", n: 141, title: "Linked List Cycle", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], viz: "floyd-cycle", setup: NODE,
    statement: "Return true if a linked list contains a cycle (some node can be reached again by following next pointers).",
    examples: [["head = [3,2,0,-4], tail connects to index 1", "true"], ["head = [1], no cycle", "false"]],
    constraints: ["0 <= nodes <= 10^4", "Aim for O(1) extra space"],
    hints: ["A hash set of visited nodes works in O(n) space.", "Two runners at different speeds must meet inside a cycle."],
    approach: ["Floyd's tortoise and hare: slow moves 1 step, fast moves 2.", "If fast reaches None there is no cycle; if they meet there is."],
    insight: "In a loop the fast pointer gains one node per step on the slow pointer, so they must eventually collide.",
    time: "O(n)", space: "O(1)",
    code: `def has_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            return True
    return False`,
    tests: [["(lambda h:(setattr(h.next.next.next,'next',h.next),has_cycle(h))[1])(L([3,2,0,-4]))", "True"], ["has_cycle(L([1]))", "False"], ["has_cycle(L([]))", "False"], ["has_cycle(L([1,2,3]))", "False"]],
    pitfalls: ["Check both fast and fast.next before dereferencing.", "Compare node identity (is), not value."],
    followUps: ["Linked List Cycle II (find the entry node).", "Find the Duplicate Number (same idea on an array).", "Happy Number."],
  },
  {
    id: "reorder-list", n: 143, title: "Reorder List", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Reorder L0 → L1 → … → Ln into L0 → Ln → L1 → Ln−1 → L2 → … in place, changing only the pointers.",
    examples: [["head = [1,2,3,4]", "[1,4,2,3]"], ["head = [1,2,3,4,5]", "[1,5,2,4,3]"]],
    constraints: ["1 <= n <= 5 * 10^4"],
    hints: ["Split in the middle, reverse the second half, then interleave.", "Use slow/fast pointers to find the middle."],
    approach: ["Find the middle with slow/fast.", "Cut the list and reverse the second half.", "Weave nodes from the first half and the reversed second half alternately."],
    insight: "A hard-looking problem is three easy ones in sequence: find middle, reverse, merge.",
    time: "O(n)", space: "O(1)",
    code: `def reorder_list(head):
    if not head or not head.next:
        return
    slow, fast = head, head
    while fast.next and fast.next.next:
        slow, fast = slow.next, fast.next.next
    second, slow.next = slow.next, None      # cut in the middle
    prev = None
    while second:                            # reverse the second half
        nxt = second.next
        second.next = prev
        prev, second = second, nxt
    first, second = head, prev
    while second:                            # interleave
        n1, n2 = first.next, second.next
        first.next = second
        second.next = n1
        first, second = n1, n2`,
    tests: [["(lambda h:(reorder_list(h),toL(h))[1])(L([1,2,3,4]))", "[1,4,2,3]"], ["(lambda h:(reorder_list(h),toL(h))[1])(L([1,2,3,4,5]))", "[1,5,2,4,3]"], ["(lambda h:(reorder_list(h),toL(h))[1])(L([1]))", "[1]"], ["(lambda h:(reorder_list(h),toL(h))[1])(L([1,2]))", "[1,2]"]],
    pitfalls: ["Terminate the first half (slow.next = None) or you create a cycle.", "Loop while the second half has nodes; the first half may be one longer."],
    followUps: ["Palindrome Linked List (same split + reverse).", "Odd Even Linked List."],
  },
  {
    id: "remove-nth-node-from-end", n: 19, title: "Remove Nth Node From End of List", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Remove the nth node from the end of a linked list and return its head, in one pass.",
    examples: [["head = [1,2,3,4,5], n = 2", "[1,2,3,5]"], ["head = [1], n = 1", "[]"]],
    constraints: ["1 <= size <= 30", "1 <= n <= size"],
    hints: ["Two passes (count, then delete) is easy. Can you do it with two pointers n apart?", "Start with a dummy node so removing the head is not a special case."],
    approach: ["Move `fast` n steps ahead of `slow` (both start at dummy).", "Move both until fast is at the last node; slow.next is the node to delete."],
    insight: "Keeping two pointers a fixed gap apart turns 'n from the end' into 'when the leader hits the end, the follower is in position'.",
    time: "O(n)", space: "O(1)",
    code: `def remove_nth_from_end(head, n):
    dummy = ListNode(0, head)
    slow = fast = dummy
    for _ in range(n):
        fast = fast.next
    while fast.next:
        slow, fast = slow.next, fast.next
    slow.next = slow.next.next      # unlink the target
    return dummy.next`,
    tests: [["toL(remove_nth_from_end(L([1,2,3,4,5]),2))", "[1,2,3,5]"], ["toL(remove_nth_from_end(L([1]),1))", "[]"], ["toL(remove_nth_from_end(L([1,2]),2))", "[2]"], ["toL(remove_nth_from_end(L([1,2]),1))", "[1]"]],
    pitfalls: ["Without the dummy, deleting the head needs separate code.", "Advance fast exactly n steps, then stop when fast.next is None."],
    followUps: ["Delete the middle node.", "Rotate List."],
  },
  {
    id: "add-two-numbers", n: 2, title: "Add Two Numbers", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Two non-negative integers are stored as linked lists with digits in reverse order. Add them and return the sum as a linked list in the same format.",
    examples: [["l1 = [2,4,3], l2 = [5,6,4]", "[7,0,8]", "342 + 465 = 807."], ["l1 = [9,9,9], l2 = [1]", "[0,0,0,1]"]],
    constraints: ["1 <= length <= 100", "No leading zeros except the number 0"],
    hints: ["Reverse order means the least significant digit comes first, exactly what addition needs.", "Carry can survive after both lists end."],
    approach: ["Walk both lists in lockstep with a carry.", "digit = (a + b + carry) % 10; carry = (a + b + carry) // 10.", "Continue while either list has nodes or carry is non-zero."],
    insight: "Schoolbook addition, one column at a time; the list order already matches how you add by hand.",
    time: "O(max(m, n))", space: "O(1) extra",
    code: `def add_two_numbers(l1, l2):
    dummy = tail = ListNode()
    carry = 0
    while l1 or l2 or carry:
        total = carry
        if l1:
            total += l1.val
            l1 = l1.next
        if l2:
            total += l2.val
            l2 = l2.next
        carry, digit = divmod(total, 10)
        tail.next = ListNode(digit)
        tail = tail.next
    return dummy.next`,
    tests: [["toL(add_two_numbers(L([2,4,3]),L([5,6,4])))", "[7,0,8]"], ["toL(add_two_numbers(L([0]),L([0])))", "[0]"], ["toL(add_two_numbers(L([9,9,9]),L([1])))", "[0,0,0,1]"]],
    pitfalls: ["The final carry needs its own node.", "Do not convert to int and back: lists can be longer than any native integer."],
    followUps: ["Add Two Numbers II (most significant first: stack or reverse).", "Multiply Strings."],
  },
  {
    id: "copy-list-with-random-pointer", n: 138, title: "Copy List with Random Pointer", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    setup: `class Node:
    def __init__(self, val=0, next=None, random=None):
        self.val = val
        self.next = next
        self.random = random`,
    statement: "Each node has a next pointer and a random pointer to any node (or None). Build a deep copy of the list.",
    examples: [["[[7,None],[13,0],[11,4],[10,2],[1,0]]", "an identical independent structure"]],
    constraints: ["0 <= n <= 1000"],
    hints: ["You cannot set copy.random until the target copy exists.", "A dict from original node → copy resolves pointers in a second pass."],
    approach: ["Pass 1: create a copy of every node and store original → copy.", "Pass 2: wire copy.next and copy.random through the dictionary (None maps to None).", "O(1)-space variant: interleave copies after each original, set randoms, then split."],
    insight: "Separate creating nodes from wiring pointers: once every copy exists, wiring is a simple lookup.",
    time: "O(n)", space: "O(n)",
    code: `def copy_random_list(head):
    clone = {None: None}
    cur = head
    while cur:
        clone[cur] = Node(cur.val)
        cur = cur.next
    cur = head
    while cur:
        clone[cur].next = clone[cur.next]
        clone[cur].random = clone[cur.random]
        cur = cur.next
    return clone[head]`,
    tests: [["(lambda a,b,c:(setattr(a,'next',b),setattr(b,'next',c),setattr(a,'random',c),setattr(c,'random',a),(lambda h:(h is not a, h.val, h.next.val, h.random.val, h.random is not c, h.next.next.random.val, h.next.next.random is h))(copy_random_list(a)))[-1])(Node(1),Node(2),Node(3))", "(True,1,2,3,True,1,True)"], ["copy_random_list(None)", "None"]],
    pitfalls: ["Mapping None → None avoids special cases.", "Copy by value, not by reference: new nodes only."],
    followUps: ["Clone Graph (same dictionary idea).", "Clone a binary tree with random pointers."],
  },
  {
    id: "find-the-duplicate-number", n: 287, title: "Find the Duplicate Number", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "An array of n + 1 integers holds values in [1, n] with exactly one value repeated (possibly many times). Return it without modifying the array and using O(1) extra space.",
    examples: [["nums = [1,3,4,2,2]", "2"], ["nums = [3,1,3,4,2]", "3"]],
    constraints: ["1 <= n <= 10^5", "Read-only array, O(1) space"],
    hints: ["Treat the array as a function i → nums[i]. What does a duplicate imply for the graph?", "Two indexes pointing to the same value means two edges enter one node: a cycle."],
    approach: ["Hash set: O(n) space. Sorting: modifies the array.", "Floyd on the implicit linked list i → nums[i]: find the meeting point in the cycle, then restart one pointer from 0; they meet at the cycle entrance = the duplicate."],
    insight: "Pigeonhole forces a cycle in the index → value graph, and the cycle's entrance is the duplicated value.",
    time: "O(n)", space: "O(1)",
    code: `def find_duplicate(nums):
    slow = fast = 0
    while True:
        slow = nums[slow]
        fast = nums[nums[fast]]
        if slow == fast:
            break
    slow = 0
    while slow != fast:             # both move one step: meet at the entrance
        slow = nums[slow]
        fast = nums[fast]
    return slow`,
    tests: [["find_duplicate([1,3,4,2,2])", "2"], ["find_duplicate([3,1,3,4,2])", "3"], ["find_duplicate([2,2,2,2,2])", "2"], ["find_duplicate([1,1])", "1"]],
    pitfalls: ["Start from index 0 (never a value in 1..n), which guarantees you enter the cycle.", "Works only for values in [1, n]."],
    followUps: ["Linked List Cycle II.", "Missing Number / First Missing Positive (index-as-hash)."],
  },
  {
    id: "lru-cache", n: 146, title: "LRU Cache", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Design a cache with get(key) and put(key, value), both O(1). When capacity is exceeded evict the least recently used key. Both operations count as a 'use'.",
    examples: [["cap = 2; put(1,1); put(2,2); get(1); put(3,3); get(2); put(4,4); get(1); get(3); get(4)", "1, -1, -1, 3, 4"]],
    constraints: ["1 <= capacity <= 3000", "Up to 2 * 10^5 operations"],
    hints: ["A dict gives O(1) lookup but no recency order.", "A doubly linked list gives O(1) move-to-front and remove-from-back; the dict points into it."],
    approach: ["Hash map key → node of a doubly linked list ordered by recency (most recent at the head).", "get: move node to the front. put: insert or update at the front; if over capacity remove the tail node and its map entry.", "In Python an OrderedDict does exactly this; interviewers usually want the manual version."],
    insight: "Combine two structures: the hash map for lookup speed and the linked list for ordering, each covering the other's weakness.",
    time: "O(1) per operation", space: "O(capacity)",
    code: `class Node:
    def __init__(self, key=0, val=0):
        self.key, self.val = key, val
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity):
        self.cap = capacity
        self.map = {}
        self.head, self.tail = Node(), Node()      # sentinels
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _push_front(self, node):
        node.next, node.prev = self.head.next, self.head
        self.head.next.prev = node
        self.head.next = node

    def get(self, key):
        if key not in self.map:
            return -1
        node = self.map[key]
        self._remove(node)
        self._push_front(node)
        return node.val

    def put(self, key, value):
        if key in self.map:
            self._remove(self.map[key])
        node = self.map[key] = Node(key, value)
        self._push_front(node)
        if len(self.map) > self.cap:
            lru = self.tail.prev
            self._remove(lru)
            del self.map[lru.key]`,
    tests: [["(lambda c:[c.put(1,1),c.put(2,2),c.get(1),c.put(3,3),c.get(2),c.put(4,4),c.get(1),c.get(3),c.get(4)])(LRUCache(2))", "[None,None,1,None,-1,None,-1,3,4]"], ["(lambda c:[c.put(2,1),c.put(2,2),c.get(2)])(LRUCache(1))", "[None,None,2]"]],
    pitfalls: ["Store the key in the node so eviction can delete the dict entry.", "put on an existing key must also refresh recency."],
    followUps: ["LFU Cache.", "Add TTL expiry.", "A thread-safe cache (what Redis, CDNs and kernel page caches face)."],
  },
  {
    id: "merge-k-sorted-lists", n: 23, title: "Merge k Sorted Lists", difficulty: "hard", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Merge k sorted linked lists into a single sorted list.",
    examples: [["lists = [[1,4,5],[1,3,4],[2,6]]", "[1,1,2,3,4,4,5,6]"]],
    constraints: ["0 <= k <= 10^4", "Total nodes <= 10^4"],
    hints: ["Merging lists one after another costs O(k·N).", "A min-heap holding the current head of each list always gives the next smallest node."],
    approach: ["Min-heap of (value, list index, node). Pop the smallest, append it, push its successor.", "Alternative: divide and conquer, merging lists in pairs: O(N log k)."],
    insight: "The next output node is always one of the k current heads; a heap finds the minimum of k candidates in O(log k).",
    time: "O(N log k)", space: "O(k)",
    code: `import heapq

def merge_k_lists(lists):
    heap = []
    for i, node in enumerate(lists):
        if node:
            heapq.heappush(heap, (node.val, i, node))   # i breaks ties (nodes are not comparable)
    dummy = tail = ListNode()
    while heap:
        _, i, node = heapq.heappop(heap)
        tail.next = node
        tail = node
        if node.next:
            heapq.heappush(heap, (node.next.val, i, node.next))
    return dummy.next`,
    tests: [["toL(merge_k_lists([L([1,4,5]),L([1,3,4]),L([2,6])]))", "[1,1,2,3,4,4,5,6]"], ["toL(merge_k_lists([]))", "[]"], ["toL(merge_k_lists([L([])]))", "[]"], ["toL(merge_k_lists([None,L([1])]))", "[1]"]],
    pitfalls: ["Without the index tie-breaker Python tries to compare ListNode objects and raises TypeError.", "Skip empty lists when seeding the heap."],
    followUps: ["Merge two lists (the building block).", "Smallest Range Covering Elements from K Lists.", "External merge sort of files too big for memory."],
  },
  {
    id: "reverse-nodes-in-k-group", n: 25, title: "Reverse Nodes in k-Group", difficulty: "hard", pattern: P, lists: ["blind75", "neetcode150"], setup: NODE,
    statement: "Reverse the nodes of a list k at a time. If the remaining nodes are fewer than k, leave them as they are. Only node pointers may change.",
    examples: [["head = [1,2,3,4,5], k = 2", "[2,1,4,3,5]"], ["head = [1,2,3,4,5], k = 3", "[3,2,1,4,5]"]],
    constraints: ["1 <= k <= n <= 5000"],
    hints: ["First check that k nodes remain; if not, stop.", "Reverse the group in place, then reconnect it to the previous group and the next group."],
    approach: ["Use a dummy node and a group_prev pointer.", "For each group find its kth node; if missing, break.", "Reverse the k nodes between group_prev and kth.next, then link group_prev to the new group head and move group_prev to the old group head (now tail)."],
    insight: "Treat each k-block as an independent 'reverse a sublist' with a known successor, and stitch the blocks together.",
    time: "O(n)", space: "O(1)",
    code: `def reverse_k_group(head, k):
    dummy = ListNode(0, head)
    group_prev = dummy
    while True:
        kth = group_prev
        for _ in range(k):
            kth = kth.next
            if not kth:
                return dummy.next
        group_next = kth.next
        prev, cur = group_next, group_prev.next      # prev starts at the successor
        while cur is not group_next:
            nxt = cur.next
            cur.next = prev
            prev, cur = cur, nxt
        old_head = group_prev.next                   # becomes the tail of the group
        group_prev.next = kth
        group_prev = old_head`,
    tests: [["toL(reverse_k_group(L([1,2,3,4,5]),2))", "[2,1,4,3,5]"], ["toL(reverse_k_group(L([1,2,3,4,5]),3))", "[3,2,1,4,5]"], ["toL(reverse_k_group(L([1]),1))", "[1]"], ["toL(reverse_k_group(L([1,2,3,4]),4))", "[4,3,2,1]"]],
    pitfalls: ["Initialise prev to group_next so the reversed block links forward automatically.", "Save the old group head before relinking: it is the new tail."],
    followUps: ["Reverse Linked List II.", "Swap Nodes in Pairs (k = 2)."],
  },
];
