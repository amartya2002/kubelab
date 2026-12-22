import type { DsaProblem } from "./problem-types";

export const HEAPS: DsaProblem[] = [
  {
    id: "kth-largest-element-in-a-stream", n: 703, title: "Kth Largest Element in a Stream", difficulty: "easy", pattern: "Heap / Priority Queue", lists: ["neetcode150"], viz: "min-heap",
    statement: "Design a class that is given k and an initial list of numbers. Each call to add(val) inserts a number and returns the kth largest element seen so far.",
    examples: [["k = 3, nums = [4,5,8,2]; add(3), add(5), add(10), add(9), add(4)", "4, 5, 5, 8, 8"]],
    constraints: ["1 <= k <= 10^4", "Up to 10^4 calls to add"],
    hints: ["You only ever need the k largest numbers.", "A MIN-heap of size k keeps the kth largest at its root."],
    approach: ["Sorting after every add is O(n log n) per call.", "Keep a min-heap of the k largest values. Push the new value; if the heap grows beyond k pop the smallest. The root is the answer."],
    insight: "To track the top k you need a min-heap: the root is the weakest member and is the one to evict.",
    time: "O(log k) per add", space: "O(k)",
    code: `import heapq

class KthLargest:
    def __init__(self, k, nums):
        self.k = k
        self.heap = []
        for x in nums:
            self.add(x)

    def add(self, val):
        heapq.heappush(self.heap, val)
        if len(self.heap) > self.k:
            heapq.heappop(self.heap)       # drop the smallest of the top-k+1
        return self.heap[0]`,
    tests: [["(lambda o:[o.add(3),o.add(5),o.add(10),o.add(9),o.add(4)])(KthLargest(3,[4,5,8,2]))", "[4,5,5,8,8]"], ["(lambda o:[o.add(-3),o.add(-2),o.add(0),o.add(4)])(KthLargest(1,[]))", "[-3,-2,0,4]"]],
    pitfalls: ["Max-heap is the wrong tool: you would have to keep all elements.", "Python heapq is a min-heap; negate values for a max-heap."],
    followUps: ["Kth Largest Element in an Array (quickselect).", "Top K Frequent Elements."],
  },
  {
    id: "last-stone-weight", n: 1046, title: "Last Stone Weight", difficulty: "easy", pattern: "Heap / Priority Queue", lists: ["neetcode150"],
    statement: "Repeatedly smash the two heaviest stones together. If equal both vanish; otherwise the heavier one shrinks by the lighter's weight. Return the weight of the last stone (0 if none remain).",
    examples: [["stones = [2,7,4,1,8,1]", "1"]],
    constraints: ["1 <= stones.length <= 30"],
    hints: ["You always need the two largest values.", "A max-heap gives you the largest in O(log n)."],
    approach: ["Negate values and use heapq as a max-heap.", "Pop two, push the difference if non-zero, repeat until at most one remains."],
    insight: "Repeated 'take the extreme element' is the textbook use case for a priority queue.",
    time: "O(n log n)", space: "O(n)",
    code: `import heapq

def last_stone_weight(stones):
    heap = [-s for s in stones]
    heapq.heapify(heap)
    while len(heap) > 1:
        a = -heapq.heappop(heap)
        b = -heapq.heappop(heap)
        if a != b:
            heapq.heappush(heap, -(a - b))
    return -heap[0] if heap else 0`,
    tests: [["last_stone_weight([2,7,4,1,8,1])", "1"], ["last_stone_weight([1])", "1"], ["last_stone_weight([3,3])", "0"]],
    pitfalls: ["Remember to negate when popping and pushing."],
    followUps: ["Last Stone Weight II (knapsack)."],
  },
  {
    id: "k-closest-points-to-origin", n: 973, title: "K Closest Points to Origin", difficulty: "medium", pattern: "Heap / Priority Queue", lists: ["blind75", "neetcode150"],
    statement: "Given points on a plane, return the k points closest to the origin (Euclidean distance). The answer may be in any order.",
    examples: [["points = [[1,3],[-2,2]], k = 1", "[[-2,2]]"], ["points = [[3,3],[5,-1],[-2,4]], k = 2", "[[3,3],[-2,4]]"]],
    constraints: ["1 <= k <= points.length <= 10^4"],
    hints: ["Compare squared distances: no square root needed.", "Keep a max-heap of size k holding the best candidates so far."],
    approach: ["Sort all points by distance: O(n log n).", "Max-heap of size k on (−distance², point): evict the farthest when it grows past k: O(n log k).", "Quickselect gives O(n) average."],
    insight: "For 'k smallest', keep a max-heap of size k: its root is the worst of the current best k.",
    time: "O(n log k)", space: "O(k)",
    code: `import heapq

def k_closest(points, k):
    heap = []                                   # (-dist2, x, y)
    for x, y in points:
        d = x * x + y * y
        heapq.heappush(heap, (-d, x, y))
        if len(heap) > k:
            heapq.heappop(heap)                 # farthest of k+1
    return [[x, y] for _, x, y in heap]`,
    tests: [["sorted(k_closest([[1,3],[-2,2]],1))", "[[-2,2]]"], ["sorted(k_closest([[3,3],[5,-1],[-2,4]],2))", "[[-2,4],[3,3]]"]],
    pitfalls: ["Skip sqrt: monotonic so ordering is unchanged.", "heapq.nsmallest(k, points, key=...) is a valid short answer."],
    followUps: ["Kth Largest Element in an Array.", "Find K Closest Elements."],
  },
  {
    id: "kth-largest-element-in-an-array", n: 215, title: "Kth Largest Element in an Array", difficulty: "medium", pattern: "Heap / Priority Queue", lists: ["blind75", "neetcode150"],
    statement: "Return the kth largest element of an unsorted array (the kth in sorted order, not the kth distinct).",
    examples: [["nums = [3,2,1,5,6,4], k = 2", "5"], ["nums = [3,2,3,1,2,4,5,5,6], k = 4", "4"]],
    constraints: ["1 <= k <= n <= 10^5"],
    hints: ["Sorting works in O(n log n).", "A min-heap of size k or quickselect does better."],
    approach: ["Sort and index: O(n log n).", "Min-heap of size k: O(n log k).", "Quickselect: partition around a pivot and recurse on the side that contains index n − k: O(n) average."],
    insight: "You do not need a fully sorted array, only the position of one element: partition, then keep only the side that matters.",
    time: "O(n) average", space: "O(1)",
    code: `import random

def find_kth_largest(nums, k):
    target = len(nums) - k                  # index in ascending order
    lo, hi = 0, len(nums) - 1
    while True:
        pivot = nums[random.randint(lo, hi)]
        lt, i, gt = lo, lo, hi              # 3-way partition
        while i <= gt:
            if nums[i] < pivot:
                nums[lt], nums[i] = nums[i], nums[lt]
                lt += 1; i += 1
            elif nums[i] > pivot:
                nums[i], nums[gt] = nums[gt], nums[i]
                gt -= 1
            else:
                i += 1
        if target < lt:
            hi = lt - 1
        elif target > gt:
            lo = gt + 1
        else:
            return pivot`,
    tests: [["find_kth_largest([3,2,1,5,6,4],2)", "5"], ["find_kth_largest([3,2,3,1,2,4,5,5,6],4)", "4"], ["find_kth_largest([1],1)", "1"], ["find_kth_largest([2,2,2],2)", "2"]],
    pitfalls: ["Random pivots avoid the O(n²) worst case on sorted input.", "A 3-way partition handles many duplicates."],
    followUps: ["Top K Frequent Elements.", "Median of an unsorted array."],
  },
  {
    id: "task-scheduler", n: 621, title: "Task Scheduler", difficulty: "medium", pattern: "Heap / Priority Queue", lists: ["blind75", "neetcode150"],
    statement: "Each task is a letter and takes one unit. The same letter must be separated by at least n units of idle or other tasks. Return the minimum total time to finish all tasks.",
    examples: [["tasks = ['A','A','A','B','B','B'], n = 2", "8", "A B _ A B _ A B."]],
    constraints: ["1 <= tasks.length <= 10^4", "0 <= n <= 100"],
    hints: ["The most frequent task determines the frame.", "Count how many tasks tie for the maximum frequency."],
    approach: ["Heap simulation: always run the most frequent available task, park it in a cooldown queue.", "Formula: frames = max_count − 1 slots of size n + 1, plus the number of tasks with max count; the answer is max(len(tasks), that)."],
    insight: "The busiest letter forces a skeleton of (max_count − 1) gaps; everything else fits into the gaps and only adds time if there are more tasks than slots.",
    time: "O(n)", space: "O(1)",
    code: `from collections import Counter

def least_interval(tasks, n):
    counts = Counter(tasks).values()
    max_count = max(counts)
    num_max = sum(1 for c in counts if c == max_count)
    frame = (max_count - 1) * (n + 1) + num_max
    return max(len(tasks), frame)`,
    tests: [["least_interval(['A','A','A','B','B','B'],2)", "8"], ["least_interval(['A','A','A','B','B','B'],0)", "6"], ["least_interval(['A','A','A','A','A','A','B','C','D','E','F','G'],2)", "16"]],
    pitfalls: ["If tasks outnumber the frame the idle time is zero: take the max with len(tasks).", "Count ties for the max frequency."],
    followUps: ["Reorganize String.", "Rearrange String k Distance Apart."],
  },
  {
    id: "find-median-from-data-stream", n: 295, title: "Find Median from Data Stream", difficulty: "hard", pattern: "Heap / Priority Queue", lists: ["blind75", "neetcode150"],
    statement: "Design a structure supporting add_num(num) and find_median() on a growing stream.",
    examples: [["add(1), add(2), median → 1.5, add(3), median → 2", ""]],
    constraints: ["Up to 5 * 10^4 calls", "find_median is called only after at least one add"],
    hints: ["Keep the smaller half and the larger half separately.", "Max-heap for the lower half, min-heap for the upper half, kept within one element of each other."],
    approach: ["Sorting each time: O(n log n) per query.", "Two heaps: lower (max-heap via negation) and upper (min-heap). Push to lower, move its max to upper, rebalance so len(lower) >= len(upper) and differ by at most 1.", "Median is the top of lower, or the average of both tops."],
    insight: "The median only depends on the middle boundary, so keep just the two heap tops there instead of a sorted list.",
    time: "add O(log n), median O(1)", space: "O(n)",
    code: `import heapq

class MedianFinder:
    def __init__(self):
        self.lo = []        # max-heap (store negatives): smaller half
        self.hi = []        # min-heap: larger half

    def add_num(self, num):
        heapq.heappush(self.lo, -num)
        heapq.heappush(self.hi, -heapq.heappop(self.lo))   # largest of lo -> hi
        if len(self.hi) > len(self.lo):
            heapq.heappush(self.lo, -heapq.heappop(self.hi))

    def find_median(self):
        if len(self.lo) > len(self.hi):
            return float(-self.lo[0])
        return (-self.lo[0] + self.hi[0]) / 2`,
    tests: [["(lambda m:(m.add_num(1),m.add_num(2),m.find_median(),m.add_num(3),m.find_median())[2::2])(MedianFinder())", "(1.5, 2.0)"], ["(lambda m:([m.add_num(x) for x in [5,1,9,3]],m.find_median())[1])(MedianFinder())", "4.0"]],
    pitfalls: ["Negate on both push and pop for the max-heap.", "Keep the invariant len(lo) in {len(hi), len(hi) + 1}."],
    followUps: ["Sliding Window Median.", "Percentiles (p95 latency) from a stream with t-digest or HDR histograms."],
  },
];

export const BACKTRACKING: DsaProblem[] = [
  {
    id: "subsets", n: 78, title: "Subsets", difficulty: "medium", pattern: "Backtracking", lists: ["blind75", "neetcode150"], viz: "subsets",
    statement: "Return all possible subsets (the power set) of an array of unique integers. The result must not contain duplicate subsets.",
    examples: [["nums = [1,2,3]", "[[],[1],[2],[1,2],[3],[1,3],[2,3],[1,2,3]]"], ["nums = [0]", "[[],[0]]"]],
    constraints: ["1 <= n <= 10", "All elements unique"],
    hints: ["For each element you decide: include it or skip it.", "Build the answer by recursing on the next index with and without the element."],
    approach: ["Binary decision tree of depth n: 2ⁿ leaves.", "DFS(i, path): if i == n record a copy of path; else try with nums[i] (append, recurse, pop) and without it."],
    insight: "Backtracking is DFS over a decision tree: make a choice, recurse, then undo the choice so the next branch starts clean.",
    time: "O(n · 2ⁿ)", space: "O(n) recursion",
    code: `def subsets(nums):
    res, path = [], []
    def dfs(i):
        if i == len(nums):
            res.append(path[:])          # copy, path keeps changing
            return
        path.append(nums[i])             # choose
        dfs(i + 1)
        path.pop()                       # un-choose
        dfs(i + 1)                       # skip
    dfs(0)
    return res`,
    tests: [["sorted(sorted(s) for s in subsets([1,2,3]))", "[[],[1],[1,2],[1,2,3],[1,3],[2],[2,3],[3]]"], ["sorted(subsets([0]))", "[[],[0]]"]],
    pitfalls: ["Append a COPY of path (path[:]), not the list itself.", "Always undo the choice (pop) after recursing."],
    followUps: ["Subsets II (duplicates).", "Combinations.", "Generate subsets with bitmasks."],
  },
  {
    id: "combination-sum", n: 39, title: "Combination Sum", difficulty: "medium", pattern: "Backtracking", lists: ["blind75", "neetcode150"],
    statement: "Given distinct positive integers and a target, return all unique combinations that sum to the target. The same number may be used unlimited times.",
    examples: [["candidates = [2,3,6,7], target = 7", "[[2,2,3],[7]]"], ["candidates = [2,3,5], target = 8", "[[2,2,2,2],[2,3,3],[3,5]]"]],
    constraints: ["1 <= candidates.length <= 30", "2 <= candidates[i] <= 40", "1 <= target <= 40"],
    hints: ["At each step choose a candidate at index >= the previous choice to avoid permutations.", "Stop when the remaining target is 0 (record) or negative (prune)."],
    approach: ["dfs(start, remaining, path): for i in range(start, n): take candidates[i] and recurse with the SAME i (reuse allowed).", "Sort candidates and break early when a candidate exceeds remaining."],
    insight: "Passing a `start` index makes combinations unordered, so [2,3] and [3,2] are never both generated.",
    time: "O(2^target) worst case", space: "O(target)",
    code: `def combination_sum(candidates, target):
    candidates.sort()
    res, path = [], []
    def dfs(start, remaining):
        if remaining == 0:
            res.append(path[:])
            return
        for i in range(start, len(candidates)):
            c = candidates[i]
            if c > remaining:
                break                       # sorted: nothing later fits either
            path.append(c)
            dfs(i, remaining - c)           # i, not i + 1: reuse allowed
            path.pop()
    dfs(0, target)
    return res`,
    tests: [["sorted(combination_sum([2,3,6,7],7))", "[[2,2,3],[7]]"], ["sorted(combination_sum([2,3,5],8))", "[[2,2,2,2],[2,3,3],[3,5]]"], ["combination_sum([2],1)", "[]"]],
    pitfalls: ["Recursing with i + 1 would forbid reuse (that is Combination Sum II).", "Without a start index you generate every permutation."],
    followUps: ["Combination Sum II (no reuse, duplicates in input).", "Coin Change (DP)."],
  },
  {
    id: "permutations", n: 46, title: "Permutations", difficulty: "medium", pattern: "Backtracking", lists: ["blind75", "neetcode150"],
    statement: "Return all permutations of an array of distinct integers.",
    examples: [["nums = [1,2,3]", "[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]"]],
    constraints: ["1 <= n <= 6", "Distinct values"],
    hints: ["At each position try every element that has not been used.", "Track which indexes are already in the current path."],
    approach: ["DFS with a `used` boolean array.", "When path length equals n record a copy; otherwise try each unused element."],
    insight: "A permutation is a sequence of n choices without repeats; the recursion depth is n and the branching shrinks by one each level.",
    time: "O(n · n!)", space: "O(n)",
    code: `def permute(nums):
    res, path = [], []
    used = [False] * len(nums)
    def dfs():
        if len(path) == len(nums):
            res.append(path[:])
            return
        for i, x in enumerate(nums):
            if used[i]:
                continue
            used[i] = True
            path.append(x)
            dfs()
            path.pop()
            used[i] = False
    dfs()
    return res`,
    tests: [["sorted(permute([1,2,3]))", "[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]"], ["permute([1])", "[[1]]"], ["len(permute([1,2,3,4]))", "24"]],
    pitfalls: ["Reset used[i] when you backtrack.", "Permutations II (duplicates) needs sorting plus a skip rule."],
    followUps: ["Permutations II.", "Next Permutation.", "Letter Case Permutation."],
  },
  {
    id: "subsets-ii", n: 90, title: "Subsets II", difficulty: "medium", pattern: "Backtracking", lists: ["neetcode150"],
    statement: "Given an array that may contain duplicates, return all unique subsets.",
    examples: [["nums = [1,2,2]", "[[],[1],[1,2],[1,2,2],[2],[2,2]]"]],
    constraints: ["1 <= n <= 10"],
    hints: ["Sort so equal values are adjacent.", "At a given depth, never start a branch with the same value twice."],
    approach: ["Generate all 2ⁿ subsets and deduplicate with a set of tuples: correct but wasteful.", "Sort, then dfs(start, path): record path; for i in range(start, n): skip nums[i] if i > start and it equals nums[i − 1]; otherwise take it and recurse with i + 1."],
    insight: "Skipping duplicates at the same recursion level removes duplicate branches while still allowing both copies in different depths.",
    time: "O(n · 2ⁿ)", space: "O(n)",
    code: `def subsets_with_dup(nums):
    nums.sort()
    res, path = [], []
    def dfs(start):
        res.append(path[:])
        for i in range(start, len(nums)):
            if i > start and nums[i] == nums[i - 1]:
                continue                     # same value already tried at this level
            path.append(nums[i])
            dfs(i + 1)
            path.pop()
    dfs(0)
    return res`,
    tests: [["sorted(subsets_with_dup([1,2,2]))", "[[],[1],[1,2],[1,2,2],[2],[2,2]]"], ["subsets_with_dup([0])", "[[],[0]]"]],
    pitfalls: ["The condition is i > start, NOT i > 0, or you would forbid [2,2].", "Sorting is required for the adjacent-duplicate check."],
    followUps: ["Combination Sum II.", "Permutations II."],
  },
  {
    id: "combination-sum-ii", n: 40, title: "Combination Sum II", difficulty: "medium", pattern: "Backtracking", lists: ["neetcode150"],
    statement: "Candidates may contain duplicates and each number can be used at most once. Return all unique combinations summing to the target.",
    examples: [["candidates = [10,1,2,7,6,1,5], target = 8", "[[1,1,6],[1,2,5],[1,7],[2,6]]"]],
    constraints: ["1 <= n <= 100", "1 <= target <= 30"],
    hints: ["Combine Combination Sum (start index) with Subsets II (skip duplicates).", "Sort first so you can prune and skip duplicates."],
    approach: ["Generate every subset and filter by sum, deduplicating with a set: exponential and wasteful.", "Sort. dfs(start, remaining): for i from start; skip duplicates at the same level; stop when candidates[i] > remaining; recurse with i + 1."],
    insight: "Two independent rules compose: a start index prevents reordering, a same-level duplicate skip prevents repeated sets.",
    time: "O(2ⁿ)", space: "O(n)",
    code: `def combination_sum2(candidates, target):
    candidates.sort()
    res, path = [], []
    def dfs(start, remaining):
        if remaining == 0:
            res.append(path[:])
            return
        for i in range(start, len(candidates)):
            if i > start and candidates[i] == candidates[i - 1]:
                continue
            if candidates[i] > remaining:
                break
            path.append(candidates[i])
            dfs(i + 1, remaining - candidates[i])
            path.pop()
    dfs(0, target)
    return res`,
    tests: [["sorted(combination_sum2([10,1,2,7,6,1,5],8))", "[[1,1,6],[1,2,5],[1,7],[2,6]]"], ["sorted(combination_sum2([2,5,2,1,2],5))", "[[1,2,2],[5]]"]],
    pitfalls: ["Use i + 1 (no reuse).", "Duplicate skip uses i > start."],
    followUps: ["Combination Sum III.", "Target Sum."],
  },
  {
    id: "word-search", n: 79, title: "Word Search", difficulty: "medium", pattern: "Backtracking", lists: ["blind75", "neetcode150"],
    statement: "Given a grid of letters and a word, decide whether the word can be built from sequentially adjacent cells (up, down, left, right) without reusing a cell.",
    examples: [["board = [['A','B','C','E'],['S','F','C','S'],['A','D','E','E']], word = 'ABCCED'", "true"], ["same board, word = 'ABCB'", "false"]],
    constraints: ["1 <= m, n <= 6", "1 <= word.length <= 15"],
    hints: ["Start a DFS from every cell that matches the first letter.", "Mark the current cell as used while exploring and restore it afterwards."],
    approach: ["dfs(r, c, i): if i == len(word) return True; out of bounds or mismatch return False.", "Temporarily replace board[r][c] with '#', try the four neighbours, then restore the letter."],
    insight: "Marking the cell in place and un-marking on the way back is the cheapest 'visited' set for backtracking on a grid.",
    time: "O(m · n · 4^L)", space: "O(L)",
    code: `def exist(board, word):
    rows, cols = len(board), len(board[0])
    def dfs(r, c, i):
        if i == len(word):
            return True
        if r < 0 or c < 0 or r >= rows or c >= cols or board[r][c] != word[i]:
            return False
        saved, board[r][c] = board[r][c], '#'          # mark visited
        found = (dfs(r + 1, c, i + 1) or dfs(r - 1, c, i + 1) or
                 dfs(r, c + 1, i + 1) or dfs(r, c - 1, i + 1))
        board[r][c] = saved                             # backtrack
        return found
    return any(dfs(r, c, 0) for r in range(rows) for c in range(cols))`,
    tests: [["exist([list('ABCE'),list('SFCS'),list('ADEE')],'ABCCED')", "True"], ["exist([list('ABCE'),list('SFCS'),list('ADEE')],'SEE')", "True"], ["exist([list('ABCE'),list('SFCS'),list('ADEE')],'ABCB')", "False"]],
    pitfalls: ["Restore the cell even when the recursion succeeds only if you need the board afterwards.", "Check bounds before indexing."],
    followUps: ["Word Search II (trie).", "Number of Islands."],
  },
  {
    id: "palindrome-partitioning", n: 131, title: "Palindrome Partitioning", difficulty: "medium", pattern: "Backtracking", lists: ["neetcode150"],
    statement: "Partition a string so that every part is a palindrome. Return all possible partitions.",
    examples: [["s = 'aab'", "[['a','a','b'],['aa','b']]"]],
    constraints: ["1 <= s.length <= 16"],
    hints: ["Try every prefix that is a palindrome as the first part.", "Recurse on the remainder."],
    approach: ["Enumerate all 2^(n-1) ways to cut the string, then filter the ones where every part is a palindrome.", "Prune early instead: dfs(start): if start == n record path. For end in start+1..n: if s[start:end] is a palindrome, append it, recurse from end, pop."],
    insight: "A partition is a sequence of cut positions; backtracking tries each valid next cut.",
    time: "O(n · 2ⁿ)", space: "O(n)",
    code: `def partition(s):
    res, path = [], []
    def dfs(start):
        if start == len(s):
            res.append(path[:])
            return
        for end in range(start + 1, len(s) + 1):
            part = s[start:end]
            if part == part[::-1]:
                path.append(part)
                dfs(end)
                path.pop()
    dfs(0)
    return res`,
    tests: [["sorted(partition('aab'))", "[['a','a','b'],['aa','b']]"], ["partition('a')", "[['a']]"]],
    pitfalls: ["Precomputing a palindrome DP table speeds up repeated checks.", "Copy path when recording."],
    followUps: ["Palindrome Partitioning II (min cuts, DP).", "Word Break."],
  },
  {
    id: "letter-combinations-of-a-phone-number", n: 17, title: "Letter Combinations of a Phone Number", difficulty: "medium", pattern: "Backtracking", lists: ["neetcode150"],
    statement: "Given a string of digits 2-9, return all letter combinations that the number could represent on a phone keypad (2 = abc, 3 = def, …, 9 = wxyz).",
    examples: [["digits = '23'", "['ad','ae','af','bd','be','bf','cd','ce','cf']"], ["digits = ''", "[]"]],
    constraints: ["0 <= digits.length <= 4"],
    hints: ["Each digit is an independent choice among 3 or 4 letters.", "Recurse digit by digit."],
    approach: ["Iterative product: start with [''] and extend every partial string with each letter of the next digit.", "Recursive: dfs(i, path): when i == len(digits) record; otherwise for each letter of digits[i] append and recurse."],
    insight: "A Cartesian product expressed as a depth-n recursion, one level per digit.",
    time: "O(4ⁿ · n)", space: "O(n)",
    code: `def letter_combinations(digits):
    if not digits:
        return []
    phone = {'2': 'abc', '3': 'def', '4': 'ghi', '5': 'jkl',
             '6': 'mno', '7': 'pqrs', '8': 'tuv', '9': 'wxyz'}
    res = []
    def dfs(i, path):
        if i == len(digits):
            res.append(''.join(path))
            return
        for ch in phone[digits[i]]:
            path.append(ch)
            dfs(i + 1, path)
            path.pop()
    dfs(0, [])
    return res`,
    tests: [["letter_combinations('23')", "['ad','ae','af','bd','be','bf','cd','ce','cf']"], ["letter_combinations('')", "[]"], ["letter_combinations('2')", "['a','b','c']"]],
    pitfalls: ["Empty input returns [], not ['']."],
    followUps: ["Generate Parentheses.", "Letter Case Permutation."],
  },
  {
    id: "n-queens", n: 51, title: "N-Queens", difficulty: "hard", pattern: "Backtracking", lists: ["blind75", "neetcode150"], viz: "n-queens",
    statement: "Place n queens on an n×n board so that no two attack each other (same row, column or diagonal). Return every distinct solution as a board of strings.",
    examples: [["n = 4", "[['.Q..','...Q','Q...','..Q.'],['..Q.','Q...','...Q','.Q..']]"], ["n = 1", "[['Q']]"]],
    constraints: ["1 <= n <= 9"],
    hints: ["Place one queen per row; only the column needs to be chosen.", "Track used columns and the two diagonals (r − c and r + c) in sets."],
    approach: ["dfs(row): for every column c not attacked, place a queen, recurse to the next row, remove it.", "Attack check in O(1): c in cols, r − c in diag1, r + c in diag2."],
    insight: "Constraint tracking with sets turns the safety check into O(1) and prunes whole subtrees early.",
    time: "O(n!)", space: "O(n)",
    code: `def solve_n_queens(n):
    res = []
    cols, d1, d2 = set(), set(), set()
    queens = []                                    # queens[r] = column in row r
    def dfs(r):
        if r == n:
            res.append(['.' * c + 'Q' + '.' * (n - c - 1) for c in queens])
            return
        for c in range(n):
            if c in cols or (r - c) in d1 or (r + c) in d2:
                continue
            cols.add(c); d1.add(r - c); d2.add(r + c); queens.append(c)
            dfs(r + 1)
            cols.remove(c); d1.remove(r - c); d2.remove(r + c); queens.pop()
    dfs(0)
    return res`,
    tests: [["sorted(solve_n_queens(4))", "[['..Q.','Q...','...Q','.Q..'],['.Q..','...Q','Q...','..Q.']]"], ["solve_n_queens(1)", "[['Q']]"], ["len(solve_n_queens(6))", "4"], ["len(solve_n_queens(8))", "92"]],
    pitfalls: ["Diagonals: r − c is constant on one diagonal, r + c on the other.", "Undo ALL tracking structures when backtracking."],
    followUps: ["N-Queens II (count only).", "Sudoku Solver."],
  },
  {
    id: "generate-parentheses", n: 22, title: "Generate Parentheses", difficulty: "medium", pattern: "Backtracking", lists: ["blind75", "neetcode150"],
    statement: "Given n pairs of parentheses, generate all combinations of well-formed parentheses.",
    examples: [["n = 3", "['((()))','(()())','(())()','()(())','()()()']"], ["n = 1", "['()']"]],
    constraints: ["1 <= n <= 8"],
    hints: ["You may add '(' while fewer than n have been used.", "You may add ')' only while it would not exceed the opens."],
    approach: ["Generate all 2^(2n) strings and keep the valid ones: far too many.", "dfs(open, close, path): if both equal n record. If open < n add '('; if close < open add ')'. Only valid prefixes are ever built."],
    insight: "Encode validity as the rule 'closes never exceed opens' and generate only valid strings, instead of filtering all 2^(2n).",
    time: "O(4ⁿ / √n)", space: "O(n)",
    code: `def generate_parenthesis(n):
    res = []
    def dfs(opened, closed, path):
        if opened == closed == n:
            res.append(''.join(path))
            return
        if opened < n:
            path.append('(')
            dfs(opened + 1, closed, path)
            path.pop()
        if closed < opened:
            path.append(')')
            dfs(opened, closed + 1, path)
            path.pop()
    dfs(0, 0, [])
    return res`,
    tests: [["sorted(generate_parenthesis(3))", "['((()))','(()())','(())()','()(())','()()()']"], ["generate_parenthesis(1)", "['()']"], ["len(generate_parenthesis(5))", "42"]],
    pitfalls: ["Counting Catalan numbers: n = 5 gives 42 strings.", "Pruning invalid prefixes is what makes backtracking fast."],
    followUps: ["Valid Parentheses.", "Longest Valid Parentheses.", "Remove Invalid Parentheses."],
  },
];

export const TRIES: DsaProblem[] = [
  {
    id: "implement-trie", n: 208, title: "Implement Trie (Prefix Tree)", difficulty: "medium", pattern: "Tries", lists: ["blind75", "neetcode150"],
    statement: "Implement a trie with insert(word), search(word) and starts_with(prefix).",
    examples: [["insert('apple'); search('apple'); search('app'); starts_with('app'); insert('app'); search('app')", "true, false, true, true"]],
    constraints: ["Lowercase words, up to 3 * 10^4 operations"],
    hints: ["Each node holds a map from character to child.", "Mark the node where a complete word ends."],
    approach: ["Walk the characters, creating missing children.", "search needs the end marker; starts_with only needs the path to exist."],
    insight: "A trie shares prefixes, so lookup time depends on the word length, not on how many words are stored.",
    time: "O(L) per operation", space: "O(total characters)",
    code: `class Trie:
    def __init__(self):
        self.root = {}

    def insert(self, word):
        node = self.root
        for ch in word:
            node = node.setdefault(ch, {})
        node['$'] = True                    # end-of-word marker

    def _walk(self, s):
        node = self.root
        for ch in s:
            if ch not in node:
                return None
            node = node[ch]
        return node

    def search(self, word):
        node = self._walk(word)
        return node is not None and '$' in node

    def starts_with(self, prefix):
        return self._walk(prefix) is not None`,
    tests: [["(lambda t:(t.insert('apple'),t.search('apple'),t.search('app'),t.starts_with('app'),t.insert('app'),t.search('app'))[1:])(Trie())", "(True,False,True,None,True)"]],
    pitfalls: ["A prefix is not automatically a word: keep the end marker.", "A dict-of-dicts is the shortest Python trie; use a node class for typed languages."],
    followUps: ["Design Add and Search Words.", "Autocomplete / typeahead systems.", "Longest Common Prefix."],
  },
  {
    id: "design-add-and-search-words", n: 211, title: "Design Add and Search Words Data Structure", difficulty: "medium", pattern: "Tries", lists: ["blind75", "neetcode150"],
    statement: "Design add_word(word) and search(word) where the search word may contain '.' that matches any single letter.",
    examples: [["add('bad'), add('dad'), add('mad'); search('pad'), search('bad'), search('.ad'), search('b..')", "false, true, true, true"]],
    constraints: ["At most 2 '.' wildcards per search word in the classic version", "Up to 10^4 calls"],
    hints: ["Use a trie.", "When you see '.', try every child and recurse."],
    approach: ["Insert as in a normal trie.", "search(i, node): literal letters follow one child; '.' branches into all children (DFS)."],
    insight: "A wildcard turns the single-path lookup into a DFS over the trie.",
    time: "O(L) normal, up to O(26^w · L) with w wildcards", space: "O(total characters)",
    code: `class WordDictionary:
    def __init__(self):
        self.root = {}

    def add_word(self, word):
        node = self.root
        for ch in word:
            node = node.setdefault(ch, {})
        node['$'] = True

    def search(self, word):
        def dfs(i, node):
            if i == len(word):
                return '$' in node
            ch = word[i]
            if ch == '.':
                return any(dfs(i + 1, child) for k, child in node.items() if k != '$')
            return ch in node and dfs(i + 1, node[ch])
        return dfs(0, self.root)`,
    tests: [["(lambda d:([d.add_word(w) for w in ['bad','dad','mad']],[d.search('pad'),d.search('bad'),d.search('.ad'),d.search('b..'),d.search('b.'),d.search('...')])[1])(WordDictionary())", "[False,True,True,True,False,True]"]],
    pitfalls: ["Skip the '$' key when expanding wildcards.", "Return '$' in node only when all characters are consumed."],
    followUps: ["Word Search II.", "Regular expression matching (DP)."],
  },
  {
    id: "word-search-ii", n: 212, title: "Word Search II", difficulty: "hard", pattern: "Tries", lists: ["blind75", "neetcode150"],
    statement: "Given a grid of letters and a list of words, return all words that can be built from adjacent cells (no cell reused within a word).",
    examples: [["board = [['o','a','a','n'],['e','t','a','e'],['i','h','k','r'],['i','f','l','v']], words = ['oath','pea','eat','rain']", "['eat','oath']"]],
    constraints: ["1 <= m, n <= 12", "1 <= words.length <= 3 * 10^4"],
    hints: ["Running Word Search once per word is far too slow.", "Put all words in a trie and walk the grid once, following trie edges."],
    approach: ["Build a trie from all words (store the full word at its terminal node).", "DFS from every cell; abandon a path when the next letter is not a child in the trie.", "Prune: delete trie leaves after a word is found."],
    insight: "A trie lets one grid traversal test all words at once and cut off any path that cannot be a prefix of any word.",
    time: "O(m · n · 4^L)", space: "O(total word characters)",
    code: `def find_words(board, words):
    root = {}
    for w in words:
        node = root
        for ch in w:
            node = node.setdefault(ch, {})
        node['$'] = w                              # store the word at the end node
    rows, cols = len(board), len(board[0])
    found = []
    def dfs(r, c, parent):
        ch = board[r][c]
        node = parent[ch]
        if '$' in node:
            found.append(node.pop('$'))            # report once
        board[r][c] = '#'
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and board[nr][nc] in node:
                dfs(nr, nc, node)
        board[r][c] = ch
        if not node:
            del parent[ch]                         # prune exhausted branches
    for r in range(rows):
        for c in range(cols):
            if board[r][c] in root:
                dfs(r, c, root)
    return found`,
    tests: [["sorted(find_words([list('oaan'),list('etae'),list('ihkr'),list('iflv')],['oath','pea','eat','rain']))", "['eat','oath']"], ["find_words([list('ab'),list('cd')],['abcb'])", "[]"]],
    pitfalls: ["Remove the word after finding it so duplicates are not reported twice.", "Restore the board cell on the way back."],
    followUps: ["Boggle solver.", "Prefix-based autocomplete with ranking."],
  },
];
