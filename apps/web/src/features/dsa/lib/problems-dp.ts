import type { DsaProblem } from "./problem-types";

const D1 = "1-D Dynamic Programming" as const;
const D2 = "2-D Dynamic Programming" as const;

export const DP1: DsaProblem[] = [
  {
    id: "climbing-stairs", n: 70, title: "Climbing Stairs", difficulty: "easy", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "You climb a staircase with n steps, taking 1 or 2 steps at a time. In how many distinct ways can you reach the top?",
    examples: [["n = 2", "2", "1+1 or 2."], ["n = 3", "3"]],
    constraints: ["1 <= n <= 45"],
    hints: ["The last move came from step n − 1 or n − 2.", "ways(n) = ways(n − 1) + ways(n − 2): Fibonacci."],
    approach: ["Plain recursion recomputes the same subproblems: O(2ⁿ).", "Memoise or iterate keeping only the last two values: O(n) time, O(1) space."],
    insight: "When the answer for n is built from answers for smaller n, store them: that is dynamic programming.",
    time: "O(n)", space: "O(1)",
    code: `def climb_stairs(n):
    a, b = 1, 1                 # ways(0), ways(1)
    for _ in range(n - 1):
        a, b = b, a + b
    return b`,
    brute: { code: `def climb_stairs(n):
    if n <= 1:
        return 1
    return climb_stairs(n - 1) + climb_stairs(n - 2)`, why: "Exponential: climb_stairs(40) already does hundreds of millions of calls." },
    tests: [["climb_stairs(1)", "1"], ["climb_stairs(2)", "2"], ["climb_stairs(3)", "3"], ["climb_stairs(10)", "89"], ["climb_stairs(45)", "1836311903"]],
    pitfalls: ["Base cases: ways(0) = ways(1) = 1.", "Only the previous two states are needed, so keep two variables."],
    followUps: ["Min Cost Climbing Stairs.", "Climbing Stairs with k steps (sliding-window sum).", "Fibonacci with matrix exponentiation in O(log n)."],
  },
  {
    id: "min-cost-climbing-stairs", n: 746, title: "Min Cost Climbing Stairs", difficulty: "easy", pattern: D1, lists: ["neetcode150"],
    statement: "cost[i] is the price to step on stair i, after which you may climb 1 or 2 stairs. You may start at stair 0 or 1. Return the minimum cost to reach just past the last stair.",
    examples: [["cost = [10,15,20]", "15"], ["cost = [1,100,1,1,1,100,1,1,100,1]", "6"]],
    constraints: ["2 <= cost.length <= 1000"],
    hints: ["The cheapest way to reach stair i is cost[i] plus the cheaper of the two previous stairs.", "The top is one past the final stair."],
    approach: ["dp[i] = cost[i] + min(dp[i − 1], dp[i − 2]); the answer is min(dp[n − 1], dp[n − 2]).", "Roll two variables for O(1) space."],
    insight: "A shortest-path DP over a line: each node depends on the two before it.",
    time: "O(n)", space: "O(1)",
    code: `def min_cost_climbing_stairs(cost):
    a, b = cost[0], cost[1]          # best cost to stand on stair i-2, i-1
    for i in range(2, len(cost)):
        a, b = b, cost[i] + min(a, b)
    return min(a, b)`,
    tests: [["min_cost_climbing_stairs([10,15,20])", "15"], ["min_cost_climbing_stairs([1,100,1,1,1,100,1,1,100,1])", "6"], ["min_cost_climbing_stairs([0,0])", "0"]],
    pitfalls: ["The answer is min of the last two stairs, not just the last."],
    followUps: ["Climbing Stairs.", "Jump Game II."],
  },
  {
    id: "house-robber", n: 198, title: "House Robber", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"], viz: "house-robber",
    statement: "Houses along a street hold nums[i] money. You cannot rob two adjacent houses. Return the maximum you can steal.",
    examples: [["nums = [1,2,3,1]", "4", "Rob houses 1 and 3."], ["nums = [2,7,9,3,1]", "12"]],
    constraints: ["1 <= n <= 100", "0 <= nums[i] <= 400"],
    hints: ["For each house choose: rob it (plus best up to i − 2) or skip it (best up to i − 1).", "You only need the last two results."],
    approach: ["dp[i] = max(dp[i − 1], dp[i − 2] + nums[i]).", "Keep two rolling variables for O(1) space."],
    insight: "Each decision only depends on two earlier optimal answers: a classic 'take or skip' recurrence.",
    time: "O(n)", space: "O(1)",
    code: `def rob(nums):
    prev2, prev1 = 0, 0            # best up to i-2, up to i-1
    for x in nums:
        prev2, prev1 = prev1, max(prev1, prev2 + x)
    return prev1`,
    tests: [["rob([1,2,3,1])", "4"], ["rob([2,7,9,3,1])", "12"], ["rob([5])", "5"], ["rob([2,1,1,2])", "4"]],
    pitfalls: ["Greedy 'pick every other house' fails ([2,1,1,2] → 4)."],
    followUps: ["House Robber II (circular).", "House Robber III (tree).", "Delete and Earn."],
  },
  {
    id: "house-robber-ii", n: 213, title: "House Robber II", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "Same as House Robber, but the houses are arranged in a circle: the first and last houses are adjacent.",
    examples: [["nums = [2,3,2]", "3"], ["nums = [1,2,3,1]", "4"]],
    constraints: ["1 <= n <= 100"],
    hints: ["The first and last house can never both be robbed.", "Solve the linear problem twice: without the first house and without the last."],
    approach: ["Direct DP on the circle is awkward: the choice for house 0 constrains house n − 1.", "Break the circle: answer = max(rob(nums[1:]), rob(nums[:-1])) using the linear solution; handle n == 1 separately."],
    insight: "Break a circular constraint into two linear subproblems that each remove one endpoint.",
    time: "O(n)", space: "O(1)",
    code: `def rob_circular(nums):
    def rob_line(arr):
        prev2 = prev1 = 0
        for x in arr:
            prev2, prev1 = prev1, max(prev1, prev2 + x)
        return prev1
    if len(nums) == 1:
        return nums[0]
    return max(rob_line(nums[1:]), rob_line(nums[:-1]))`,
    tests: [["rob_circular([2,3,2])", "3"], ["rob_circular([1,2,3,1])", "4"], ["rob_circular([1])", "1"], ["rob_circular([1,2])", "2"]],
    pitfalls: ["With one house the two slices are empty; return nums[0]."],
    followUps: ["House Robber III.", "Maximum sum of non-adjacent elements in a circular array."],
  },
  {
    id: "longest-palindromic-substring", n: 5, title: "Longest Palindromic Substring", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "Return the longest palindromic substring of s.",
    examples: [["s = 'babad'", "'bab' (or 'aba')"], ["s = 'cbbd'", "'bb'"]],
    constraints: ["1 <= s.length <= 1000"],
    hints: ["Every palindrome mirrors around a centre.", "There are 2n − 1 centres (characters and gaps between characters)."],
    approach: ["Checking all substrings is O(n³).", "Expand around each centre while the ends match: O(n²) time, O(1) space.", "Manacher's algorithm achieves O(n)."],
    insight: "Palindromes grow outward from a centre, so test centres instead of substrings.",
    time: "O(n²)", space: "O(1)",
    code: `def longest_palindrome(s):
    best = ''
    def expand(l, r):
        while l >= 0 and r < len(s) and s[l] == s[r]:
            l -= 1
            r += 1
        return s[l + 1:r]
    for i in range(len(s)):
        for cand in (expand(i, i), expand(i, i + 1)):   # odd and even length
            if len(cand) > len(best):
                best = cand
    return best`,
    tests: [["longest_palindrome('babad') in ('bab','aba')", "True"], ["longest_palindrome('cbbd')", "'bb'"], ["longest_palindrome('a')", "'a'"], ["longest_palindrome('abacdfgdcaba')", "'aba'"]],
    pitfalls: ["Handle both odd and even centres.", "s[l + 1:r] after the loop because the loop overshoots by one on each side."],
    followUps: ["Palindromic Substrings.", "Longest Palindromic Subsequence (2-D DP)."],
  },
  {
    id: "palindromic-substrings", n: 647, title: "Palindromic Substrings", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "Count how many substrings of s are palindromes (substrings at different positions count separately).",
    examples: [["s = 'abc'", "3"], ["s = 'aaa'", "6"]],
    constraints: ["1 <= s.length <= 1000"],
    hints: ["Reuse the expand-around-centre idea.", "Each successful expansion step is one more palindrome."],
    approach: ["Brute force: test every substring with a palindrome check, O(n³).", "For each of the 2n − 1 centres expand outward and count every step where the ends match: O(n²)."],
    insight: "Counting is the same traversal as finding the longest: accumulate instead of maximise.",
    time: "O(n²)", space: "O(1)",
    code: `def count_substrings(s):
    count = 0
    def expand(l, r):
        nonlocal count
        while l >= 0 and r < len(s) and s[l] == s[r]:
            count += 1
            l -= 1
            r += 1
    for i in range(len(s)):
        expand(i, i)
        expand(i, i + 1)
    return count`,
    tests: [["count_substrings('abc')", "3"], ["count_substrings('aaa')", "6"], ["count_substrings('a')", "1"]],
    pitfalls: ["Each single character is a palindrome."],
    followUps: ["Longest Palindromic Substring.", "Palindrome Partitioning."],
  },
  {
    id: "decode-ways", n: 91, title: "Decode Ways", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "A message of digits is decoded with A=1, B=2, …, Z=26. Return the number of ways to decode the string (0 if impossible).",
    examples: [["s = '12'", "2", "'AB' or 'L'."], ["s = '226'", "3"], ["s = '06'", "0"]],
    constraints: ["1 <= s.length <= 100"],
    hints: ["Look at the last one digit and the last two digits.", "A single digit is valid if it is 1-9; a pair is valid if it is 10-26."],
    approach: ["dp[i] = number of ways to decode the first i characters.", "dp[i] += dp[i − 1] if s[i − 1] != '0'; dp[i] += dp[i − 2] if 10 <= int(s[i − 2:i]) <= 26."],
    insight: "Each position extends a shorter decoded prefix by either one or two characters, with validity rules.",
    time: "O(n)", space: "O(1)",
    code: `def num_decodings(s):
    prev2, prev1 = 1, 1 if s[0] != '0' else 0   # dp[0], dp[1]
    for i in range(2, len(s) + 1):
        cur = 0
        if s[i - 1] != '0':
            cur += prev1
        if 10 <= int(s[i - 2:i]) <= 26:
            cur += prev2
        prev2, prev1 = prev1, cur
    return prev1`,
    tests: [["num_decodings('12')", "2"], ["num_decodings('226')", "3"], ["num_decodings('06')", "0"], ["num_decodings('10')", "1"], ["num_decodings('2101')", "1"], ["num_decodings('0')", "0"]],
    pitfalls: ["'0' alone is invalid, but '10' and '20' are valid pairs.", "Leading zero ('06') means 0 ways."],
    followUps: ["Decode Ways II (with '*').", "Number of ways to split a string into valid words."],
  },
  {
    id: "coin-change", n: 322, title: "Coin Change", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"], viz: "coin-change",
    statement: "Given coin denominations and an amount, return the fewest coins needed to make that amount, or -1 if impossible. You have unlimited coins of each type.",
    examples: [["coins = [1,2,5], amount = 11", "3", "5 + 5 + 1."], ["coins = [2], amount = 3", "-1"]],
    constraints: ["1 <= coins.length <= 12", "0 <= amount <= 10^4"],
    hints: ["Greedy (largest coin first) fails for some denominations.", "dp[a] = 1 + min(dp[a − coin]) over coins."],
    approach: ["Recursion without memo is exponential.", "Bottom-up: dp[0] = 0; for each amount a from 1..target take the best of dp[a − c] + 1 over all coins c ≤ a."],
    insight: "The optimal solution for amount a ends with some coin c; remove it and the rest must be optimal for a − c (optimal substructure).",
    time: "O(amount · coins)", space: "O(amount)",
    code: `def coin_change(coins, amount):
    INF = amount + 1
    dp = [0] + [INF] * amount
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:
                dp[a] = min(dp[a], dp[a - c] + 1)
    return dp[amount] if dp[amount] != INF else -1`,
    tests: [["coin_change([1,2,5],11)", "3"], ["coin_change([2],3)", "-1"], ["coin_change([1],0)", "0"], ["coin_change([186,419,83,408],6249)", "20"], ["coin_change([1,3,4],6)", "2"]],
    pitfalls: ["Greedy picks 4+1+1 for amount 6 with [1,3,4]; the optimum is 3+3.", "Use amount + 1 as infinity, not a huge int that overflows in other languages."],
    followUps: ["Coin Change II (count ways).", "Perfect Squares.", "Minimum Cost For Tickets."],
  },
  {
    id: "maximum-product-subarray", n: 152, title: "Maximum Product Subarray", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "Return the largest product of a contiguous non-empty subarray.",
    examples: [["nums = [2,3,-2,4]", "6"], ["nums = [-2,0,-1]", "0"]],
    constraints: ["1 <= n <= 2 * 10^4", "The product fits in 32 bits"],
    hints: ["A negative times a negative becomes the new maximum.", "Track both the maximum AND minimum product ending at each index."],
    approach: ["For each x, the new max is max(x, x·prev_max, x·prev_min); the new min is the min of the same three.", "Track the global best of the max."],
    insight: "Kadane's idea with a twist: the minimum product can flip into the maximum when multiplied by a negative.",
    time: "O(n)", space: "O(1)",
    code: `def max_product(nums):
    hi = lo = best = nums[0]
    for x in nums[1:]:
        cands = (x, hi * x, lo * x)
        hi, lo = max(cands), min(cands)
        best = max(best, hi)
    return best`,
    tests: [["max_product([2,3,-2,4])", "6"], ["max_product([-2,0,-1])", "0"], ["max_product([-2,3,-4])", "24"], ["max_product([-3])", "-3"]],
    pitfalls: ["Compute both new values from the OLD hi and lo.", "A zero resets everything: the candidate x handles it."],
    followUps: ["Maximum Subarray.", "Subarray Product Less Than K."],
  },
  {
    id: "word-break", n: 139, title: "Word Break", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "Given a string and a dictionary of words, decide whether the string can be segmented into a space-separated sequence of dictionary words (words may be reused).",
    examples: [["s = 'leetcode', wordDict = ['leet','code']", "true"], ["s = 'catsandog', wordDict = ['cats','dog','sand','and','cat']", "false"]],
    constraints: ["1 <= s.length <= 300"],
    hints: ["dp[i] = can the first i characters be segmented?", "dp[i] is true if some j < i has dp[j] true and s[j:i] is a word."],
    approach: ["Brute force recursion explores exponentially many splits.", "dp[0] = True. For each i check every earlier j (or every word length) and set dp[i] if dp[j] and s[j:i] in words."],
    insight: "A valid segmentation of the first i characters must end with some word; the rest must itself be segmentable.",
    time: "O(n · L)", space: "O(n)",
    code: `def word_break(s, word_dict):
    words = set(word_dict)
    max_len = max(map(len, words))
    dp = [False] * (len(s) + 1)
    dp[0] = True
    for i in range(1, len(s) + 1):
        for j in range(max(0, i - max_len), i):
            if dp[j] and s[j:i] in words:
                dp[i] = True
                break
    return dp[len(s)]`,
    tests: [["word_break('leetcode',['leet','code'])", "True"], ["word_break('applepenapple',['apple','pen'])", "True"], ["word_break('catsandog',['cats','dog','sand','and','cat'])", "False"]],
    pitfalls: ["Limit j to the longest word length to avoid O(n²) substring work.", "Use a set for O(1) membership."],
    followUps: ["Word Break II (return all sentences).", "Concatenated Words."],
  },
  {
    id: "longest-increasing-subsequence", n: 300, title: "Longest Increasing Subsequence", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"], viz: "lis",
    statement: "Return the length of the longest strictly increasing subsequence of nums (elements need not be adjacent).",
    examples: [["nums = [10,9,2,5,3,7,101,18]", "4", "[2,3,7,101]."], ["nums = [7,7,7,7]", "1"]],
    constraints: ["1 <= n <= 2500 (O(n²) allowed), follow-up O(n log n)"],
    hints: ["dp[i] = length of the best subsequence ending at i.", "For O(n log n) maintain 'tails': tails[k] = smallest tail of any increasing subsequence of length k + 1."],
    approach: ["O(n²): dp[i] = 1 + max(dp[j]) for j < i with nums[j] < nums[i].", "O(n log n): for each x binary-search the first tail >= x and replace it (append if none)."],
    insight: "Keeping the smallest possible tail for each length makes future extensions easiest; the tails array is always sorted so it can be binary searched.",
    time: "O(n log n)", space: "O(n)",
    code: `import bisect

def length_of_lis(nums):
    tails = []                          # tails[k] = smallest tail of an increasing run of length k+1
    for x in nums:
        i = bisect.bisect_left(tails, x)
        if i == len(tails):
            tails.append(x)             # extends the longest run
        else:
            tails[i] = x                # a smaller tail for that length
    return len(tails)`,
    tests: [["length_of_lis([10,9,2,5,3,7,101,18])", "4"], ["length_of_lis([0,1,0,3,2,3])", "4"], ["length_of_lis([7,7,7,7])", "1"], ["length_of_lis([1])", "1"]],
    pitfalls: ["bisect_left (not right) for STRICTLY increasing.", "tails is not itself a valid subsequence; only its length is the answer."],
    followUps: ["Number of Longest Increasing Subsequences.", "Russian Doll Envelopes (sort + LIS).", "Print the subsequence (store predecessors)."],
  },
  {
    id: "partition-equal-subset-sum", n: 416, title: "Partition Equal Subset Sum", difficulty: "medium", pattern: D1, lists: ["blind75", "neetcode150"],
    statement: "Decide whether an array of positive integers can be split into two subsets with equal sums.",
    examples: [["nums = [1,5,11,5]", "true", "[1,5,5] and [11]."], ["nums = [1,2,3,5]", "false"]],
    constraints: ["1 <= n <= 200", "1 <= nums[i] <= 100"],
    hints: ["The total must be even, then you need a subset summing to total / 2.", "That is 0/1 knapsack: can some subset hit the target?"],
    approach: ["Compute target = sum / 2 (odd sum → false).", "dp is a set (or boolean array) of reachable sums; for each number update sums from high to low so each item is used once."],
    insight: "Subset-sum reduces to reachable sums; iterating the sums downwards prevents reusing the same item.",
    time: "O(n · target)", space: "O(target)",
    code: `def can_partition(nums):
    total = sum(nums)
    if total % 2:
        return False
    target = total // 2
    dp = [True] + [False] * target
    for x in nums:
        for s in range(target, x - 1, -1):      # backwards: use each number once
            dp[s] = dp[s] or dp[s - x]
    return dp[target]`,
    tests: [["can_partition([1,5,11,5])", "True"], ["can_partition([1,2,3,5])", "False"], ["can_partition([2,2,3,5])", "False"], ["can_partition([1,1])", "True"]],
    pitfalls: ["Looping forward turns it into unbounded knapsack (items reusable).", "Bitset trick: reachable |= reachable << x."],
    followUps: ["Target Sum.", "Last Stone Weight II.", "Partition to K Equal Sum Subsets."],
  },
];

export const DP2: DsaProblem[] = [
  {
    id: "unique-paths", n: 62, title: "Unique Paths", difficulty: "medium", pattern: D2, lists: ["blind75", "neetcode150"],
    statement: "A robot starts at the top-left of an m×n grid and may only move right or down. How many distinct paths lead to the bottom-right corner?",
    examples: [["m = 3, n = 7", "28"], ["m = 3, n = 2", "3"]],
    constraints: ["1 <= m, n <= 100"],
    hints: ["Paths into a cell = paths into the cell above + paths into the cell to the left.", "The first row and column each have exactly one path."],
    approach: ["dp[r][c] = dp[r − 1][c] + dp[r][c − 1].", "Only the previous row is needed, so use a single row array.", "Closed form: C(m + n − 2, m − 1)."],
    insight: "Counting paths on a DAG: each cell sums its predecessors.",
    time: "O(m · n)", space: "O(n)",
    code: `def unique_paths(m, n):
    row = [1] * n                      # first row: one way to reach each cell
    for _ in range(1, m):
        for c in range(1, n):
            row[c] += row[c - 1]       # from above (old row[c]) + from the left
    return row[-1]`,
    tests: [["unique_paths(3,7)", "28"], ["unique_paths(3,2)", "3"], ["unique_paths(1,1)", "1"], ["unique_paths(7,3)", "28"]],
    pitfalls: ["row[c] still holds the value from the row above before the +=."],
    followUps: ["Unique Paths II (obstacles).", "Minimum Path Sum.", "Dungeon Game."],
  },
  {
    id: "longest-common-subsequence", n: 1143, title: "Longest Common Subsequence", difficulty: "medium", pattern: D2, lists: ["blind75", "neetcode150"], viz: "lcs",
    statement: "Return the length of the longest subsequence common to two strings (characters in order but not necessarily contiguous).",
    examples: [["text1 = 'abcde', text2 = 'ace'", "3"], ["text1 = 'abc', text2 = 'def'", "0"]],
    constraints: ["1 <= length <= 1000"],
    hints: ["dp[i][j] = LCS of the first i characters of a and the first j of b.", "Equal last characters extend the diagonal; otherwise drop one character from either string."],
    approach: ["If a[i − 1] == b[j − 1]: dp[i][j] = dp[i − 1][j − 1] + 1.", "Else dp[i][j] = max(dp[i − 1][j], dp[i][j − 1])."],
    insight: "Compare the last characters: either they match (use them) or at least one is useless (drop it). That is the whole recurrence.",
    time: "O(m · n)", space: "O(min(m, n))",
    code: `def longest_common_subsequence(a, b):
    if len(b) > len(a):
        a, b = b, a                        # keep the row short
    prev = [0] * (len(b) + 1)
    for i in range(1, len(a) + 1):
        cur = [0] * (len(b) + 1)
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                cur[j] = prev[j - 1] + 1
            else:
                cur[j] = max(prev[j], cur[j - 1])
        prev = cur
    return prev[-1]`,
    tests: [["longest_common_subsequence('abcde','ace')", "3"], ["longest_common_subsequence('abc','abc')", "3"], ["longest_common_subsequence('abc','def')", "0"], ["longest_common_subsequence('bsbininm','jmjkbkjkv')", "1"]],
    pitfalls: ["Subsequence ≠ substring: gaps are allowed.", "Allocate (m + 1) × (n + 1) so row/column 0 represent the empty prefix."],
    followUps: ["Edit Distance.", "Longest Palindromic Subsequence (LCS with the reverse).", "Diff tools like git diff use this."],
  },
  {
    id: "best-time-to-buy-and-sell-stock-with-cooldown", n: 309, title: "Best Time to Buy and Sell Stock with Cooldown", difficulty: "medium", pattern: D2, lists: ["neetcode150"],
    statement: "You may complete as many transactions as you like but must wait one day after selling before buying again, and hold at most one share. Return the maximum profit.",
    examples: [["prices = [1,2,3,0,2]", "3"]],
    constraints: ["1 <= n <= 5000"],
    hints: ["Model three states: holding, just sold (cooldown), and resting.", "Each day moves between states."],
    approach: ["Brute force over buy/sell/skip choices per day is exponential.", "Track three states per day: hold = max(hold, rest − price); sold = hold_prev + price; rest = max(rest, sold_prev). The answer is max(sold, rest)."],
    insight: "State machines turn tricky constraints into a small fixed set of DP variables updated daily.",
    time: "O(n)", space: "O(1)",
    code: `def max_profit_cooldown(prices):
    hold, sold, rest = float('-inf'), 0, 0
    for p in prices:
        prev_hold, prev_sold, prev_rest = hold, sold, rest
        hold = max(prev_hold, prev_rest - p)      # keep holding or buy after resting
        sold = prev_hold + p                      # sell today
        rest = max(prev_rest, prev_sold)          # idle (sold yesterday or already resting)
    return max(sold, rest)`,
    tests: [["max_profit_cooldown([1,2,3,0,2])", "3"], ["max_profit_cooldown([1])", "0"], ["max_profit_cooldown([2,1])", "0"], ["max_profit_cooldown([1,2,4])", "3"]],
    pitfalls: ["Use previous-day values when updating, otherwise states leak within a day."],
    followUps: ["Best Time to Buy and Sell Stock II/III/IV.", "With transaction fee."],
  },
  {
    id: "coin-change-ii", n: 518, title: "Coin Change II", difficulty: "medium", pattern: D2, lists: ["neetcode150"],
    statement: "Return the number of combinations of coins (order does not matter) that make up the amount, with unlimited coins of each denomination.",
    examples: [["amount = 5, coins = [1,2,5]", "4"], ["amount = 3, coins = [2]", "0"]],
    constraints: ["1 <= coins.length <= 300", "0 <= amount <= 5000"],
    hints: ["To count combinations (not permutations) loop over coins in the OUTER loop.", "dp[a] += dp[a − coin]."],
    approach: ["Recursion over (amount, coin index) without memo is exponential.", "Bottom-up: dp[0] = 1. For each coin, for a from coin..amount: dp[a] += dp[a − coin]."],
    insight: "The loop order decides what you count: coin outer = combinations, amount outer = permutations.",
    time: "O(amount · coins)", space: "O(amount)",
    code: `def change(amount, coins):
    dp = [1] + [0] * amount
    for c in coins:
        for a in range(c, amount + 1):
            dp[a] += dp[a - c]
    return dp[amount]`,
    tests: [["change(5,[1,2,5])", "4"], ["change(3,[2])", "0"], ["change(10,[10])", "1"], ["change(0,[7])", "1"]],
    pitfalls: ["Swapping the loops counts [1,2] and [2,1] separately."],
    followUps: ["Combination Sum IV (permutations).", "Target Sum."],
  },
  {
    id: "target-sum", n: 494, title: "Target Sum", difficulty: "medium", pattern: D2, lists: ["neetcode150"],
    statement: "Assign + or − to each number in the array so that the total equals the target. Return the number of ways.",
    examples: [["nums = [1,1,1,1,1], target = 3", "5"]],
    constraints: ["1 <= n <= 20", "0 <= nums[i] <= 1000"],
    hints: ["Think of the plus group P and minus group M: P − M = target and P + M = total.", "So P = (total + target) / 2: count subsets with that sum."],
    approach: ["Brute force over 2ⁿ sign choices.", "Map sum → ways dictionary, updated number by number.", "Or reduce to subset-sum counting."],
    insight: "Signs partition the numbers into two subsets, turning the problem into counting subsets with a fixed sum.",
    time: "O(n · sum)", space: "O(sum)",
    code: `from collections import defaultdict

def find_target_sum_ways(nums, target):
    ways = {0: 1}                                   # running sum -> number of ways
    for x in nums:
        nxt = defaultdict(int)
        for s, cnt in ways.items():
            nxt[s + x] += cnt
            nxt[s - x] += cnt
        ways = nxt
    return ways.get(target, 0)`,
    tests: [["find_target_sum_ways([1,1,1,1,1],3)", "5"], ["find_target_sum_ways([1],1)", "1"], ["find_target_sum_ways([1],2)", "0"], ["find_target_sum_ways([0,0,0],0)", "8"]],
    pitfalls: ["Zeros double the count (each can be + or −)."],
    followUps: ["Partition Equal Subset Sum.", "Count of subsets with given sum."],
  },
  {
    id: "interleaving-string", n: 97, title: "Interleaving String", difficulty: "medium", pattern: D2, lists: ["neetcode150"],
    statement: "Decide whether s3 is formed by interleaving s1 and s2 while preserving the relative order of characters from each.",
    examples: [["s1 = 'aabcc', s2 = 'dbbca', s3 = 'aadbbcbcac'", "true"], ["s1 = 'aabcc', s2 = 'dbbca', s3 = 'aadbbbaccc'", "false"]],
    constraints: ["0 <= s1.length, s2.length <= 100"],
    hints: ["dp[i][j] = can the first i of s1 and first j of s2 form the first i + j of s3?", "The next character of s3 must come from s1 or s2."],
    approach: ["dp[i][j] = (dp[i − 1][j] and s1[i − 1] == s3[i + j − 1]) or (dp[i][j − 1] and s2[j − 1] == s3[i + j − 1]).", "Check lengths first."],
    insight: "Interleaving is a monotone path through a grid where each step consumes one character from one of the strings.",
    time: "O(m · n)", space: "O(n)",
    code: `def is_interleave(s1, s2, s3):
    m, n = len(s1), len(s2)
    if m + n != len(s3):
        return False
    dp = [False] * (n + 1)
    for i in range(m + 1):
        for j in range(n + 1):
            if i == 0 and j == 0:
                dp[j] = True
                continue
            ok = False
            if i > 0 and dp[j] and s1[i - 1] == s3[i + j - 1]:
                ok = True                                   # take from s1 (dp[j] is dp[i-1][j])
            if j > 0 and dp[j - 1] and s2[j - 1] == s3[i + j - 1]:
                ok = True                                   # take from s2
            dp[j] = ok
    return dp[n]`,
    tests: [["is_interleave('aabcc','dbbca','aadbbcbcac')", "True"], ["is_interleave('aabcc','dbbca','aadbbbaccc')", "False"], ["is_interleave('','','')", "True"], ["is_interleave('a','','c')", "False"]],
    pitfalls: ["Length mismatch is an immediate false.", "Row-rolling: dp[j] before assignment still holds the value from the previous row."],
    followUps: ["Edit Distance.", "Distinct Subsequences."],
  },
  {
    id: "edit-distance", n: 72, title: "Edit Distance", difficulty: "medium", pattern: D2, lists: ["blind75", "neetcode150"], viz: "edit-distance",
    statement: "Return the minimum number of operations (insert, delete or replace a character) needed to convert word1 into word2.",
    examples: [["word1 = 'horse', word2 = 'ros'", "3"], ["word1 = 'intention', word2 = 'execution'", "5"]],
    constraints: ["0 <= length <= 500"],
    hints: ["dp[i][j] = distance between the first i characters of a and the first j of b.", "If the last characters match no operation is needed; otherwise 1 + the best of insert, delete, replace."],
    approach: ["Equal characters: dp[i][j] = dp[i − 1][j − 1].", "Different: 1 + min(dp[i − 1][j] (delete), dp[i][j − 1] (insert), dp[i − 1][j − 1] (replace)).", "Base: dp[i][0] = i, dp[0][j] = j."],
    insight: "Each edit operation corresponds to one neighbouring cell of the grid (up, left, diagonal), so the table is a shortest-path problem.",
    time: "O(m · n)", space: "O(n)",
    code: `def min_distance(a, b):
    prev = list(range(len(b) + 1))             # distance from '' to b[:j]
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                cur[j] = prev[j - 1]
            else:
                cur[j] = 1 + min(prev[j],      # delete from a
                                 cur[j - 1],   # insert into a
                                 prev[j - 1])  # replace
        prev = cur
    return prev[-1]`,
    tests: [["min_distance('horse','ros')", "3"], ["min_distance('intention','execution')", "5"], ["min_distance('','a')", "1"], ["min_distance('abc','abc')", "0"]],
    pitfalls: ["Initialise the first row and column (distance from/to the empty string).", "Insert vs delete are symmetric; do not mix up which neighbour is which."],
    followUps: ["One Edit Distance.", "Minimum ASCII Delete Sum.", "Spell checkers, DNA alignment, fuzzy search."],
  },
  {
    id: "longest-increasing-path-in-a-matrix", n: 329, title: "Longest Increasing Path in a Matrix", difficulty: "hard", pattern: D2, lists: ["neetcode150"],
    statement: "Return the length of the longest strictly increasing path in a matrix, moving up, down, left or right (no wrapping).",
    examples: [["matrix = [[9,9,4],[6,6,8],[2,1,1]]", "4", "1 → 2 → 6 → 9."]],
    constraints: ["1 <= m, n <= 200"],
    hints: ["Because the path strictly increases there are no cycles.", "Memoise the longest path starting at each cell."],
    approach: ["dfs(r, c) = 1 + max(dfs(neighbour)) over neighbours with a larger value; cache results.", "Answer = max over all cells."],
    insight: "A DFS on a DAG with memoisation is dynamic programming in disguise.",
    time: "O(m · n)", space: "O(m · n)",
    code: `from functools import lru_cache

def longest_increasing_path(matrix):
    rows, cols = len(matrix), len(matrix[0])
    @lru_cache(maxsize=None)
    def dfs(r, c):
        best = 1
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and matrix[nr][nc] > matrix[r][c]:
                best = max(best, 1 + dfs(nr, nc))
        return best
    return max(dfs(r, c) for r in range(rows) for c in range(cols))`,
    tests: [["longest_increasing_path([[9,9,4],[6,6,8],[2,1,1]])", "4"], ["longest_increasing_path([[3,4,5],[3,2,6],[2,2,1]])", "4"], ["longest_increasing_path([[1]])", "1"]],
    pitfalls: ["No visited set needed because the strict increase forbids cycles.", "Without memoisation it is exponential."],
    followUps: ["Topological-sort solution (peel the smallest cells).", "Number of Increasing Paths in a Grid."],
  },
  {
    id: "distinct-subsequences", n: 115, title: "Distinct Subsequences", difficulty: "hard", pattern: D2, lists: ["neetcode150"],
    statement: "Count how many distinct subsequences of s equal t.",
    examples: [["s = 'rabbbit', t = 'rabbit'", "3"], ["s = 'babgbag', t = 'bag'", "5"]],
    constraints: ["1 <= s.length, t.length <= 1000"],
    hints: ["dp[i][j] = ways to form the first j characters of t from the first i of s.", "If s[i − 1] == t[j − 1] you may either use that character or skip it."],
    approach: ["dp[i][j] = dp[i − 1][j] (skip s[i − 1]) + (dp[i − 1][j − 1] if the characters match).", "dp[i][0] = 1 for every i (empty target)."],
    insight: "Use-or-skip counting: matching characters give two branches, otherwise only the skip branch.",
    time: "O(m · n)", space: "O(n)",
    code: `def num_distinct(s, t):
    dp = [1] + [0] * len(t)                 # dp[j]: ways to build t[:j]
    for ch in s:
        for j in range(len(t), 0, -1):      # backwards so each s character is used once
            if ch == t[j - 1]:
                dp[j] += dp[j - 1]
    return dp[len(t)]`,
    tests: [["num_distinct('rabbbit','rabbit')", "3"], ["num_distinct('babgbag','bag')", "5"], ["num_distinct('a','b')", "0"], ["num_distinct('aaa','a')", "3"]],
    pitfalls: ["Iterate j downwards in the 1-D version."],
    followUps: ["Edit Distance.", "Number of Matching Subsequences."],
  },
  {
    id: "burst-balloons", n: 312, title: "Burst Balloons", difficulty: "hard", pattern: D2, lists: ["neetcode150"],
    statement: "Bursting balloon i earns nums[i − 1] × nums[i] × nums[i + 1] coins (out-of-range neighbours count as 1). Return the maximum coins from bursting all balloons in the best order.",
    examples: [["nums = [3,1,5,8]", "167"]],
    constraints: ["1 <= n <= 300"],
    hints: ["Think about which balloon is burst LAST in a range.", "If k is last in (l, r), the balloons on each side are independent."],
    approach: ["Pad with 1 on both ends.", "dp[l][r] = max over k in (l, r) of dp[l][k] + dp[k][r] + nums[l] × nums[k] × nums[r].", "Fill by increasing interval length."],
    insight: "Choosing the LAST action in an interval splits the problem into two independent subintervals: an interval DP.",
    time: "O(n³)", space: "O(n²)",
    code: `def max_coins(nums):
    a = [1] + nums + [1]
    n = len(a)
    dp = [[0] * n for _ in range(n)]       # dp[l][r]: best for balloons strictly between l and r
    for length in range(2, n):
        for l in range(n - length):
            r = l + length
            for k in range(l + 1, r):      # k is the LAST balloon burst between l and r
                dp[l][r] = max(dp[l][r], dp[l][k] + dp[k][r] + a[l] * a[k] * a[r])
    return dp[0][n - 1]`,
    tests: [["max_coins([3,1,5,8])", "167"], ["max_coins([1,5])", "10"], ["max_coins([7])", "7"]],
    pitfalls: ["Do not choose the first balloon to burst: neighbours change and subproblems are no longer independent."],
    followUps: ["Matrix Chain Multiplication.", "Minimum Cost to Cut a Stick.", "Remove Boxes."],
  },
  {
    id: "regular-expression-matching", n: 10, title: "Regular Expression Matching", difficulty: "hard", pattern: D2, lists: ["neetcode150"],
    statement: "Implement matching of string s against pattern p where '.' matches any single character and '*' matches zero or more of the preceding element. The match must cover the entire string.",
    examples: [["s = 'aa', p = 'a*'", "true"], ["s = 'ab', p = '.*'", "true"], ["s = 'aa', p = 'a'", "false"]],
    constraints: ["1 <= s.length <= 20", "1 <= p.length <= 20", "'*' always follows a valid character"],
    hints: ["Define dp[i][j]: do s[i:] and p[j:] match?", "When p[j + 1] is '*' you may skip the pair or consume one matching character and stay on the pattern."],
    approach: ["Recursion with memo on (i, j).", "If the next pattern char is '*': match = dfs(i, j + 2) (zero uses) or (first chars match and dfs(i + 1, j)).", "Otherwise the first chars must match and both advance."],
    insight: "'*' creates two branches, zero repetitions or one more repetition; memoisation collapses the repeated states.",
    time: "O(m · n)", space: "O(m · n)",
    code: `from functools import lru_cache

def is_match(s, p):
    @lru_cache(maxsize=None)
    def dfs(i, j):
        if j == len(p):
            return i == len(s)
        first = i < len(s) and p[j] in (s[i], '.')
        if j + 1 < len(p) and p[j + 1] == '*':
            return dfs(i, j + 2) or (first and dfs(i + 1, j))
        return first and dfs(i + 1, j + 1)
    return dfs(0, 0)`,
    tests: [["is_match('aa','a')", "False"], ["is_match('aa','a*')", "True"], ["is_match('ab','.*')", "True"], ["is_match('aab','c*a*b')", "True"], ["is_match('mississippi','mis*is*p*.')", "False"]],
    pitfalls: ["'*' applies to the PREVIOUS element, so look ahead from the current pattern character.", "Whole-string match: end only when both are exhausted."],
    followUps: ["Wildcard Matching ('?' and '*').", "Glob matching in shells and CI path filters."],
  },
];
