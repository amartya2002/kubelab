import { Braces, Check, Clipboard, FileUp, TriangleAlert } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { Button } from "@ui/ui/button";
import { PageContainer, PageHeader } from "@ui/ui/page-header";
import { Panel } from "@ui/ui/panel";
import { Textarea } from "@ui/ui/textarea";
import { ApiError, describeError } from "@/shared/api/client";
import { useAction } from "@/shared/lib/ui";
import { useWorkspace, useWorkspaceRead } from "@/shared/lib/workspace";

const starter = JSON.stringify({
  schemaVersion: "1.0.0",
  id: "networking-001",
  version: "1.0.0",
  title: "HTTP errors while Pods are Running",
  type: "troubleshooting",
  difficulty: "medium",
  description: "Users receive HTTP errors despite healthy-looking workloads.",
  tags: ["networking", "services", "troubleshooting"],
  collections: ["cka"],
  estimatedMinutes: 15,
  points: 100,
}, null, 2);

export function QuestionStudioPage() {
  const { id, api } = useWorkspace();
  const [source, setSource] = React.useState(starter);
  const [localError, setLocalError] = React.useState("");
  const [validation, setValidation] = React.useState<{ state: "checking" | "valid" | "invalid" | "error"; message: string }>({ state: "checking", message: "Checking package" });
  const schema = useWorkspaceRead(["question-schema"], (_client, signal) => api.questionSchema(signal));
  const { run, isBusy } = useAction();

  React.useEffect(() => {
    let pkg: unknown;
    try {
      pkg = JSON.parse(source) as unknown;
    } catch {
      setValidation({ state: "invalid", message: "Enter valid JSON." });
      return;
    }
    const controller = new AbortController();
    setValidation({ state: "checking", message: "Checking package" });
    const timer = window.setTimeout(() => {
      void api.validateQuestion(pkg, controller.signal).then(() => {
        setValidation({ state: "valid", message: "Package metadata is valid. Import will save it as an inert draft." });
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setValidation({ state: error instanceof ApiError && error.status === 422 ? "invalid" : "error", message: describeError(error) });
      });
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [api, source]);

  const importDraft = async () => {
    let pkg: unknown;
    try {
      pkg = JSON.parse(source) as unknown;
    } catch {
      setLocalError("Enter valid JSON before importing.");
      return;
    }
    setLocalError("");
    if (validation.state !== "valid") {
      setLocalError("Wait for package validation to pass before importing.");
      return;
    }
    const ok = await run(async () => { await api.importQuestion(pkg); }, "Question package imported as a draft", "import-question");
    if (ok) navigate(`/w/${id}/questions`);
  };

  const copyPrompt = async () => {
    if (!schema.data) return;
    const prompt = `Create one original Kubernetes learning question package for KubeLab. Return only one valid JSON object, with no Markdown fences. Do not copy or claim to reproduce real certification exam questions.\n\nCURRENT PACKAGE JSON SCHEMA (authoritative for the common metadata fields):\n${JSON.stringify(schema.data, null, 2)}\n\nFIELD GUIDANCE\n- Required: schemaVersion (use 1.0.0), id (unique lowercase kebab-case), version (semantic version), title, type, difficulty, description.\n- Optional common fields: tags (unique strings), collections (unique strings), estimatedMinutes (0–1440), points (0–100000).\n- Keep content original, technically correct, self-contained, and appropriate to the stated difficulty.\n- Use descriptive tags and collection names; do not assume a collection exists unless the author requests it.\n\nQUESTION TYPES\nTheory, interview, troubleshooting, implementation, configuration, debugging, architecture, security, optimization, production incident, multi-stage scenario, multiple-choice, command-based, and manifest-based. The current app stores the type as a string; specialized rendering is not yet implemented.\n\nVALIDATION AND EXECUTION\n- Current validation checks JSON syntax and common metadata semantics. Extension fields are stored as inert content; they are not a promise that a runner or validator supports them.\n- Do not include shell scripts, cluster-wide mutations, credentials, secrets, external URLs to fetch, or privileged workload instructions. Imported packages are never executed automatically.\n- If adding objectives, constraints, prerequisites, hints, solutions, requirements, setup, validation, cleanup, or references, keep each value as clear JSON data and do not make claims that depend on an unverified cluster setup.\n\nEXAMPLE PACKAGE SHAPE\n${source}`;
    await run(() => navigator.clipboard.writeText(prompt), "AI authoring prompt copied", "copy-question-prompt");
  };

  const valid = validation.state === "valid";
  const validationIcon = validation.state === "valid" ? <Check className="size-4 text-emerald-600" /> : validation.state === "checking" ? <span className="size-3 animate-pulse rounded-full bg-amber-500" /> : <TriangleAlert className="size-4 text-destructive" />;

  return (
    <PageContainer>
      <PageHeader title="Question Studio" eyebrow="Learn" description="Validate and import a versioned JSON package as a draft. Imported instructions and manifests remain inert." actions={<><Button variant="outline" disabled={!schema.data || isBusy("copy-question-prompt")} onClick={() => void copyPrompt()}><Clipboard /> Copy AI prompt</Button><Button onClick={() => void importDraft()} disabled={!valid} loading={isBusy("import-question")}><FileUp /> Import draft</Button></>} />
      <Panel className="p-4">
        <label htmlFor="question-package" className="mb-2 flex items-center gap-2 text-sm font-medium"><Braces className="size-4" /> Question package JSON</label>
        <Textarea id="question-package" value={source} onChange={(event) => { setSource(event.target.value); setLocalError(""); }} spellCheck={false} className="min-h-[34rem] resize-y font-mono text-xs leading-5" aria-describedby="question-package-validation" aria-invalid={validation.state === "invalid"} />
        <p id="question-package-validation" role="status" aria-live="polite" className={`mt-2 flex items-center gap-2 text-sm ${validation.state === "valid" ? "text-emerald-700" : validation.state === "checking" ? "text-muted-foreground" : "text-destructive"}`}>{validationIcon}{validation.message}</p>
        {localError && <p className="mt-1 text-sm text-destructive">{localError}</p>}
        {!!schema.error && <p className="mt-1 text-xs text-muted-foreground">The current JSON Schema could not be loaded. Package validation still runs on the server.</p>}
      </Panel>
    </PageContainer>
  );
}
