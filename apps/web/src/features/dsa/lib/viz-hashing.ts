import { arr, map, note, parseNum, parseNums, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { Tone } from "./viz-types";

const entriesOf = (m: Map<number, number>, tones: Record<string, Tone> = {}): ReturnType<typeof map> => map([...m.entries()].map(([k, v]) => [k, `index ${v}`] as [number, string]), { name: "Hash map  value → index", tones });

export const twoSum: VizSpec = {
  id: "two-sum", title: "Two Sum — one pass with a hash map", input: { label: "nums ; target", value: "2 7 11 15 ; 9" },
  run(input) {
    const [left = "", right = ""] = input.split(";");
    const nums = parseNums(left, [2, 7, 11, 15], 10);
    const target = parseNum(right, 9);
    const t = new Trace("Two Sum", `
def two_sum(nums, target):
    index_of = {}                      # @init
    for i, x in enumerate(nums):       # @loop
        need = target - x              # @need
        if need in index_of:           # @check
            return [index_of[need], i] # @found
        index_of[x] = i                # @store
    return []`, "O(n) time · O(n) space");
    const seen = new Map<number, number>();
    t.snap(`Looking for two numbers that add to **${target}**. We keep a map of every value we have passed and where it was.`.replace(/\*\*/g, ""), "init", [arr(nums, { name: "nums" }), entriesOf(seen)], { target });
    for (let i = 0; i < nums.length; i++) {
      const x = nums[i]!, need = target - x;
      t.snap(`Visit index ${i}, value ${x}. We need \`${target} - ${x} = ${need}\` to complete the pair.`, "need", [arr(nums, { name: "nums", tones: { [i]: "cur" }, ptrs: { i } }), entriesOf(seen)], { i, x, need });
      if (seen.has(need)) {
        const j = seen.get(need)!;
        t.snap(`${need} is in the map (stored at index ${j}). Pair found: indices [${j}, ${i}].`, "found", [arr(nums, { name: "nums", tones: { [i]: "ok", [j]: "ok" }, ptrs: { j, i } }), entriesOf(seen, { [need]: "ok" })], { answer: [j, i] });
        return t.done(this.input);
      }
      t.snap(`${need} is not in the map yet, so store ${x} → ${i} for later elements.`, "store", [arr(nums, { name: "nums", tones: { [i]: "cmp" }, ptrs: { i } }), entriesOf(new Map([...seen, [x, i]]), { [x]: "new" })], { i });
      seen.set(x, i);
    }
    t.snap("No pair adds up to the target.", "loop", [arr(nums, { name: "nums" }), entriesOf(seen), note("No solution", "bad")]);
    return t.done(this.input);
  },
};

export const longestConsecutive: VizSpec = {
  id: "longest-consecutive", title: "Longest Consecutive Sequence", input: { label: "nums", value: "100 4 200 1 3 2" },
  run(input) {
    const nums = parseNums(input, [100, 4, 200, 1, 3, 2], 12);
    const uniq = [...new Set(nums)];
    const set = new Set(uniq);
    const t = new Trace("Longest Consecutive Sequence", `
def longest_consecutive(nums):
    values = set(nums)                 # @set
    best = 0
    for x in values:                   # @loop
        if x - 1 in values:            # @skip
            continue
        length = 1                     # @start
        while x + length in values:    # @grow
            length += 1
        best = max(best, length)       # @best
    return best`, "O(n) time · O(n) space");
    let best = 0;
    const view = (tones: Record<number, Tone> = {}, extra: Record<string, number> = {}) => arr(uniq, { name: "values in the set", tones, ptrs: extra });
    t.snap("Put every number in a set so membership tests are O(1). Then only start counting at the beginning of a run.", "set", [view()], { best });
    uniq.forEach((x, i) => {
      if (set.has(x - 1)) {
        t.snap(`${x} has a predecessor ${x - 1} in the set, so it is NOT a run start. Skip it.`, "skip", [view({ [i]: "dim" })], { x, best });
        return;
      }
      t.snap(`${x - 1} is missing, so ${x} starts a run. Count upward.`, "start", [view({ [i]: "cur" })], { x, best });
      let len = 1;
      const tones: Record<number, Tone> = { [i]: "win" };
      while (set.has(x + len)) {
        tones[uniq.indexOf(x + len)] = "win";
        len++;
        t.snap(`${x + len - 1} is in the set: run length ${len}.`, "grow", [view({ ...tones })], { x, length: len, best });
      }
      best = Math.max(best, len);
      t.snap(`${x + len} is missing: run ends with length ${len}. Best so far ${best}.`, "best", [view(Object.fromEntries(Object.keys(tones).map((k) => [k, len === best ? "ok" : "vis"])) as Record<number, Tone>)], { x, length: len, best });
    });
    t.snap(`Answer: ${best}. Each element was touched at most twice, so total work is O(n).`, "best", [view()], { best });
    return t.done(this.input);
  },
};

export const subarraySumK: VizSpec = {
  id: "subarray-sum-k", title: "Subarray Sum Equals K — prefix sums + hash map", input: { label: "nums ; k", value: "1 2 3 -1 2 ; 3" },
  run(input) {
    const [left = "", right = ""] = input.split(";");
    const nums = parseNums(left, [1, 2, 3, -1, 2], 10);
    const k = parseNum(right, 3);
    const t = new Trace("Subarray Sum Equals K", `
def subarray_sum(nums, k):
    seen = {0: 1}                      # @init
    running = answer = 0
    for x in nums:                     # @loop
        running += x                   # @add
        answer += seen.get(running - k, 0)   # @count
        seen[running] = seen.get(running, 0) + 1   # @store
    return answer`, "O(n) time · O(n) space");
    const seen = new Map<number, number>([[0, 1]]);
    const m = (tones: Record<string, Tone> = {}) => map([...seen.entries()].map(([s, c]) => [s, `seen ${c}×`] as [number, string]), { name: "prefix sum → count", tones });
    let running = 0, answer = 0;
    t.snap(`Count subarrays with sum ${k}. Idea: sum(i..j) = prefix[j] − prefix[i−1]. Seed the map with the empty prefix 0.`, "init", [arr(nums, { name: "nums" }), m()], { answer });
    nums.forEach((x, i) => {
      running += x;
      t.snap(`Add ${x}: running prefix sum = ${running}.`, "add", [arr(nums, { name: "nums", tones: { [i]: "cur" }, ranges: [{ a: 0, b: i, label: "prefix", tone: "win" }] }), m()], { running, answer });
      const need = running - k;
      const hits = seen.get(need) ?? 0;
      answer += hits;
      t.snap(hits ? `Earlier prefix ${need} (= ${running} − ${k}) occurred ${hits}×: ${hits} subarray(s) ending here sum to ${k}.` : `No earlier prefix equals ${need} (= ${running} − ${k}), so nothing ends here.`, "count", [arr(nums, { name: "nums", tones: { [i]: hits ? "ok" : "cmp" }, ranges: [{ a: 0, b: i, label: "prefix", tone: "win" }] }), m(hits ? { [need]: "ok" } : {})], { running, need, answer });
      seen.set(running, (seen.get(running) ?? 0) + 1);
      t.snap(`Record prefix ${running}.`, "store", [arr(nums, { name: "nums", tones: { [i]: "vis" } }), m({ [running]: "new" })], { answer });
    });
    t.snap(`Done. ${answer} subarray(s) sum to ${k}.`, "loop", [arr(nums, { name: "nums" }), m()], { answer });
    return t.done(this.input);
  },
};

export const kadane: VizSpec = {
  id: "kadane", title: "Maximum Subarray — Kadane's algorithm", input: { label: "nums", value: "-2 1 -3 4 -1 2 1 -5 4" },
  run(input) {
    const nums = parseNums(input, [-2, 1, -3, 4, -1, 2, 1, -5, 4], 12);
    const t = new Trace("Maximum Subarray", `
def max_sub_array(nums):
    cur = best = nums[0]               # @init
    for x in nums[1:]:                 # @loop
        cur = max(x, cur + x)          # @step
        best = max(best, cur)          # @best
    return best`, "O(n) time · O(1) space");
    let cur = nums[0]!, best = cur, start = 0, bs = 0, be = 0;
    const view = (i: number, tones: Record<number, Tone> = {}) => arr(nums, { name: "nums", bars: true, tones, ptrs: { i }, ranges: [{ a: start, b: i, label: "current", tone: "win" }, ...(be >= bs ? [{ a: bs, b: be, label: "best", tone: "ok" as Tone }] : [])] });
    t.snap(`Start with the first element: cur = best = ${cur}. cur is the best subarray ENDING at the current index.`, "init", [view(0)], { cur, best });
    for (let i = 1; i < nums.length; i++) {
      const x = nums[i]!;
      const extend = cur + x;
      if (x > extend) { t.snap(`${x} alone beats extending (${cur} + ${x} = ${extend}). Restart the subarray at index ${i}.`, "step", [view(i, { [i]: "cmp" })], { cur, x }); start = i; cur = x; }
      else { t.snap(`Extending is at least as good: ${cur} + ${x} = ${extend}.`, "step", [view(i, { [i]: "cmp" })], { cur, x }); cur = extend; }
      if (cur > best) { best = cur; bs = start; be = i; }
      t.snap(`cur = ${cur}, best = ${best}.`, "best", [view(i, { [i]: cur === best ? "ok" : "cur" })], { cur, best });
    }
    t.snap(`Maximum subarray sum is ${best}, from index ${bs} to ${be}.`, "best", [view(nums.length - 1)], { best });
    return t.done(this.input);
  },
};

export const HASHING = [twoSum, longestConsecutive, subarraySumK, kadane];
