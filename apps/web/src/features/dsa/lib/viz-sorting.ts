import { arr, parseNums, Trace } from "./viz-trace";
import type { VizSpec } from "./viz-trace";
import type { Tone } from "./viz-types";

interface Item { v: number; k: number }
const bars = (items: Item[], tones: Record<number, Tone> = {}, ptrs: Record<string, number> = {}, extra: Partial<Parameters<typeof arr>[1]> = {}) =>
  arr(items.map((i) => i.v), { bars: true, keys: items.map((i) => i.k), tones, ptrs, ...extra });
const items = (n: number[]): Item[] => n.map((v, k) => ({ v, k }));
const done = (n: number, from = 0): Record<number, Tone> => Object.fromEntries(Array.from({ length: n - from }, (_, i) => [i + from, "ok" as Tone]));

export const bubbleSort: VizSpec = {
  id: "sort-bubble", title: "Bubble sort", input: { label: "Array", value: "6 3 8 2 9 1 5" },
  run(input) {
    const a = items(parseNums(input, [6, 3, 8, 2, 9, 1, 5], 12));
    const t = new Trace("Bubble sort", `
def bubble_sort(a):
    n = len(a)
    for end in range(n - 1, 0, -1):          # @pass
        swapped = False
        for i in range(end):                 # @inner
            if a[i] > a[i + 1]:              # @cmp
                a[i], a[i + 1] = a[i + 1], a[i]   # @swap
                swapped = True
        if not swapped:                      # @early
            break
    return a`, "O(n²) time · O(1) space · stable");
    t.snap("Bubble sort compares neighbours and swaps them when out of order. After each pass the largest remaining value has 'bubbled' to the end.", "pass", [bars(a)], { n: a.length });
    for (let end = a.length - 1; end > 0; end--) {
      let swapped = false;
      for (let i = 0; i < end; i++) {
        t.snap(`Compare \`a[${i}]=${a[i]!.v}\` with \`a[${i + 1}]=${a[i + 1]!.v}\`.`, "cmp", [bars(a, { ...done(a.length, end + 1), [i]: "cmp", [i + 1]: "cmp" }, { i, "i+1": i + 1 })], { end, i });
        if (a[i]!.v > a[i + 1]!.v) {
          [a[i], a[i + 1]] = [a[i + 1]!, a[i]!];
          swapped = true;
          t.snap(`${a[i + 1]!.v} > ${a[i]!.v}: swap them so the larger one moves right.`, "swap", [bars(a, { ...done(a.length, end + 1), [i]: "swap", [i + 1]: "swap" }, { i, "i+1": i + 1 })], { end, i });
        }
      }
      if (!swapped) { t.snap("A full pass with no swaps means the array is already sorted: stop early (best case O(n)).", "early", [bars(a, done(a.length))], { end }); return t.done(this.input); }
      t.snap(`Pass finished: position ${end} now holds its final value ${a[end]!.v}.`, "pass", [bars(a, done(a.length, end))], { end });
    }
    t.snap("Sorted.", "pass", [bars(a, done(a.length))]);
    return t.done(this.input);
  },
};

export const insertionSort: VizSpec = {
  id: "sort-insertion", title: "Insertion sort", input: { label: "Array", value: "5 2 9 1 6 3 8" },
  run(input) {
    const a = items(parseNums(input, [5, 2, 9, 1, 6, 3, 8], 12));
    const t = new Trace("Insertion sort", `
def insertion_sort(a):
    for i in range(1, len(a)):        # @outer
        key = a[i]                    # @key
        j = i - 1
        while j >= 0 and a[j] > key:  # @while
            a[j + 1] = a[j]           # @shift
            j -= 1
        a[j + 1] = key                # @place
    return a`, "O(n²) worst · O(n) when nearly sorted · O(1) space");
    t.snap("Insertion sort grows a sorted prefix. Each new element is slid left into its correct place, like sorting playing cards in your hand.", "outer", [bars(a, done(1))]);
    for (let i = 1; i < a.length; i++) {
      const key = a[i]!;
      t.snap(`Take \`key = ${key.v}\` from index ${i}.`, "key", [bars(a, { ...done(i), [i]: "cur" }, { i })], { i, key: key.v });
      let j = i - 1;
      while (j >= 0 && a[j]!.v > key.v) {
        t.snap(`${a[j]!.v} > ${key.v}, so shift ${a[j]!.v} one step right.`, "shift", [bars(a, { ...done(i), [j]: "cmp", [j + 1]: "cur" }, { j, key: j + 1 })], { i, j, key: key.v });
        [a[j + 1], a[j]] = [a[j]!, a[j + 1]!];
        j--;
      }
      t.snap(`Insert ${key.v} at index ${j + 1}. Prefix of length ${i + 1} is sorted.`, "place", [bars(a, done(i + 1), { placed: j + 1 })], { i });
    }
    return t.done(this.input);
  },
};

export const selectionSort: VizSpec = {
  id: "sort-selection", title: "Selection sort", input: { label: "Array", value: "64 25 12 22 11 90" },
  run(input) {
    const a = items(parseNums(input, [64, 25, 12, 22, 11, 90], 12));
    const t = new Trace("Selection sort", `
def selection_sort(a):
    for i in range(len(a)):             # @outer
        m = i
        for j in range(i + 1, len(a)):  # @scan
            if a[j] < a[m]:             # @cmp
                m = j
        a[i], a[m] = a[m], a[i]         # @swap
    return a`, "O(n²) always · O(1) space · at most n swaps");
    t.snap("Selection sort repeatedly selects the minimum of the unsorted part and swaps it into the next slot. Few writes, but always n² comparisons.", "outer", [bars(a)]);
    for (let i = 0; i < a.length; i++) {
      let m = i;
      for (let j = i + 1; j < a.length; j++) {
        t.snap(`Is \`a[${j}]=${a[j]!.v}\` smaller than the current minimum \`a[${m}]=${a[m]!.v}\`?`, "cmp", [bars(a, { ...done(i), [m]: "hot", [j]: "cmp" }, { i, m, j })], { i, m, j });
        if (a[j]!.v < a[m]!.v) m = j;
      }
      [a[i], a[m]] = [a[m]!, a[i]!];
      t.snap(`Minimum is ${a[i]!.v}: swap it into position ${i}.`, "swap", [bars(a, done(i + 1))], { i });
    }
    return t.done(this.input);
  },
};

export const mergeSort: VizSpec = {
  id: "sort-merge", title: "Merge sort", input: { label: "Array", value: "6 3 8 1 7 2 5 4" },
  run(input) {
    const a = items(parseNums(input, [6, 3, 8, 1, 7, 2, 5, 4], 12));
    const t = new Trace("Merge sort", `
def merge_sort(a, lo, hi):
    if hi - lo <= 1:                    # @base
        return
    mid = (lo + hi) // 2                # @split
    merge_sort(a, lo, mid)              # @left
    merge_sort(a, mid, hi)              # @right
    merge(a, lo, mid, hi)               # @merge

def merge(a, lo, mid, hi):
    left, right = a[lo:mid], a[mid:hi]
    i = j = 0
    for k in range(lo, hi):
        if j >= len(right) or (i < len(left) and left[i] <= right[j]):
            a[k] = left[i]; i += 1      # @takeL
        else:
            a[k] = right[j]; j += 1     # @takeR`, "O(n log n) always · O(n) space · stable");
    t.snap("Divide and conquer: split in half, sort each half recursively, then merge two sorted halves by repeatedly taking the smaller front element.", "split", [bars(a)]);
    const rec = (lo: number, hi: number, depth: number) => {
      if (hi - lo <= 1) return;
      const mid = (lo + hi) >> 1;
      const range = (label: string, tone: Tone) => [{ a: lo, b: hi - 1, label, tone }];
      t.snap(`Split [${lo}, ${hi}) at ${mid}: left [${lo}, ${mid}) and right [${mid}, ${hi}). Depth ${depth}.`, "split", [bars(a, {}, {}, { ranges: range(`sort ${lo}..${hi - 1}`, "win") })], { lo, mid, hi });
      rec(lo, mid, depth + 1);
      rec(mid, hi, depth + 1);
      const left = a.slice(lo, mid), right = a.slice(mid, hi);
      const taken: Item[] = [];
      let i = 0, j = 0;
      // Display stays a permutation (taken + remaining left + remaining right) so every bar keeps one identity.
      const show = (extra: Record<number, Tone>) => {
        const view = [...a.slice(0, lo), ...taken, ...left.slice(i), ...right.slice(j), ...a.slice(hi)];
        return bars(view, extra, {}, { ranges: range(`merge ${lo}..${hi - 1}`, "ok") });
      };
      for (let k = lo; k < hi; k++) {
        const takeL = j >= right.length || (i < left.length && left[i]!.v <= right[j]!.v);
        const pick = takeL ? left[i]! : right[j]!;
        const fl = left[i] ? `${left[i]!.v}` : "∅", fr = right[j] ? `${right[j]!.v}` : "∅";
        t.snap(takeL ? `Compare fronts ${fl} (left) and ${fr} (right): take ${pick.v} from the left.` : `Compare fronts ${fl} (left) and ${fr} (right): take ${pick.v} from the right.`, takeL ? "takeL" : "takeR", [show({ [lo + taken.length]: "cmp" })], { k });
        taken.push(pick);
        if (takeL) i++; else j++;
        t.snap(`Write ${pick.v} to index ${k}.`, takeL ? "takeL" : "takeR", [show({ [k]: "ok" })], { k });
      }
      for (let k = 0; k < taken.length; k++) a[lo + k] = taken[k]!;
    };
    rec(0, a.length, 0);
    t.snap("Sorted. Every level of recursion does O(n) merging work and there are log n levels.", "merge", [bars(a, done(a.length))]);
    return t.done(this.input);
  },
};

export const quickSort: VizSpec = {
  id: "sort-quick", title: "Quick sort (Lomuto partition)", input: { label: "Array", value: "7 2 9 4 3 8 1 6" },
  run(input) {
    const a = items(parseNums(input, [7, 2, 9, 4, 3, 8, 1, 6], 12));
    const t = new Trace("Quick sort", `
def quick_sort(a, lo, hi):
    if lo >= hi:                      # @base
        return
    pivot = a[hi]                     # @pivot
    i = lo
    for j in range(lo, hi):           # @scan
        if a[j] < pivot:              # @cmp
            a[i], a[j] = a[j], a[i]   # @swap
            i += 1
    a[i], a[hi] = a[hi], a[i]         # @place
    quick_sort(a, lo, i - 1)          # @left
    quick_sort(a, i + 1, hi)          # @right`, "O(n log n) average · O(n²) worst · O(log n) stack");
    t.snap("Quick sort picks a pivot, partitions so smaller values are left and larger are right, then sorts each side. The pivot lands in its final position.", "pivot", [bars(a)]);
    const finals = new Set<number>();
    const tones = (extra: Record<number, Tone> = {}) => ({ ...Object.fromEntries([...finals].map((i) => [i, "ok" as Tone])), ...extra });
    const rec = (lo: number, hi: number) => {
      if (lo > hi) return;
      if (lo === hi) { finals.add(lo); return; }
      const pivot = a[hi]!;
      let i = lo;
      t.snap(`Partition [${lo}..${hi}] with pivot ${pivot.v} (last element).`, "pivot", [bars(a, tones({ [hi]: "hot" }), { lo, hi }, { ranges: [{ a: lo, b: hi, label: "partition", tone: "win" }] })], { pivot: pivot.v });
      for (let j = lo; j < hi; j++) {
        t.snap(`Is ${a[j]!.v} < pivot ${pivot.v}?`, "cmp", [bars(a, tones({ [hi]: "hot", [j]: "cmp", [i]: "cur" }), { i, j })], { i, j });
        if (a[j]!.v < pivot.v) {
          [a[i], a[j]] = [a[j]!, a[i]!];
          t.snap(`Yes: swap into the 'smaller' zone at index ${i}.`, "swap", [bars(a, tones({ [hi]: "hot", [i]: "swap", [j]: "swap" }), { i, j })], { i, j });
          i++;
        }
      }
      [a[i], a[hi]] = [a[hi]!, a[i]!];
      finals.add(i);
      t.snap(`Place the pivot at index ${i}: everything left is smaller, everything right is larger.`, "place", [bars(a, tones(), { pivot: i })], { i });
      rec(lo, i - 1);
      rec(i + 1, hi);
    };
    rec(0, a.length - 1);
    t.snap("Sorted.", "right", [bars(a, done(a.length))]);
    return t.done(this.input);
  },
};

export const SORTING = [bubbleSort, insertionSort, selectionSort, mergeSort, quickSort];
