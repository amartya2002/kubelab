import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { describeError } from "@/shared/api/client";
import type { LearningAction, LearningKind, LearningProgress, LearningSummary } from "@/shared/api/relay";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";
import { celebrate } from "../components/celebrate";

const EMPTY: LearningSummary = { items: [], days: [], recent: [], stats: { xp: 0, level: 1, levelFloor: 0, nextLevelXp: 100, streak: 0, longestStreak: 0, completed: {} } };

export const progressKey = (kind: LearningKind, id: string) => `${kind}:${id}`;

/** Study progress for the signed-in user, plus a recorder that awards XP and celebrates level-ups. */
export function useLearning() {
  const { id, api } = useWorkspace();
  const client = useQueryClient();
  const read = useWorkspaceRead(["learning"], (a, signal) => a.learning(signal));
  const data = read.data ?? EMPTY;
  const byKey = React.useMemo(() => {
    const map = new Map<string, LearningProgress>();
    for (const item of data.items) map.set(progressKey(item.itemKind, item.itemId), item);
    return map;
  }, [data.items]);

  const record = React.useCallback(async (kind: LearningKind, itemId: string, action: LearningAction, score?: number) => {
    const before = data.stats.level;
    try {
      const next = await api.recordLearning({ kind, itemId, action, score });
      client.setQueryData(["w", id, "learning"], next);
      const xp = next.awardedXp ?? 0;
      if (next.stats.level > before) celebrate({ title: `Level ${next.stats.level}!`, subtitle: `You reached level ${next.stats.level}. Keep the streak alive.` });
      else if (xp > 0) toast.success(`+${xp} XP`, { description: action === "quiz" ? `Quiz passed with ${score}%` : "Marked as done" });
      return next;
    } catch (error) {
      toast.error(describeError(error));
      return null;
    }
  }, [api, client, id, data.stats.level]);

  const get = React.useCallback((kind: LearningKind, itemId: string) => byKey.get(progressKey(kind, itemId)), [byKey]);
  const isDone = React.useCallback((kind: LearningKind, itemId: string) => byKey.get(progressKey(kind, itemId))?.completed === 1, [byKey]);
  const isSaved = React.useCallback((kind: LearningKind, itemId: string) => byKey.get(progressKey(kind, itemId))?.bookmarked === 1, [byKey]);
  return { data, loading: read.loading && !read.data, error: read.error, reload: read.reload, record, get, isDone, isSaved };
}

export interface Badge { id: string; title: string; description: string; icon: string; earned: boolean; progress: number; goal: number }

/** Badges are derived from stats, so they never drift from the recorded progress. */
export function badges(summary: LearningSummary, totals: { dsa: number; sysdesign: number }): Badge[] {
  const done = summary.stats.completed;
  const q = done.question ?? 0, d = done.dsa ?? 0, s = done.sysdesign ?? 0, p = done.problem ?? 0;
  const quizzes = summary.items.filter((i) => i.bestScore >= 60).length;
  const perfect = summary.items.filter((i) => i.bestScore === 100).length;
  const make = (id: string, title: string, description: string, icon: string, value: number, goal: number): Badge => ({ id, title, description, icon, earned: value >= goal, progress: Math.min(value, goal), goal });
  return [
    make("first-blood", "First fix", "Solve your first question", "🩹", q, 1),
    make("troubleshooter", "Troubleshooter", "Solve 10 questions", "🔧", q, 10),
    make("sre", "On-call ready", "Solve 50 questions", "🚨", q, 50),
    make("kube-master", "Kube master", "Solve 150 questions", "☸️", q, 150),
    make("algo-starter", "Algorithm apprentice", "Finish 3 DSA topics", "🧩", d, 3),
    make("algo-master", "Pattern master", "Finish every DSA topic", "🧠", d, totals.dsa),
    make("solver-1", "First solve", "Solve your first coding problem", "💡", p, 1),
    make("solver-10", "Warmed up", "Solve 10 coding problems", "⌨️", p, 10),
    make("solver-50", "Problem crusher", "Solve 50 coding problems", "⚔️", p, 50),
    make("solver-100", "Interview ready", "Solve 100 coding problems", "🎯", p, 100),
    make("architect-1", "Whiteboard warrior", "Finish 3 system design topics", "📐", s, 3),
    make("architect-2", "Principal architect", "Finish every system design topic", "🏛️", s, totals.sysdesign),
    make("quiz-5", "Quiz whiz", "Pass 5 quizzes", "✅", quizzes, 5),
    make("perfect", "Flawless", "Score 100% on 3 quizzes", "💯", perfect, 3),
    make("streak-3", "Warming up", "3-day streak", "🔥", summary.stats.longestStreak, 3),
    make("streak-7", "Week of fire", "7-day streak", "🌋", summary.stats.longestStreak, 7),
    make("streak-30", "Unstoppable", "30-day streak", "🏆", summary.stats.longestStreak, 30),
    make("level-5", "Level 5", "Reach level 5", "⭐", summary.stats.level, 5),
    make("level-10", "Level 10", "Reach level 10", "🌟", summary.stats.level, 10),
  ];
}

const TITLES = ["Pod", "Container wrangler", "Deployment driver", "Service mesher", "Cluster operator", "Platform engineer", "SRE", "Staff engineer", "Principal engineer", "Distinguished engineer"];
export const levelTitle = (level: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))]!;

/** XP earned today (UTC, to match the server's day buckets). */
export function todayXP(summary: LearningSummary) {
  const today = new Date().toISOString().slice(0, 10);
  return summary.days.find((d) => d.day === today)?.xp ?? 0;
}
