import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import * as React from "react";
import { Button } from "@ui/ui/button";
import { cn } from "@ui/lib/utils";

export interface QuizQuestion { q: string; options: string[]; answer: number; why: string }

/** Multiple-choice quiz with instant feedback and an explanation per question. Reports the final score once. */
export function Quiz({ questions, bestScore, onFinish }: { questions: QuizQuestion[]; bestScore?: number; onFinish: (score: number) => void }) {
  const [index, setIndex] = React.useState(0);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [correct, setCorrect] = React.useState(0);
  const [done, setDone] = React.useState(false);
  const current = questions[index];
  const reset = () => { setIndex(0); setPicked(null); setCorrect(0); setDone(false); };
  if (questions.length === 0) return null;
  if (done) {
    const score = Math.round((correct / questions.length) * 100);
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="text-5xl">{score === 100 ? "🏆" : score >= 60 ? "🎯" : "📚"}</div>
        <div className="text-2xl font-bold">{score}%</div>
        <p className="text-sm text-muted-foreground">{correct} of {questions.length} correct. {score >= 60 ? "Passed — XP awarded on your first pass." : "Score 60% or more to pass and earn XP."}</p>
        {bestScore !== undefined && bestScore > 0 && <p className="text-xs text-muted-foreground">Best score: {Math.max(bestScore, score)}%</p>}
        <Button variant="outline" onClick={reset}><RotateCcw /> Try again</Button>
      </div>
    );
  }
  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === current!.answer) setCorrect((c) => c + 1);
  };
  const next = () => {
    if (index + 1 >= questions.length) {
      const finalCorrect = correct;
      setDone(true);
      onFinish(Math.round((finalCorrect / questions.length) * 100));
      return;
    }
    setIndex(index + 1);
    setPicked(null);
  };
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        {questions.map((_, i) => <div key={i} className={cn("h-1.5 flex-1 rounded-full", i < index ? "bg-brand" : i === index ? "bg-brand/50" : "bg-muted")} />)}
      </div>
      <p className="text-xs text-muted-foreground">Question {index + 1} of {questions.length}</p>
      <h3 className="mt-1 font-medium">{current!.q}</h3>
      <div className="mt-3 grid gap-2">
        {current!.options.map((opt, i) => {
          const isAnswer = i === current!.answer;
          const state = picked === null ? "idle" : isAnswer ? "right" : picked === i ? "wrong" : "dim";
          return (
            <button key={i} type="button" onClick={() => choose(i)} disabled={picked !== null}
              className={cn("flex items-start gap-2 rounded-md border px-3 py-2 text-left text-sm transition-all",
                state === "idle" && "border-border hover:border-brand hover:bg-accent/40",
                state === "right" && "border-emerald-500 bg-emerald-500/10",
                state === "wrong" && "animate-[kl-shake_.3s] border-rose-500 bg-rose-500/10",
                state === "dim" && "border-border opacity-60")}>
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[11px]">{String.fromCharCode(65 + i)}</span>
              <span className="flex-1">{opt}</span>
              {state === "right" && <CheckCircle2 className="size-4 text-emerald-600" />}
              {state === "wrong" && <XCircle className="size-4 text-rose-600" />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className={cn("mt-3 rounded-md border-l-4 p-3 text-sm", picked === current!.answer ? "border-emerald-500 bg-emerald-500/5" : "border-rose-500 bg-rose-500/5")}>
          <strong>{picked === current!.answer ? "Correct. " : "Not quite. "}</strong>{current!.why}
        </div>
      )}
      <div className="mt-4 flex justify-end"><Button disabled={picked === null} onClick={next}>{index + 1 >= questions.length ? "Finish" : "Next"}</Button></div>
      <style>{`@keyframes kl-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}`}</style>
    </div>
  );
}
