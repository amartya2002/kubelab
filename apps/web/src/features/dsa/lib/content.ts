import type { QuizQuestion } from "@/features/learning/components/quiz";
import * as F from "./frames";
import type { Frame } from "./frames";

export interface VizVariant {
  label: string;
  /** Editable input shown above the animation; parsed by run. */
  input?: { label: string; value: string };
  run: (input: string) => Frame[];
  pseudo: string[];
}

export interface Problem { title: string; difficulty: "easy" | "medium" | "hard"; prompt: string; hint: string; solution: string; explain: string }

export interface DsaTopic {
  id: string;
  title: string;
  emoji: string;
  category: "Foundations" | "Linear structures" | "Trees & graphs" | "Dynamic programming" | "Techniques";
  level: 1 | 2 | 3;
  summary: string;
  intuition: string[];
  signals: string[];
  recipe: string[];
  devops: string;
  complexity: string;
  template: string;
  pitfalls: string[];
  viz: VizVariant[];
  problems: Problem[];
  quiz: QuizQuestion[];
}

const nums = (s: string, fallback: number[]) => {
  const out = s.split(/[\s,]+/).filter(Boolean).map(Number).filter((n) => Number.isFinite(n));
  return out.length ? out.slice(0, 14) : fallback;
};
const word = (s: string, fallback: string, max = 14) => (s.trim() || fallback).slice(0, max);

export const DSA_TOPICS: DsaTopic[] = [
  {
    id: "complexity", title: "Big-O & complexity", emoji: "📈", category: "Foundations", level: 1,
    summary: "How running time and memory grow as input grows. The language every other topic is described in.",
    intuition: [
      "Big-O ignores constants and keeps the dominant term: 3n² + 10n + 7 is O(n²). It answers 'what happens when n gets 10x bigger?'.",
      "O(1) — a hash lookup. O(log n) — halving each step (binary search). O(n) — touch each item once. O(n log n) — good sorting. O(n²) — every pair. O(2ⁿ) — every subset.",
      "Rule of thumb for interviews: ~10⁸ simple operations per second. n = 10⁵ means O(n²) = 10¹⁰ → too slow; you need O(n log n) or better.",
    ],
    signals: ["n ≤ 20 → exponential/backtracking is fine", "n ≤ 10³ → O(n²) ok", "n ≤ 10⁵–10⁶ → O(n log n) or O(n)", "Huge n or streams → O(1)/O(log n) per item"],
    recipe: ["Count loops: nested loops over n multiply.", "Recursion: (branches)^(depth) calls unless memoized.", "Halving the problem each step adds a log n factor.", "Space: count extra arrays, maps and the recursion stack."],
    devops: "Same reasoning as capacity planning: a kubectl get pods -A that is O(pods) is fine; a controller doing O(pods²) reconciliation work melts the API server at 10k pods. etcd lookups are O(log n) B-tree reads.",
    complexity: "Constants matter in practice, but growth rate decides scalability.",
    template: "def has_duplicate(nums):\n    # O(n^2): compare every pair\n    for i in range(len(nums)):\n        for j in range(i + 1, len(nums)):\n            if nums[i] == nums[j]:\n                return True\n    return False\n\ndef has_duplicate_fast(nums):\n    # O(n) time, O(n) space: trade memory for speed\n    seen = set()\n    for x in nums:\n        if x in seen:\n            return True\n        seen.add(x)\n    return False",
    pitfalls: ["`x in list` is O(n), `x in set` is O(1).", "String concatenation in a loop can be O(n²).", "Slicing (a[1:]) copies — O(k)."],
    viz: [
      { label: "Sorting n² vs n log n", input: { label: "Array", value: "8 3 6 1 9 2 7 4" }, run: (s) => F.bubbleSort(nums(s, [8, 3, 6, 1, 9, 2, 7, 4])), pseudo: ["bubble sort (O(n²))", "for each pass:", "  compare neighbours", "  swap if out of order", "  stop early if no swaps", "done"] },
      { label: "Binary search (log n)", input: { label: "Target in 1..31 (odd)", value: "23" }, run: (s) => F.binarySearch([1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31], Number(s) || 23), pseudo: ["lo, hi = 0, n-1", "while lo <= hi:", "  mid = (lo+hi)//2", "  if a[mid]==t: return mid", "  if a[mid] < t: lo = mid+1", "  else: hi = mid-1", "return -1"] },
    ],
    problems: [
      { title: "Contains Duplicate", difficulty: "easy", prompt: "Return true if any value appears at least twice.", hint: "Trade memory for time.", solution: "def contains_duplicate(nums):\n    return len(set(nums)) != len(nums)", explain: "Set build is O(n). The O(n²) pair check times out for n = 10⁵." },
      { title: "Estimate the complexity", difficulty: "easy", prompt: "for i in range(n):\n    j = 1\n    while j < n:\n        j *= 2\nWhat is the time complexity?", hint: "How many times can you double before reaching n?", solution: "# outer loop: n\n# inner loop: log2(n)\n# total: O(n log n)", explain: "Doubling (or halving) loops run log n times." },
    ],
    quiz: [
      { q: "n = 200,000. Which complexity will likely pass a 1-second limit?", options: ["O(n²)", "O(n log n)", "O(2ⁿ)", "O(n³)"], answer: 1, why: "n log n ≈ 3.5M operations; n² = 4×10¹⁰ is far too slow." },
      { q: "Complexity of 5n + 3n log n + 100?", options: ["O(n)", "O(n log n)", "O(100)", "O(5n)"], answer: 1, why: "Keep the dominant term: n log n grows faster than n." },
      { q: "Checking `x in my_list` in Python is…", options: ["O(1)", "O(log n)", "O(n)", "O(n²)"], answer: 2, why: "Lists are scanned linearly. Use a set/dict for O(1) average membership." },
      { q: "Naive recursive Fibonacci f(n) = f(n-1) + f(n-2) costs…", options: ["O(n)", "O(n²)", "O(2ⁿ)", "O(log n)"], answer: 2, why: "Two branches per call, depth n → ~2ⁿ calls (precisely ~1.6ⁿ). Memoization makes it O(n)." },
    ],
  },
  {
    id: "sorting", title: "Sorting algorithms", emoji: "📊", category: "Foundations", level: 1,
    summary: "Ordering data is the first step of countless solutions: binary search, two pointers, greedy, dedupe.",
    intuition: [
      "Simple sorts (bubble, insertion) compare neighbours: O(n²) but tiny constant and great on nearly sorted data.",
      "Divide and conquer sorts split the problem. Merge sort splits evenly then merges (always n log n, stable). Quick sort partitions around a pivot (in-place, fastest in practice, O(n²) worst case).",
      "In interviews you rarely implement sorting — you call sorted() and reason that it costs O(n log n). But knowing partition and merge unlocks quickselect and 'merge k sorted lists'.",
    ],
    signals: ["'Find pairs/triplets' → sort + two pointers", "'Meetings/intervals' → sort by start or end", "'k-th largest' → quickselect or heap", "'Merge sorted streams' → merge step / heap"],
    recipe: ["Can sorting first simplify the problem? It's O(n log n) — usually affordable.", "Pick the key (by end time, by length, by custom tuple).", "Need stability (keep equal items' order)? Python's sort (Timsort) is stable."],
    devops: "Log aggregation merges sorted-by-timestamp streams from many Pods — exactly the merge step. `sort | uniq -c | sort -rn` is the shell's group-by.",
    complexity: "Bubble/insertion O(n²); merge O(n log n) + O(n) space; quick O(n log n) avg, O(n²) worst, O(log n) stack.",
    template: "def merge_sort(a):\n    if len(a) <= 1:\n        return a\n    mid = len(a) // 2\n    left, right = merge_sort(a[:mid]), merge_sort(a[mid:])\n    out, i, j = [], 0, 0\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]:\n            out.append(left[i]); i += 1\n        else:\n            out.append(right[j]); j += 1\n    return out + left[i:] + right[j:]",
    pitfalls: ["Quick sort on already sorted input with last-element pivot → O(n²). Randomize pivots.", "Sorting changes indices — store (value, index) if you need originals."],
    viz: [
      { label: "Insertion", input: { label: "Array", value: "5 2 9 1 6 3" }, run: (s) => F.insertionSort(nums(s, [5, 2, 9, 1, 6, 3])), pseudo: ["sorted prefix = a[0]", "key = a[i]", "while a[j] > key:", "  shift a[j] right", "insert key", "done"] },
      { label: "Quick", input: { label: "Array", value: "7 2 9 4 3 8 1 6" }, run: (s) => F.quickSort(nums(s, [7, 2, 9, 4, 3, 8, 1, 6])), pseudo: ["quicksort(lo, hi)", "pivot = a[hi]; i = lo", "for j in lo..hi-1:", "  if a[j] < pivot:", "    swap a[i], a[j]; i++", "", "swap a[i], a[hi]  # pivot final", "recurse left and right"] },
      { label: "Merge", input: { label: "Array", value: "6 3 8 1 7 2 5 4" }, run: (s) => F.mergeSort(nums(s, [6, 3, 8, 1, 7, 2, 5, 4])), pseudo: ["merge_sort(lo, hi)", "split at mid", "sort both halves", "merge two sorted halves", "  take smaller head each time", "done"] },
      { label: "Bubble", input: { label: "Array", value: "5 1 4 2 8" }, run: (s) => F.bubbleSort(nums(s, [5, 1, 4, 2, 8])), pseudo: ["repeat passes", "for i in 0..end-1:", "  compare a[i], a[i+1]", "  swap if out of order", "early exit when no swaps", "sorted"] },
    ],
    problems: [
      { title: "Kth Largest Element", difficulty: "medium", prompt: "Return the k-th largest element in an unsorted array.", hint: "You don't need a full sort. Keep only k items.", solution: "import heapq\ndef kth_largest(nums, k):\n    heap = []\n    for x in nums:\n        heapq.heappush(heap, x)\n        if len(heap) > k:\n            heapq.heappop(heap)\n    return heap[0]", explain: "A min-heap of size k keeps the k largest; its root is the answer. O(n log k). Quickselect gives O(n) average." },
      { title: "Sort Colors (0/1/2)", difficulty: "medium", prompt: "Sort an array of 0s, 1s and 2s in one pass, in place.", hint: "Three pointers: low, mid, high (Dutch national flag).", solution: "def sort_colors(a):\n    lo = mid = 0; hi = len(a) - 1\n    while mid <= hi:\n        if a[mid] == 0:\n            a[lo], a[mid] = a[mid], a[lo]; lo += 1; mid += 1\n        elif a[mid] == 1:\n            mid += 1\n        else:\n            a[mid], a[hi] = a[hi], a[mid]; hi -= 1", explain: "Partitioning, like quick sort's step, into three zones. O(n), O(1)." },
    ],
    quiz: [
      { q: "Which sort is guaranteed O(n log n) and stable?", options: ["Quick sort", "Merge sort", "Bubble sort", "Selection sort"], answer: 1, why: "Merge sort always splits evenly and merging preserves equal-key order." },
      { q: "Best algorithm for an almost-sorted array of 50 items?", options: ["Insertion sort", "Merge sort", "Heap sort", "Radix sort"], answer: 0, why: "Insertion sort is O(n) when few elements are out of place and has tiny overhead." },
      { q: "Quick sort's worst case happens when…", options: ["The array is random", "Pivots are always the min or max", "There are duplicates only", "n is odd"], answer: 1, why: "Unbalanced partitions (n-1 and 0) give n levels of O(n) work = O(n²)." },
    ],
  },
  {
    id: "binary-search", title: "Binary search", emoji: "🎯", category: "Foundations", level: 1,
    summary: "Halve the search space on every step. Works on sorted arrays — and on any monotonic yes/no question.",
    intuition: [
      "If the data is sorted, comparing with the middle tells you which half cannot contain the answer. 1,000,000 items → ~20 comparisons.",
      "The powerful generalization: 'binary search on the answer'. If feasible(x) is false…false,true…true, you can binary search x. E.g. 'minimum capacity to ship in D days' or 'smallest number of nodes so all Pods fit'.",
      "Most bugs are off-by-one. Pick one convention (lo <= hi with mid±1) and stick with it.",
    ],
    signals: ["Sorted input", "'Minimum X such that…' / 'maximum X such that…'", "Answer range is huge but checking a guess is easy", "Rotated sorted array"],
    recipe: ["Define the search space [lo, hi].", "Write feasible(mid) or the comparison.", "Decide which half to discard; make sure the range always shrinks.", "Return lo (insertion point) or the recorded best."],
    devops: "`git bisect` is binary search over commits for the one that introduced a bug: 1,000 commits → ~10 builds. Same idea for finding the max RPS a service sustains during load testing.",
    complexity: "O(log n) time, O(1) space.",
    template: "def first_true(lo, hi, feasible):\n    # smallest x in [lo, hi] with feasible(x) True\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if feasible(mid):\n            hi = mid      # mid might be the answer\n        else:\n            lo = mid + 1  # answer is strictly right\n    return lo",
    pitfalls: ["(lo + hi) overflow in Java/C++ — use lo + (hi - lo) / 2.", "Infinite loop when lo = mid without +1.", "Forgetting the input must be sorted / monotonic."],
    viz: [
      { label: "Find target", input: { label: "Target", value: "37" }, run: (s) => F.binarySearch([3, 8, 12, 17, 21, 25, 30, 37, 41, 46, 52, 58, 63], Number(s) || 37), pseudo: ["lo, hi = 0, n-1", "while lo <= hi:", "  mid = (lo+hi)//2", "  if a[mid] == t: return mid", "  if a[mid] < t: lo = mid+1", "  else: hi = mid-1", "return -1 (lo = insert pos)"] },
    ],
    problems: [
      { title: "Search Insert Position", difficulty: "easy", prompt: "Given a sorted array and target, return its index or where it would be inserted.", hint: "When the loop ends, lo is the insertion point.", solution: "def search_insert(a, t):\n    lo, hi = 0, len(a)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if a[mid] < t: lo = mid + 1\n        else: hi = mid\n    return lo", explain: "This is first_true with feasible = a[mid] >= t." },
      { title: "Capacity To Ship Within D Days", difficulty: "medium", prompt: "Packages with weights ship in order; find the minimum ship capacity to ship all within D days.", hint: "Binary search the capacity between max(weights) and sum(weights).", solution: "def ship_within_days(w, D):\n    def ok(cap):\n        days, load = 1, 0\n        for x in w:\n            if load + x > cap:\n                days, load = days + 1, 0\n            load += x\n        return days <= D\n    lo, hi = max(w), sum(w)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if ok(mid): hi = mid\n        else: lo = mid + 1\n    return lo", explain: "ok(cap) is monotonic: if a capacity works, any larger one works. O(n log(sum))." },
      { title: "Search in Rotated Sorted Array", difficulty: "medium", prompt: "A sorted array was rotated (e.g. [4,5,6,7,0,1,2]). Find target in O(log n).", hint: "One half around mid is always sorted. Check if target lies in it.", solution: "def search(a, t):\n    lo, hi = 0, len(a) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if a[mid] == t: return mid\n        if a[lo] <= a[mid]:\n            if a[lo] <= t < a[mid]: hi = mid - 1\n            else: lo = mid + 1\n        else:\n            if a[mid] < t <= a[hi]: lo = mid + 1\n            else: hi = mid - 1\n    return -1", explain: "Identify the sorted half, test membership, discard the other half." },
    ],
    quiz: [
      { q: "How many comparisons (max) to find an item among 1,000,000 sorted values?", options: ["~1,000", "~20", "~100", "~1,000,000"], answer: 1, why: "log₂(10⁶) ≈ 20." },
      { q: "'Find the minimum number of servers so every request finishes under 200ms' — which technique?", options: ["DFS", "Binary search on the answer", "Hashing", "Union-find"], answer: 1, why: "Feasibility is monotonic in the number of servers: search the smallest feasible value." },
      { q: "In `while lo < hi: mid=(lo+hi)//2; if ok(mid): hi=mid else: lo=mid`, what's wrong?", options: ["Nothing", "Can loop forever: lo=mid doesn't shrink when hi=lo+1", "mid should use ceil always", "hi should start at n+1"], answer: 1, why: "With hi = lo + 1, mid = lo, and lo = mid never progresses. Use lo = mid + 1." },
    ],
  },
  {
    id: "two-pointers", title: "Two pointers", emoji: "👉👈", category: "Techniques", level: 1,
    summary: "Two indices walk the data — from both ends, or fast/slow — to avoid nested loops.",
    intuition: [
      "On a sorted array, if a[L] + a[R] is too small, the only way to increase it is moving L right. Each step discards one candidate for good → O(n) instead of O(n²).",
      "Fast/slow pointers: one moves 2 steps, one moves 1. Detects cycles in linked lists and finds middles.",
      "Same-direction pointers: a 'write' pointer compacts the array in place (remove duplicates, move zeros).",
    ],
    signals: ["Sorted array + pair/triplet sum", "Palindrome check", "In-place remove/partition", "Linked list cycle or middle"],
    recipe: ["Sort if needed.", "Place pointers (both ends, or both at start).", "Write the rule that moves exactly one pointer per step.", "Prove you never skip a valid answer."],
    devops: "Diffing two sorted lists (e.g. desired vs actual resources by name) is a two-pointer merge — that's how a reconciler finds what to create/delete in one pass.",
    complexity: "O(n) after an optional O(n log n) sort; O(1) extra space.",
    template: "def pair_sum(a, target):  # a sorted\n    l, r = 0, len(a) - 1\n    while l < r:\n        s = a[l] + a[r]\n        if s == target:\n            return l, r\n        if s < target:\n            l += 1\n        else:\n            r -= 1\n    return None",
    pitfalls: ["Unsorted input breaks the movement logic.", "Skipping duplicates in 3Sum to avoid repeated triplets."],
    viz: [
      { label: "Pair with sum", input: { label: "Target", value: "16" }, run: (s) => F.twoPointerSum([1, 3, 4, 6, 8, 9, 11, 14], Number(s) || 16), pseudo: ["l, r = 0, n-1", "while l < r:", "  s = a[l] + a[r]", "  if s == target: return", "  if s < target: l += 1", "  else: r -= 1", "no pair"] },
    ],
    problems: [
      { title: "Valid Palindrome", difficulty: "easy", prompt: "Ignoring non-alphanumerics and case, is the string a palindrome?", hint: "Compare from both ends, skipping junk.", solution: "def is_pal(s):\n    l, r = 0, len(s) - 1\n    while l < r:\n        if not s[l].isalnum(): l += 1\n        elif not s[r].isalnum(): r -= 1\n        elif s[l].lower() != s[r].lower(): return False\n        else: l += 1; r -= 1\n    return True", explain: "O(n), O(1)." },
      { title: "3Sum", difficulty: "medium", prompt: "Find all unique triplets that sum to zero.", hint: "Fix one number, two-pointer the rest.", solution: "def three_sum(a):\n    a.sort(); res = []\n    for i in range(len(a)):\n        if i and a[i] == a[i-1]: continue\n        l, r = i + 1, len(a) - 1\n        while l < r:\n            s = a[i] + a[l] + a[r]\n            if s < 0: l += 1\n            elif s > 0: r -= 1\n            else:\n                res.append([a[i], a[l], a[r]]); l += 1\n                while l < r and a[l] == a[l-1]: l += 1\n    return res", explain: "O(n²) — the best known for this problem." },
      { title: "Container With Most Water", difficulty: "medium", prompt: "Pick two lines maximizing area = min(h[l], h[r]) × (r − l).", hint: "Moving the taller line can never help.", solution: "def max_area(h):\n    l, r, best = 0, len(h) - 1, 0\n    while l < r:\n        best = max(best, min(h[l], h[r]) * (r - l))\n        if h[l] < h[r]: l += 1\n        else: r -= 1\n    return best", explain: "The shorter line limits area; only replacing it can improve." },
    ],
    quiz: [
      { q: "Sorted array, sum too large. Which pointer moves?", options: ["Left moves right", "Right moves left", "Both", "Restart"], answer: 1, why: "Decreasing a[r] is the only way to lower the sum." },
      { q: "Detect a cycle in a linked list in O(1) space:", options: ["Hash set of nodes", "Fast/slow pointers", "Sort the list", "Recursion"], answer: 1, why: "Floyd's algorithm: if a cycle exists, the fast pointer laps the slow one." },
    ],
  },
  {
    id: "sliding-window", title: "Sliding window", emoji: "🪟", category: "Techniques", level: 2,
    summary: "Maintain a contiguous window and update it incrementally instead of recomputing every subarray.",
    intuition: [
      "Subarray/substring questions naively check O(n²) windows. A sliding window grows the right edge and shrinks the left edge, each moving at most n times → O(n).",
      "Fixed-size window: add the new element, remove the old one. Variable window: expand until invalid, then shrink until valid again.",
      "Keep window state in O(1)-updatable structures: a running sum, a counter dict, a set.",
    ],
    signals: ["'Contiguous subarray/substring'", "'Longest/shortest … with at most K …'", "Rate in last N seconds", "All anagrams/permutations in a string"],
    recipe: ["Window = [L, R]. Loop R over the input.", "Add a[R] to the state.", "While the window is invalid, remove a[L] and L++.", "Update the answer with the valid window."],
    devops: "Rate limiters (sliding-window log/counter) and 'error rate over the last 5 minutes' alert expressions — Prometheus rate(x[5m]) is a sliding window.",
    complexity: "O(n) time; O(k) space for window state.",
    template: "def longest_ok(s, k):\n    count, L, best = {}, 0, 0\n    for R, ch in enumerate(s):\n        count[ch] = count.get(ch, 0) + 1\n        while len(count) > k:          # invalid: too many distinct\n            count[s[L]] -= 1\n            if count[s[L]] == 0:\n                del count[s[L]]\n            L += 1\n        best = max(best, R - L + 1)\n    return best",
    pitfalls: ["Negative numbers break 'shrink when sum too big' logic → use prefix sums instead.", "Updating the answer before the window is valid."],
    viz: [
      { label: "Longest unique substring", input: { label: "String", value: "abcabcbbdef" }, run: (s) => F.slidingWindowLongestUnique(word(s, "abcabcbbdef")), pseudo: ["last = {}, L = 0", "for R, c in enumerate(s):", "", "  if c in window: L = last[c] + 1", "  last[c] = R", "  best = max(best, R-L+1)", "return best"] },
    ],
    problems: [
      { title: "Max Sum Subarray of Size K", difficulty: "easy", prompt: "Return the maximum sum of any contiguous subarray of length k.", hint: "Add the entering element, subtract the leaving one.", solution: "def max_k(a, k):\n    s = best = sum(a[:k])\n    for i in range(k, len(a)):\n        s += a[i] - a[i - k]\n        best = max(best, s)\n    return best", explain: "O(n) instead of O(n·k)." },
      { title: "Minimum Window Substring", difficulty: "hard", prompt: "Smallest substring of s containing all characters of t (with multiplicity).", hint: "Expand until all needed chars are covered, then shrink as much as possible.", solution: "from collections import Counter\ndef min_window(s, t):\n    need, missing = Counter(t), len(t)\n    L = start = 0; best = float('inf')\n    for R, c in enumerate(s):\n        if need[c] > 0: missing -= 1\n        need[c] -= 1\n        while missing == 0:\n            if R - L + 1 < best: best, start = R - L + 1, L\n            need[s[L]] += 1\n            if need[s[L]] > 0: missing += 1\n            L += 1\n    return '' if best == float('inf') else s[start:start + best]", explain: "Classic variable window with a 'missing' counter. O(|s| + |t|)." },
    ],
    quiz: [
      { q: "Why is a variable sliding window O(n) even with an inner while loop?", options: ["It isn't, it's O(n²)", "L only moves forward, at most n times total", "The inner loop runs once", "Because of hashing"], answer: 1, why: "Amortized: both pointers move forward at most n steps in total." },
      { q: "Subarray sum equals K with negative numbers — best approach?", options: ["Sliding window", "Prefix sums + hash map", "Binary search", "Sorting"], answer: 1, why: "Negatives break the monotonic shrink condition; count prefix sums seen instead." },
    ],
  },
  {
    id: "hashing", title: "Hash maps & sets", emoji: "#️⃣", category: "Linear structures", level: 1,
    summary: "O(1) average lookup. The single most useful tool for turning O(n²) into O(n).",
    intuition: [
      "A hash function maps a key to a bucket index. Lookups don't scan — they jump. Collisions are handled by chaining or probing; resizing keeps the load factor low.",
      "Pattern: 'have I seen the complement before?' (Two Sum), 'count occurrences' (Counter), 'group by a canonical key' (anagrams keyed by sorted letters).",
      "Prefix sums + hashmap: count subarrays with sum K by storing how often each prefix sum occurred.",
    ],
    signals: ["Need fast membership/dedupe", "Counting frequencies", "Pairs that combine to a target", "Grouping by a signature"],
    recipe: ["Decide the key (value, complement, sorted string, tuple).", "Decide the value (index, count, list).", "One pass: query first, then insert (avoid matching an element with itself)."],
    devops: "Kubernetes label selectors, DNS caches, consistent hashing in load balancers, and Docker's content-addressable layers (sha256 digest → layer) are all hashing.",
    complexity: "O(1) average per op, O(n) worst-case with adversarial collisions; O(n) space.",
    template: "def two_sum(nums, target):\n    seen = {}                      # value -> index\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []",
    pitfalls: ["Mutable keys (lists) can't be dict keys — use tuples.", "Inserting before querying finds x paired with itself."],
    viz: [
      { label: "Two Sum (hash map)", input: { label: "Target", value: "13" }, run: (s) => F.hashTwoSum([2, 11, 7, 15, 4, 9, 6], Number(s) || 13), pseudo: ["seen = {}", "for i, x in enumerate(nums):", "  need = target - x", "  if need in seen: return [seen[need], i]", "  seen[x] = i", "return []"] },
    ],
    problems: [
      { title: "Group Anagrams", difficulty: "medium", prompt: "Group words that are anagrams of each other.", hint: "Anagrams share the same sorted letters.", solution: "from collections import defaultdict\ndef group_anagrams(words):\n    g = defaultdict(list)\n    for w in words:\n        g[''.join(sorted(w))].append(w)\n    return list(g.values())", explain: "Canonical key → bucket. O(n·k log k)." },
      { title: "Subarray Sum Equals K", difficulty: "medium", prompt: "Count contiguous subarrays summing to k (values may be negative).", hint: "sum(i..j) = prefix[j] − prefix[i−1].", solution: "def subarray_sum(a, k):\n    count, s, seen = 0, 0, {0: 1}\n    for x in a:\n        s += x\n        count += seen.get(s - k, 0)\n        seen[s] = seen.get(s, 0) + 1\n    return count", explain: "For each prefix, count earlier prefixes equal to s − k. O(n)." },
      { title: "Longest Consecutive Sequence", difficulty: "medium", prompt: "Length of the longest run of consecutive integers, O(n).", hint: "Only start counting from numbers whose x−1 is absent.", solution: "def longest_consecutive(a):\n    s, best = set(a), 0\n    for x in s:\n        if x - 1 not in s:\n            y = x\n            while y + 1 in s: y += 1\n            best = max(best, y - x + 1)\n    return best", explain: "Each number is visited a constant number of times." },
    ],
    quiz: [
      { q: "Average time to look up a key in a hash map?", options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], answer: 0, why: "Direct bucket access; worst case O(n) if everything collides." },
      { q: "Key to group anagrams?", options: ["Word length", "Sorted letters", "First letter", "Hash of the word"], answer: 1, why: "All anagrams share the same multiset of letters → same sorted string." },
    ],
  },
  {
    id: "stacks", title: "Stacks & monotonic stacks", emoji: "📚", category: "Linear structures", level: 2,
    summary: "Last in, first out. Matching brackets, undo, DFS — and the 'next greater element' family in O(n).",
    intuition: [
      "A stack remembers unfinished work in reverse order: the most recent opener must close first.",
      "Monotonic stack: keep elements in increasing or decreasing order. When a new element breaks the order, everything it pops has found its 'next greater/smaller' answer.",
      "Each element is pushed once and popped once → O(n) total, even with a while loop inside.",
    ],
    signals: ["Balanced brackets / nested structure", "'Next greater/smaller element'", "Daily temperatures / stock span", "Largest rectangle in histogram", "Evaluate expressions"],
    recipe: ["Decide what waits on the stack (indices usually).", "On each new item: pop while it resolves the top.", "Push the new item.", "Handle leftovers (no answer)."],
    devops: "Shell pipelines and call stacks in stack traces; Terraform/Helm template parsers use stacks for nested blocks. Kubernetes finalizers resolve in a stack-like fashion with ownerReferences.",
    complexity: "O(n) time, O(n) space.",
    template: "def next_greater(a):\n    res, stack = [-1] * len(a), []   # stack of indices, values decreasing\n    for i, x in enumerate(a):\n        while stack and a[stack[-1]] < x:\n            res[stack.pop()] = x\n        stack.append(i)\n    return res",
    pitfalls: ["Popping from an empty stack.", "Pushing values when you need indices (for distances)."],
    viz: [
      { label: "Next greater element", input: { label: "Array", value: "2 7 3 5 4 6 8 1" }, run: (s) => F.nextGreater(nums(s, [2, 7, 3, 5, 4, 6, 8, 1])), pseudo: ["res = [-1]*n; stack = []", "for i, x in enumerate(a):", "  while stack and a[top] < x:", "    res[pop()] = x", "  push(i)", "leftovers: -1"] },
      { label: "Valid parentheses", input: { label: "String", value: "{[()()]}(" }, run: (s) => F.validParens(word(s, "{[()()]}(", 16)), pseudo: ["stack = []", "for c in s:", "  opener: push", "  closer matches top: pop", "  mismatch: return False", "return stack is empty"] },
    ],
    problems: [
      { title: "Daily Temperatures", difficulty: "medium", prompt: "For each day, how many days until a warmer temperature?", hint: "Next greater element, but store distances.", solution: "def daily(t):\n    res, st = [0] * len(t), []\n    for i, x in enumerate(t):\n        while st and t[st[-1]] < x:\n            j = st.pop(); res[j] = i - j\n        st.append(i)\n    return res", explain: "Monotonic decreasing stack of indices." },
      { title: "Min Stack", difficulty: "medium", prompt: "Stack supporting push, pop, top, getMin in O(1).", hint: "Store the current min alongside each element.", solution: "class MinStack:\n    def __init__(self): self.s = []\n    def push(self, x): self.s.append((x, min(x, self.s[-1][1]) if self.s else x))\n    def pop(self): self.s.pop()\n    def top(self): return self.s[-1][0]\n    def getMin(self): return self.s[-1][1]", explain: "Each entry remembers the minimum below it." },
    ],
    quiz: [
      { q: "Next greater element for every index — best complexity?", options: ["O(n²)", "O(n log n)", "O(n)", "O(log n)"], answer: 2, why: "Monotonic stack: each index pushed and popped once." },
      { q: "Iterative DFS uses which structure?", options: ["Queue", "Stack", "Heap", "Hash set only"], answer: 1, why: "LIFO goes deep first; a queue would give BFS." },
    ],
  },
  {
    id: "linked-lists", title: "Linked lists", emoji: "🔗", category: "Linear structures", level: 1,
    summary: "Nodes pointing to nodes. O(1) insert/delete at a known node, O(n) access by index.",
    intuition: [
      "Pointer manipulation questions test careful ordering: save next before overwriting it.",
      "A dummy head node removes special cases when the head itself may change.",
      "Fast/slow pointers find the middle, detect cycles and find the k-th from the end.",
    ],
    signals: ["Reverse / reorder in place", "Merge sorted lists", "Cycle detection", "LRU cache (with a hash map)"],
    recipe: ["Draw the pointers before and after.", "Use a dummy node for edits near the head.", "Save next, rewire, advance — in that order."],
    devops: "An LRU cache (hash map + doubly linked list) is how CDN edges, DNS resolvers and kubelet image GC decide what to evict first.",
    complexity: "Reverse/merge: O(n) time, O(1) space.",
    template: "def reverse(head):\n    prev, curr = None, head\n    while curr:\n        nxt = curr.next     # 1. save\n        curr.next = prev    # 2. rewire\n        prev, curr = curr, nxt  # 3. advance\n    return prev",
    pitfalls: ["Losing the rest of the list by overwriting next first.", "Null checks on curr.next.next in fast/slow loops."],
    viz: [
      { label: "Reverse in place", input: { label: "Values", value: "1 2 3 4 5" }, run: (s) => F.reverseList(nums(s, [1, 2, 3, 4, 5]).slice(0, 6)), pseudo: ["prev = None; curr = head", "while curr:", "  nxt = curr.next", "  curr.next = prev", "  prev, curr = curr, nxt", "return prev"] },
    ],
    problems: [
      { title: "Merge Two Sorted Lists", difficulty: "easy", prompt: "Merge two sorted linked lists into one sorted list.", hint: "Dummy head + tail pointer.", solution: "def merge(a, b):\n    dummy = tail = ListNode()\n    while a and b:\n        if a.val <= b.val: tail.next, a = a, a.next\n        else: tail.next, b = b, b.next\n        tail = tail.next\n    tail.next = a or b\n    return dummy.next", explain: "O(n + m), O(1) extra." },
      { title: "Remove N-th Node From End", difficulty: "medium", prompt: "Remove the n-th node from the end in one pass.", hint: "Advance a fast pointer n steps first.", solution: "def remove_nth(head, n):\n    dummy = ListNode(0, head); fast = slow = dummy\n    for _ in range(n + 1): fast = fast.next\n    while fast: fast, slow = fast.next, slow.next\n    slow.next = slow.next.next\n    return dummy.next", explain: "The gap of n keeps slow right before the target." },
    ],
    quiz: [
      { q: "Accessing the k-th element of a singly linked list costs…", options: ["O(1)", "O(k)", "O(log k)", "O(1) amortized"], answer: 1, why: "You must walk k nodes from the head." },
      { q: "Why use a dummy head node?", options: ["Speed", "Avoid special-casing changes to the head", "Required by Python", "Saves memory"], answer: 1, why: "Every real node then has a predecessor, simplifying insert/delete." },
    ],
  },
  {
    id: "trees", title: "Binary trees & BSTs", emoji: "🌳", category: "Trees & graphs", level: 2,
    summary: "Recursive structures. Most tree problems are 'solve for children, combine at the node'.",
    intuition: [
      "Think recursively: what do I need from my left and right subtrees, and how do I combine it? Height = 1 + max(left, right).",
      "BST invariant: left < node < right. In-order traversal yields sorted order; search is O(height).",
      "DFS (pre/in/post-order) uses the call stack; BFS (level-order) uses a queue and is natural for 'per level' questions.",
    ],
    signals: ["Hierarchical data", "'Depth/height/diameter/path sum'", "'Level by level' → BFS", "'k-th smallest in BST' → in-order"],
    recipe: ["Base case: null node.", "Recurse on children.", "Combine results; optionally update a global answer.", "Return what the parent needs."],
    devops: "Kubernetes ownerReferences form a tree (Deployment → ReplicaSet → Pods); cascading delete is a post-order traversal. Filesystems, DNS zones and JSON/YAML documents are trees.",
    complexity: "O(n) traversals; BST ops O(h): O(log n) balanced, O(n) skewed.",
    template: "def max_depth(root):\n    if not root:\n        return 0\n    return 1 + max(max_depth(root.left), max_depth(root.right))\n\nfrom collections import deque\ndef level_order(root):\n    out, q = [], deque([root] if root else [])\n    while q:\n        level = []\n        for _ in range(len(q)):\n            n = q.popleft(); level.append(n.val)\n            if n.left: q.append(n.left)\n            if n.right: q.append(n.right)\n        out.append(level)\n    return out",
    pitfalls: ["Validating a BST by checking only immediate children — pass min/max bounds down.", "Deep recursion on skewed trees can overflow the stack."],
    viz: [
      { label: "BFS (level order)", input: { label: "Insert into BST", value: "50 30 70 20 40 60 80 35" }, run: (s) => F.treeTraversal(nums(s, [50, 30, 70, 20, 40, 60, 80, 35]).slice(0, 12), "bfs"), pseudo: ["q = [root]", "", "visit(q.popleft()); push children", "done"] },
      { label: "In-order", input: { label: "Insert into BST", value: "50 30 70 20 40 60 80 35" }, run: (s) => F.treeTraversal(nums(s, [50, 30, 70, 20, 40, 60, 80, 35]).slice(0, 12), "inorder"), pseudo: ["def dfs(n):", "  dfs(n.left)", "  visit(n)", "  dfs(n.right)"] },
      { label: "Pre-order", input: { label: "Insert into BST", value: "50 30 70 20 40 60 80" }, run: (s) => F.treeTraversal(nums(s, [50, 30, 70, 20, 40, 60, 80]).slice(0, 12), "preorder"), pseudo: ["def dfs(n):", "  enter n", "  visit(n) then children", "done"] },
      { label: "Post-order", input: { label: "Insert into BST", value: "50 30 70 20 40 60 80" }, run: (s) => F.treeTraversal(nums(s, [50, 30, 70, 20, 40, 60, 80]).slice(0, 12), "postorder"), pseudo: ["def dfs(n):", "  enter n", "  children first, then visit(n)", "done"] },
    ],
    problems: [
      { title: "Validate BST", difficulty: "medium", prompt: "Is this binary tree a valid BST?", hint: "Pass the allowed (low, high) range down.", solution: "def valid(n, lo=float('-inf'), hi=float('inf')):\n    if not n: return True\n    if not lo < n.val < hi: return False\n    return valid(n.left, lo, n.val) and valid(n.right, n.val, hi)", explain: "Each node must respect all ancestors, not just its parent." },
      { title: "Lowest Common Ancestor", difficulty: "medium", prompt: "Find the LCA of nodes p and q in a binary tree.", hint: "If p and q are found in different subtrees, this node is the LCA.", solution: "def lca(root, p, q):\n    if not root or root in (p, q): return root\n    l, r = lca(root.left, p, q), lca(root.right, p, q)\n    return root if l and r else l or r", explain: "Post-order: combine child answers. O(n)." },
      { title: "Diameter of Binary Tree", difficulty: "easy", prompt: "Longest path (in edges) between any two nodes.", hint: "At each node: left height + right height.", solution: "def diameter(root):\n    best = 0\n    def h(n):\n        nonlocal best\n        if not n: return 0\n        l, r = h(n.left), h(n.right)\n        best = max(best, l + r)\n        return 1 + max(l, r)\n    h(root)\n    return best", explain: "Return height to the parent, record the best path as a side effect." },
    ],
    quiz: [
      { q: "Which traversal of a BST returns values in sorted order?", options: ["Pre-order", "In-order", "Post-order", "Level-order"], answer: 1, why: "Left subtree (smaller), node, right subtree (larger)." },
      { q: "Deleting a directory tree (children before parents) is…", options: ["Pre-order", "In-order", "Post-order", "BFS"], answer: 2, why: "Children must be handled before their parent." },
      { q: "Search in a BST built by inserting 1,2,3,…,n in order costs…", options: ["O(log n)", "O(n)", "O(1)", "O(n log n)"], answer: 1, why: "The tree degenerates into a linked list; balanced trees (AVL, red-black) prevent this." },
    ],
  },
  {
    id: "heaps", title: "Heaps & priority queues", emoji: "⛰️", category: "Trees & graphs", level: 2,
    summary: "Always get the min (or max) in O(1), insert/remove in O(log n). Top-K, scheduling, merging streams.",
    intuition: [
      "A binary heap is a complete tree stored in an array: children of i are 2i+1 and 2i+2. Parent ≤ children (min-heap).",
      "Insert: append and sift up. Pop: move last to root and sift down. Both O(log n).",
      "Top-K largest: keep a min-heap of size K; anything smaller than the root can't be in the top K.",
    ],
    signals: ["'K largest/smallest/closest'", "Merge K sorted lists", "Always process the cheapest/earliest next (Dijkstra, scheduling)", "Running median (two heaps)"],
    recipe: ["Choose min- or max-heap (Python heapq is min; negate for max).", "Decide what to store: (priority, tiebreaker, item).", "Bound the size if only K items matter."],
    devops: "The Kubernetes scheduler queue and kube-controller workqueues are priority/delay queues; Linux CFS picks the task with the smallest vruntime from a red-black tree — the same 'always take the minimum' idea.",
    complexity: "push/pop O(log n), peek O(1), heapify O(n).",
    template: "import heapq\ndef k_closest(points, k):\n    heap = []  # max-heap by distance via negation\n    for x, y in points:\n        heapq.heappush(heap, (-(x*x + y*y), x, y))\n        if len(heap) > k:\n            heapq.heappop(heap)\n    return [(x, y) for _, x, y in heap]",
    pitfalls: ["heapq is a min-heap only.", "Tuples compare element-wise: add a tiebreaker if items aren't comparable."],
    viz: [
      { label: "Min-heap inserts", input: { label: "Insert", value: "40 20 50 10 30 5 25" }, run: (s) => F.heapInsert(nums(s, [40, 20, 50, 10, 30, 5, 25]).slice(0, 15)), pseudo: ["append at end", "while parent > node: compare", "  swap with parent (sift up)", "heap property restored", "min at root"] },
    ],
    problems: [
      { title: "Merge K Sorted Lists", difficulty: "hard", prompt: "Merge k sorted linked lists.", hint: "Heap holds the current head of each list.", solution: "import heapq\ndef merge_k(lists):\n    h = [(l.val, i, l) for i, l in enumerate(lists) if l]\n    heapq.heapify(h)\n    dummy = tail = ListNode()\n    while h:\n        _, i, n = heapq.heappop(h)\n        tail.next = tail = n\n        if n.next: heapq.heappush(h, (n.next.val, i, n.next))\n    return dummy.next", explain: "O(N log k) for N total nodes." },
      { title: "Find Median from Data Stream", difficulty: "hard", prompt: "Support addNum and findMedian efficiently.", hint: "Max-heap for the lower half, min-heap for the upper half.", solution: "import heapq\nclass MedianFinder:\n    def __init__(self): self.lo, self.hi = [], []\n    def addNum(self, x):\n        heapq.heappush(self.lo, -x)\n        heapq.heappush(self.hi, -heapq.heappop(self.lo))\n        if len(self.hi) > len(self.lo): heapq.heappush(self.lo, -heapq.heappop(self.hi))\n    def findMedian(self):\n        return -self.lo[0] if len(self.lo) > len(self.hi) else (-self.lo[0] + self.hi[0]) / 2", explain: "Balanced halves: median is at the heap tops." },
    ],
    quiz: [
      { q: "Top 10 largest of 10 million numbers, memory-efficiently:", options: ["Sort all", "Min-heap of size 10", "Max-heap of all", "Hash set"], answer: 1, why: "O(n log 10) time, O(10) memory." },
      { q: "In an array-based heap, children of index i are at…", options: ["i+1, i+2", "2i, 2i+1 (0-based)", "2i+1, 2i+2 (0-based)", "i/2"], answer: 2, why: "0-based: left 2i+1, right 2i+2; parent (i−1)//2." },
    ],
  },
  {
    id: "graphs", title: "Graphs: BFS & DFS", emoji: "🕸️", category: "Trees & graphs", level: 2,
    summary: "Nodes and edges. BFS finds shortest paths in unweighted graphs; DFS explores, detects cycles, finds components.",
    intuition: [
      "Represent with an adjacency list: dict of node → neighbours. Always keep a visited set, or cycles loop forever.",
      "BFS processes nodes in order of distance from the start, using a queue. First time you reach the target = shortest path.",
      "DFS dives deep with recursion/stack. Good for connectivity, cycle detection, and 'explore all islands' grid problems (grid cells are nodes!).",
    ],
    signals: ["Grid with islands/regions", "'Minimum steps/moves' (unweighted) → BFS", "Dependencies → graph", "'Connected?' / 'number of groups'"],
    recipe: ["Build adjacency list (or treat grid neighbours implicitly).", "Pick BFS (shortest) or DFS (explore).", "Mark visited when you enqueue/push, not when you pop (BFS).", "Count/record as you go."],
    devops: "Service dependency graphs, VPC route tables, and Kubernetes NetworkPolicy reachability are graph problems. 'Which services break if Redis goes down?' = BFS on reverse dependency edges.",
    complexity: "O(V + E) time, O(V) space.",
    template: "from collections import deque\ndef shortest_steps(graph, src, dst):\n    q, dist = deque([src]), {src: 0}\n    while q:\n        u = q.popleft()\n        if u == dst:\n            return dist[u]\n        for v in graph[u]:\n            if v not in dist:\n                dist[v] = dist[u] + 1\n                q.append(v)\n    return -1\n\ndef num_islands(grid):\n    R, C, count = len(grid), len(grid[0]), 0\n    def dfs(r, c):\n        if 0 <= r < R and 0 <= c < C and grid[r][c] == '1':\n            grid[r][c] = '0'\n            for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)):\n                dfs(r + dr, c + dc)\n    for r in range(R):\n        for c in range(C):\n            if grid[r][c] == '1':\n                count += 1; dfs(r, c)\n    return count",
    pitfalls: ["Marking visited on pop in BFS → duplicates in the queue.", "Recursion depth limits on big grids (use iterative)."],
    viz: [
      { label: "BFS", run: () => F.graphSearch("bfs"), pseudo: ["q = [start]; seen = {start}", "", "u = q.popleft(); visit u", "for v in adj[u] not seen: mark, enqueue", "done"] },
      { label: "DFS", run: () => F.graphSearch("dfs"), pseudo: ["stack = [start]", "", "u = stack.pop(); visit u", "push unvisited neighbours", "done"] },
    ],
    problems: [
      { title: "Number of Islands", difficulty: "medium", prompt: "Count groups of connected '1's in a grid.", hint: "Each DFS from an unvisited '1' sinks one island.", solution: "# see template: num_islands", explain: "O(R·C)." },
      { title: "Rotting Oranges", difficulty: "medium", prompt: "Each minute, rotten oranges rot their neighbours. Minutes until all rot (or −1)?", hint: "Multi-source BFS: start with all rotten oranges in the queue.", solution: "from collections import deque\ndef oranges(g):\n    R, C = len(g), len(g[0]); q = deque(); fresh = 0\n    for r in range(R):\n        for c in range(C):\n            if g[r][c] == 2: q.append((r, c, 0))\n            elif g[r][c] == 1: fresh += 1\n    t = 0\n    while q:\n        r, c, t = q.popleft()\n        for nr, nc in ((r+1,c),(r-1,c),(r,c+1),(r,c-1)):\n            if 0 <= nr < R and 0 <= nc < C and g[nr][nc] == 1:\n                g[nr][nc] = 2; fresh -= 1; q.append((nr, nc, t + 1))\n    return -1 if fresh else t", explain: "BFS levels = minutes." },
      { title: "Clone Graph", difficulty: "medium", prompt: "Deep-copy an undirected graph.", hint: "Map old node → new node to handle cycles.", solution: "def clone(node, seen=None):\n    if not node: return None\n    seen = seen if seen is not None else {}\n    if node in seen: return seen[node]\n    copy = Node(node.val); seen[node] = copy\n    copy.neighbors = [clone(n, seen) for n in node.neighbors]\n    return copy", explain: "The map doubles as the visited set." },
    ],
    quiz: [
      { q: "Fewest moves for a knight on a chessboard:", options: ["DFS", "BFS", "Dijkstra with negative weights", "Sorting"], answer: 1, why: "Unweighted shortest path → BFS." },
      { q: "BFS/DFS complexity on an adjacency list:", options: ["O(V²)", "O(V + E)", "O(E log V)", "O(V log V)"], answer: 1, why: "Each node and edge processed once." },
    ],
  },
  {
    id: "graph-algorithms", title: "Shortest paths, topo sort, union-find", emoji: "🗺️", category: "Trees & graphs", level: 3,
    summary: "Dijkstra for weighted shortest paths, topological sort for dependencies, union-find for dynamic connectivity.",
    intuition: [
      "Dijkstra: like BFS but with a min-heap by distance. Once a node is popped its distance is final (needs non-negative weights).",
      "Topological sort (Kahn): repeatedly take nodes with no remaining prerequisites. If nodes remain, there's a cycle.",
      "Union-Find: track which set each node belongs to. union(a, b) merges; find(a) == find(b) asks 'connected?'. Kruskal's MST uses it to skip cycle-forming edges.",
    ],
    signals: ["Weighted edges + 'cheapest/fastest' → Dijkstra", "'Order of tasks with prerequisites' → topo sort", "'Are these connected?' with edges added over time → union-find", "Minimum cost to connect all → MST"],
    recipe: ["Dijkstra: heap of (dist, node); skip stale entries.", "Kahn: in-degree counts + queue of zeros.", "DSU: parent array, find with path compression, union by rank."],
    devops: "Topological sort is exactly how Terraform orders resource creation, how Helm/Argo sync-waves order hooks, and how CI tools run DAG jobs (needs: in GitHub Actions). OSPF routing uses Dijkstra.",
    complexity: "Dijkstra O((V+E) log V); topo sort O(V+E); DSU ~O(α(n)) per op.",
    template: "import heapq\ndef dijkstra(graph, src):  # graph[u] = [(v, w)]\n    dist = {src: 0}; h = [(0, src)]\n    while h:\n        d, u = heapq.heappop(h)\n        if d > dist.get(u, float('inf')):\n            continue  # stale entry\n        for v, w in graph[u]:\n            nd = d + w\n            if nd < dist.get(v, float('inf')):\n                dist[v] = nd\n                heapq.heappush(h, (nd, v))\n    return dist\n\nclass DSU:\n    def __init__(self, n): self.p = list(range(n))\n    def find(self, x):\n        while self.p[x] != x:\n            self.p[x] = self.p[self.p[x]]  # path compression\n            x = self.p[x]\n        return x\n    def union(self, a, b):\n        ra, rb = self.find(a), self.find(b)\n        if ra == rb: return False\n        self.p[ra] = rb; return True",
    pitfalls: ["Dijkstra with negative weights is wrong — use Bellman-Ford.", "Forgetting cycle detection in topo sort."],
    viz: [
      { label: "Dijkstra", run: () => F.dijkstra(), pseudo: ["dist[src] = 0; heap = [(0, src)]", "", "pop smallest (final)", "skip if not better", "relax: update dist, push", "done"] },
      { label: "Topological sort", run: () => F.topoSort(), pseudo: ["queue = nodes with in-degree 0", "", "pop u, append to order", "for edge u→v: indeg[v]--; if 0 enqueue", "cycle if order shorter than V"] },
      { label: "Union-Find", run: () => F.unionFind(), pseudo: ["parent[i] = i", "", "union: link root a → root b", "same root → already connected", "path compression + rank"] },
    ],
    problems: [
      { title: "Course Schedule", difficulty: "medium", prompt: "Given prerequisites pairs, can you finish all courses?", hint: "Topological sort; a cycle means impossible.", solution: "from collections import deque\ndef can_finish(n, pre):\n    g = [[] for _ in range(n)]; indeg = [0] * n\n    for a, b in pre: g[b].append(a); indeg[a] += 1\n    q = deque(i for i in range(n) if indeg[i] == 0); done = 0\n    while q:\n        u = q.popleft(); done += 1\n        for v in g[u]:\n            indeg[v] -= 1\n            if indeg[v] == 0: q.append(v)\n    return done == n", explain: "O(V + E)." },
      { title: "Network Delay Time", difficulty: "medium", prompt: "Signal sent from node k over weighted directed edges. Time until all nodes receive it?", hint: "Dijkstra, answer is the max distance.", solution: "# dijkstra(graph, k); return max(dist.values()) if len(dist) == n else -1", explain: "Shortest time to each node; the slowest one decides." },
      { title: "Redundant Connection", difficulty: "medium", prompt: "A tree with one extra edge — find the edge that creates the cycle.", hint: "Union-find: the first edge whose ends are already connected.", solution: "def redundant(edges):\n    d = DSU(len(edges) + 1)\n    for a, b in edges:\n        if not d.union(a, b): return [a, b]", explain: "~O(n)." },
    ],
    quiz: [
      { q: "Terraform deciding the order to create resources uses…", options: ["Dijkstra", "Topological sort of a DAG", "Union-find", "Binary search"], answer: 1, why: "Resources form a dependency DAG; dependencies are created first." },
      { q: "Dijkstra fails when…", options: ["Graph is directed", "Edge weights are negative", "Graph has cycles", "Weights are floats"], answer: 1, why: "A finalized node could later get a shorter path via a negative edge." },
      { q: "Union-find with path compression and union by rank costs per operation…", options: ["O(n)", "O(log n) exactly", "Nearly O(1) (inverse Ackermann)", "O(n log n)"], answer: 2, why: "α(n) ≤ 4 for any practical n." },
    ],
  },
  {
    id: "backtracking", title: "Recursion & backtracking", emoji: "🔙", category: "Techniques", level: 2,
    summary: "Explore a decision tree: choose, explore, un-choose. Generates subsets, permutations, combinations, solves puzzles.",
    intuition: [
      "Every backtracking problem is a DFS over choices. At each level you decide something (include this item? which number goes here?).",
      "The template: if the state is complete, record it. Otherwise for each choice: apply it, recurse, undo it.",
      "Pruning — stopping early when a branch can't succeed — is what makes backtracking fast enough.",
    ],
    signals: ["'All' subsets/permutations/combinations", "Constraint puzzles (N-Queens, Sudoku)", "Small n (≤ 15–20)", "Word search in a grid"],
    recipe: ["Define the state (path so far, index).", "Define the choices at each step.", "Base case → record a copy of the path.", "Choose → recurse → un-choose. Add pruning."],
    devops: "Kubernetes scheduler preemption search, finding a valid set of package versions (dependency resolvers like apt/pip) and Terraform's graph walk all explore choice trees with pruning.",
    complexity: "Subsets O(2ⁿ·n), permutations O(n!·n). Pruning cuts the real cost.",
    template: "def subsets(nums):\n    res, path = [], []\n    def bt(i):\n        if i == len(nums):\n            res.append(path[:])   # copy!\n            return\n        path.append(nums[i]); bt(i + 1); path.pop()  # include\n        bt(i + 1)                                    # exclude\n    bt(0)\n    return res",
    pitfalls: ["Appending path instead of path[:] (all results end up empty).", "Forgetting to undo the choice."],
    viz: [
      { label: "Subsets decision tree", input: { label: "Items (≤4)", value: "abc" }, run: (s) => F.subsets(word(s, "abc", 4).split("")), pseudo: ["bt(i, path)", "if i == n: record path", "include item i → recurse", "exclude item i → recurse (backtrack)", "2^n subsets"] },
    ],
    problems: [
      { title: "Permutations", difficulty: "medium", prompt: "Return all permutations of distinct numbers.", hint: "Track which numbers are used.", solution: "def permute(nums):\n    res, path, used = [], [], [False] * len(nums)\n    def bt():\n        if len(path) == len(nums): res.append(path[:]); return\n        for i, x in enumerate(nums):\n            if used[i]: continue\n            used[i] = True; path.append(x)\n            bt()\n            path.pop(); used[i] = False\n    bt(); return res", explain: "n! leaves." },
      { title: "Combination Sum", difficulty: "medium", prompt: "Find all combinations (reusing numbers) summing to target.", hint: "Pass the start index to avoid duplicates; prune when sum exceeds target.", solution: "def comb_sum(c, target):\n    res = []\n    def bt(start, path, s):\n        if s == target: res.append(path[:]); return\n        for i in range(start, len(c)):\n            if s + c[i] > target: continue\n            path.append(c[i]); bt(i, path, s + c[i]); path.pop()\n    bt(0, [], 0); return res", explain: "Start index i (not i+1) allows reuse." },
    ],
    quiz: [
      { q: "How many subsets does a set of 10 elements have?", options: ["10", "100", "1024", "3,628,800"], answer: 2, why: "2¹⁰ = 1024." },
      { q: "res.append(path) instead of res.append(path[:]) causes…", options: ["Nothing", "All results to be the same (final, usually empty) list", "Duplicates only", "A crash"], answer: 1, why: "You stored references to one list that keeps being mutated." },
    ],
  },
  {
    id: "dp-foundations", title: "Dynamic programming: foundations", emoji: "🧠", category: "Dynamic programming", level: 2,
    summary: "Recursion + remembering answers. When subproblems overlap, solve each once.",
    intuition: [
      "DP applies when (1) the problem breaks into smaller subproblems of the same shape, and (2) those subproblems repeat. Watch the naive Fibonacci tree: f(3) is computed many times.",
      "Top-down (memoization): write the natural recursion, cache results in a dict. Bottom-up (tabulation): fill a table from base cases upward so every dependency is ready.",
      "The hardest part is defining the STATE: 'dp[i] = the answer for the first i items' or 'dp[i][j] = answer for prefixes i and j'. Once the state is right, the recurrence usually writes itself.",
      "Ask: 'What was the LAST decision?' Climbing stairs: the last step was 1 or 2 → dp[i] = dp[i−1] + dp[i−2].",
    ],
    signals: ["'Count the number of ways'", "'Min/max cost to reach…'", "'Is it possible to…' with choices", "Naive recursion that repeats work", "Constraints n ≤ 10³–10⁴ with choices per step"],
    recipe: [
      "1. State: what does dp[...] mean, in words?",
      "2. Recurrence: how does a state follow from smaller states (think about the last choice)?",
      "3. Base cases: smallest inputs.",
      "4. Order: fill so dependencies are computed first (or memoize).",
      "5. Answer: which cell? Optimize space if only recent rows are needed.",
    ],
    devops: "Build caches are memoization: Docker layer cache, Bazel/Nx remote caching, and Terraform's state avoid recomputing unchanged work. If inputs (subproblem) match, reuse the stored result.",
    complexity: "(number of states) × (work per state). Fibonacci: n states × O(1) = O(n).",
    template: "from functools import lru_cache\n\n# Top-down: natural recursion + cache\n@lru_cache(maxsize=None)\ndef ways(n):\n    if n <= 1:\n        return 1\n    return ways(n - 1) + ways(n - 2)\n\n# Bottom-up: table from base cases\ndef ways_table(n):\n    dp = [1, 1] + [0] * (n - 1)\n    for i in range(2, n + 1):\n        dp[i] = dp[i - 1] + dp[i - 2]\n    return dp[n]\n\n# Space-optimized: only two previous values matter\ndef ways_o1(n):\n    a, b = 1, 1\n    for _ in range(n - 1):\n        a, b = b, a + b\n    return b",
    pitfalls: ["Wrong state definition → recurrence impossible to write.", "Missing base cases or off-by-one table sizes.", "Greedy looks right but fails a counterexample — prove or use DP."],
    viz: [
      { label: "Fibonacci: naive", input: { label: "n (≤6)", value: "5" }, run: (s) => F.fibTree(Math.min(6, Math.max(2, Number(s) || 5)), false), pseudo: ["def f(n):", "  if n <= 1: return n", "  return f(n-1) + f(n-2)", "", "combine children", "exponential calls"] },
      { label: "Fibonacci: memoized", input: { label: "n (≤8)", value: "6" }, run: (s) => F.fibTree(Math.min(8, Math.max(2, Number(s) || 6)), true), pseudo: ["def f(n):", "  if n <= 1: return n", "  recurse f(n-1), f(n-2)", "  if n in memo: return memo[n]", "  memo[n] = f(n-1) + f(n-2)", "linear calls"] },
      { label: "Climbing stairs (table)", input: { label: "n", value: "7" }, run: (s) => F.climbStairs(Math.min(12, Math.max(2, Number(s) || 7))), pseudo: ["state: dp[i] = ways to reach step i", "base: dp[0] = dp[1] = 1", "dp[i] = dp[i-1] + dp[i-2]", "answer: dp[n]"] },
    ],
    problems: [
      { title: "Climbing Stairs", difficulty: "easy", prompt: "Each time you climb 1 or 2 steps. Distinct ways to reach step n?", hint: "Last move was from n−1 or n−2.", solution: "def climb(n):\n    a, b = 1, 1\n    for _ in range(n - 1): a, b = b, a + b\n    return b", explain: "dp[i] = dp[i−1] + dp[i−2]." },
      { title: "Min Cost Climbing Stairs", difficulty: "easy", prompt: "cost[i] is paid when you step on i. Start at 0 or 1; reach past the end with minimum cost.", hint: "dp[i] = cost[i] + min(dp[i−1], dp[i−2]).", solution: "def min_cost(c):\n    a, b = c[0], c[1]\n    for x in c[2:]: a, b = b, x + min(a, b)\n    return min(a, b)", explain: "Same shape as climbing stairs, with min instead of +." },
      { title: "Unique Paths", difficulty: "medium", prompt: "Robot moves only right/down on an m×n grid. Number of paths from top-left to bottom-right?", hint: "dp[r][c] = dp[r−1][c] + dp[r][c−1].", solution: "def unique_paths(m, n):\n    row = [1] * n\n    for _ in range(1, m):\n        for c in range(1, n): row[c] += row[c - 1]\n    return row[-1]", explain: "2D state, 1D rolling array. O(m·n)." },
    ],
    quiz: [
      { q: "Two properties that make a problem suitable for DP:", options: ["Sorted input and small n", "Optimal substructure and overlapping subproblems", "Graph and weights", "Greedy choice and recursion"], answer: 1, why: "Optimal answers built from optimal sub-answers, and the same sub-answers needed repeatedly." },
      { q: "Memoizing f(n) = f(n−1) + f(n−2) changes the time from…", options: ["O(n) to O(1)", "O(2ⁿ) to O(n)", "O(n²) to O(n)", "It doesn't change"], answer: 1, why: "Each of the n states is computed once." },
      { q: "First step when designing a DP solution?", options: ["Write the loops", "Define the state in words", "Pick a data structure", "Sort the input"], answer: 1, why: "A clear state definition makes the recurrence and base cases follow." },
      { q: "Bottom-up DP fills the table in what order?", options: ["Any order", "So every dependency is computed before it's used", "Largest first", "Random"], answer: 1, why: "dp[i] needs dp[i−1] and dp[i−2] to already exist." },
    ],
  },
  {
    id: "dp-1d", title: "DP: 1D problems", emoji: "🏠", category: "Dynamic programming", level: 2,
    summary: "One index of state. House Robber, Coin Change, Longest Increasing Subsequence, Word Break.",
    intuition: [
      "State dp[i] usually means 'best answer considering the first i elements' or 'best answer ending exactly at i'.",
      "The recurrence enumerates the last decision: rob house i or skip it; which coin was used last; which word ends at i.",
      "Greedy often fails here: coins [1,3,4] for amount 6 — greedy takes 4+1+1 (3 coins), DP finds 3+3 (2 coins).",
    ],
    signals: ["Choices along a line/sequence", "'Can't pick adjacent'", "Make change / reach a total", "Subsequence ending at i"],
    recipe: ["dp[i] meaning?", "List the options for the last step.", "Base: dp[0] (and dp[1]).", "Iterate i upward; answer dp[n] or max(dp)."],
    devops: "Coin change = bin sizing: fewest instances of available sizes to reach required capacity. House robber = picking non-adjacent maintenance windows for maximum value.",
    complexity: "Usually O(n) or O(n·k) time; space can drop to O(1) when only a few previous states matter.",
    template: "def rob(nums):\n    prev2, prev1 = 0, 0          # dp[i-2], dp[i-1]\n    for x in nums:\n        prev2, prev1 = prev1, max(prev1, prev2 + x)\n    return prev1\n\ndef coin_change(coins, amount):\n    INF = float('inf')\n    dp = [0] + [INF] * amount\n    for a in range(1, amount + 1):\n        for c in coins:\n            if c <= a:\n                dp[a] = min(dp[a], dp[a - c] + 1)\n    return dp[amount] if dp[amount] != INF else -1",
    pitfalls: ["Initializing min-DP with 0 instead of infinity.", "Mixing 'first i items' and 'ending at i' definitions."],
    viz: [
      { label: "House robber", input: { label: "House values", value: "2 7 9 3 1 5" }, run: (s) => F.houseRobber(nums(s, [2, 7, 9, 3, 1, 5]).slice(0, 10)), pseudo: ["state: dp[i] = best loot from houses 0..i", "base: dp[0], dp[1]", "options: skip → dp[i-1]; rob → dp[i-2] + v[i]", "dp[i] = max(skip, rob)", "answer dp[n-1]"] },
      { label: "Coin change", input: { label: "Amount (coins 1,3,4)", value: "6" }, run: (s) => F.coinChange([1, 3, 4], Math.min(14, Math.max(1, Number(s) || 6))), pseudo: ["dp[a] = min coins for amount a", "dp[0] = 0", "dp[a] = min(dp[a-c] + 1) over coins", "answer dp[amount]"] },
    ],
    problems: [
      { title: "House Robber", difficulty: "medium", prompt: "Max money robbing non-adjacent houses.", hint: "rob or skip house i.", solution: "# see template: rob", explain: "O(n), O(1)." },
      { title: "Coin Change", difficulty: "medium", prompt: "Fewest coins to make an amount, or −1.", hint: "Try every coin as the last coin.", solution: "# see template: coin_change", explain: "O(amount × coins)." },
      { title: "Longest Increasing Subsequence", difficulty: "medium", prompt: "Length of the longest strictly increasing subsequence.", hint: "dp[i] = 1 + max(dp[j]) for j < i with a[j] < a[i].", solution: "def lis(a):\n    dp = [1] * len(a)\n    for i in range(len(a)):\n        for j in range(i):\n            if a[j] < a[i]: dp[i] = max(dp[i], dp[j] + 1)\n    return max(dp, default=0)", explain: "O(n²). Patience sorting with binary search gives O(n log n)." },
      { title: "Word Break", difficulty: "medium", prompt: "Can s be segmented into dictionary words?", hint: "dp[i] = s[:i] can be segmented.", solution: "def word_break(s, words):\n    ws = set(words); dp = [True] + [False] * len(s)\n    for i in range(1, len(s) + 1):\n        dp[i] = any(dp[j] and s[j:i] in ws for j in range(i))\n    return dp[-1]", explain: "Last word ends at i and starts at some j." },
    ],
    quiz: [
      { q: "Coins [1, 3, 4], amount 6. Greedy (largest first) gives how many coins vs optimal?", options: ["2 vs 2", "3 vs 2", "4 vs 3", "3 vs 3"], answer: 1, why: "Greedy 4+1+1 = 3 coins; optimal 3+3 = 2 coins. That's why we need DP." },
      { q: "House Robber recurrence:", options: ["dp[i] = dp[i−1] + v[i]", "dp[i] = max(dp[i−1], dp[i−2] + v[i])", "dp[i] = max(v)", "dp[i] = dp[i−2]"], answer: 1, why: "Either skip house i, or rob it and add the best up to i−2." },
      { q: "For a 'minimum' DP, unreachable states should start as…", options: ["0", "−1", "Infinity", "None"], answer: 2, why: "0 would look like a perfect answer and corrupt the min." },
    ],
  },
  {
    id: "dp-2d", title: "DP: 2D problems", emoji: "🧮", category: "Dynamic programming", level: 3,
    summary: "Two indices of state: two strings (LCS, edit distance), items × capacity (knapsack), grids.",
    intuition: [
      "Two sequences → dp[i][j] = answer for prefixes a[:i] and b[:j]. Compare the last characters: match extends the diagonal; mismatch takes the best of dropping one side.",
      "Knapsack: dp[i][c] = best value using the first i items within capacity c. For each item: leave it (dp[i−1][c]) or take it (dp[i−1][c−w] + v).",
      "Reconstruct the actual answer by walking back from the final cell, following the choice that produced each value.",
    ],
    signals: ["Two strings/arrays compared", "Items with weight + value + capacity", "Grid paths with costs", "Interval problems dp[l][r]"],
    recipe: ["Add an empty row/column for base cases.", "Write the match/mismatch or take/leave cases.", "Fill row by row.", "Reduce to two rows (or one) if only the previous row is used."],
    devops: "`diff` and `git diff` are built on LCS / edit-distance ideas (Myers' algorithm). Knapsack = packing Pods (CPU = weight, priority = value) onto a node with limited capacity.",
    complexity: "O(m·n) time; O(min(m, n)) space with rolling rows.",
    template: "def lcs(a, b):\n    m, n = len(a), len(b)\n    dp = [[0] * (n + 1) for _ in range(m + 1)]\n    for i in range(1, m + 1):\n        for j in range(1, n + 1):\n            if a[i-1] == b[j-1]:\n                dp[i][j] = dp[i-1][j-1] + 1\n            else:\n                dp[i][j] = max(dp[i-1][j], dp[i][j-1])\n    return dp[m][n]\n\ndef knapsack(w, v, cap):\n    dp = [0] * (cap + 1)\n    for i in range(len(w)):\n        for c in range(cap, w[i] - 1, -1):   # backwards: each item once\n            dp[c] = max(dp[c], dp[c - w[i]] + v[i])\n    return dp[cap]",
    pitfalls: ["Off-by-one between dp indices and string indices (a[i−1]).", "1D knapsack iterating capacity forward = unlimited reuse (that's a different problem)."],
    viz: [
      { label: "LCS", input: { label: "Two words (space)", value: "ABCBDA BDCABA" }, run: (s) => { const [a, b] = s.trim().split(/\s+/); return F.lcs(word(a ?? "", "ABCBDA", 8), word(b ?? "", "BDCABA", 8)); }, pseudo: ["dp[i][j] = LCS of a[:i], b[:j]; row/col 0 = 0", "", "match: dp[i-1][j-1] + 1", "mismatch: max(up, left)", "answer dp[m][n], backtrack diagonals"] },
      { label: "0/1 Knapsack", input: { label: "Capacity (items w:1,3,4,5 $:1,4,5,7)", value: "7" }, run: (s) => F.knapsack([1, 3, 4, 5], [1, 4, 5, 7], Math.min(10, Math.max(1, Number(s) || 7))), pseudo: ["dp[i][c] = best with first i items, capacity c", "", "item too heavy: copy from above", "max(leave, take)", "answer dp[n][cap]"] },
    ],
    problems: [
      { title: "Edit Distance", difficulty: "hard", prompt: "Minimum insert/delete/replace operations to turn word1 into word2.", hint: "dp[i][j]; mismatch = 1 + min(insert, delete, replace).", solution: "def edit(a, b):\n    m, n = len(a), len(b)\n    dp = [[0] * (n + 1) for _ in range(m + 1)]\n    for i in range(m + 1): dp[i][0] = i\n    for j in range(n + 1): dp[0][j] = j\n    for i in range(1, m + 1):\n        for j in range(1, n + 1):\n            if a[i-1] == b[j-1]: dp[i][j] = dp[i-1][j-1]\n            else: dp[i][j] = 1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1])\n    return dp[m][n]", explain: "Base: transforming to/from empty costs its length." },
      { title: "Partition Equal Subset Sum", difficulty: "medium", prompt: "Can the array split into two subsets with equal sum?", hint: "Knapsack for target sum/2 with booleans.", solution: "def can_partition(a):\n    s = sum(a)\n    if s % 2: return False\n    dp = {0}\n    for x in a: dp |= {y + x for y in dp}\n    return s // 2 in dp", explain: "Subset-sum reachability." },
      { title: "Minimum Path Sum", difficulty: "medium", prompt: "Grid of costs, move right/down; minimum total from top-left to bottom-right.", hint: "dp[r][c] = grid[r][c] + min(up, left).", solution: "def min_path(g):\n    R, C = len(g), len(g[0])\n    for r in range(R):\n        for c in range(C):\n            if r == c == 0: continue\n            g[r][c] += min(g[r-1][c] if r else float('inf'), g[r][c-1] if c else float('inf'))\n    return g[-1][-1]", explain: "In-place table, O(R·C)." },
    ],
    quiz: [
      { q: "LCS when a[i−1] == b[j−1]:", options: ["dp[i−1][j] + 1", "dp[i−1][j−1] + 1", "max(dp[i−1][j], dp[i][j−1])", "0"], answer: 1, why: "Both characters join the subsequence: extend the diagonal." },
      { q: "In 1D 0/1 knapsack, capacity is iterated backwards because…", options: ["Speed", "So each item is used at most once", "Python requires it", "To find the path"], answer: 1, why: "Forward iteration would reuse dp[c−w] already updated with the same item." },
      { q: "Knapsack O(n·W) is called pseudo-polynomial because…", options: ["It uses recursion", "W is a value, not the input size — it can be exponential in bits", "It's approximate", "It uses floats"], answer: 1, why: "W = 10⁹ needs 10⁹ columns despite a small input." },
    ],
  },
  {
    id: "greedy", title: "Greedy algorithms", emoji: "🤑", category: "Techniques", level: 2,
    summary: "Make the locally best choice and never look back — correct only when you can prove it.",
    intuition: [
      "Greedy works when a local choice never blocks a better global answer (the 'greedy choice property'). Interval scheduling: picking the earliest finishing meeting leaves the most room.",
      "Prove it with an exchange argument: take any optimal solution, swap in the greedy choice, show it's no worse.",
      "If you can find a counterexample, switch to DP.",
    ],
    signals: ["Intervals / meetings", "'Minimum number of X to cover…'", "Jump game / gas station", "Sorting by a clever key"],
    recipe: ["Find the candidate rule (earliest end, largest ratio…).", "Sort by that key.", "Single pass making the choice.", "Try to break it with small counterexamples."],
    devops: "Kubernetes scheduler scoring picks the best node right now (greedy) — which is why descheduler exists to fix fragmentation later. Bin packing heuristics (first-fit decreasing) for node right-sizing are greedy.",
    complexity: "Typically O(n log n) for the sort + O(n).",
    template: "def max_meetings(intervals):\n    intervals.sort(key=lambda x: x[1])  # earliest end first\n    count, end = 0, float('-inf')\n    for s, e in intervals:\n        if s >= end:\n            count += 1\n            end = e\n    return count",
    pitfalls: ["Sorting by start time instead of end time for max non-overlapping.", "Assuming greedy works without proof (coin change!)."],
    viz: [
      { label: "Interval scheduling", run: () => F.intervalScheduling([[1, 4, "standup"], [3, 5, "1:1"], [0, 6, "workshop"], [5, 7, "review"], [3, 9, "offsite"], [5, 9, "deploy"], [6, 10, "retro"], [8, 11, "demo"]]), pseudo: ["sort by end time", "", "does it start after last end?", "yes: take it, end = e", "no: skip", "count"] },
    ],
    problems: [
      { title: "Jump Game", difficulty: "medium", prompt: "nums[i] = max jump from i. Can you reach the last index?", hint: "Track the farthest reachable index.", solution: "def can_jump(a):\n    far = 0\n    for i, x in enumerate(a):\n        if i > far: return False\n        far = max(far, i + x)\n    return True", explain: "O(n)." },
      { title: "Merge Intervals", difficulty: "medium", prompt: "Merge all overlapping intervals.", hint: "Sort by start; extend the last merged interval.", solution: "def merge(iv):\n    iv.sort(); out = []\n    for s, e in iv:\n        if out and s <= out[-1][1]: out[-1][1] = max(out[-1][1], e)\n        else: out.append([s, e])\n    return out", explain: "O(n log n)." },
      { title: "Meeting Rooms II", difficulty: "medium", prompt: "Minimum rooms needed for all meetings.", hint: "Sort starts; min-heap of end times.", solution: "import heapq\ndef rooms(iv):\n    h = []\n    for s, e in sorted(iv):\n        if h and h[0] <= s: heapq.heapreplace(h, e)\n        else: heapq.heappush(h, e)\n    return len(h)", explain: "Heap size = concurrent meetings. Same as 'max concurrent Pods'." },
    ],
    quiz: [
      { q: "Max number of non-overlapping intervals: sort by…", options: ["Start time", "End time", "Length", "Random"], answer: 1, why: "Earliest end leaves the most room for the rest (exchange argument)." },
      { q: "How do you justify a greedy algorithm?", options: ["It passed examples", "Exchange argument / proof", "It's fast", "It uses sorting"], answer: 1, why: "Show swapping an optimal choice for the greedy one never hurts." },
    ],
  },
  {
    id: "tries", title: "Tries (prefix trees)", emoji: "🔤", category: "Trees & graphs", level: 3,
    summary: "Store strings character by character so shared prefixes share nodes. Autocomplete and prefix queries.",
    intuition: [
      "Each edge is a character; a path from the root spells a prefix. A flag marks complete words.",
      "Insert and search cost O(length of the word), regardless of how many words are stored.",
      "Great with DFS for 'all words with prefix' and for word-search on grids (prune paths that aren't prefixes).",
    ],
    signals: ["Autocomplete / prefix search", "Many words searched in a grid", "Longest common prefix", "IP routing (longest prefix match)"],
    recipe: ["Node = dict of children + is_end.", "Insert: walk/create nodes.", "Search: walk; check is_end (word) or just existence (prefix)."],
    devops: "Routers do longest-prefix-match on CIDRs using radix tries — that's how a packet for 10.1.2.3 picks the 10.1.0.0/16 route over 10.0.0.0/8. HTTP routers (Go's httprouter, Envoy) match paths with tries.",
    complexity: "O(L) per insert/search; space O(total characters).",
    template: "class Trie:\n    def __init__(self):\n        self.root = {}\n    def insert(self, word):\n        node = self.root\n        for ch in word:\n            node = node.setdefault(ch, {})\n        node['$'] = True\n    def search(self, word, prefix=False):\n        node = self.root\n        for ch in word:\n            if ch not in node:\n                return False\n            node = node[ch]\n        return prefix or '$' in node",
    pitfalls: ["Forgetting the end-of-word marker ('app' vs 'apple').", "Memory blow-up with large alphabets — use dicts, not fixed arrays."],
    viz: [
      { label: "Insert words", input: { label: "Words", value: "kube kubectl kubelet ku key" }, run: (s) => F.trieInsert((s.trim() || "kube kubectl kubelet ku key").split(/\s+/).slice(0, 6).map((w) => w.slice(0, 8))), pseudo: ["node = root", "char exists: reuse", "char new: create node", "mark end of word"] },
    ],
    problems: [
      { title: "Implement Trie", difficulty: "medium", prompt: "insert, search, startsWith.", hint: "See template.", solution: "# Trie template above; startsWith = search(word, prefix=True)", explain: "O(L) each." },
      { title: "Word Search II", difficulty: "hard", prompt: "Find all dictionary words in a letter grid.", hint: "Build a trie of words; DFS the grid following trie edges only.", solution: "def find_words(board, words):\n    root = {}\n    for w in words:\n        n = root\n        for c in w: n = n.setdefault(c, {})\n        n['$'] = w\n    R, C, out = len(board), len(board[0]), []\n    def dfs(r, c, n):\n        ch = board[r][c]\n        if ch not in n: return\n        nxt = n[ch]\n        if '$' in nxt: out.append(nxt.pop('$'))\n        board[r][c] = '#'\n        for nr, nc in ((r+1,c),(r-1,c),(r,c+1),(r,c-1)):\n            if 0 <= nr < R and 0 <= nc < C: dfs(nr, nc, nxt)\n        board[r][c] = ch\n    for r in range(R):\n        for c in range(C): dfs(r, c, root)\n    return out", explain: "The trie prunes paths that can't become words." },
    ],
    quiz: [
      { q: "Searching a word of length L in a trie of 1 million words costs…", options: ["O(1M)", "O(L)", "O(log 1M)", "O(L · 1M)"], answer: 1, why: "You only follow L edges." },
      { q: "IP route lookup (longest prefix match) typically uses…", options: ["Hash map", "Radix trie", "Heap", "Linked list"], answer: 1, why: "Walk the address bits down the trie, remembering the longest matching prefix." },
    ],
  },
];

export const DSA_CATEGORIES = ["Foundations", "Linear structures", "Techniques", "Trees & graphs", "Dynamic programming"] as const;
export const dsaTopic = (id: string) => DSA_TOPICS.find((t) => t.id === id);
