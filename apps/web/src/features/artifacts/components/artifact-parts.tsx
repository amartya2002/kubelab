import { BookOpen, ClipboardList, FileText, Gavel, NotebookPen, Sparkles } from "lucide-react";
import { Badge } from "@ui/ui/badge";
import type { ArtifactType } from "@/shared/api/types";

export const ARTIFACT_TYPES: { value: ArtifactType; label: string; icon: React.ReactNode }[] = [
  { value: "summary", label: "Summary", icon: <FileText /> },
  { value: "handoff", label: "Handoff", icon: <ClipboardList /> },
  { value: "decision", label: "Decision", icon: <Gavel /> },
  { value: "notes", label: "Notes", icon: <NotebookPen /> },
  { value: "report", label: "Report", icon: <BookOpen /> },
  { value: "custom", label: "Custom", icon: <Sparkles /> },
];

export const typeLabel = (t: string) => ARTIFACT_TYPES.find((x) => x.value === t)?.label ?? t;
export const TypeBadge = ({ type }: { type: string }) => <Badge variant="outline">{typeLabel(type)}</Badge>;
export const TypeIcon = ({ type }: { type: string }) => <span className="text-muted-foreground [&_svg]:size-4">{ARTIFACT_TYPES.find((x) => x.value === type)?.icon ?? <FileText />}</span>;
