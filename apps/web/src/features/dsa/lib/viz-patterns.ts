import { arr, chars, mat, map, note, parseNum, parseNums, parseStr, stack, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { Tone } from "./viz-types";

const fill = (n: number, from: number, to: number, tone: Tone): Record<number, Tone> => Object.fromEntries(Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => [from + i, tone]).filter(([i]) => (i as number) < n));

export const twoPointersSum: VizSpec = {
  id: "two-pointers-sum", title: "Two pointers on a sorted array", input: { label: "sorted nums ; target", value: "2 3 5 8 11 15 ; 16" },
  run(input) {
    const [l = "", r = ""] = input.split(";");
    const nums = parseNums(l, [2, 3, 5, 8, 11, 15], 12).sort((a, b) => a - b);
    const target = parseNum(r, 16);
    const t = new Trace("Two pointers", `
def two_sum_sorted(numbers, target):
    l, r = 0, len(numbers) - 1         # @init
    while l < r:                       # @loop
        s = numbers[l] + numbers[r]    # @sum
        if s == target:                # @eq
            return [l + 1, r + 1]
        if s < target:                 # @lt
            l += 1
        else:                          # @gt
            r -= 1
    return []`, "O(n) time · O(1) space");
    let lo = 0, hi = nums.length - 1;
    t.snap(`Array is sorted. Put one pointer at each end and look for a pair summing to ${target}.`, "init", [arr(nums, { ptrs: { l: lo, r: hi } })], { l: lo, r: hi });
    while (lo < hi) {
      const s = nums[lo]! + nums[hi]!;
      t.snap(`nums[${lo}] + nums[${hi}] = ${nums[lo]} + ${nums[hi]} = ${s}.`, "sum", [arr(nums, { tones: { [lo]: "cmp", [hi]: "cmp" }, ptrs: { l: lo, r: hi } })], { l: lo, r: hi, sum: s, target });
      if (s === target) { t.snap(`${s} equals the target: answer is positions ${lo + 1} and ${hi + 1} (1-indexed).`, "eq", [arr(nums, { tones: { [lo]: "ok", [hi]: "ok" }, ptrs: { l: lo, r: hi } })], { answer: [lo + 1, hi + 1] }); return t.done(this.input); }
      if (s < target) { t.snap(`${s} < ${target}: the sum is too small. Only moving l right can increase it, so discard nums[${lo}] forever.`, "lt", [arr(nums, { tones: { ...fill(nums.length, 0, lo, "dim"), [hi]: "cmp" }, ptrs: { l: lo, r: hi } })], { sum: s }); lo++; }
      else { t.snap(`${s} > ${target}: too big. Move r left to shrink it; nums[${hi}] can never pair with anything remaining.`, "gt", [arr(nums, { tones: { ...fill(nums.length, hi, nums.length - 1, "dim"), [lo]: "cmp" }, ptrs: { l: lo, r: hi } })], { sum: s }); hi--; }
    }
    t.snap("Pointers met without a match: no pair exists.", "loop", [arr(nums, { ptrs: { l: lo, r: hi } }), note("No pair", "bad")]);
    return t.done(this.input);
  },
};

export const rainWater: VizSpec = {
  id: "rain-water", title: "Trapping rain water — two pointers", input: { label: "heights", value: "0 1 0 2 1 0 1 3 2 1 2 1" },
  run(input) {
    const h = parseNums(input, [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1], 14).map((x) => Math.max(0, Math.round(x)));
    const t = new Trace("Trapping Rain Water", `
def trap(height):
    l, r = 0, len(height) - 1
    left_max = right_max = 0
    water = 0
    while l < r:                                   # @loop
        if height[l] < height[r]:                  # @pick
            left_max = max(left_max, height[l])    # @lmax
            water += left_max - height[l]          # @ladd
            l += 1
        else:
            right_max = max(right_max, height[r])  # @rmax
            water += right_max - height[r]         # @radd
            r -= 1
    return water`, "O(n) time · O(1) space");
    const filled = h.map(() => 0);
    let l = 0, r = h.length - 1, lm = 0, rm = 0, water = 0;
    const view = (extra: Record<number, Tone> = {}) => arr(h.map((v, i) => `${v}${filled[i] ? "+" + filled[i] : ""}`), { bars: true, tones: { ...Object.fromEntries(filled.map((f, i) => [i, f ? "new" : undefined]).filter(([, v]) => v)), ...extra } as Record<number, Tone>, ptrs: { l, r } });
    const bars = (extra: Record<number, Tone> = {}) => { const s = arr(h, { bars: true, tones: { ...Object.fromEntries(filled.map((f, i) => [i, f ? "new" : undefined]).filter(([, v]) => v)), ...extra } as Record<number, Tone>, ptrs: { l, r } }); s.cells.forEach((c, i) => { c.v = filled[i] ? `${h[i]}+${filled[i]}` : h[i]!; }); return s; };
    void view;
    t.snap("Water above a bar is min(highest bar to its left, highest to its right) minus its height. Two pointers find it without extra arrays.", "loop", [bars()], { water });
    while (l < r) {
      if (h[l]! < h[r]!) {
        t.snap(`h[l]=${h[l]} < h[r]=${h[r]}: the left side is the lower wall, so its water level depends only on left_max.`, "pick", [bars({ [l]: "cur", [r]: "dim" })], { l, r, left_max: lm, right_max: rm, water });
        lm = Math.max(lm, h[l]!);
        filled[l] = lm - h[l]!;
        water += filled[l]!;
        t.snap(filled[l] ? `left_max = ${lm}. Bar ${l} holds ${filled[l]} unit(s) of water.` : `left_max = ${lm}. Bar ${l} is a wall: no water.`, "ladd", [bars({ [l]: filled[l] ? "new" : "ok" })], { l, r, left_max: lm, right_max: rm, water });
        l++;
      } else {
        t.snap(`h[l]=${h[l]} >= h[r]=${h[r]}: the right side is the lower wall, so use right_max.`, "pick", [bars({ [r]: "cur", [l]: "dim" })], { l, r, left_max: lm, right_max: rm, water });
        rm = Math.max(rm, h[r]!);
        filled[r] = rm - h[r]!;
        water += filled[r]!;
        t.snap(filled[r] ? `right_max = ${rm}. Bar ${r} holds ${filled[r]} unit(s) of water.` : `right_max = ${rm}. Bar ${r} is a wall: no water.`, "radd", [bars({ [r]: filled[r] ? "new" : "ok" })], { l, r, left_max: lm, right_max: rm, water });
        r--;
      }
    }
    t.snap(`Pointers met. Total trapped water = ${water}.`, "loop", [bars()], { water });
    return t.done(this.input);
  },
};

export const slidingWindowUnique: VizSpec = {
  id: "sliding-window-unique", title: "Longest substring without repeating characters", input: { label: "string", value: "abcabcbb" },
  run(input) {
    const s = parseStr(input, "abcabcbb", 18);
    const t = new Trace("Longest Substring Without Repeating Characters", `
def length_of_longest_substring(s):
    last = {}
    l = best = 0
    for r, ch in enumerate(s):                 # @loop
        if ch in last and last[ch] >= l:       # @dup
            l = last[ch] + 1                   # @shrink
        last[ch] = r                           # @record
        best = max(best, r - l + 1)            # @best
    return best`, "O(n) time · O(alphabet) space");
    const last = new Map<string, number>();
    let l = 0, best = 0, bl = 0, br = -1;
    const w = (r: number, tones: Record<number, Tone> = {}) => chars(s, { tones, ptrs: { l, r }, ranges: [{ a: l, b: r, label: "window", tone: "win" }, ...(br >= bl ? [{ a: bl, b: br, label: "best", tone: "ok" as Tone }] : [])] });
    const m = (hl: Record<string, Tone> = {}) => map([...last.entries()].map(([k, v]) => [k, `at ${v}`] as [string, string]), { name: "last index of each char", tones: hl });
    t.snap("Grow a window to the right. Whenever the new character already sits inside the window, jump the left edge just past its earlier copy.", "loop", [w(0), m()], { best });
    for (let r = 0; r < s.length; r++) {
      const ch = s[r]!;
      const prev = last.get(ch);
      if (prev !== undefined && prev >= l) {
        t.snap(`'${ch}' was already seen at index ${prev}, inside the window [${l}, ${r - 1}]. Duplicate!`, "dup", [w(r, { [r]: "bad", [prev]: "bad" }), m({ [ch]: "bad" })], { l, r, best });
        l = prev + 1;
        t.snap(`Move l to ${l}, just past the earlier '${ch}'.`, "shrink", [w(r, { [r]: "cmp" }), m()], { l, r, best });
      }
      last.set(ch, r);
      if (r - l + 1 > best) { best = r - l + 1; bl = l; br = r; }
      t.snap(`Window [${l}, ${r}] = '${s.slice(l, r + 1)}' has length ${r - l + 1}. Best = ${best}.`, "best", [w(r, { [r]: "cur" }), m({ [ch]: "new" })], { l, r, best });
    }
    t.snap(`Longest substring without repeats has length ${best}: '${s.slice(bl, br + 1)}'.`, "best", [w(s.length - 1), m()], { best });
    return t.done(this.input);
  },
};

export const monotonicDeque: VizSpec = {
  id: "monotonic-deque", title: "Sliding window maximum — monotonic deque", input: { label: "nums ; k", value: "1 3 -1 -3 5 3 6 7 ; 3" },
  run(input) {
    const [l = "", r = ""] = input.split(";");
    const nums = parseNums(l, [1, 3, -1, -3, 5, 3, 6, 7], 12);
    const k = Math.max(1, Math.min(nums.length, Math.round(parseNum(r, 3))));
    const t = new Trace("Sliding Window Maximum", `
def max_sliding_window(nums, k):
    dq = deque()                        # @init
    out = []
    for i, x in enumerate(nums):        # @loop
        while dq and nums[dq[-1]] <= x: # @pop
            dq.pop()
        dq.append(i)                    # @push
        if dq[0] <= i - k:              # @expire
            dq.popleft()
        if i >= k - 1:                  # @emit
            out.append(nums[dq[0]])
    return out`, "O(n) time · O(k) space");
    const dq: number[] = [];
    const out: number[] = [];
    const view = (i: number, tones: Record<number, Tone> = {}) => [
      arr(nums, { name: "nums", bars: true, tones, ptrs: { i }, ranges: i >= k - 1 ? [{ a: i - k + 1, b: i, label: `window k=${k}`, tone: "win" }] : [{ a: 0, b: i, label: "filling", tone: "win" }] }),
      stack(dq.map((j) => nums[j]!), { name: "deque of indexes (front → back)", dir: "h", label: `indexes: [${dq.join(", ")}]`, keys: dq.map((j) => "d" + j), tones: Object.fromEntries(dq.map((_, p) => [p, p === 0 ? "ok" : "cmp"])) as Record<number, Tone> }),
      arr(out, { name: "output", noIdx: true }),
    ];
    t.snap(`Keep a deque of indexes whose values are decreasing. The front is always the maximum of the current window of size ${k}.`, "init", view(0).slice(0, 1).concat([stack([], { name: "deque", dir: "h", label: "empty" }), arr([], { name: "output" })]), {});
    nums.forEach((x, i) => {
      while (dq.length && nums[dq[dq.length - 1]!]! <= x) {
        const j = dq[dq.length - 1]!;
        t.snap(`${nums[j]} (index ${j}) <= ${x}: it is older and smaller, so it can never be a maximum again. Pop it from the back.`, "pop", view(i, { [i]: "cur", [j]: "bad" }), { i });
        dq.pop();
      }
      dq.push(i);
      t.snap(`Push index ${i} (value ${x}).`, "push", view(i, { [i]: "cur" }), { i });
      if (dq[0]! <= i - k) { t.snap(`Front index ${dq[0]} is outside the window: pop it from the front.`, "expire", view(i, { [dq[0]!]: "bad" }), { i }); dq.shift(); }
      if (i >= k - 1) { out.push(nums[dq[0]!]!); t.snap(`Window [${i - k + 1}..${i}] maximum is ${nums[dq[0]!]} (front of deque).`, "emit", view(i, { [dq[0]!]: "ok" }), { i, max: nums[dq[0]!]! }); }
    });
    t.snap(`Result: [${out.join(", ")}]. Each index entered and left the deque once.`, "emit", view(nums.length - 1), { out });
    return t.done(this.input);
  },
};

export const validParentheses: VizSpec = {
  id: "valid-parentheses", title: "Valid parentheses with a stack", input: { label: "brackets", value: "{[()]}(" },
  run(input) {
    const s = (input.replace(/[^()[\]{}]/g, "") || "{[()]}").slice(0, 16);
    const t = new Trace("Valid Parentheses", `
def is_valid(s):
    pairs = {')': '(', ']': '[', '}': '{'}
    stack = []
    for ch in s:                         # @loop
        if ch in pairs:                  # @close
            if not stack or stack.pop() != pairs[ch]:
                return False             # @fail
        else:
            stack.append(ch)             # @open
    return not stack                     # @end`, "O(n) time · O(n) space");
    const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    const st: string[] = [];
    const view = (i: number, tone?: Tone) => [chars(s, { name: "input", tones: tone ? { [i]: tone } : {}, ptrs: { i }, noIdx: true }), stack(st, { name: "stack", min: 3, label: "top ↑", keys: st.map((_, p) => "s" + p) })];
    t.snap("Every closing bracket must match the most recent unmatched opener. A stack remembers openers in order.", "loop", [chars(s, { name: "input", noIdx: true }), stack([], { name: "stack", min: 3 })], {});
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]!;
      if (pairs[ch]) {
        const top = st[st.length - 1];
        if (top !== pairs[ch]) {
          t.snap(top === undefined ? `'${ch}' arrives but the stack is empty: nothing to close. Invalid.` : `'${ch}' needs '${pairs[ch]}' but the top is '${top}'. Invalid.`, "fail", view(i, "bad"), { result: false });
          return t.done(this.input);
        }
        t.snap(`'${ch}' matches the top '${top}': pop.`, "close", view(i, "ok"), {});
        st.pop();
      } else {
        st.push(ch);
        t.snap(`'${ch}' opens a bracket: push.`, "open", view(i, "cur"), {});
      }
    }
    t.snap(st.length ? `End of input but ${st.length} bracket(s) are still open: ${st.join(" ")}. Invalid.` : "Stack is empty: every bracket was matched. Valid!", "end", [chars(s, { name: "input", noIdx: true }), stack(st, { name: "stack", min: 3 })], { result: st.length === 0 });
    return t.done(this.input);
  },
};

export const monotonicStack: VizSpec = {
  id: "monotonic-stack", title: "Daily temperatures — monotonic stack", input: { label: "temperatures", value: "73 74 75 71 69 72 76 73" },
  run(input) {
    const temps = parseNums(input, [73, 74, 75, 71, 69, 72, 76, 73], 12);
    const t = new Trace("Daily Temperatures", `
def daily_temperatures(temps):
    ans = [0] * len(temps)
    stack = []                            # @init
    for i, t in enumerate(temps):         # @loop
        while stack and temps[stack[-1]] < t:   # @while
            j = stack.pop()
            ans[j] = i - j                # @answer
        stack.append(i)                   # @push
    return ans`, "O(n) time · O(n) space");
    const ans = temps.map(() => 0);
    const st: number[] = [];
    const view = (i: number, tones: Record<number, Tone> = {}) => [
      arr(temps, { name: "temperatures", bars: true, tones, ptrs: { i } }),
      stack(st.map((j) => temps[j]!), { name: "stack of waiting days (index → temp)", dir: "h", keys: st.map((j) => "d" + j), label: `idx [${st.join(", ")}]` }),
      arr(ans, { name: "days to wait", noIdx: true }),
    ];
    t.snap("Days that have not yet seen a warmer day wait on a stack. A warmer day resolves every colder day on top of the stack.", "init", view(0), {});
    temps.forEach((x, i) => {
      t.snap(`Day ${i}: ${x}°.`, "loop", view(i, { [i]: "cur" }), { i });
      while (st.length && temps[st[st.length - 1]!]! < x) {
        const j = st.pop()!;
        ans[j] = i - j;
        t.snap(`${x}° is warmer than day ${j} (${temps[j]}°): it waited ${i} − ${j} = ${ans[j]} day(s).`, "answer", view(i, { [i]: "cur", [j]: "ok" }), { i, j });
      }
      st.push(i);
      t.snap(`Push day ${i} and wait for something warmer.`, "push", view(i, { [i]: "new" }), { i });
    });
    t.snap(`Days still on the stack never see a warmer day, so they stay 0. Result: [${ans.join(", ")}].`, "push", view(temps.length - 1), {});
    return t.done(this.input);
  },
};

export const binarySearch: VizSpec = {
  id: "binary-search", title: "Binary search", input: { label: "sorted nums ; target", value: "-1 0 3 5 9 12 20 31 ; 20" },
  run(input) {
    const [l = "", r = ""] = input.split(";");
    const nums = parseNums(l, [-1, 0, 3, 5, 9, 12, 20, 31], 16).sort((a, b) => a - b);
    const target = parseNum(r, 20);
    const t = new Trace("Binary search", `
def search(nums, target):
    lo, hi = 0, len(nums) - 1            # @init
    while lo <= hi:                      # @loop
        mid = (lo + hi) // 2             # @mid
        if nums[mid] == target:          # @eq
            return mid
        if nums[mid] < target:           # @lt
            lo = mid + 1
        else:                            # @gt
            hi = mid - 1
    return -1                            # @none`, "O(log n) time · O(1) space");
    let lo = 0, hi = nums.length - 1;
    const view = (mid: number | null, tones: Record<number, Tone> = {}) => arr(nums, { tones: { ...fill(nums.length, 0, lo - 1, "dim"), ...fill(nums.length, hi + 1, nums.length - 1, "dim"), ...tones }, ptrs: [{ n: "lo", i: lo }, { n: "hi", i: hi }, ...(mid === null ? [] : [{ n: "mid", i: mid, tone: "cmp" as Tone }])], ranges: lo <= hi ? [{ a: lo, b: hi, label: "search space", tone: "win" }] : [] });
    t.snap(`Looking for ${target}. The array is sorted, so each comparison can discard half of what is left.`, "init", [view(null)], { lo, hi });
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      t.snap(`mid = (${lo} + ${hi}) // 2 = ${mid}. nums[mid] = ${nums[mid]}.`, "mid", [view(mid, { [mid]: "cmp" })], { lo, hi, mid });
      if (nums[mid] === target) { t.snap(`${nums[mid]} == ${target}. Found at index ${mid}!`, "eq", [view(mid, { [mid]: "ok" })], { answer: mid }); return t.done(this.input); }
      if (nums[mid]! < target) { t.snap(`${nums[mid]} < ${target}: the target is in the right half. Discard indexes ${lo}..${mid}.`, "lt", [view(mid, { [mid]: "bad" })], { lo, hi, mid }); lo = mid + 1; }
      else { t.snap(`${nums[mid]} > ${target}: the target is in the left half. Discard indexes ${mid}..${hi}.`, "gt", [view(mid, { [mid]: "bad" })], { lo, hi, mid }); hi = mid - 1; }
    }
    t.snap(`lo > hi: the search space is empty. ${target} is not in the array, return -1.`, "none", [view(null)], { answer: -1 });
    return t.done(this.input);
  },
};

export const binarySearchAnswer: VizSpec = {
  id: "binary-search-answer", title: "Binary search on the answer (Koko eating bananas)", input: { label: "piles ; hours", value: "3 6 7 11 ; 8" },
  run(input) {
    const [l = "", r = ""] = input.split(";");
    const piles = parseNums(l, [3, 6, 7, 11], 8).map((p) => Math.min(30, Math.max(1, Math.round(p))));
    const h = Math.min(200, Math.max(piles.length, Math.round(parseNum(r, 8))));
    const t = new Trace("Koko Eating Bananas", `
def min_eating_speed(piles, h):
    lo, hi = 1, max(piles)                       # @init
    while lo < hi:                               # @loop
        k = (lo + hi) // 2                       # @mid
        hours = sum(ceil(p / k) for p in piles)  # @hours
        if hours <= h:                           # @ok
            hi = k
        else:                                    # @slow
            lo = k + 1
    return lo                                    # @done`, "O(n log max) time · O(1) space");
    let lo = 1, hi = Math.max(...piles);
    const speeds = Array.from({ length: hi }, (_, i) => i + 1);
    const view = (k: number | null, tones: Record<number, Tone> = {}) => [
      arr(speeds, { name: "candidate speeds (bananas / hour)", tones: { ...fill(speeds.length, 0, lo - 2, "dim"), ...fill(speeds.length, hi, speeds.length - 1, "dim"), ...tones }, ptrs: [{ n: "lo", i: lo - 1 }, { n: "hi", i: hi - 1 }, ...(k === null ? [] : [{ n: "k", i: k - 1, tone: "cmp" as Tone }])] }),
      arr(piles, { name: "piles", noIdx: false }),
    ];
    t.snap(`Find the slowest speed that still finishes ${piles.length} piles within ${h} hours. Feasibility is monotonic: if speed k works, every faster speed works.`, "init", view(null), { lo, hi, h });
    while (lo < hi) {
      const k = (lo + hi) >> 1;
      const per = piles.map((p) => Math.ceil(p / k));
      const hours = per.reduce((a, b) => a + b, 0);
      t.snap(`Try k = ${k}. Hours per pile: ${per.map((x, i) => `ceil(${piles[i]}/${k})=${x}`).join(", ")} → total ${hours}.`, "hours", view(k, { [k - 1]: "cmp" }), { k, hours, h });
      if (hours <= h) { t.snap(`${hours} <= ${h}: k = ${k} is fast enough. Keep it as a candidate and look for something slower: hi = ${k}.`, "ok", view(k, { [k - 1]: "ok" }), { k, hours }); hi = k; }
      else { t.snap(`${hours} > ${h}: too slow. The answer must be larger: lo = ${k + 1}.`, "slow", view(k, { [k - 1]: "bad" }), { k, hours }); lo = k + 1; }
    }
    t.snap(`lo == hi == ${lo}: the minimum speed is ${lo} bananas per hour.`, "done", view(null, { [lo - 1]: "ok" }), { answer: lo });
    return t.done(this.input);
  },
};

export const PATTERNS_VIZ = [twoPointersSum, rainWater, slidingWindowUnique, monotonicDeque, validParentheses, monotonicStack, binarySearch, binarySearchAnswer];
void mat;
