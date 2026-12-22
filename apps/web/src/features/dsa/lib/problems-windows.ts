import type { DsaProblem } from "./problem-types";

export const WINDOWS: DsaProblem[] = [
  // ───────────────────────────── Two pointers
  {
    id: "valid-palindrome", n: 125, title: "Valid Palindrome", difficulty: "easy", pattern: "Two Pointers", lists: ["blind75", "neetcode150"],
    statement: "A phrase is a palindrome if, after lowercasing it and removing every non-alphanumeric character, it reads the same forwards and backwards. Decide whether a string is a palindrome.",
    examples: [["s = 'A man, a plan, a canal: Panama'", "true"], ["s = 'race a car'", "false"]],
    constraints: ["1 <= s.length <= 2 * 10^5", "Printable ASCII"],
    hints: ["Cleaning the string and reversing it works but uses O(n) space.", "Walk two pointers inward from both ends, skipping characters that do not count."],
    approach: ["Clean + reverse + compare: O(n) time and space.", "Two pointers l, r: advance l past non-alphanumerics, retreat r likewise, compare lowercase characters; mismatch → false."],
    insight: "A palindrome check only ever compares mirrored positions, so two pointers converging from the ends do all the work in place.",
    time: "O(n)", space: "O(1)",
    code: `def is_palindrome(s):
    l, r = 0, len(s) - 1
    while l < r:
        while l < r and not s[l].isalnum():
            l += 1
        while l < r and not s[r].isalnum():
            r -= 1
        if s[l].lower() != s[r].lower():
            return False
        l += 1
        r -= 1
    return True`,
    tests: [["is_palindrome('A man, a plan, a canal: Panama')", "True"], ["is_palindrome('race a car')", "False"], ["is_palindrome(' ')", "True"], ["is_palindrome('0P')", "False"]],
    pitfalls: ["Keep the l < r guard inside the inner while loops or you can run past each other on strings of punctuation.", "Digits count as alphanumeric: '0P' is NOT a palindrome."],
    followUps: ["Valid Palindrome II (delete at most one character).", "Longest Palindromic Substring (expand around centre)."],
  },
  {
    id: "two-sum-ii", n: 167, title: "Two Sum II — Input Array Is Sorted", difficulty: "medium", pattern: "Two Pointers", lists: ["blind75", "neetcode150"], viz: "two-pointers-sum",
    statement: "Given a 1-indexed array sorted in non-decreasing order, find two numbers that add to target. Return their 1-based indices. Use only O(1) extra space.",
    examples: [["numbers = [2,7,11,15], target = 9", "[1,2]"], ["numbers = [2,3,4], target = 6", "[1,3]"]],
    constraints: ["2 <= numbers.length <= 3 * 10^4", "Exactly one solution"],
    hints: ["The array is sorted, so the hash map from Two Sum is unnecessary.", "If the current sum is too big, which pointer must move?"],
    approach: ["Put one pointer at each end.", "sum < target → move the left pointer right (need a bigger number). sum > target → move the right pointer left. Equal → done."],
    insight: "Sortedness lets every comparison discard a whole pointer's worth of candidates: moving a pointer can never skip the answer.",
    time: "O(n)", space: "O(1)",
    code: `def two_sum_sorted(numbers, target):
    l, r = 0, len(numbers) - 1
    while l < r:
        s = numbers[l] + numbers[r]
        if s == target:
            return [l + 1, r + 1]      # 1-indexed
        if s < target:
            l += 1                     # need a larger sum
        else:
            r -= 1                     # need a smaller sum
    return []`,
    tests: [["two_sum_sorted([2,7,11,15],9)", "[1,2]"], ["two_sum_sorted([2,3,4],6)", "[1,3]"], ["two_sum_sorted([-1,0],-1)", "[1,2]"]],
    pitfalls: ["Return 1-based indices.", "This only works because the array is sorted; on unsorted input use a hash map."],
    followUps: ["3Sum, 4Sum.", "Two Sum IV on a BST."],
  },
  {
    id: "three-sum", n: 15, title: "3Sum", difficulty: "medium", pattern: "Two Pointers", lists: ["blind75", "neetcode150"],
    statement: "Return all unique triplets [a, b, c] from the array such that a + b + c == 0. The solution set must not contain duplicate triplets.",
    examples: [["nums = [-1,0,1,2,-1,-4]", "[[-1,-1,2],[-1,0,1]]"], ["nums = [0,0,0]", "[[0,0,0]]"]],
    constraints: ["3 <= nums.length <= 3000", "-10^5 <= nums[i] <= 10^5"],
    hints: ["Fix one number, then you need a pair summing to its negative: that is Two Sum II.", "Sort first. How does sorting help skip duplicates?"],
    approach: ["Brute force over triples is O(n³).", "Sort. For each index i (skipping duplicate values) run two pointers l = i+1, r = n-1 on the rest.", "After finding a triplet, move both pointers and skip duplicate values on each side."],
    insight: "Reduce k-Sum to (k-1)-Sum by fixing one element; sorting both enables two pointers and makes duplicate skipping trivial.",
    time: "O(n²)", space: "O(1) extra (output excluded)",
    code: `def three_sum(nums):
    nums.sort()
    res = []
    for i, a in enumerate(nums):
        if a > 0:
            break                          # sorted: no way to reach 0
        if i > 0 and a == nums[i - 1]:
            continue                       # skip duplicate anchor
        l, r = i + 1, len(nums) - 1
        while l < r:
            s = a + nums[l] + nums[r]
            if s < 0:
                l += 1
            elif s > 0:
                r -= 1
            else:
                res.append([a, nums[l], nums[r]])
                l += 1
                while l < r and nums[l] == nums[l - 1]:
                    l += 1                 # skip duplicate second element
    return res`,
    tests: [["sorted(three_sum([-1,0,1,2,-1,-4]))", "[[-1,-1,2],[-1,0,1]]"], ["three_sum([0,0,0])", "[[0,0,0]]"], ["three_sum([0,1,1])", "[]"], ["three_sum([-2,0,0,2,2])", "[[-2,0,2]]"]],
    pitfalls: ["Skip duplicates for the anchor AND the second element; the third is determined.", "Do not convert to a set of tuples as the main trick; it hides an O(n²) memory blow-up and interviewers want the sort-and-skip."],
    followUps: ["3Sum Closest.", "4Sum (one more loop).", "3Sum Smaller."],
  },
  {
    id: "container-with-most-water", n: 11, title: "Container With Most Water", difficulty: "medium", pattern: "Two Pointers", lists: ["blind75", "neetcode150"],
    statement: "Given n vertical lines with heights h[i] at x = i, pick two lines that, together with the x-axis, hold the most water. Return that maximum area.",
    examples: [["height = [1,8,6,2,5,4,8,3,7]", "49"], ["height = [1,1]", "1"]],
    constraints: ["2 <= n <= 10^5", "0 <= height[i] <= 10^4"],
    hints: ["Area = width × min(left, right).", "Start with the widest container. Which line should you give up to possibly improve?"],
    approach: ["Brute force over all pairs: O(n²).", "Two pointers from the ends. Compute the area, then move the pointer at the SHORTER line inward: moving the taller one can only shrink width without raising the min height."],
    insight: "The shorter line is the bottleneck. Keeping it can never beat the current area for any narrower container, so discard it.",
    time: "O(n)", space: "O(1)",
    code: `def max_area(height):
    l, r = 0, len(height) - 1
    best = 0
    while l < r:
        best = max(best, (r - l) * min(height[l], height[r]))
        if height[l] < height[r]:
            l += 1
        else:
            r -= 1
    return best`,
    tests: [["max_area([1,8,6,2,5,4,8,3,7])", "49"], ["max_area([1,1])", "1"], ["max_area([4,3,2,1,4])", "16"]],
    pitfalls: ["Moving the taller pointer is a classic wrong turn.", "Width shrinks by one every step, so only a taller bottleneck can improve the area."],
    followUps: ["Trapping Rain Water.", "Largest Rectangle in Histogram."],
  },
  {
    id: "trapping-rain-water", n: 42, title: "Trapping Rain Water", difficulty: "hard", pattern: "Two Pointers", lists: ["blind75", "neetcode150"], viz: "rain-water",
    statement: "Given an elevation map where each bar has width 1, compute how much water is trapped after raining.",
    examples: [["height = [0,1,0,2,1,0,1,3,2,1,2,1]", "6"], ["height = [4,2,0,3,2,5]", "9"]],
    constraints: ["1 <= n <= 2 * 10^4", "0 <= height[i] <= 10^5"],
    hints: ["Water above a bar = min(tallest bar to its left, tallest bar to its right) − its own height.", "You can compute left-max and right-max arrays. Can you do it with two pointers and no arrays?"],
    approach: ["Prefix/suffix max arrays: O(n) time and space.", "Two pointers with running left_max and right_max: always process the side whose max is smaller, because that side's water level is already determined by its own max."],
    insight: "The water above a cell is limited by the lower of the two walls. If left_max < right_max, the left cell's level is fixed by left_max regardless of what lies further right.",
    time: "O(n)", space: "O(1)",
    code: `def trap(height):
    l, r = 0, len(height) - 1
    left_max = right_max = 0
    water = 0
    while l < r:
        if height[l] < height[r]:
            left_max = max(left_max, height[l])
            water += left_max - height[l]
            l += 1
        else:
            right_max = max(right_max, height[r])
            water += right_max - height[r]
            r -= 1
    return water`,
    tests: [["trap([0,1,0,2,1,0,1,3,2,1,2,1])", "6"], ["trap([4,2,0,3,2,5])", "9"], ["trap([])", "0"], ["trap([3])", "0"]],
    pitfalls: ["Update the max BEFORE adding water so the contribution is never negative.", "Compare height[l] < height[r], not the maxes, when picking a side (both work with the right invariant, but be consistent)."],
    followUps: ["Trapping Rain Water II (2D, heap).", "Pour water simulation."],
  },
  {
    id: "move-zeroes", n: 283, title: "Move Zeroes", difficulty: "easy", pattern: "Two Pointers", lists: ["classic"],
    statement: "Move all zeroes to the end of the array while keeping the relative order of the non-zero elements. Do it in place.",
    examples: [["nums = [0,1,0,3,12]", "[1,3,12,0,0]"]],
    constraints: ["1 <= n <= 10^4", "Minimise the total number of writes"],
    hints: ["Maintain a 'write' index where the next non-zero belongs.", "Swapping the non-zero with the write slot keeps zeros behind it."],
    approach: ["Copy non-zeros to a new list, then pad zeros: O(n) space.", "One pass: when nums[i] != 0, swap nums[i] with nums[write] and advance write."],
    insight: "A slow pointer marks the boundary of the 'done' prefix; the fast pointer discovers new elements for it.",
    time: "O(n)", space: "O(1)",
    code: `def move_zeroes(nums):
    write = 0
    for i in range(len(nums)):
        if nums[i] != 0:
            nums[write], nums[i] = nums[i], nums[write]
            write += 1`,
    tests: [["(lambda a:(move_zeroes(a),a)[1])([0,1,0,3,12])", "[1,3,12,0,0]"], ["(lambda a:(move_zeroes(a),a)[1])([0])", "[0]"], ["(lambda a:(move_zeroes(a),a)[1])([1,2,3])", "[1,2,3]"]],
    pitfalls: ["Swapping with itself when write == i is harmless.", "Do not use remove/append inside a loop: O(n²)."],
    followUps: ["Remove Duplicates from Sorted Array.", "Remove Element."],
  },
  {
    id: "remove-duplicates-sorted", n: 26, title: "Remove Duplicates from Sorted Array", difficulty: "easy", pattern: "Two Pointers", lists: ["classic"],
    statement: "Given a sorted array, remove duplicates in place so each value appears once. Return the new length k; the first k elements must hold the unique values in order.",
    examples: [["nums = [0,0,1,1,1,2,2,3,3,4]", "5, nums = [0,1,2,3,4,...]"]],
    constraints: ["1 <= n <= 3 * 10^4", "Sorted ascending"],
    hints: ["Equal values are adjacent.", "Keep a write index and only copy a value when it differs from the last one written."],
    approach: ["Slow pointer = last unique position; fast pointer scans.", "When nums[fast] != nums[slow], advance slow and copy."],
    insight: "In a sorted array duplicates cluster, so comparing with the previously kept element is enough.",
    time: "O(n)", space: "O(1)",
    code: `def remove_duplicates(nums):
    if not nums:
        return 0
    slow = 0
    for fast in range(1, len(nums)):
        if nums[fast] != nums[slow]:
            slow += 1
            nums[slow] = nums[fast]
    return slow + 1`,
    tests: [["(lambda a:(lambda k:a[:k])(remove_duplicates(a)))([0,0,1,1,1,2,2,3,3,4])", "[0,1,2,3,4]"], ["remove_duplicates([1,1,2])", "2"], ["remove_duplicates([])", "0"]],
    pitfalls: ["Return the length, not the array.", "For 'at most two copies' compare with nums[slow - 1] instead."],
    followUps: ["Remove Duplicates II.", "Merge Sorted Array."],
  },
  // ───────────────────────────── Sliding window
  {
    id: "best-time-to-buy-sell-stock", n: 121, title: "Best Time to Buy and Sell Stock", difficulty: "easy", pattern: "Sliding Window", lists: ["blind75", "neetcode150"],
    statement: "prices[i] is a stock's price on day i. Choose one day to buy and a LATER day to sell to maximize profit. Return the maximum profit, or 0 if no profit is possible.",
    examples: [["prices = [7,1,5,3,6,4]", "5", "Buy at 1, sell at 6."], ["prices = [7,6,4,3,1]", "0"]],
    constraints: ["1 <= prices.length <= 10^5", "0 <= prices[i] <= 10^4"],
    hints: ["For a given sell day, which buy day is best?", "Track the minimum price seen so far while scanning."],
    approach: ["Brute force over all (buy, sell) pairs: O(n²).", "One pass: maintain min_price; profit candidate today = price − min_price."],
    insight: "The best buy day for any sell day is simply the cheapest earlier day, which can be maintained incrementally.",
    time: "O(n)", space: "O(1)",
    code: `def max_profit(prices):
    lowest = float('inf')
    best = 0
    for p in prices:
        lowest = min(lowest, p)
        best = max(best, p - lowest)
    return best`,
    tests: [["max_profit([7,1,5,3,6,4])", "5"], ["max_profit([7,6,4,3,1])", "0"], ["max_profit([2])", "0"]],
    pitfalls: ["Buy must come before sell: update lowest first, then compute profit (same day gives 0, which is safe).", "Do not return the max minus min of the array."],
    followUps: ["II: unlimited transactions (sum of positive differences).", "III/IV: at most k transactions (DP).", "With cooldown or fee (state machine DP)."],
  },
  {
    id: "longest-substring-without-repeating", n: 3, title: "Longest Substring Without Repeating Characters", difficulty: "medium", pattern: "Sliding Window", lists: ["blind75", "neetcode150"], viz: "sliding-window-unique",
    statement: "Return the length of the longest substring of s that contains no repeated character.",
    examples: [["s = 'abcabcbb'", "3", "'abc'."], ["s = 'bbbbb'", "1"], ["s = 'pwwkew'", "3", "'wke'."]],
    constraints: ["0 <= s.length <= 5 * 10^4", "Any ASCII characters"],
    hints: ["A window [l, r] is valid when it has no duplicates.", "When adding s[r] creates a duplicate, how far must l move?"],
    approach: ["Brute force over all substrings with a set: O(n²) or worse.", "Sliding window with a map char → last index. If s[r] was seen at index ≥ l, jump l to last + 1. Update the best length at each step."],
    insight: "The window never moves left, so each character enters and leaves at most once; jumping l straight past the earlier duplicate keeps it linear.",
    time: "O(n)", space: "O(min(n, alphabet))",
    code: `def length_of_longest_substring(s):
    last = {}                  # char -> most recent index
    l = best = 0
    for r, ch in enumerate(s):
        if ch in last and last[ch] >= l:
            l = last[ch] + 1   # shrink past the earlier copy
        last[ch] = r
        best = max(best, r - l + 1)
    return best`,
    tests: [["length_of_longest_substring('abcabcbb')", "3"], ["length_of_longest_substring('bbbbb')", "1"], ["length_of_longest_substring('pwwkew')", "3"], ["length_of_longest_substring('')", "0"], ["length_of_longest_substring('abba')", "2"]],
    pitfalls: ["Check last[ch] >= l: an old occurrence left of the window must not move l backwards ('abba').", "Window length is r - l + 1."],
    followUps: ["At most K distinct characters.", "Longest Repeating Character Replacement."],
  },
  {
    id: "longest-repeating-character-replacement", n: 424, title: "Longest Repeating Character Replacement", difficulty: "medium", pattern: "Sliding Window", lists: ["blind75", "neetcode150"],
    statement: "You may change at most k characters of an uppercase string to any other letter. Return the length of the longest substring that can become all one repeated letter.",
    examples: [["s = 'ABAB', k = 2", "4"], ["s = 'AABABBA', k = 1", "4"]],
    constraints: ["1 <= s.length <= 10^5", "0 <= k <= s.length", "Uppercase letters only"],
    hints: ["A window is valid if (window length − count of its most frequent letter) <= k.", "You do not need to recompute the true max frequency when shrinking."],
    approach: ["Slide r. Track counts and max_freq.", "If window size − max_freq > k, move l by one (shift, don't grow). The window never shrinks below its best size, so the answer is the final window length."],
    insight: "Only a window with a NEW higher max_freq can beat the current best, so a stale (too large) max_freq never produces a wrong answer.",
    time: "O(n)", space: "O(26)",
    code: `def character_replacement(s, k):
    count = {}
    l = max_freq = 0
    for r, ch in enumerate(s):
        count[ch] = count.get(ch, 0) + 1
        max_freq = max(max_freq, count[ch])
        if (r - l + 1) - max_freq > k:     # need more than k replacements
            count[s[l]] -= 1
            l += 1
    return len(s) - l`,
    tests: [["character_replacement('ABAB',2)", "4"], ["character_replacement('AABABBA',1)", "4"], ["character_replacement('A',0)", "1"]],
    pitfalls: ["max_freq is allowed to be stale; do not decrement it when shrinking.", "Use if, not while: the window slides rather than shrinks."],
    followUps: ["Max Consecutive Ones III (binary version).", "Longest Substring with At Most K Distinct Characters."],
  },
  {
    id: "permutation-in-string", n: 567, title: "Permutation in String", difficulty: "medium", pattern: "Sliding Window", lists: ["blind75", "neetcode150"],
    statement: "Return true if s2 contains a permutation of s1 as a contiguous substring.",
    examples: [["s1 = 'ab', s2 = 'eidbaooo'", "true", "'ba'."], ["s1 = 'ab', s2 = 'eidboaoo'", "false"]],
    constraints: ["1 <= s1.length, s2.length <= 10^4", "Lowercase letters"],
    hints: ["A permutation has the same letter counts.", "Slide a fixed-size window of length len(s1) across s2 and compare counts."],
    approach: ["Compare sorted substrings: O(n · m log m).", "Maintain two 26-slot count arrays. Slide one position at a time: add the new letter, remove the old one, compare arrays (26 ops) → O(n)."],
    insight: "A fixed-size window plus frequency table turns 'is it an anagram' into an O(1)-per-step comparison.",
    time: "O(n)", space: "O(1)",
    code: `def check_inclusion(s1, s2):
    if len(s1) > len(s2):
        return False
    need = [0] * 26
    have = [0] * 26
    for ch in s1:
        need[ord(ch) - 97] += 1
    for i, ch in enumerate(s2):
        have[ord(ch) - 97] += 1
        if i >= len(s1):
            have[ord(s2[i - len(s1)]) - 97] -= 1   # drop the letter leaving the window
        if have == need:
            return True
    return False`,
    tests: [["check_inclusion('ab','eidbaooo')", "True"], ["check_inclusion('ab','eidboaoo')", "False"], ["check_inclusion('abc','ab')", "False"]],
    pitfalls: ["Remove the outgoing letter BEFORE comparing.", "Guard len(s1) > len(s2) first."],
    followUps: ["Find All Anagrams in a String (collect start indexes).", "Minimum Window Substring."],
  },
  {
    id: "minimum-window-substring", n: 76, title: "Minimum Window Substring", difficulty: "hard", pattern: "Sliding Window", lists: ["blind75", "neetcode150"],
    statement: "Given strings s and t, return the shortest substring of s that contains every character of t (with multiplicity). Return '' if none exists.",
    examples: [["s = 'ADOBECODEBANC', t = 'ABC'", "'BANC'"], ["s = 'a', t = 'aa'", "''"]],
    constraints: ["1 <= s.length, t.length <= 10^5", "Uppercase and lowercase English letters"],
    hints: ["Expand r until the window is valid; then shrink l while it stays valid.", "Track how many distinct required letters are currently satisfied instead of comparing whole maps."],
    approach: ["Brute force over all substrings: O(n²·m).", "Counts for t. Move r, update window counts; when a letter reaches its required count, increase `formed`.", "While formed == required, record the window, then pop s[l]; if that drops a letter below required, decrease formed."],
    insight: "Two phases per window: grow until valid, then shrink as far as validity allows. Each index enters and leaves once.",
    time: "O(n + m)", space: "O(m)",
    code: `from collections import Counter

def min_window(s, t):
    need = Counter(t)
    required = len(need)
    have = {}
    formed = 0
    best = (float('inf'), 0, 0)          # length, l, r
    l = 0
    for r, ch in enumerate(s):
        have[ch] = have.get(ch, 0) + 1
        if ch in need and have[ch] == need[ch]:
            formed += 1
        while formed == required:
            if r - l + 1 < best[0]:
                best = (r - l + 1, l, r)
            left = s[l]
            have[left] -= 1
            if left in need and have[left] < need[left]:
                formed -= 1
            l += 1
    return '' if best[0] == float('inf') else s[best[1]:best[2] + 1]`,
    tests: [["min_window('ADOBECODEBANC','ABC')", "'BANC'"], ["min_window('a','a')", "'a'"], ["min_window('a','aa')", "''"], ["min_window('aa','aa')", "'aa'"]],
    pitfalls: ["Compare have[ch] == need[ch] (equality) to increment formed exactly once.", "Handle letters not in t: they never change `formed`."],
    followUps: ["Smallest Range Covering Elements from K Lists.", "Substring with Concatenation of All Words."],
  },
  {
    id: "sliding-window-maximum", n: 239, title: "Sliding Window Maximum", difficulty: "hard", pattern: "Sliding Window", lists: ["blind75", "neetcode150"], viz: "monotonic-deque",
    statement: "For every window of size k sliding across the array, return the maximum element of the window.",
    examples: [["nums = [1,3,-1,-3,5,3,6,7], k = 3", "[3,3,5,5,6,7]"]],
    constraints: ["1 <= k <= nums.length <= 10^5"],
    hints: ["A heap works in O(n log n), but stale elements need lazy deletion.", "Keep a deque of indexes whose values are in decreasing order."],
    approach: ["Brute force max per window: O(n·k).", "Monotonic deque of indexes: pop from the back while the new value is >= the back value (they can never be a max again). Pop from the front when its index leaves the window. The front is the max."],
    insight: "An element that is both older and smaller than a newcomer can never be the window maximum again, so drop it immediately.",
    time: "O(n)", space: "O(k)",
    code: `from collections import deque

def max_sliding_window(nums, k):
    dq = deque()          # indexes, values decreasing
    out = []
    for i, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x:
            dq.pop()                      # smaller and older: useless
        dq.append(i)
        if dq[0] <= i - k:
            dq.popleft()                  # front left the window
        if i >= k - 1:
            out.append(nums[dq[0]])
    return out`,
    tests: [["max_sliding_window([1,3,-1,-3,5,3,6,7],3)", "[3,3,5,5,6,7]"], ["max_sliding_window([1],1)", "[1]"], ["max_sliding_window([9,11],2)", "[11]"], ["max_sliding_window([4,3,2,1],2)", "[4,3,2]"]],
    pitfalls: ["Store indexes, not values, so you can expire from the front.", "Start emitting only once i >= k - 1."],
    followUps: ["Sliding Window Minimum (flip the comparison).", "Shortest Subarray with Sum at Least K."],
  },
  {
    id: "minimum-size-subarray-sum", n: 209, title: "Minimum Size Subarray Sum", difficulty: "medium", pattern: "Sliding Window", lists: ["classic"],
    statement: "Given an array of positive integers and a target, return the minimal length of a contiguous subarray whose sum is at least target, or 0 if none exists.",
    examples: [["target = 7, nums = [2,3,1,2,4,3]", "2", "[4,3]."]],
    constraints: ["1 <= nums.length <= 10^5", "All values positive"],
    hints: ["Positive numbers mean extending the window only increases the sum.", "Once the sum is >= target, try shrinking from the left."],
    approach: ["Expand r adding to the sum; while sum >= target record length and shrink l.", "Positivity is what makes the window monotone; with negatives use prefix sums + monotonic deque."],
    insight: "With positive values, moving r right raises the sum and moving l right lowers it, so each pointer only moves forward.",
    time: "O(n)", space: "O(1)",
    code: `def min_sub_array_len(target, nums):
    l = total = 0
    best = float('inf')
    for r, x in enumerate(nums):
        total += x
        while total >= target:
            best = min(best, r - l + 1)
            total -= nums[l]
            l += 1
    return 0 if best == float('inf') else best`,
    tests: [["min_sub_array_len(7,[2,3,1,2,4,3])", "2"], ["min_sub_array_len(4,[1,4,4])", "1"], ["min_sub_array_len(11,[1,1,1,1,1,1,1,1])", "0"]],
    pitfalls: ["Use while, not if, when shrinking.", "Fails with negative numbers."],
    followUps: ["Shortest Subarray with Sum at Least K (negatives allowed).", "Subarray Product Less Than K."],
  },
  // ───────────────────────────── Stack
  {
    id: "valid-parentheses", n: 20, title: "Valid Parentheses", difficulty: "easy", pattern: "Stack", lists: ["blind75", "neetcode150"], viz: "valid-parentheses",
    statement: "Given a string of '(', ')', '{', '}', '[' and ']', decide whether brackets close in the correct order and every open bracket is closed.",
    examples: [["s = '()[]{}'", "true"], ["s = '(]'", "false"], ["s = '([)]'", "false"]],
    constraints: ["1 <= s.length <= 10^4"],
    hints: ["The most recently opened bracket must be closed first.", "Which data structure gives last-in, first-out?"],
    approach: ["Push each opening bracket.", "On a closing bracket the stack must be non-empty and its top must be the matching opener; pop it.", "At the end the stack must be empty."],
    insight: "Nested structure is LIFO: the innermost open bracket is always the next one that must close.",
    time: "O(n)", space: "O(n)",
    code: `def is_valid(s):
    pairs = {')': '(', ']': '[', '}': '{'}
    stack = []
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return not stack`,
    tests: [["is_valid('()[]{}')", "True"], ["is_valid('(]')", "False"], ["is_valid('([)]')", "False"], ["is_valid('{[]}')", "True"], ["is_valid('(')", "False"], ["is_valid(']')", "False"]],
    pitfalls: ["Closing bracket with an empty stack is an immediate failure.", "Do not forget the final emptiness check ('((' is invalid)."],
    followUps: ["Minimum Add to Make Parentheses Valid.", "Longest Valid Parentheses.", "Generate Parentheses."],
  },
  {
    id: "min-stack", n: 155, title: "Min Stack", difficulty: "medium", pattern: "Stack", lists: ["blind75", "neetcode150"],
    statement: "Design a stack supporting push, pop, top and get_min, each in O(1) time.",
    examples: [["push(-2), push(0), push(-3), get_min(), pop(), top(), get_min()", "-3, then 0, then -2"]],
    constraints: ["pop/top/get_min are called only on non-empty stacks"],
    hints: ["Scanning for the minimum is O(n).", "Store, alongside each element, the minimum of everything at or below it."],
    approach: ["Keep a second stack of running minimums, or store (value, min_so_far) pairs.", "Push computes min(value, previous min); pop removes both."],
    insight: "The minimum of a stack only changes on push or pop, so it can be remembered per level of the stack.",
    time: "O(1) per operation", space: "O(n)",
    code: `class MinStack:
    def __init__(self):
        self.stack = []                  # (value, min of stack up to here)

    def push(self, val):
        low = min(val, self.stack[-1][1]) if self.stack else val
        self.stack.append((val, low))

    def pop(self):
        self.stack.pop()

    def top(self):
        return self.stack[-1][0]

    def get_min(self):
        return self.stack[-1][1]`,
    tests: [["(lambda s:(s.push(-2),s.push(0),s.push(-3),s.get_min(),s.pop(),s.top(),s.get_min())[3:])(MinStack())", "(-3, None, 0, -2)"]],
    pitfalls: ["Storing only a single global min breaks after popping it.", "Equal values: with pairs there is no duplicate bookkeeping to worry about."],
    followUps: ["Max Stack.", "Stack with get_median."],
  },
  {
    id: "evaluate-reverse-polish-notation", n: 150, title: "Evaluate Reverse Polish Notation", difficulty: "medium", pattern: "Stack", lists: ["neetcode150"],
    statement: "Evaluate an arithmetic expression given in Reverse Polish Notation as a list of tokens. Valid operators are + - * /. Division truncates toward zero.",
    examples: [["tokens = ['2','1','+','3','*']", "9"], ["tokens = ['4','13','5','/','+']", "6"]],
    constraints: ["The expression is always valid", "Operands and results fit in 32 bits"],
    hints: ["An operator applies to the two most recent values.", "Mind the order of operands for - and /."],
    approach: ["Scan tokens. Numbers are pushed. On an operator pop b then a, push a (op) b.", "Use int(a / b) for truncation toward zero."],
    insight: "Postfix notation removes parentheses and precedence entirely; a stack is exactly the machine that evaluates it.",
    time: "O(n)", space: "O(n)",
    code: `def eval_rpn(tokens):
    stack = []
    for t in tokens:
        if t in '+-*/' and len(t) == 1:
            b, a = stack.pop(), stack.pop()
            if t == '+': stack.append(a + b)
            elif t == '-': stack.append(a - b)
            elif t == '*': stack.append(a * b)
            else: stack.append(int(a / b))     # truncate toward zero
        else:
            stack.append(int(t))
    return stack[0]`,
    tests: [["eval_rpn(['2','1','+','3','*'])", "9"], ["eval_rpn(['4','13','5','/','+'])", "6"], ["eval_rpn(['10','6','9','3','+','-11','*','/','*','17','+','5','+'])", "22"], ["eval_rpn(['7','-2','/'])", "-3"]],
    pitfalls: ["'-11' is a number, not an operator: check the token length.", "// floors toward negative infinity; use int(a / b)."],
    followUps: ["Basic Calculator I/II/III (infix → stack).", "Convert infix to postfix (shunting-yard)."],
  },
  {
    id: "daily-temperatures", n: 739, title: "Daily Temperatures", difficulty: "medium", pattern: "Stack", lists: ["neetcode150"], viz: "monotonic-stack",
    statement: "For each day, return how many days you must wait for a warmer temperature. Use 0 if there is none.",
    examples: [["temperatures = [73,74,75,71,69,72,76,73]", "[1,1,4,2,1,1,0,0]"]],
    constraints: ["1 <= n <= 10^5", "30 <= temperatures[i] <= 100"],
    hints: ["Brute force scans forward from each day: O(n²).", "Keep unresolved days on a stack; a warmer day resolves everything colder on top."],
    approach: ["Monotonic decreasing stack of indexes.", "For each day i, while the stack top is colder than today, pop j and set answer[j] = i − j.", "Push i."],
    insight: "Each day is pushed and popped at most once: the 'next greater element' pattern in O(n).",
    time: "O(n)", space: "O(n)",
    code: `def daily_temperatures(temps):
    ans = [0] * len(temps)
    stack = []                          # indexes with decreasing temperatures
    for i, t in enumerate(temps):
        while stack and temps[stack[-1]] < t:
            j = stack.pop()
            ans[j] = i - j
        stack.append(i)
    return ans`,
    tests: [["daily_temperatures([73,74,75,71,69,72,76,73])", "[1,1,4,2,1,1,0,0]"], ["daily_temperatures([30,40,50,60])", "[1,1,1,0]"], ["daily_temperatures([30,60,90])", "[1,1,0]"]],
    pitfalls: ["Strictly colder (<), not <=: an equal temperature is not warmer.", "Store indexes, not temperatures."],
    followUps: ["Next Greater Element I/II.", "Stock Span.", "Largest Rectangle in Histogram."],
  },
  {
    id: "car-fleet", n: 853, title: "Car Fleet", difficulty: "medium", pattern: "Stack", lists: ["neetcode150"],
    statement: "Cars drive toward a target mile. Car i starts at position[i] with constant speed[i]. A car cannot pass another; it joins and moves at the slower speed, forming a fleet. Count the fleets that arrive.",
    examples: [["target = 12, position = [10,8,0,5,3], speed = [2,4,1,1,3]", "3"]],
    constraints: ["1 <= n <= 10^5", "Positions are distinct"],
    hints: ["Compute each car's arrival time if unobstructed.", "Process cars from nearest to the target backwards."],
    approach: ["Sort by position descending.", "time = (target − pos) / speed. If a car's time is greater than the fleet ahead, it never catches up and starts a new fleet; otherwise it merges."],
    insight: "A car behind with a smaller-or-equal arrival time is absorbed into the fleet ahead, so only strictly larger arrival times add fleets.",
    time: "O(n log n)", space: "O(n)",
    code: `def car_fleet(target, position, speed):
    cars = sorted(zip(position, speed), reverse=True)   # closest to target first
    fleets = 0
    lead_time = 0.0
    for pos, spd in cars:
        t = (target - pos) / spd
        if t > lead_time:           # cannot catch the fleet ahead
            fleets += 1
            lead_time = t
    return fleets`,
    tests: [["car_fleet(12,[10,8,0,5,3],[2,4,1,1,3])", "3"], ["car_fleet(10,[3],[3])", "1"], ["car_fleet(100,[0,2,4],[4,2,1])", "1"]],
    pitfalls: ["Use true division for time.", "Sort by position, not by time."],
    followUps: ["Car Fleet II.", "Asteroid Collision."],
  },
  {
    id: "largest-rectangle-in-histogram", n: 84, title: "Largest Rectangle in Histogram", difficulty: "hard", pattern: "Stack", lists: ["blind75", "neetcode150"],
    statement: "Given bar heights of a histogram (each of width 1), return the area of the largest rectangle that fits inside it.",
    examples: [["heights = [2,1,5,6,2,3]", "10", "Bars 5 and 6 give 5 × 2."], ["heights = [2,4]", "4"]],
    constraints: ["1 <= n <= 10^5", "0 <= heights[i] <= 10^4"],
    hints: ["For each bar, how far can a rectangle of that bar's height extend left and right?", "A stack of increasing heights tells you the nearest smaller bar on both sides."],
    approach: ["Brute force: expand from each bar, O(n²).", "Monotonic increasing stack of (start index, height). When a shorter bar arrives, pop taller bars: each popped bar's rectangle spans from its start to the current index. The new bar inherits the earliest popped start."],
    insight: "A bar's maximal rectangle is bounded by the nearest strictly shorter bar on each side, found in amortised O(1) with a monotonic stack.",
    time: "O(n)", space: "O(n)",
    code: `def largest_rectangle_area(heights):
    stack = []                       # (start index, height), heights increasing
    best = 0
    for i, h in enumerate(heights):
        start = i
        while stack and stack[-1][1] > h:
            idx, height = stack.pop()
            best = max(best, height * (i - idx))
            start = idx              # the new bar can extend left this far
        stack.append((start, h))
    for idx, height in stack:        # bars that extend to the end
        best = max(best, height * (len(heights) - idx))
    return best`,
    tests: [["largest_rectangle_area([2,1,5,6,2,3])", "10"], ["largest_rectangle_area([2,4])", "4"], ["largest_rectangle_area([1])", "1"], ["largest_rectangle_area([2,1,2])", "3"]],
    pitfalls: ["Do not forget to flush the stack at the end.", "Carry `start` leftwards, otherwise rectangles that begin earlier are lost."],
    followUps: ["Maximal Rectangle (apply per row).", "Trapping Rain Water."],
  },
  // ───────────────────────────── Binary search
  {
    id: "binary-search", n: 704, title: "Binary Search", difficulty: "easy", pattern: "Binary Search", lists: ["neetcode150"], viz: "binary-search",
    statement: "Given a sorted array of distinct integers and a target, return the index of the target or -1 if it is absent. Runtime must be O(log n).",
    examples: [["nums = [-1,0,3,5,9,12], target = 9", "4"], ["nums = [-1,0,3,5,9,12], target = 2", "-1"]],
    constraints: ["1 <= n <= 10^4", "All values distinct and sorted ascending"],
    hints: ["Compare the target with the middle element and discard half.", "Decide whether the search interval is closed [lo, hi] or half-open [lo, hi) and stay consistent."],
    approach: ["Maintain lo and hi. mid = (lo + hi) // 2.", "nums[mid] == target → return. < target → lo = mid + 1. > target → hi = mid − 1."],
    insight: "Every comparison eliminates half of the remaining candidates, so n elements take about log₂ n steps.",
    time: "O(log n)", space: "O(1)",
    code: `def search(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = lo + (hi - lo) // 2      # avoids overflow in other languages
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1`,
    tests: [["search([-1,0,3,5,9,12],9)", "4"], ["search([-1,0,3,5,9,12],2)", "-1"], ["search([5],5)", "0"], ["search([],1)", "-1"]],
    pitfalls: ["lo <= hi with mid ± 1 is the closed-interval form; mixing it with half-open updates loops forever.", "Always move past mid (mid ± 1)."],
    followUps: ["Search Insert Position.", "First/Last Position of Element in Sorted Array."],
  },
  {
    id: "search-a-2d-matrix", n: 74, title: "Search a 2D Matrix", difficulty: "medium", pattern: "Binary Search", lists: ["neetcode150"],
    statement: "Each row of a matrix is sorted and the first value of each row is greater than the last value of the previous row. Decide whether a target exists, in O(log(m·n)).",
    examples: [["matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]], target = 3", "true"], ["same matrix, target = 13", "false"]],
    constraints: ["1 <= m, n <= 100"],
    hints: ["Flatten the matrix mentally into one sorted array.", "Index k maps to row k // n and column k % n."],
    approach: ["Binary search over 0 .. m·n − 1, translating each mid to (row, col).", "Or binary search for the row first, then within the row."],
    insight: "The matrix is just a sorted 1-D array in disguise; a divmod converts positions.",
    time: "O(log(m·n))", space: "O(1)",
    code: `def search_matrix(matrix, target):
    m, n = len(matrix), len(matrix[0])
    lo, hi = 0, m * n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        v = matrix[mid // n][mid % n]
        if v == target:
            return True
        if v < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return False`,
    tests: [["search_matrix([[1,3,5,7],[10,11,16,20],[23,30,34,60]],3)", "True"], ["search_matrix([[1,3,5,7],[10,11,16,20],[23,30,34,60]],13)", "False"], ["search_matrix([[1]],1)", "True"]],
    pitfalls: ["Divide by the number of COLUMNS (n), not rows.", "For the weaker 'rows and columns sorted' variant use the staircase search from a corner."],
    followUps: ["Search a 2D Matrix II (staircase).", "Kth Smallest Element in a Sorted Matrix."],
  },
  {
    id: "koko-eating-bananas", n: 875, title: "Koko Eating Bananas", difficulty: "medium", pattern: "Binary Search", lists: ["neetcode150"], viz: "binary-search-answer",
    statement: "There are piles of bananas and h hours. Koko eats at speed k bananas per hour from one pile at a time (finishing a small pile wastes the rest of the hour). Return the minimum integer k that lets her finish within h hours.",
    examples: [["piles = [3,6,7,11], h = 8", "4"], ["piles = [30,11,23,4,20], h = 5", "30"]],
    constraints: ["1 <= piles.length <= 10^4", "piles.length <= h <= 10^9"],
    hints: ["If speed k works, any faster speed works too.", "Binary search over the answer k, not over the array."],
    approach: ["The feasibility check: hours(k) = Σ ceil(pile / k) <= h.", "Search k in [1, max(piles)] for the smallest feasible value."],
    insight: "Whenever a yes/no check is monotonic in a parameter, you can binary search the PARAMETER instead of the data.",
    time: "O(n log max(piles))", space: "O(1)",
    code: `import math

def min_eating_speed(piles, h):
    lo, hi = 1, max(piles)
    while lo < hi:
        k = (lo + hi) // 2
        hours = sum(math.ceil(p / k) for p in piles)
        if hours <= h:
            hi = k            # k works; try slower
        else:
            lo = k + 1        # too slow
    return lo`,
    tests: [["min_eating_speed([3,6,7,11],8)", "4"], ["min_eating_speed([30,11,23,4,20],5)", "30"], ["min_eating_speed([30,11,23,4,20],6)", "23"], ["min_eating_speed([1],1)", "1"]],
    pitfalls: ["Use lo < hi with hi = k (not k − 1) when searching for the first feasible value.", "ceil(p / k) as integer arithmetic: (p + k − 1) // k avoids floating point."],
    followUps: ["Capacity To Ship Packages Within D Days.", "Split Array Largest Sum.", "Minimum Time to Complete Trips."],
  },
  {
    id: "find-minimum-in-rotated-sorted-array", n: 153, title: "Find Minimum in Rotated Sorted Array", difficulty: "medium", pattern: "Binary Search", lists: ["blind75", "neetcode150"],
    statement: "A sorted array of unique values was rotated at an unknown pivot (e.g. [0,1,2,4,5,6,7] → [4,5,6,7,0,1,2]). Return its minimum in O(log n).",
    examples: [["nums = [3,4,5,1,2]", "1"], ["nums = [11,13,15,17]", "11"]],
    constraints: ["1 <= n <= 5000", "All elements unique"],
    hints: ["Compare nums[mid] with nums[hi].", "If nums[mid] > nums[hi] the minimum is strictly to the right of mid."],
    approach: ["lo = 0, hi = n − 1. While lo < hi: mid; if nums[mid] > nums[hi] → lo = mid + 1 else hi = mid.", "When the loop ends lo is the index of the minimum."],
    insight: "One half is always sorted; the half that contains the 'drop' contains the minimum. Comparing with the right end tells you which.",
    time: "O(log n)", space: "O(1)",
    code: `def find_min(nums):
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] > nums[hi]:
            lo = mid + 1       # minimum is right of mid
        else:
            hi = mid           # mid itself could be the minimum
    return nums[lo]`,
    tests: [["find_min([3,4,5,1,2])", "1"], ["find_min([4,5,6,7,0,1,2])", "0"], ["find_min([11,13,15,17])", "11"], ["find_min([2,1])", "1"], ["find_min([1])", "1"]],
    pitfalls: ["Use hi = mid, not mid − 1.", "With duplicates (problem II) worst case degrades to O(n): shrink hi by 1 when equal."],
    followUps: ["Find Minimum II (duplicates).", "Search in Rotated Sorted Array."],
  },
  {
    id: "search-in-rotated-sorted-array", n: 33, title: "Search in Rotated Sorted Array", difficulty: "medium", pattern: "Binary Search", lists: ["blind75", "neetcode150"],
    statement: "Search for a target in a rotated sorted array of distinct values and return its index or -1, in O(log n).",
    examples: [["nums = [4,5,6,7,0,1,2], target = 0", "4"], ["nums = [4,5,6,7,0,1,2], target = 3", "-1"]],
    constraints: ["1 <= n <= 5000", "Distinct values"],
    hints: ["At least one half around mid is sorted.", "Check whether the target lies inside the sorted half; if not, go to the other half."],
    approach: ["If nums[lo] <= nums[mid] the left half is sorted: target in [nums[lo], nums[mid]) → go left, else right.", "Otherwise the right half is sorted: target in (nums[mid], nums[hi]] → go right, else left."],
    insight: "Rotation breaks global order but preserves local order: identify the sorted half, then do an ordinary range test.",
    time: "O(log n)", space: "O(1)",
    code: `def search_rotated(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[lo] <= nums[mid]:                  # left half sorted
            if nums[lo] <= target < nums[mid]:
                hi = mid - 1
            else:
                lo = mid + 1
        else:                                       # right half sorted
            if nums[mid] < target <= nums[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return -1`,
    tests: [["search_rotated([4,5,6,7,0,1,2],0)", "4"], ["search_rotated([4,5,6,7,0,1,2],3)", "-1"], ["search_rotated([1],0)", "-1"], ["search_rotated([3,1],1)", "1"]],
    pitfalls: ["Use <= when testing the left half is sorted (two-element arrays).", "Duplicates (problem II) break the sorted-half test."],
    followUps: ["Search in Rotated Sorted Array II.", "Find Peak Element."],
  },
  {
    id: "time-based-key-value-store", n: 981, title: "Time Based Key-Value Store", difficulty: "medium", pattern: "Binary Search", lists: ["neetcode150"],
    statement: "Design set(key, value, timestamp) and get(key, timestamp). get returns the value stored with the largest timestamp_prev <= timestamp, or '' if none. Timestamps for set are strictly increasing.",
    examples: [["set('foo','bar',1); get('foo',1); get('foo',3); set('foo','bar2',4); get('foo',4); get('foo',5)", "'bar', 'bar', 'bar2', 'bar2'"]],
    constraints: ["Up to 2 * 10^5 calls"],
    hints: ["For each key, values are appended in timestamp order.", "get is 'find the rightmost timestamp <= t' on a sorted list."],
    approach: ["Map key → list of (timestamp, value).", "get uses bisect_right on the timestamps and steps back one."],
    insight: "Because writes arrive in increasing time order, per-key histories are already sorted, so reads are a binary search.",
    time: "set O(1), get O(log n)", space: "O(n)",
    code: `import bisect
from collections import defaultdict

class TimeMap:
    def __init__(self):
        self.times = defaultdict(list)    # key -> [timestamps]
        self.vals = defaultdict(list)     # key -> [values]

    def set(self, key, value, timestamp):
        self.times[key].append(timestamp)
        self.vals[key].append(value)

    def get(self, key, timestamp):
        i = bisect.bisect_right(self.times[key], timestamp)
        return self.vals[key][i - 1] if i else ''`,
    tests: [["(lambda m:(m.set('foo','bar',1),m.get('foo',1),m.get('foo',3),m.set('foo','bar2',4),m.get('foo',4),m.get('foo',5),m.get('foo',0))[1:])(TimeMap())", "('bar','bar',None,'bar2','bar2','')"]],
    pitfalls: ["bisect_right then subtract one gives the last timestamp <= t.", "Missing keys: defaultdict handles them but returns ''."],
    followUps: ["Snapshot Array.", "Design a versioned config store (a real DevOps use case)."],
  },
  {
    id: "median-of-two-sorted-arrays", n: 4, title: "Median of Two Sorted Arrays", difficulty: "hard", pattern: "Binary Search", lists: ["blind75", "neetcode150"],
    statement: "Given two sorted arrays, return the median of the combined sorted values in O(log(min(m, n))).",
    examples: [["nums1 = [1,3], nums2 = [2]", "2.0"], ["nums1 = [1,2], nums2 = [3,4]", "2.5"]],
    constraints: ["0 <= m, n <= 1000", "m + n >= 1"],
    hints: ["Merging is O(m + n), which is too slow for the required bound.", "Binary search a PARTITION of the smaller array so left halves total (m + n + 1) // 2 elements."],
    approach: ["Binary search i = number of elements taken from A on the left side; j = half − i from B.", "Valid when A[i−1] <= B[j] and B[j−1] <= A[i]. Then the median comes from the max of the left parts and, for even totals, the min of the right parts."],
    insight: "The median is defined by a partition, not by merging. Binary search the cut point where every left element ≤ every right element.",
    time: "O(log(min(m, n)))", space: "O(1)",
    code: `def find_median_sorted_arrays(a, b):
    if len(a) > len(b):
        a, b = b, a                          # search the shorter array
    m, n = len(a), len(b)
    half = (m + n + 1) // 2
    lo, hi = 0, m
    INF = float('inf')
    while lo <= hi:
        i = (lo + hi) // 2                   # elements from a on the left
        j = half - i                         # elements from b on the left
        a_left = a[i - 1] if i > 0 else -INF
        a_right = a[i] if i < m else INF
        b_left = b[j - 1] if j > 0 else -INF
        b_right = b[j] if j < n else INF
        if a_left <= b_right and b_left <= a_right:
            if (m + n) % 2:
                return float(max(a_left, b_left))
            return (max(a_left, b_left) + min(a_right, b_right)) / 2
        if a_left > b_right:
            hi = i - 1
        else:
            lo = i + 1
    return 0.0`,
    tests: [["find_median_sorted_arrays([1,3],[2])", "2.0"], ["find_median_sorted_arrays([1,2],[3,4])", "2.5"], ["find_median_sorted_arrays([],[1])", "1.0"], ["find_median_sorted_arrays([0,0],[0,0])", "0.0"]],
    pitfalls: ["Use ±infinity sentinels for empty sides.", "Always binary search the SHORTER array so j stays non-negative."],
    followUps: ["Kth smallest of two sorted arrays.", "Find Median from Data Stream (two heaps)."],
  },
];
