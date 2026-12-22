import type { KubeLabQuestion } from "@/shared/api/relay";
import type { WorkspaceApi } from "@/shared/api/relay";

/** The list endpoint caps pages at 200; read every page so totals stay right as the library grows. */
export async function allQuestions(api: WorkspaceApi, signal?: AbortSignal): Promise<KubeLabQuestion[]> {
  const out: KubeLabQuestion[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = await api.questions({ limit: 200, offset });
    out.push(...page.items);
    if (signal?.aborted || page.items.length < 200 || out.length >= page.total) return out;
  }
}

/** Tracks for the question library, keyed by collection. */
export const QUESTION_TRACKS: { id: string; label: string; emoji: string }[] = [
  { id: "cka", label: "CKA", emoji: "☸️" },
  { id: "ckad", label: "CKAD", emoji: "🧑‍💻" },
  { id: "cks", label: "CKS / Security", emoji: "🔐" },
  { id: "interview", label: "Interview", emoji: "🎤" },
  { id: "production-troubleshooting", label: "Production troubleshooting", emoji: "🚨" },
  { id: "http-errors-502-503-504", label: "HTTP 5xx", emoji: "🌐" },
  { id: "devops-docker", label: "Docker", emoji: "🐳" },
  { id: "devops-linux", label: "Linux & networking", emoji: "🐧" },
  { id: "devops-terraform", label: "Terraform", emoji: "🏗️" },
  { id: "devops-cicd", label: "CI/CD", emoji: "🔁" },
  { id: "devops-gitops", label: "GitOps & Helm", emoji: "🐙" },
  { id: "devops-observability", label: "Observability & SRE", emoji: "📈" },
  { id: "aws", label: "AWS / EKS", emoji: "☁️" },
];

export const questionXP = 25;
