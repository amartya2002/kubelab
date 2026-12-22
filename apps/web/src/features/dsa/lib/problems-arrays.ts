import type { DsaProblem } from "./problem-types";

const P = "Arrays & Hashing" as const;

export const ARRAYS: DsaProblem[] = [
  {
    id: "contains-duplicate", n: 217, title: "Contains Duplicate", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Given an integer array, return true if any value appears at least twice, and false if every element is distinct.",
    examples: [["nums = [1,2,3,1]", "true", "1 appears twice."], ["nums = [1,2,3,4]", "false"]],
    constraints: ["1 <= nums.length <= 10^5", "-10^9 <= nums[i] <= 10^9"],
    hints: ["Which data structure answers 'have I seen this before?' in O(1)?", "You can stop the moment you find the first repeat."],
    approach: ["Brute force: compare every pair, O(n²).", "Sort, then compare neighbours: O(n log n) time, O(1) extra space.", "Hash set: insert as you go; if the value is already present, return true. O(n) time."],
    insight: "A set remembers what you have seen, turning the 'compare with everything before me' loop into a constant-time lookup.",
    time: "O(n)", space: "O(n)",
    code: `def contains_duplicate(nums):
    seen = set()
    for x in nums:
        if x in seen:      # already met this value
            return True
        seen.add(x)
    return False`,
    brute: { code: `def contains_duplicate(nums):
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] == nums[j]:
                return True
    return False`, why: "Two nested loops are O(n²); with n = 10^5 that is 5 billion comparisons." },
    tests: [["contains_duplicate([1,2,3,1])", "True"], ["contains_duplicate([1,2,3,4])", "False"], ["contains_duplicate([])", "False"]],
    pitfalls: ["Building the whole set first and comparing lengths works but cannot exit early.", "Sorting changes the input order; do not do it if the caller still needs it."],
    followUps: ["Contains Duplicate II: duplicates within distance k (sliding window set).", "Contains Duplicate III: values within t and indexes within k (bucketing)."],
  },
  {
    id: "valid-anagram", n: 242, title: "Valid Anagram", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Given two strings s and t, return true if t is a rearrangement of the letters of s.",
    examples: [["s = 'anagram', t = 'nagaram'", "true"], ["s = 'rat', t = 'car'", "false"]],
    constraints: ["1 <= s.length, t.length <= 5 * 10^4", "Lowercase English letters"],
    hints: ["Two strings are anagrams exactly when every letter occurs the same number of times.", "A different length is an instant no."],
    approach: ["Sort both strings and compare: O(n log n).", "Count letters of s with +1 and letters of t with -1; every count must end at 0: O(n)."],
    insight: "Anagram means 'same multiset of characters', so compare frequency tables rather than orderings.",
    time: "O(n)", space: "O(1) for a fixed alphabet",
    code: `from collections import Counter

def is_anagram(s, t):
    if len(s) != len(t):
        return False
    return Counter(s) == Counter(t)`,
    tests: [["is_anagram('anagram','nagaram')", "True"], ["is_anagram('rat','car')", "False"], ["is_anagram('a','ab')", "False"]],
    pitfalls: ["Forgetting the length check makes 'aab' vs 'ab' depend on subtle count logic.", "For Unicode input a 26-slot array is wrong; use a hash map."],
    followUps: ["Group Anagrams.", "Find All Anagrams in a String (sliding window)."],
  },
  {
    id: "two-sum", n: 1, title: "Two Sum", difficulty: "easy", pattern: P, lists: ["blind75", "neetcode150"], viz: "two-sum",
    statement: "Given an array of integers and a target, return the indices of the two numbers that add up to the target. Exactly one solution exists and you may not use the same element twice.",
    examples: [["nums = [2,7,11,15], target = 9", "[0,1]", "2 + 7 = 9."], ["nums = [3,2,4], target = 6", "[1,2]"]],
    constraints: ["2 <= nums.length <= 10^4", "Exactly one valid answer"],
    hints: ["For each x, which other value would complete the target?", "Store values you have already passed so you can look up the complement in O(1)."],
    approach: ["Brute force: try every pair, O(n²).", "One pass with a hash map value → index. For each x compute need = target - x; if need is in the map return its index and the current one; else store x."],
    insight: "Instead of searching for a pair, ask for each element 'has my complement already appeared?'. That is a lookup, not a search.",
    time: "O(n)", space: "O(n)",
    code: `def two_sum(nums, target):
    index_of = {}                      # value -> index where we saw it
    for i, x in enumerate(nums):
        need = target - x
        if need in index_of:           # complement seen earlier
            return [index_of[need], i]
        index_of[x] = i                # store AFTER checking (no self-pairing)
    return []`,
    brute: { code: `def two_sum(nums, target):
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] + nums[j] == target:
                return [i, j]`, why: "O(n²) comparisons. Fine for tiny inputs, too slow past ~10^5." },
    tests: [["two_sum([2,7,11,15],9)", "[0,1]"], ["two_sum([3,2,4],6)", "[1,2]"], ["two_sum([3,3],6)", "[0,1]"]],
    pitfalls: ["Insert into the map after the lookup, otherwise [3] with target 6 pairs 3 with itself.", "Duplicates (3,3 → 6) work because the first 3 is stored before the second is checked."],
    followUps: ["Two Sum II (sorted input → two pointers, O(1) space).", "3Sum.", "Two Sum with a BST or a data-stream design."],
  },
  {
    id: "group-anagrams", n: 49, title: "Group Anagrams", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Group an array of strings so that all anagrams of each other are in the same group. Return the groups in any order.",
    examples: [["strs = ['eat','tea','tan','ate','nat','bat']", "[['bat'],['nat','tan'],['ate','eat','tea']]"]],
    constraints: ["1 <= strs.length <= 10^4", "0 <= strs[i].length <= 100", "Lowercase letters"],
    hints: ["What do all anagrams of a word have in common that is easy to compute?", "Use that common thing as a dictionary key."],
    approach: ["Key = the sorted letters of the word: O(n · k log k).", "Key = a 26-length tuple of letter counts: O(n · k).", "Append each word to the list stored under its key and return the dictionary values."],
    insight: "Design a canonical form that is identical for all members of an equivalence class, then group by it.",
    time: "O(n · k)", space: "O(n · k)",
    code: `from collections import defaultdict

def group_anagrams(strs):
    groups = defaultdict(list)
    for word in strs:
        count = [0] * 26
        for ch in word:
            count[ord(ch) - ord('a')] += 1
        groups[tuple(count)].append(word)   # lists are unhashable, tuples are fine
    return list(groups.values())`,
    tests: [["sorted(sorted(g) for g in group_anagrams(['eat','tea','tan','ate','nat','bat']))", "[['ate','eat','tea'],['bat'],['nat','tan']]"], ["group_anagrams([''])", "[['']]"]],
    pitfalls: ["Using a list as a dict key raises TypeError; convert to a tuple.", "Sorting each word works and is simpler; mention both in an interview."],
    followUps: ["Group Shifted Strings.", "Find duplicate files by content hash (same idea in DevOps tooling)."],
  },
  {
    id: "top-k-frequent", n: 347, title: "Top K Frequent Elements", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Given an integer array and k, return the k most frequent elements. The answer may be in any order.",
    examples: [["nums = [1,1,1,2,2,3], k = 2", "[1,2]"], ["nums = [1], k = 1", "[1]"]],
    constraints: ["1 <= k <= number of distinct elements", "Better than O(n log n) is expected"],
    hints: ["First count frequencies.", "Frequencies are at most n, so you can index buckets by frequency."],
    approach: ["Count with a hash map.", "Sorting the counts: O(n log n).", "Min-heap of size k: O(n log k).", "Bucket sort: bucket[f] holds values with frequency f; scan from high frequency down until k are collected. O(n)."],
    insight: "A frequency can never exceed n, so frequencies themselves are valid array indexes: counting sort beats comparison sort.",
    time: "O(n)", space: "O(n)",
    code: `from collections import Counter

def top_k_frequent(nums, k):
    freq = Counter(nums)
    buckets = [[] for _ in range(len(nums) + 1)]   # index = frequency
    for value, f in freq.items():
        buckets[f].append(value)
    result = []
    for f in range(len(buckets) - 1, 0, -1):       # high -> low
        for value in buckets[f]:
            result.append(value)
            if len(result) == k:
                return result
    return result`,
    tests: [["sorted(top_k_frequent([1,1,1,2,2,3],2))", "[1,2]"], ["top_k_frequent([1],1)", "[1]"]],
    pitfalls: ["Bucket array needs n + 1 slots (frequency n is possible).", "heapq.nlargest(k, freq, key=freq.get) is a valid O(n log k) one-liner."],
    followUps: ["Top K Frequent Words (tie-break lexicographically).", "Sort Characters by Frequency."],
  },
  {
    id: "product-except-self", n: 238, title: "Product of Array Except Self", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Return an array where answer[i] equals the product of every element of nums except nums[i]. Do not use division and run in O(n).",
    examples: [["nums = [1,2,3,4]", "[24,12,8,6]"], ["nums = [-1,1,0,-3,3]", "[0,0,9,0,0]"]],
    constraints: ["2 <= nums.length <= 10^5", "The product of any prefix or suffix fits in 32 bits"],
    hints: ["answer[i] = (product of everything left of i) × (product of everything right of i).", "Can you build the left products in one pass and fold in the right products in a second pass, reusing the output array?"],
    approach: ["Brute force: for each i multiply all others, O(n²).", "Prefix array and suffix array, multiply: O(n) time, O(n) extra.", "Write prefix products straight into the result, then sweep right to left with a running suffix product: O(1) extra space."],
    insight: "Split the problem at index i into two independent halves whose products can be accumulated incrementally.",
    time: "O(n)", space: "O(1) extra (output excluded)",
    code: `def product_except_self(nums):
    n = len(nums)
    ans = [1] * n
    prefix = 1
    for i in range(n):              # ans[i] = product of nums[0..i-1]
        ans[i] = prefix
        prefix *= nums[i]
    suffix = 1
    for i in range(n - 1, -1, -1):  # multiply by product of nums[i+1..]
        ans[i] *= suffix
        suffix *= nums[i]
    return ans`,
    tests: [["product_except_self([1,2,3,4])", "[24,12,8,6]"], ["product_except_self([-1,1,0,-3,3])", "[0,0,9,0,0]"]],
    pitfalls: ["Division fails with zeros and is forbidden anyway.", "Update the running product AFTER using it for index i, otherwise you include nums[i]."],
    followUps: ["Count how many zeros there are to solve it with division.", "Range product queries (prefix products with modular inverses)."],
  },
  {
    id: "valid-sudoku", n: 36, title: "Valid Sudoku", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"],
    statement: "Decide whether a partially filled 9×9 Sudoku board is valid: each row, each column and each 3×3 box may contain the digits 1-9 at most once. Empty cells are '.'.",
    examples: [["A board with two 5s in the first row", "false"]],
    constraints: ["board is 9 × 9", "Only the filled cells are validated, the board need not be solvable"],
    hints: ["Track the digits seen in every row, column and box.", "The box index of cell (r, c) is (r // 3, c // 3)."],
    approach: ["Walk all 81 cells once.", "Keep three families of sets: rows[r], cols[c], boxes[(r//3, c//3)].", "If a digit is already in any of its three sets the board is invalid."],
    insight: "Validity is three independent 'no duplicates' constraints; one hash set per constraint group checks them all in a single pass.",
    time: "O(81) = O(1)", space: "O(81) = O(1)",
    code: `from collections import defaultdict

def is_valid_sudoku(board):
    rows, cols, boxes = defaultdict(set), defaultdict(set), defaultdict(set)
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            if d == '.':
                continue
            if d in rows[r] or d in cols[c] or d in boxes[(r // 3, c // 3)]:
                return False
            rows[r].add(d); cols[c].add(d); boxes[(r // 3, c // 3)].add(d)
    return True`,
    tests: [["is_valid_sudoku([list('53..7....'),list('6..195...'),list('.98....6.'),list('8...6...3'),list('4..8.3..1'),list('7...2...6'),list('.6....28.'),list('...419..5'),list('....8..79')])", "True"], ["is_valid_sudoku([list('83..7....'),list('6..195...'),list('.98....6.'),list('8...6...3'),list('4..8.3..1'),list('7...2...6'),list('.6....28.'),list('...419..5'),list('....8..79')])", "False"]],
    pitfalls: ["Box index is (r // 3, c // 3), not r // 3 + c // 3 (that collides).", "Do not try to solve the puzzle; only check the filled cells."],
    followUps: ["Sudoku Solver (backtracking).", "Use bitmasks per row/col/box for speed."],
  },
  {
    id: "encode-decode-strings", n: 271, title: "Encode and Decode Strings", difficulty: "medium", pattern: P, lists: ["neetcode150"],
    statement: "Design encode(list_of_strings) → string and decode(string) → list_of_strings so that decoding returns exactly the original list. Strings may contain any character.",
    examples: [["['lint','code','love','you']", "encode then decode returns the same list"]],
    constraints: ["Any ASCII or Unicode character may appear, including your delimiter", "No serialization helpers"],
    hints: ["A plain delimiter breaks when the delimiter occurs inside a string.", "Prefix every string with its length so the decoder knows how far to read."],
    approach: ["Delimiter + escaping is fragile.", "Length-prefix framing: write '<len>#<string>' for each word. The decoder reads digits up to '#', then takes exactly len characters."],
    insight: "Length-prefix framing is how real protocols (HTTP chunked, Redis RESP, protobuf) stay unambiguous no matter what the payload contains.",
    time: "O(total characters)", space: "O(total characters)",
    code: `def encode(strs):
    return ''.join(f'{len(s)}#{s}' for s in strs)

def decode(s):
    out, i = [], 0
    while i < len(s):
        j = s.index('#', i)          # end of the length digits
        length = int(s[i:j])
        out.append(s[j + 1:j + 1 + length])
        i = j + 1 + length           # jump past the payload
    return out`,
    tests: [["decode(encode(['lint','code','love','you']))", "['lint','code','love','you']"], ["decode(encode(['4#ab','','#','12#x']))", "['4#ab','','#','12#x']"], ["decode(encode([]))", "[]"]],
    pitfalls: ["Search for the FIRST '#' after i; later '#' characters belong to the payload.", "Multi-digit lengths (e.g. 12#...) must be parsed, not read as one digit."],
    followUps: ["Serialize and Deserialize Binary Tree.", "Design a wire protocol for a chat service."],
  },
  {
    id: "longest-consecutive-sequence", n: 128, title: "Longest Consecutive Sequence", difficulty: "medium", pattern: P, lists: ["blind75", "neetcode150"], viz: "longest-consecutive",
    statement: "Given an unsorted array of integers, return the length of the longest run of consecutive values (like 4,5,6,7). It must run in O(n).",
    examples: [["nums = [100,4,200,1,3,2]", "4", "1,2,3,4."], ["nums = [0,3,7,2,5,8,4,6,0,1]", "9"]],
    constraints: ["0 <= nums.length <= 10^5", "Duplicates allowed"],
    hints: ["Sorting is O(n log n), which is not allowed.", "A sequence has exactly one start: a number whose predecessor is missing."],
    approach: ["Put all numbers in a set.", "For each x with x - 1 NOT in the set, it is the start of a run; count upward while x + len is in the set.", "Each element is visited at most twice overall, so it is O(n)."],
    insight: "Only start counting from run starts. That prevents re-walking the same run from every member and keeps the total work linear.",
    time: "O(n)", space: "O(n)",
    code: `def longest_consecutive(nums):
    values = set(nums)
    best = 0
    for x in values:
        if x - 1 in values:        # not the start of a run
            continue
        length = 1
        while x + length in values:
            length += 1
        best = max(best, length)
    return best`,
    tests: [["longest_consecutive([100,4,200,1,3,2])", "4"], ["longest_consecutive([0,3,7,2,5,8,4,6,0,1])", "9"], ["longest_consecutive([])", "0"]],
    pitfalls: ["Iterate the SET, not the list, so duplicates are not processed repeatedly.", "Without the 'x - 1' skip the algorithm degrades to O(n²) on a fully consecutive input."],
    followUps: ["Union-Find solution.", "Binary Tree Longest Consecutive Sequence."],
  },
  {
    id: "majority-element", n: 169, title: "Majority Element", difficulty: "easy", pattern: P, lists: ["classic"],
    statement: "Return the element that appears more than ⌊n / 2⌋ times. You may assume it always exists.",
    examples: [["nums = [2,2,1,1,1,2,2]", "2"]],
    constraints: ["1 <= n <= 5 * 10^4", "A majority element always exists"],
    hints: ["A hash map of counts works in O(n) space.", "Can you cancel pairs of different elements? The majority survives the cancellation."],
    approach: ["Counter and max: O(n) space.", "Boyer-Moore voting: keep a candidate and a counter. Same value → counter + 1, different → counter - 1, at zero adopt the current value."],
    insight: "Every non-majority element can cancel at most one majority element; since the majority exceeds half, something is left over.",
    time: "O(n)", space: "O(1)",
    code: `def majority_element(nums):
    candidate, count = None, 0
    for x in nums:
        if count == 0:
            candidate = x
        count += 1 if x == candidate else -1
    return candidate`,
    tests: [["majority_element([2,2,1,1,1,2,2])", "2"], ["majority_element([3,2,3])", "3"]],
    pitfalls: ["Boyer-Moore only works if a strict majority is guaranteed; otherwise verify with a second pass.", "'More than n/3' needs two candidates."],
    followUps: ["Majority Element II (two candidates).", "Find the celebrity (elimination idea)."],
  },
  {
    id: "subarray-sum-equals-k", n: 560, title: "Subarray Sum Equals K", difficulty: "medium", pattern: P, lists: ["classic"], viz: "subarray-sum-k",
    statement: "Count the contiguous subarrays whose elements sum to k. The array may contain negative numbers.",
    examples: [["nums = [1,1,1], k = 2", "2"], ["nums = [1,2,3], k = 3", "2", "[1,2] and [3]."]],
    constraints: ["1 <= nums.length <= 2 * 10^4", "-1000 <= nums[i] <= 1000"],
    hints: ["Sliding window fails with negatives. Think prefix sums.", "sum(i..j) = prefix[j] - prefix[i-1]; you want that to equal k."],
    approach: ["Brute force with prefix sums: O(n²).", "While scanning keep the running sum and a map of prefix-sum → how many times it occurred.", "At each step the number of subarrays ending here with sum k is map[running - k]."],
    insight: "Rephrase 'subarray sum = k' as 'two prefix sums differ by k', which is a hash lookup.",
    time: "O(n)", space: "O(n)",
    code: `from collections import defaultdict

def subarray_sum(nums, k):
    seen = defaultdict(int)
    seen[0] = 1                    # empty prefix
    running = answer = 0
    for x in nums:
        running += x
        answer += seen[running - k]   # prefixes that make a subarray of sum k
        seen[running] += 1
    return answer`,
    tests: [["subarray_sum([1,1,1],2)", "2"], ["subarray_sum([1,2,3],3)", "2"], ["subarray_sum([1,-1,0],0)", "3"]],
    pitfalls: ["Forgetting seen[0] = 1 misses subarrays that start at index 0.", "Update the map AFTER counting, otherwise k = 0 counts an empty subarray."],
    followUps: ["Continuous Subarray Sum (modulo trick).", "Subarray Sums Divisible by K.", "Binary subarrays with sum (sliding window)."],
  },
  {
    id: "set-matrix-zeroes", n: 73, title: "Set Matrix Zeroes", difficulty: "medium", pattern: P, lists: ["classic"],
    statement: "If an element of an m×n matrix is 0, set its entire row and column to 0. Do it in place.",
    examples: [["[[1,1,1],[1,0,1],[1,1,1]]", "[[1,0,1],[0,0,0],[1,0,1]]"]],
    constraints: ["1 <= m, n <= 200", "Aim for O(1) extra space"],
    hints: ["You cannot zero while scanning or you create false zeros.", "Use the first row and first column as your marker arrays."],
    approach: ["Copy approach: record zero rows and columns in two sets, then apply. O(m + n) space.", "In-place: store 'this column is zero' in matrix[0][c] and 'this row is zero' in matrix[r][0]. Remember separately whether the first row/column themselves had a zero."],
    insight: "Reuse the matrix's own first row and column as free scratch memory.",
    time: "O(m · n)", space: "O(1)",
    code: `def set_zeroes(matrix):
    m, n = len(matrix), len(matrix[0])
    first_row_zero = any(matrix[0][c] == 0 for c in range(n))
    first_col_zero = any(matrix[r][0] == 0 for r in range(m))
    for r in range(1, m):                 # mark
        for c in range(1, n):
            if matrix[r][c] == 0:
                matrix[r][0] = matrix[0][c] = 0
    for r in range(1, m):                 # apply
        for c in range(1, n):
            if matrix[r][0] == 0 or matrix[0][c] == 0:
                matrix[r][c] = 0
    if first_row_zero:
        for c in range(n): matrix[0][c] = 0
    if first_col_zero:
        for r in range(m): matrix[r][0] = 0`,
    tests: [["(lambda m:(set_zeroes(m),m)[1])([[1,1,1],[1,0,1],[1,1,1]])", "[[1,0,1],[0,0,0],[1,0,1]]"], ["(lambda m:(set_zeroes(m),m)[1])([[0,1,2,0],[3,4,5,2],[1,3,1,5]])", "[[0,0,0,0],[0,4,5,0],[0,3,1,0]]"]],
    pitfalls: ["Handle the first row and column LAST, otherwise you destroy your markers.", "Check the first row/column for zeros BEFORE marking."],
  },
  {
    id: "rotate-image", n: 48, title: "Rotate Image", difficulty: "medium", pattern: "Math & Geometry", lists: ["blind75", "neetcode150"],
    statement: "Rotate an n×n matrix 90 degrees clockwise in place.",
    examples: [["[[1,2,3],[4,5,6],[7,8,9]]", "[[7,4,1],[8,5,2],[9,6,3]]"]],
    constraints: ["n x n matrix", "Do not allocate another matrix"],
    hints: ["A rotation is a transpose followed by a reflection.", "Reverse each row after transposing."],
    approach: ["Allocate a new matrix: new[c][n-1-r] = old[r][c].", "In place: transpose (swap m[i][j] with m[j][i] for j > i), then reverse every row."],
    insight: "Decompose a geometric transform into two simple, in-place primitives.",
    time: "O(n²)", space: "O(1)",
    code: `def rotate(matrix):
    n = len(matrix)
    for i in range(n):
        for j in range(i + 1, n):
            matrix[i][j], matrix[j][i] = matrix[j][i], matrix[i][j]   # transpose
    for row in matrix:
        row.reverse()                                                # mirror`,
    tests: [["(lambda m:(rotate(m),m)[1])([[1,2,3],[4,5,6],[7,8,9]])", "[[7,4,1],[8,5,2],[9,6,3]]"], ["(lambda m:(rotate(m),m)[1])([[5,1,9,11],[2,4,8,10],[13,3,6,7],[15,14,12,16]])", "[[15,13,2,5],[14,3,4,1],[12,6,8,9],[16,7,10,11]]"]],
    pitfalls: ["Transpose only the upper triangle (j > i) or you swap everything back.", "Counter-clockwise: transpose then reverse the columns (or reverse rows first)."],
  },
  {
    id: "spiral-matrix", n: 54, title: "Spiral Matrix", difficulty: "medium", pattern: "Math & Geometry", lists: ["neetcode150"],
    statement: "Return all elements of an m×n matrix in spiral order, starting at the top-left and going clockwise.",
    examples: [["[[1,2,3],[4,5,6],[7,8,9]]", "[1,2,3,6,9,8,7,4,5]"]],
    constraints: ["1 <= m, n <= 10"],
    hints: ["Maintain four boundaries: top, bottom, left, right.", "After each side shrink that boundary and check that the rectangle is still non-empty."],
    approach: ["Walk the top row left→right, then the right column top→bottom, bottom row right→left, left column bottom→top, shrinking boundaries each time.", "Guard the last two sides with the 'still non-empty' check to avoid duplicates on a single remaining row or column."],
    insight: "Peel the matrix layer by layer. Boundary variables are less error-prone than direction vectors with a visited grid.",
    time: "O(m · n)", space: "O(1) extra",
    code: `def spiral_order(matrix):
    top, bottom = 0, len(matrix) - 1
    left, right = 0, len(matrix[0]) - 1
    out = []
    while top <= bottom and left <= right:
        for c in range(left, right + 1): out.append(matrix[top][c])
        top += 1
        for r in range(top, bottom + 1): out.append(matrix[r][right])
        right -= 1
        if top <= bottom:
            for c in range(right, left - 1, -1): out.append(matrix[bottom][c])
            bottom -= 1
        if left <= right:
            for r in range(bottom, top - 1, -1): out.append(matrix[r][left])
            left += 1
    return out`,
    tests: [["spiral_order([[1,2,3],[4,5,6],[7,8,9]])", "[1,2,3,6,9,8,7,4,5]"], ["spiral_order([[1,2,3,4],[5,6,7,8],[9,10,11,12]])", "[1,2,3,4,8,12,11,10,9,5,6,7]"], ["spiral_order([[1],[2],[3]])", "[1,2,3]"]],
    pitfalls: ["Without the two guards a 1×n or n×1 matrix repeats elements.", "Remember to shrink the boundary right after finishing a side."],
    followUps: ["Spiral Matrix II (generate).", "Diagonal Traverse."],
  },
  {
    id: "maximum-subarray", n: 53, title: "Maximum Subarray", difficulty: "medium", pattern: "1-D Dynamic Programming", lists: ["blind75", "neetcode150"], viz: "kadane",
    statement: "Find the contiguous subarray with the largest sum and return that sum.",
    examples: [["nums = [-2,1,-3,4,-1,2,1,-5,4]", "6", "[4,-1,2,1]."], ["nums = [5,4,-1,7,8]", "23"]],
    constraints: ["1 <= nums.length <= 10^5", "-10^4 <= nums[i] <= 10^4"],
    hints: ["For each position decide: extend the previous subarray or start fresh?", "A negative running sum can never help a later element."],
    approach: ["Brute force over all subarrays: O(n²) with a running sum.", "Kadane: cur = max(x, cur + x); best = max(best, cur)."],
    insight: "The best subarray ending at i either is just nums[i] or extends the best subarray ending at i-1. Keep only that one number.",
    time: "O(n)", space: "O(1)",
    code: `def max_sub_array(nums):
    cur = best = nums[0]
    for x in nums[1:]:
        cur = max(x, cur + x)     # extend or restart
        best = max(best, cur)
    return best`,
    tests: [["max_sub_array([-2,1,-3,4,-1,2,1,-5,4])", "6"], ["max_sub_array([5,4,-1,7,8])", "23"], ["max_sub_array([-3,-1,-2])", "-1"]],
    pitfalls: ["Initialising best to 0 fails when every number is negative.", "Return indices too? Track a start index that resets when you restart."],
    followUps: ["Maximum Product Subarray (track min and max).", "Maximum Sum Circular Subarray.", "Divide and conquer solution."],
  },
  {
    id: "sort-colors", n: 75, title: "Sort Colors", difficulty: "medium", pattern: "Two Pointers", lists: ["classic"],
    statement: "Sort an array containing only 0, 1 and 2 in place in one pass, without using a library sort.",
    examples: [["nums = [2,0,2,1,1,0]", "[0,0,1,1,2,2]"]],
    constraints: ["n <= 300", "Values are only 0, 1, 2"],
    hints: ["Counting sort needs two passes. Can you do it in one?", "Keep three zones: 0s, 1s and 2s, with an 'unknown' middle."],
    approach: ["Dutch national flag with pointers lo, mid, hi.", "nums[mid] == 0: swap with lo, advance both. == 1: advance mid. == 2: swap with hi, shrink hi and do NOT advance mid."],
    insight: "Maintain an invariant: [0,lo) are 0, [lo,mid) are 1, (hi,end] are 2, and [mid,hi] is unexplored.",
    time: "O(n)", space: "O(1)",
    code: `def sort_colors(nums):
    lo, mid, hi = 0, 0, len(nums) - 1
    while mid <= hi:
        if nums[mid] == 0:
            nums[lo], nums[mid] = nums[mid], nums[lo]
            lo += 1; mid += 1
        elif nums[mid] == 1:
            mid += 1
        else:
            nums[mid], nums[hi] = nums[hi], nums[mid]
            hi -= 1               # the swapped-in value is unexamined`,
    tests: [["(lambda a:(sort_colors(a),a)[1])([2,0,2,1,1,0])", "[0,0,1,1,2,2]"], ["(lambda a:(sort_colors(a),a)[1])([2,0,1])", "[0,1,2]"]],
    pitfalls: ["After swapping with hi do not advance mid; the new value is unchecked.", "Loop condition is mid <= hi, not mid < hi."],
    followUps: ["Partition array around a pivot (quickselect).", "Sort with k colors."],
  },
];
