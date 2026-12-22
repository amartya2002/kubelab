import { arr, mat, note, parseNum, parseNums, parseStr, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { Tone } from "./viz-types";

export const houseRobber: VizSpec = {
  id: "house-robber", title: "House Robber — take or skip", input: { label: "house values", value: "2 7 9 3 1" },
  run(input) {
    const nums = parseNums(input, [2, 7, 9, 3, 1], 10).map((x) => Math.max(0, Math.round(x)));
    const t = new Trace("House Robber", `
def rob(nums):
    prev2, prev1 = 0, 0                   # @init
    for x in nums:                        # @loop
        take = prev2 + x                  # @take
        skip = prev1                      # @skip
        prev2, prev1 = prev1, max(take, skip)   # @best
    return prev1`, "O(n) time · O(1) space");
    const dp: number[] = [];
    const choice: string[] = [];
    let p2 = 0, p1 = 0;
    const view = (i: number, tones: Record<number, Tone> = {}) => [
      arr(nums, { name: "house values", bars: true, tones, ptrs: { i } }),
      arr(dp.concat(nums.slice(dp.length).map(() => "" as unknown as number)), { name: "best total after each house", noIdx: true, tones: Object.fromEntries(dp.map((_, k) => [k, choice[k] === "take" ? "ok" : "vis"])) as Record<number, Tone> }),
    ];
    t.snap("Robbing adjacent houses sets off the alarm. At each house choose the better of: skip it (keep the previous best) or take it (value + best from two houses back).", "init", view(0), {});
    nums.forEach((x, i) => {
      const take = p2 + x, skip = p1;
      t.snap(`House ${i} (value ${x}): take → ${p2} + ${x} = ${take}, skip → ${skip}.`, "take", view(i, { [i]: "cur" }), { take, skip });
      const best = Math.max(take, skip);
      choice.push(take > skip ? "take" : "skip");
      p2 = p1; p1 = best; dp.push(best);
      t.snap(take > skip ? `Taking is better: best = ${best}.` : `Skipping is at least as good: best = ${best}.`, "best", view(i, { [i]: take > skip ? "ok" : "dim" }), { prev2: p2, prev1: p1 });
    });
    t.snap(`Maximum loot: ${p1}.`, "best", view(nums.length - 1), { answer: p1 });
    void note;
    return t.done(this.input);
  },
};

export const coinChange: VizSpec = {
  id: "coin-change", title: "Coin Change — bottom-up table", input: { label: "coins ; amount", value: "1 3 4 ; 6" },
  run(input) {
    const [l = "", r = ""] = input.split(";");
    const coins = [...new Set(parseNums(l, [1, 3, 4], 4).map((c) => Math.max(1, Math.round(c))))].sort((a, b) => a - b);
    const amount = Math.max(1, Math.min(18, Math.round(parseNum(r, 6))));
    const t = new Trace("Coin Change", `
def coin_change(coins, amount):
    INF = amount + 1
    dp = [0] + [INF] * amount             # @init
    for a in range(1, amount + 1):        # @loop
        for c in coins:                   # @coin
            if c <= a:
                dp[a] = min(dp[a], dp[a - c] + 1)   # @update
    return dp[amount] if dp[amount] != INF else -1`, "O(amount · coins) time · O(amount) space");
    const INF = amount + 1;
    const dp = [0, ...Array(amount).fill(INF)] as number[];
    const show = () => dp.map((v) => (v >= INF ? "∞" : v));
    const view = (a: number, from: number | null = null, tone: Tone = "cmp") => arr(show(), { name: "dp[a] = fewest coins to make amount a", tones: { [a]: "cur", ...(from !== null ? { [from]: tone } : {}) }, ptrs: { a } });
    t.snap(`Fewest coins to make every amount 0..${amount} using coins ${coins.join(", ")}. dp[0] = 0; the rest start at ∞.`, "init", [view(0)], {});
    for (let a = 1; a <= amount; a++) {
      for (const c of coins) {
        if (c > a) { t.snap(`a = ${a}: coin ${c} is bigger than ${a}, skip.`, "coin", [view(a)], { a, coin: c }); continue; }
        const cand = dp[a - c]! + 1;
        const better = cand < dp[a]!;
        t.snap(`a = ${a}, coin ${c}: dp[${a - c}] + 1 = ${dp[a - c]! >= INF ? "∞" : cand}${better ? ` < ${dp[a]! >= INF ? "∞" : dp[a]}: improve.` : ", not better."}`, "update", [view(a, a - c, better ? "ok" : "bad")], { a, coin: c });
        if (better) dp[a] = cand;
      }
      t.snap(`dp[${a}] = ${dp[a]! >= INF ? "∞ (unreachable)" : dp[a]}.`, "loop", [view(a)], { a });
    }
    t.snap(dp[amount]! >= INF ? "Amount cannot be made: return -1." : `Answer: ${dp[amount]} coin(s).`, "loop", [arr(show(), { name: "dp", tones: { [amount]: dp[amount]! >= INF ? "bad" : "ok" } })], { answer: dp[amount]! >= INF ? -1 : dp[amount]! });
    return t.done(this.input);
  },
};

export const lisViz: VizSpec = {
  id: "lis", title: "Longest increasing subsequence — patience tails", input: { label: "nums", value: "10 9 2 5 3 7 101 18" },
  run(input) {
    const nums = parseNums(input, [10, 9, 2, 5, 3, 7, 101, 18], 12);
    const t = new Trace("Longest Increasing Subsequence", `
def length_of_lis(nums):
    tails = []                            # @init
    for x in nums:                        # @loop
        i = bisect_left(tails, x)         # @find
        if i == len(tails):
            tails.append(x)               # @append
        else:
            tails[i] = x                  # @replace
    return len(tails)`, "O(n log n) time · O(n) space");
    const tails: number[] = [];
    const view = (i: number, tails2: number[], tone?: Record<number, Tone>) => [
      arr(nums, { name: "nums", tones: { [i]: "cur" }, ptrs: { i } }),
      arr(tails2, { name: "tails[k] = smallest tail of an increasing run of length k+1", tones: tone, noIdx: false }),
    ];
    t.snap("tails[k] holds the smallest possible last value of an increasing subsequence with length k + 1. It is always sorted, so we can binary search it.", "init", view(0, tails), {});
    nums.forEach((x, i) => {
      let lo = 0, hi = tails.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (tails[mid]! < x) lo = mid + 1; else hi = mid; }
      t.snap(`x = ${x}: first tail >= ${x} is at index ${lo}${lo === tails.length ? " (none)" : ` (value ${tails[lo]})`}.`, "find", view(i, tails, lo < tails.length ? { [lo]: "cmp" } : {}), { x, pos: lo });
      if (lo === tails.length) { tails.push(x); t.snap(`${x} is bigger than every tail: it extends the longest run. LIS length is now ${tails.length}.`, "append", view(i, tails, { [lo]: "ok" }), { length: tails.length }); }
      else { const old = tails[lo]!; tails[lo] = x; t.snap(`Replace ${old} with the smaller ${x}: runs of length ${lo + 1} can now end more cheaply.`, "replace", view(i, tails, { [lo]: "new" }), { length: tails.length }); }
    });
    t.snap(`LIS length = ${tails.length}. (The tails array is not the subsequence itself, only its length is meaningful.)`, "loop", view(nums.length - 1, tails), { answer: tails.length });
    return t.done(this.input);
  },
};

function tableViz(id: string, title: string, kind: "lcs" | "edit", defA: string, defB: string): VizSpec {
  return {
    id, title, input: { label: "string A ; string B", value: `${defA} ; ${defB}` },
    run(input) {
      const [l = "", r = ""] = input.split(";");
      const a = parseStr(l, defA, 7), b = parseStr(r, defB, 7);
      const code = kind === "lcs" ? `
def lcs(a, b):
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]   # @init
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:                       # @match
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:                                          # @skip
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp[-1][-1]` : `
def edit_distance(a, b):
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1): dp[i][0] = i               # @init
    for j in range(len(b) + 1): dp[0][j] = j
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:                       # @match
                dp[i][j] = dp[i - 1][j - 1]
            else:                                          # @edit
                dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    return dp[-1][-1]`;
      const t = new Trace(title, code, "O(m·n) time and space");
      const R = a.length + 1, C = b.length + 1;
      const dp: (number | "")[][] = Array.from({ length: R }, () => Array<number | "">(C).fill(""));
      const rl = ["∅", ...a.split("")], cl = ["∅", ...b.split("")];
      const view = (cur?: [number, number], deps: [number, number][] = [], depTone: Tone = "cmp") => {
        const tones: Record<string, Tone> = {};
        for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (dp[i]![j] !== "") tones[`${i},${j}`] = "vis";
        deps.forEach(([i, j]) => { tones[`${i},${j}`] = depTone; });
        if (cur) tones[`${cur[0]},${cur[1]}`] = "cur";
        return mat(dp.map((row) => row.map((v) => v)), { name: kind === "lcs" ? "dp[i][j] = LCS of a[:i] and b[:j]" : "dp[i][j] = edits to turn a[:i] into b[:j]", rl, cl, tones, size: 40 });
      };
      t.snap(kind === "lcs" ? "Row i = first i letters of A, column j = first j letters of B. Row 0 and column 0 are empty prefixes: LCS 0." : "Row i = first i letters of A, column j = first j letters of B. Turning a prefix into the empty string takes i deletions (or j insertions).", "init", [view()], {});
      for (let i = 0; i < R; i++) { dp[i]![0] = kind === "lcs" ? 0 : i; }
      for (let j = 0; j < C; j++) { dp[0]![j] = kind === "lcs" ? 0 : j; }
      t.snap("Base row and column filled.", "init", [view()], {});
      for (let i = 1; i < R; i++) for (let j = 1; j < C; j++) {
        const same = a[i - 1] === b[j - 1];
        if (same) {
          const v = kind === "lcs" ? dp[i - 1]![j - 1]! as number + 1 : dp[i - 1]![j - 1]! as number;
          t.snap(`'${a[i - 1]}' == '${b[j - 1]}': ${kind === "lcs" ? `extend the diagonal: ${dp[i - 1]![j - 1]} + 1 = ${v}` : `no edit needed: copy the diagonal ${v}`}.`, "match", [view([i, j], [[i - 1, j - 1]], "ok")], { i, j });
          dp[i]![j] = v;
        } else if (kind === "lcs") {
          const up = dp[i - 1]![j]! as number, left = dp[i]![j - 1]! as number;
          t.snap(`'${a[i - 1]}' != '${b[j - 1]}': take the better of above (${up}) and left (${left}).`, "skip", [view([i, j], [[i - 1, j], [i, j - 1]])], { i, j });
          dp[i]![j] = Math.max(up, left);
        } else {
          const del = dp[i - 1]![j]! as number, ins = dp[i]![j - 1]! as number, rep = dp[i - 1]![j - 1]! as number;
          const v = 1 + Math.min(del, ins, rep);
          t.snap(`'${a[i - 1]}' != '${b[j - 1]}': 1 + min(delete ${del}, insert ${ins}, replace ${rep}) = ${v}.`, "edit", [view([i, j], [[i - 1, j], [i, j - 1], [i - 1, j - 1]])], { i, j });
          dp[i]![j] = v;
        }
        if (R * C > 30) t.snap(`dp[${i}][${j}] = ${dp[i]![j]}.`, kind === "lcs" ? "skip" : "edit", [view([i, j])], { i, j });
      }
      t.snap(kind === "lcs" ? `Answer: LCS length = ${dp[R - 1]![C - 1]}.` : `Answer: ${dp[R - 1]![C - 1]} edit(s).`, kind === "lcs" ? "match" : "edit", [view([R - 1, C - 1])], { answer: dp[R - 1]![C - 1]! });
      return t.done(this.input);
    },
  };
}

export const lcsViz = tableViz("lcs", "Longest common subsequence — filling the table", "lcs", "abcde", "ace");
export const editDistanceViz = tableViz("edit-distance", "Edit distance — filling the table", "edit", "horse", "ros");

export const DP_VIZ = [houseRobber, coinChange, lisViz, lcsViz, editDistanceViz];
