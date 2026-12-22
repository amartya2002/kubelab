import type { DsaProblem } from "./problem-types";

export const GREEDY: DsaProblem[] = [
  {
    id: "jump-game", n: 55, title: "Jump Game", difficulty: "medium", pattern: "Greedy", lists: ["blind75", "neetcode150"], viz: "jump-game",
    statement: "nums[i] is the maximum jump length from index i. Starting at index 0, can you reach the last index?",
    examples: [["nums = [2,3,1,1,4]", "true"], ["nums = [3,2,1,0,4]", "false", "You always get stuck at index 3."]],
    constraints: ["1 <= n <= 10^4", "0 <= nums[i] <= 10^5"],
    hints: ["Track the farthest index you can reach so far.", "If you ever stand on an index beyond that reach, you are stuck."],
    approach: ["DP/backtracking tries every jump: exponential or O(n²).", "Greedy: sweep left to right maintaining `farthest = max(farthest, i + nums[i])`. If i > farthest return False; if farthest >= last return True."],
    insight: "You do not need the path, only the frontier: the set of reachable indexes is always a prefix, summarised by one number.",
    time: "O(n)", space: "O(1)",
    code: `def can_jump(nums):
    farthest = 0
    for i, jump in enumerate(nums):
        if i > farthest:
            return False               # unreachable index
        farthest = max(farthest, i + jump)
    return True`,
    tests: [["can_jump([2,3,1,1,4])", "True"], ["can_jump([3,2,1,0,4])", "False"], ["can_jump([0])", "True"], ["can_jump([0,1])", "False"]],
    pitfalls: ["A single zero is fine if you can jump over it.", "Check i > farthest BEFORE extending."],
    followUps: ["Jump Game II (minimum jumps).", "Jump Game III/VII."],
  },
  {
    id: "jump-game-ii", n: 45, title: "Jump Game II", difficulty: "medium", pattern: "Greedy", lists: ["neetcode150"],
    statement: "Same array as Jump Game, and the last index is always reachable. Return the minimum number of jumps to reach it.",
    examples: [["nums = [2,3,1,1,4]", "2"], ["nums = [2,3,0,1,4]", "2"]],
    constraints: ["1 <= n <= 10^4"],
    hints: ["Think of BFS levels: all indexes reachable in k jumps form a contiguous window.", "Track the end of the current window and the farthest reach of the next."],
    approach: ["DP O(n²): dp[i] = min over j with j + nums[j] >= i.", "Greedy BFS: when you pass the current window's end, take another jump and extend the window to the farthest reach seen."],
    insight: "Implicit BFS on a line: each 'level' is an interval, so a single pass counts levels.",
    time: "O(n)", space: "O(1)",
    code: `def jump(nums):
    jumps = cur_end = farthest = 0
    for i in range(len(nums) - 1):
        farthest = max(farthest, i + nums[i])
        if i == cur_end:               # must jump to go further
            jumps += 1
            cur_end = farthest
    return jumps`,
    tests: [["jump([2,3,1,1,4])", "2"], ["jump([2,3,0,1,4])", "2"], ["jump([1])", "0"], ["jump([1,1,1,1])", "3"]],
    pitfalls: ["Loop to n − 2: at the last index you are done.", "Do not jump greedily to the largest nums[i]: the farthest reach matters."],
    followUps: ["Jump Game VII.", "Minimum Number of Taps to Open to Water a Garden."],
  },
  {
    id: "gas-station", n: 134, title: "Gas Station", difficulty: "medium", pattern: "Greedy", lists: ["neetcode150"],
    statement: "Stations on a circle hold gas[i] and the trip to the next station costs cost[i]. Return the index to start at to complete a full loop clockwise, or -1 if impossible (the answer is unique if it exists).",
    examples: [["gas = [1,2,3,4,5], cost = [3,4,5,1,2]", "3"], ["gas = [2,3,4], cost = [3,4,3]", "-1"]],
    constraints: ["1 <= n <= 10^5"],
    hints: ["If total gas < total cost it is impossible.", "If your tank goes negative at station i, no station between the start and i can work: restart at i + 1."],
    approach: ["Track total surplus and the running tank from the current start.", "When the tank dips below 0, set start = i + 1 and reset the tank.", "If total >= 0 the final start works."],
    insight: "A failure at i eliminates every start between the old start and i at once, so a single pass suffices.",
    time: "O(n)", space: "O(1)",
    code: `def can_complete_circuit(gas, cost):
    total = tank = start = 0
    for i in range(len(gas)):
        diff = gas[i] - cost[i]
        total += diff
        tank += diff
        if tank < 0:
            start = i + 1
            tank = 0
    return start if total >= 0 else -1`,
    tests: [["can_complete_circuit([1,2,3,4,5],[3,4,5,1,2])", "3"], ["can_complete_circuit([2,3,4],[3,4,3])", "-1"], ["can_complete_circuit([5],[4])", "0"]],
    pitfalls: ["Both conditions are needed: global total >= 0 and the local restart."],
    followUps: ["Candy.", "Circular array loop."],
  },
  {
    id: "hand-of-straights", n: 846, title: "Hand of Straights", difficulty: "medium", pattern: "Greedy", lists: ["neetcode150"],
    statement: "Rearrange cards into groups of groupSize consecutive values. Return true if possible.",
    examples: [["hand = [1,2,3,6,2,3,4,7,8], groupSize = 3", "true"], ["hand = [1,2,3,4,5], groupSize = 4", "false"]],
    constraints: ["1 <= hand.length <= 10^4"],
    hints: ["The smallest remaining card must start a group.", "Use counts and process values in increasing order."],
    approach: ["Try every grouping of cards: exponential.", "Counter of cards. Repeatedly take the smallest value x and consume x, x + 1, …, x + size − 1; fail if any count is missing."],
    insight: "Greedy is forced: the minimum card has nothing smaller to pair with, so it must be the start of its group.",
    time: "O(n log n)", space: "O(n)",
    code: `from collections import Counter

def is_n_straight_hand(hand, group_size):
    if len(hand) % group_size:
        return False
    count = Counter(hand)
    for x in sorted(count):
        need = count[x]
        if need:
            for y in range(x, x + group_size):
                if count[y] < need:
                    return False
                count[y] -= need
    return True`,
    tests: [["is_n_straight_hand([1,2,3,6,2,3,4,7,8],3)", "True"], ["is_n_straight_hand([1,2,3,4,5],4)", "False"], ["is_n_straight_hand([1,1,2,2,3,3],3)", "True"]],
    pitfalls: ["Check divisibility first.", "Subtract `need` copies at once rather than one group at a time."],
    followUps: ["Divide Array in Sets of K Consecutive Numbers.", "Split Array into Consecutive Subsequences."],
  },
  {
    id: "merge-triplets-to-form-target", n: 1899, title: "Merge Triplets to Form Target Triplet", difficulty: "medium", pattern: "Greedy", lists: ["neetcode150"],
    statement: "You may merge two triplets by taking the component-wise maximum. Decide whether you can obtain exactly the target triplet.",
    examples: [["triplets = [[2,5,3],[1,8,4],[1,7,5]], target = [2,7,5]", "true"], ["triplets = [[3,4,5],[4,5,6]], target = [3,2,5]", "false"]],
    constraints: ["1 <= triplets.length <= 10^5"],
    hints: ["Merging can only increase values, so a triplet with any component above the target is useless.", "Among the useful triplets, check that each target component is matched."],
    approach: ["Keep only triplets with every component <= target.", "Track which of the three target components are achieved by some kept triplet."],
    insight: "Because max never decreases, discard anything that overshoots, then check coverage.",
    time: "O(n)", space: "O(1)",
    code: `def merge_triplets(triplets, target):
    got = [False] * 3
    for t in triplets:
        if t[0] > target[0] or t[1] > target[1] or t[2] > target[2]:
            continue                        # would overshoot
        for i in range(3):
            if t[i] == target[i]:
                got[i] = True
    return all(got)`,
    tests: [["merge_triplets([[2,5,3],[1,8,4],[1,7,5]],[2,7,5])", "True"], ["merge_triplets([[3,4,5],[4,5,6]],[3,2,5])", "False"], ["merge_triplets([[2,5,3],[2,3,4],[1,2,5],[5,2,3]],[5,5,5])", "True"]],
    pitfalls: ["Filter BEFORE recording matches, or an overshooting triplet could mark a component."],
    followUps: ["Partition Labels.", "Valid Parenthesis String."],
  },
  {
    id: "partition-labels", n: 763, title: "Partition Labels", difficulty: "medium", pattern: "Greedy", lists: ["neetcode150"],
    statement: "Partition a string into as many parts as possible so that each letter appears in at most one part. Return the sizes of the parts.",
    examples: [["s = 'ababcbacadefegdehijhklij'", "[9,7,8]"], ["s = 'eccbbbbdec'", "[10]"]],
    constraints: ["1 <= s.length <= 500", "Lowercase letters"],
    hints: ["Record the last index of every letter.", "Extend the current part until you pass the last occurrence of every letter inside it."],
    approach: ["last[c] = final index of letter c.", "Scan; maintain `end = max(end, last[ch])`. When i == end, close the part."],
    insight: "A part must extend at least to the last occurrence of every letter it contains; a single running max captures that.",
    time: "O(n)", space: "O(1)",
    code: `def partition_labels(s):
    last = {ch: i for i, ch in enumerate(s)}
    sizes, start, end = [], 0, 0
    for i, ch in enumerate(s):
        end = max(end, last[ch])
        if i == end:
            sizes.append(end - start + 1)
            start = i + 1
    return sizes`,
    tests: [["partition_labels('ababcbacadefegdehijhklij')", "[9,7,8]"], ["partition_labels('eccbbbbdec')", "[10]"], ["partition_labels('a')", "[1]"]],
    pitfalls: ["Use the dict built from enumerate so the LAST index wins."],
    followUps: ["Merge Intervals (same extend-to-cover idea).", "Minimum Number of Arrows to Burst Balloons."],
  },
  {
    id: "valid-parenthesis-string", n: 678, title: "Valid Parenthesis String", difficulty: "medium", pattern: "Greedy", lists: ["neetcode150"],
    statement: "A string contains '(', ')' and '*', where '*' may be '(', ')' or empty. Decide whether it can be a valid parentheses string.",
    examples: [["s = '(*))'", "true"], ["s = '(*)'", "true"], ["s = '(()'", "false"]],
    constraints: ["1 <= s.length <= 100"],
    hints: ["Track the range of possible open-paren counts.", "'*' widens the range: it can lower by one, raise by one or stay."],
    approach: ["Keep lo and hi = minimum and maximum possible number of unmatched '('.", "'(' → both +1; ')' → both −1; '*' → lo −1, hi +1. If hi < 0 fail; clamp lo at 0. Valid if lo == 0 at the end."],
    insight: "Instead of tracking every wildcard assignment, track the interval of feasible balances.",
    time: "O(n)", space: "O(1)",
    code: `def check_valid_string(s):
    lo = hi = 0                  # range of possible open counts
    for ch in s:
        if ch == '(':
            lo += 1; hi += 1
        elif ch == ')':
            lo -= 1; hi -= 1
        else:
            lo -= 1; hi += 1
        if hi < 0:
            return False         # too many ')' even if every * were '('
        lo = max(lo, 0)          # cannot have negative open count
    return lo == 0`,
    tests: [["check_valid_string('(*))')", "True"], ["check_valid_string('(*)')", "True"], ["check_valid_string('(()')", "False"], ["check_valid_string('*(')", "False"], ["check_valid_string('')", "True"]],
    pitfalls: ["Clamp lo at 0 after each step.", "')(' fails even with '*' elsewhere because order matters."],
    followUps: ["Valid Parentheses.", "Minimum Remove to Make Valid Parentheses."],
  },
];

export const INTERVALS: DsaProblem[] = [
  {
    id: "insert-interval", n: 57, title: "Insert Interval", difficulty: "medium", pattern: "Intervals", lists: ["blind75", "neetcode150"],
    statement: "Given non-overlapping intervals sorted by start and a new interval, insert it and merge any overlaps. Return the resulting list.",
    examples: [["intervals = [[1,3],[6,9]], newInterval = [2,5]", "[[1,5],[6,9]]"], ["intervals = [[1,2],[3,5],[6,7],[8,10],[12,16]], newInterval = [4,8]", "[[1,2],[3,10],[12,16]]"]],
    constraints: ["0 <= intervals.length <= 10^4"],
    hints: ["Intervals fall into three groups: entirely before, overlapping, entirely after.", "Merge the overlapping group into one interval."],
    approach: ["Append all intervals that end before the new one starts.", "Merge every interval that overlaps (start <= new end) by taking min start and max end.", "Append the rest."],
    insight: "Because the list is already sorted, a single linear scan with three phases is enough.",
    time: "O(n)", space: "O(n)",
    code: `def insert(intervals, new):
    res = []
    i, n = 0, len(intervals)
    while i < n and intervals[i][1] < new[0]:        # before
        res.append(intervals[i]); i += 1
    while i < n and intervals[i][0] <= new[1]:       # overlapping
        new = [min(new[0], intervals[i][0]), max(new[1], intervals[i][1])]
        i += 1
    res.append(new)
    res.extend(intervals[i:])                        # after
    return res`,
    tests: [["insert([[1,3],[6,9]],[2,5])", "[[1,5],[6,9]]"], ["insert([[1,2],[3,5],[6,7],[8,10],[12,16]],[4,8])", "[[1,2],[3,10],[12,16]]"], ["insert([],[5,7])", "[[5,7]]"], ["insert([[1,5]],[2,3])", "[[1,5]]"]],
    pitfalls: ["Touching intervals ([1,2] and [2,3]) overlap in this problem: use <=."],
    followUps: ["Merge Intervals.", "Calendar booking problems."],
  },
  {
    id: "merge-intervals", n: 56, title: "Merge Intervals", difficulty: "medium", pattern: "Intervals", lists: ["blind75", "neetcode150"], viz: "merge-intervals",
    statement: "Merge all overlapping intervals and return the non-overlapping intervals that cover the input.",
    examples: [["intervals = [[1,3],[2,6],[8,10],[15,18]]", "[[1,6],[8,10],[15,18]]"], ["intervals = [[1,4],[4,5]]", "[[1,5]]"]],
    constraints: ["1 <= intervals.length <= 10^4"],
    hints: ["Sort by start time first.", "Compare each interval with the last merged one."],
    approach: ["Sort by start.", "For each interval: if it starts after the last merged end, append it; otherwise extend the last end to max(end, interval end)."],
    insight: "After sorting by start, overlaps can only occur between neighbours, so one pass with a running 'current' interval is enough.",
    time: "O(n log n)", space: "O(n)",
    code: `def merge(intervals):
    intervals.sort(key=lambda x: x[0])
    merged = []
    for start, end in intervals:
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)   # overlap: extend
        else:
            merged.append([start, end])
    return merged`,
    tests: [["merge([[1,3],[2,6],[8,10],[15,18]])", "[[1,6],[8,10],[15,18]]"], ["merge([[1,4],[4,5]])", "[[1,5]]"], ["merge([[1,4],[0,4]])", "[[0,4]]"], ["merge([[1,4],[2,3]])", "[[1,4]]"]],
    pitfalls: ["Use max for the end: a later interval can be fully inside the previous one.", "Sorting is required; do not assume sorted input."],
    followUps: ["Insert Interval.", "Meeting Rooms II.", "Employee Free Time."],
  },
  {
    id: "non-overlapping-intervals", n: 435, title: "Non-overlapping Intervals", difficulty: "medium", pattern: "Intervals", lists: ["blind75", "neetcode150"],
    statement: "Return the minimum number of intervals to remove so that the remaining intervals do not overlap.",
    examples: [["intervals = [[1,2],[2,3],[3,4],[1,3]]", "1"], ["intervals = [[1,2],[1,2],[1,2]]", "2"]],
    constraints: ["1 <= intervals.length <= 10^5"],
    hints: ["Equivalent: keep as many non-overlapping intervals as possible (activity selection).", "Sort by END time and always keep the interval that finishes earliest."],
    approach: ["Try every subset of intervals to keep: exponential. Sorting by start and removing the later-ending one on conflict also works.", "Sort by end. Walk through; keep an interval if its start >= last kept end, otherwise count a removal."],
    insight: "Finishing early leaves the most room for later intervals: the classic exchange argument for greedy.",
    time: "O(n log n)", space: "O(1)",
    code: `def erase_overlap_intervals(intervals):
    intervals.sort(key=lambda x: x[1])      # earliest finish first
    removed, end = 0, float('-inf')
    for s, e in intervals:
        if s >= end:
            end = e                          # keep it
        else:
            removed += 1                     # overlaps: drop it
    return removed`,
    tests: [["erase_overlap_intervals([[1,2],[2,3],[3,4],[1,3]])", "1"], ["erase_overlap_intervals([[1,2],[1,2],[1,2]])", "2"], ["erase_overlap_intervals([[1,2],[2,3]])", "0"]],
    pitfalls: ["Sorting by START instead of END gives wrong answers.", "Touching intervals ([1,2],[2,3]) do not overlap here."],
    followUps: ["Minimum Number of Arrows to Burst Balloons.", "Meeting Rooms."],
  },
  {
    id: "meeting-rooms-ii", n: 253, title: "Meeting Rooms II", difficulty: "medium", pattern: "Intervals", lists: ["blind75", "neetcode150"],
    statement: "Given meeting time intervals [start, end), return the minimum number of rooms required so no meetings overlap in the same room.",
    examples: [["intervals = [[0,30],[5,10],[15,20]]", "2"], ["intervals = [[7,10],[2,4]]", "1"]],
    constraints: ["1 <= intervals.length <= 10^4"],
    hints: ["How many meetings are happening at the busiest moment?", "Sort starts and ends separately and sweep."],
    approach: ["Min-heap of end times: for each meeting (sorted by start) pop rooms that are free, then push this meeting's end. The heap size is the rooms in use.", "Or two pointers over sorted starts and ends."],
    insight: "The answer is the maximum number of simultaneous intervals, which a sweep over start/end events computes directly.",
    time: "O(n log n)", space: "O(n)",
    code: `def min_meeting_rooms(intervals):
    starts = sorted(s for s, _ in intervals)
    ends = sorted(e for _, e in intervals)
    rooms = best = j = 0
    for s in starts:
        while ends[j] <= s:        # a meeting finished: free its room
            j += 1
            rooms -= 1
        rooms += 1
        best = max(best, rooms)
    return best`,
    tests: [["min_meeting_rooms([[0,30],[5,10],[15,20]])", "2"], ["min_meeting_rooms([[7,10],[2,4]])", "1"], ["min_meeting_rooms([[1,5],[5,10]])", "1"], ["min_meeting_rooms([[1,5],[2,6],[3,7]])", "3"]],
    pitfalls: ["End time equals the next start: the room is free (use <=).", "Sort starts and ends independently."],
    followUps: ["Meeting Rooms I (any overlap?).", "Capacity planning for CI runners / node pools (same sweep idea)."],
  },
  {
    id: "min-interval-to-include-each-query", n: 1851, title: "Minimum Interval to Include Each Query", difficulty: "hard", pattern: "Intervals", lists: ["neetcode150"],
    statement: "For each query value q find the size (end − start + 1) of the smallest interval that contains q, or -1 if none does.",
    examples: [["intervals = [[1,4],[2,4],[3,6],[4,4]], queries = [2,3,4,5]", "[3,3,1,4]"]],
    constraints: ["1 <= intervals.length, queries.length <= 10^5"],
    hints: ["Process queries in increasing order so you can add intervals as the sweep reaches them.", "A min-heap keyed by interval size gives the smallest candidate; lazily discard intervals that ended before q."],
    approach: ["Sort intervals by start and queries ascending (remember original positions).", "For each query push every interval with start <= q as (size, end). Pop while the top ends before q. The top is the answer."],
    insight: "Offline processing: sorting the queries lets a single sweep and a heap answer all of them.",
    time: "O((n + q) log n)", space: "O(n + q)",
    code: `import heapq

def min_interval(intervals, queries):
    intervals.sort()
    heap, res, i = [], {}, 0
    for q in sorted(queries):
        while i < len(intervals) and intervals[i][0] <= q:
            s, e = intervals[i]
            heapq.heappush(heap, (e - s + 1, e))
            i += 1
        while heap and heap[0][1] < q:          # interval ended before q
            heapq.heappop(heap)
        res[q] = heap[0][0] if heap else -1
    return [res[q] for q in queries]`,
    tests: [["min_interval([[1,4],[2,4],[3,6],[4,4]],[2,3,4,5])", "[3,3,1,4]"], ["min_interval([[2,3],[2,5],[1,8],[20,25]],[2,19,5,22])", "[2,-1,4,6]"]],
    pitfalls: ["Duplicate queries share an answer; a dict keyed by value handles that.", "Stale intervals stay in the heap until they reach the top: that is fine."],
    followUps: ["Meeting Rooms III.", "Maximum Number of Events That Can Be Attended."],
  },
];

export const MATH: DsaProblem[] = [
  {
    id: "happy-number", n: 202, title: "Happy Number", difficulty: "easy", pattern: "Math & Geometry", lists: ["neetcode150"],
    statement: "Repeatedly replace a number by the sum of the squares of its digits. It is happy if the process reaches 1; otherwise it loops forever. Decide whether n is happy.",
    examples: [["n = 19", "true"], ["n = 2", "false"]],
    constraints: ["1 <= n <= 2^31 − 1"],
    hints: ["A loop means you will see a repeated value.", "Floyd's cycle detection works here too."],
    approach: ["Store seen values in a set and stop on a repeat.", "Or use slow/fast pointers on the digit-square sequence for O(1) space."],
    insight: "Any iterated function on a finite set either converges or cycles: cycle detection decides which.",
    time: "O(log n)", space: "O(1)",
    code: `def is_happy(n):
    def step(x):
        total = 0
        while x:
            x, d = divmod(x, 10)
            total += d * d
        return total
    slow, fast = n, step(n)
    while fast != 1 and slow != fast:
        slow = step(slow)
        fast = step(step(fast))
    return fast == 1`,
    tests: [["is_happy(19)", "True"], ["is_happy(2)", "False"], ["is_happy(1)", "True"], ["is_happy(7)", "True"]],
    pitfalls: ["Check for 1 before cycle equality so 1 → 1 is not misread as a cycle."],
    followUps: ["Linked List Cycle II.", "Find the Duplicate Number."],
  },
  {
    id: "plus-one", n: 66, title: "Plus One", difficulty: "easy", pattern: "Math & Geometry", lists: ["neetcode150"],
    statement: "An integer is stored as an array of digits (most significant first). Add one and return the resulting digits.",
    examples: [["digits = [1,2,3]", "[1,2,4]"], ["digits = [9,9]", "[1,0,0]"]],
    constraints: ["1 <= digits.length <= 100"],
    hints: ["Process from the least significant digit.", "A 9 becomes 0 and carries."],
    approach: ["Walk from the end: if digit < 9 increment and return; otherwise set it to 0 and continue.", "If the loop finishes, every digit was 9: prepend a 1."],
    insight: "Grade-school addition with an early exit as soon as the carry stops.",
    time: "O(n)", space: "O(1) extra",
    code: `def plus_one(digits):
    for i in range(len(digits) - 1, -1, -1):
        if digits[i] < 9:
            digits[i] += 1
            return digits
        digits[i] = 0
    return [1] + digits`,
    tests: [["plus_one([1,2,3])", "[1,2,4]"], ["plus_one([9,9])", "[1,0,0]"], ["plus_one([0])", "[1]"], ["plus_one([1,9])", "[2,0]"]],
    pitfalls: ["Converting to int and back fails for arrays longer than native integers in other languages."],
    followUps: ["Add Strings.", "Multiply Strings."],
  },
  {
    id: "powx-n", n: 50, title: "Pow(x, n)", difficulty: "medium", pattern: "Math & Geometry", lists: ["neetcode150"],
    statement: "Implement x raised to the power n, where n may be negative, without using the built-in power operator.",
    examples: [["x = 2.0, n = 10", "1024.0"], ["x = 2.0, n = -2", "0.25"]],
    constraints: ["−100 < x < 100", "−2^31 <= n <= 2^31 − 1"],
    hints: ["Multiplying n times is too slow for n = 2^31.", "x^n = (x^(n/2))² and one more x if n is odd."],
    approach: ["Binary exponentiation: process the bits of |n| from the lowest, squaring the base each step and multiplying into the result when the bit is 1.", "For negative n invert the answer."],
    insight: "Halving the exponent every step turns n multiplications into about log₂ n.",
    time: "O(log n)", space: "O(1)",
    code: `def my_pow(x, n):
    if n < 0:
        x, n = 1 / x, -n
    result = 1.0
    while n:
        if n & 1:          # this bit contributes
            result *= x
        x *= x
        n >>= 1
    return result`,
    tests: [["my_pow(2.0,10)", "1024.0"], ["my_pow(2.0,-2)", "0.25"], ["my_pow(2.1,3) - 9.261 < 1e-9", "True"], ["my_pow(5.0,0)", "1.0"]],
    pitfalls: ["Negate n after converting x so −2^31 does not overflow in fixed-width languages.", "x = 0 with negative n is undefined."],
    followUps: ["Sqrt(x) (binary search).", "Modular exponentiation (RSA, hashing)."],
  },
  {
    id: "multiply-strings", n: 43, title: "Multiply Strings", difficulty: "medium", pattern: "Math & Geometry", lists: ["neetcode150"],
    statement: "Multiply two non-negative integers given as strings and return the product as a string, without converting the strings to integers directly.",
    examples: [["num1 = '2', num2 = '3'", "'6'"], ["num1 = '123', num2 = '456'", "'56088'"]],
    constraints: ["1 <= length <= 200"],
    hints: ["Do schoolbook multiplication.", "digit i of num1 times digit j of num2 contributes to positions i + j and i + j + 1."],
    approach: ["Allocate an array of length m + n.", "For every pair add a × b into position i + j + 1 and carry into i + j.", "Strip leading zeros."],
    insight: "Each digit product lands in a fixed slot of the result; carry propagation finishes the job.",
    time: "O(m · n)", space: "O(m + n)",
    code: `def multiply(num1, num2):
    if num1 == '0' or num2 == '0':
        return '0'
    res = [0] * (len(num1) + len(num2))
    for i in range(len(num1) - 1, -1, -1):
        for j in range(len(num2) - 1, -1, -1):
            total = int(num1[i]) * int(num2[j]) + res[i + j + 1]
            res[i + j + 1] = total % 10
            res[i + j] += total // 10
    return ''.join(map(str, res)).lstrip('0')`,
    tests: [["multiply('2','3')", "'6'"], ["multiply('123','456')", "'56088'"], ["multiply('0','999')", "'0'"], ["multiply('99','99')", "'9801'"]],
    pitfalls: ["Strip leading zeros but return '0' for zero products.", "Carry can exceed 9 temporarily in res[i + j]; it is normalised when that cell is revisited as i + j + 1."],
    followUps: ["Add Strings.", "Karatsuba multiplication."],
  },
  {
    id: "detect-squares", n: 2013, title: "Detect Squares", difficulty: "medium", pattern: "Math & Geometry", lists: ["neetcode150"],
    statement: "Design add(point) and count(point): count the number of ways to choose three stored points that, with the query point, form an axis-aligned square with positive area. Duplicate points count separately.",
    examples: [["add(3,10), add(11,2), add(3,2); count(11,10) → 1; count(14,8) → 0; add(11,2); count(11,10) → 2", ""]],
    constraints: ["Coordinates 0..1000", "Up to 3000 calls"],
    hints: ["Fix the diagonal point: it determines the other two corners.", "Store counts of each point in a Counter."],
    approach: ["Check every triple of stored points: O(n³).", "For every stored point (x, y) that is diagonal to the query (|dx| == |dy| > 0), multiply the counts of the two other corners (qx, y) and (x, qy) by the count of the diagonal point."],
    insight: "A square is determined by two opposite corners; a hash map of point counts turns corner checking into O(1).",
    time: "add O(1), count O(n)", space: "O(n)",
    code: `from collections import Counter

class DetectSquares:
    def __init__(self):
        self.cnt = Counter()
        self.points = []

    def add(self, point):
        p = tuple(point)
        self.cnt[p] += 1
        self.points.append(p)

    def count(self, point):
        qx, qy = point
        total = 0
        for (x, y), c in list(self.cnt.items()):
            if abs(qx - x) == abs(qy - y) and qx != x:     # diagonal corner
                total += c * self.cnt[(qx, y)] * self.cnt[(x, qy)]
        return total`,
    tests: [["(lambda d:([d.add(p) for p in [[3,10],[11,2],[3,2]]],[d.count([11,10]),d.count([14,8]),d.add([11,2]),d.count([11,10])])[1])(DetectSquares())", "[1,0,None,2]"]],
    pitfalls: ["Reading self.cnt[...] on a Counter does not insert keys, but iterate over a copy to be safe.", "The query point itself does not need to be stored."],
    followUps: ["Rectangle Area / Minimum Area Rectangle.", "Count Number of Rectangles."],
  },
];

export const BITS: DsaProblem[] = [
  {
    id: "single-number", n: 136, title: "Single Number", difficulty: "easy", pattern: "Bit Manipulation", lists: ["blind75", "neetcode150"],
    statement: "Every element appears twice except one. Find the single one using O(1) extra space and linear time.",
    examples: [["nums = [4,1,2,1,2]", "4"], ["nums = [2,2,1]", "1"]],
    constraints: ["1 <= n <= 3 * 10^4"],
    hints: ["A hash set works but costs O(n) space.", "What does x XOR x equal? And x XOR 0?"],
    approach: ["Count with a hash map and return the key with count 1: O(n) space.", "XOR all numbers: pairs cancel to 0 and the single number remains: O(1) space."],
    insight: "XOR is commutative, associative and self-inverse, so duplicates annihilate regardless of order.",
    time: "O(n)", space: "O(1)",
    code: `def single_number(nums):
    result = 0
    for x in nums:
        result ^= x
    return result`,
    tests: [["single_number([4,1,2,1,2])", "4"], ["single_number([2,2,1])", "1"], ["single_number([1])", "1"]],
    pitfalls: ["Works because every other value appears an EVEN number of times."],
    followUps: ["Single Number II (three times: count bits mod 3).", "Single Number III (two singles)."],
  },
  {
    id: "number-of-1-bits", n: 191, title: "Number of 1 Bits", difficulty: "easy", pattern: "Bit Manipulation", lists: ["blind75", "neetcode150"],
    statement: "Return the number of '1' bits in the binary representation of an unsigned integer (the Hamming weight).",
    examples: [["n = 11 (1011)", "3"], ["n = 128", "1"]],
    constraints: ["0 <= n < 2^32"],
    hints: ["Check each bit with n & 1 and shift.", "n & (n − 1) clears the lowest set bit."],
    approach: ["Shift loop: 32 iterations.", "Brian Kernighan: while n: n &= n − 1; count++. Runs once per set bit."],
    insight: "n & (n − 1) removes exactly the lowest set bit, so the loop count equals the number of ones.",
    time: "O(k) for k set bits", space: "O(1)",
    code: `def hamming_weight(n):
    count = 0
    while n:
        n &= n - 1       # drop the lowest set bit
        count += 1
    return count`,
    tests: [["hamming_weight(11)", "3"], ["hamming_weight(128)", "1"], ["hamming_weight(0)", "0"], ["hamming_weight(2**32 - 1)", "32"]],
    pitfalls: ["Python ints are unbounded: for negative numbers mask with & 0xFFFFFFFF."],
    followUps: ["Counting Bits.", "Power of Two (n & (n − 1) == 0)."],
  },
  {
    id: "counting-bits", n: 338, title: "Counting Bits", difficulty: "easy", pattern: "Bit Manipulation", lists: ["blind75", "neetcode150"],
    statement: "Return an array ans of length n + 1 where ans[i] is the number of 1 bits in i.",
    examples: [["n = 5", "[0,1,1,2,1,2]"]],
    constraints: ["0 <= n <= 10^5", "Linear time is expected"],
    hints: ["Calling the popcount for each i is O(n log n).", "Relate i to a smaller number: i >> 1 plus the last bit."],
    approach: ["Count the bits of every number independently: O(n log n).", "DP: ans[i] = ans[i >> 1] + (i & 1) reuses the answer for i with its lowest bit dropped: O(n)."],
    insight: "Dropping the lowest bit gives a smaller number whose answer is already computed: DP over bits.",
    time: "O(n)", space: "O(n)",
    code: `def count_bits(n):
    ans = [0] * (n + 1)
    for i in range(1, n + 1):
        ans[i] = ans[i >> 1] + (i & 1)
    return ans`,
    tests: [["count_bits(5)", "[0,1,1,2,1,2]"], ["count_bits(2)", "[0,1,1]"], ["count_bits(0)", "[0]"]],
    pitfalls: ["Use i >> 1, not i / 2."],
    followUps: ["Number of 1 Bits.", "Hamming Distance."],
  },
  {
    id: "reverse-bits", n: 190, title: "Reverse Bits", difficulty: "easy", pattern: "Bit Manipulation", lists: ["blind75", "neetcode150"],
    statement: "Reverse the bits of a 32-bit unsigned integer.",
    examples: [["n = 43261596 (00000010100101000001111010011100)", "964176192 (00111001011110000010100101000000)"]],
    constraints: ["0 <= n < 2^32"],
    hints: ["Build the result by shifting it left while shifting n right.", "Always process exactly 32 bits."],
    approach: ["Convert to a 32-character binary string, reverse it, parse it back: works but allocates strings.", "For 32 iterations: result = (result << 1) | (n & 1); n >>= 1."],
    insight: "Pop bits from one end of n and push them onto the other end of result.",
    time: "O(32) = O(1)", space: "O(1)",
    code: `def reverse_bits(n):
    result = 0
    for _ in range(32):
        result = (result << 1) | (n & 1)
        n >>= 1
    return result`,
    tests: [["reverse_bits(43261596)", "964176192"], ["reverse_bits(4294967293)", "3221225471"], ["reverse_bits(0)", "0"]],
    pitfalls: ["Run all 32 iterations even when n becomes 0, or leading zeros are lost."],
    followUps: ["Reverse bits called many times (cache bytes in a lookup table).", "Bit reversal in FFTs."],
  },
  {
    id: "missing-number", n: 268, title: "Missing Number", difficulty: "easy", pattern: "Bit Manipulation", lists: ["blind75", "neetcode150"],
    statement: "An array holds n distinct numbers from 0..n. Return the one number missing from the range.",
    examples: [["nums = [3,0,1]", "2"], ["nums = [9,6,4,2,3,5,7,0,1]", "8"]],
    constraints: ["1 <= n <= 10^4"],
    hints: ["The sum 0..n is known in closed form.", "XOR of indexes and values cancels everything but the missing number."],
    approach: ["Sum formula: n(n + 1)/2 − sum(nums).", "XOR approach avoids any overflow concern: XOR all indexes 0..n with all values."],
    insight: "Pair every expected value with an actual value; the unpaired one is the answer.",
    time: "O(n)", space: "O(1)",
    code: `def missing_number(nums):
    n = len(nums)
    return n * (n + 1) // 2 - sum(nums)`,
    tests: [["missing_number([3,0,1])", "2"], ["missing_number([9,6,4,2,3,5,7,0,1])", "8"], ["missing_number([0])", "1"], ["missing_number([1])", "0"]],
    pitfalls: ["There are n + 1 possible values for n numbers: do not forget n itself."],
    followUps: ["First Missing Positive (index-as-hash).", "Find All Numbers Disappeared in an Array."],
  },
  {
    id: "sum-of-two-integers", n: 371, title: "Sum of Two Integers", difficulty: "medium", pattern: "Bit Manipulation", lists: ["blind75", "neetcode150"],
    statement: "Add two integers without using + or −.",
    examples: [["a = 1, b = 2", "3"], ["a = 2, b = 3", "5"]],
    constraints: ["−1000 <= a, b <= 1000"],
    hints: ["XOR adds bits without carry.", "AND shifted left by one gives the carry."],
    approach: ["Repeat: sum = a ^ b; carry = (a & b) << 1; a, b = sum, carry until carry is 0.", "In Python mask to 32 bits to emulate fixed-width integers (negatives)."],
    insight: "Hardware adders do exactly this: a half adder (XOR) plus a carry network (AND and shift).",
    time: "O(1)", space: "O(1)",
    code: `def get_sum(a, b):
    mask = 0xFFFFFFFF
    while b:
        a, b = (a ^ b) & mask, ((a & b) << 1) & mask
    # convert from 32-bit two's complement back to a Python int
    return a if a <= 0x7FFFFFFF else ~(a ^ mask)`,
    tests: [["get_sum(1,2)", "3"], ["get_sum(2,3)", "5"], ["get_sum(-1,1)", "0"], ["get_sum(-5,-7)", "-12"], ["get_sum(0,0)", "0"]],
    pitfalls: ["Python integers are unbounded, so negatives never terminate without the 32-bit mask.", "Interpret the result as signed when the top bit is set."],
    followUps: ["Subtract without −.", "Multiply using shifts and adds (Russian peasant)."],
  },
  {
    id: "reverse-integer", n: 7, title: "Reverse Integer", difficulty: "medium", pattern: "Bit Manipulation", lists: ["neetcode150"],
    statement: "Reverse the digits of a signed 32-bit integer. If the result overflows the 32-bit range, return 0.",
    examples: [["x = 123", "321"], ["x = -123", "-321"], ["x = 120", "21"]],
    constraints: ["−2^31 <= x <= 2^31 − 1"],
    hints: ["Pop the last digit with divmod and push it onto the result.", "Check the 32-bit bounds at the end (or before each push in fixed-width languages)."],
    approach: ["Work with abs(x), build the reversed value digit by digit, restore the sign.", "Return 0 if outside [−2^31, 2^31 − 1]."],
    insight: "Digit pop/push is the same pattern as bit pop/push; overflow handling is the real subject of this problem.",
    time: "O(log |x|)", space: "O(1)",
    code: `def reverse(x):
    sign = -1 if x < 0 else 1
    x = abs(x)
    rev = 0
    while x:
        x, d = divmod(x, 10)
        rev = rev * 10 + d
    rev *= sign
    return rev if -2**31 <= rev <= 2**31 - 1 else 0`,
    tests: [["reverse(123)", "321"], ["reverse(-123)", "-321"], ["reverse(120)", "21"], ["reverse(1534236469)", "0"], ["reverse(0)", "0"]],
    pitfalls: ["Python's // and % floor towards negative infinity: use abs first.", "Trailing zeros vanish naturally."],
    followUps: ["Palindrome Number.", "String to Integer (atoi)."],
  },
];
