import { Radio, Building2, Sparkles } from "lucide-react";
import * as React from "react";
import { navigate } from "@ui/lib/router";
import { AuthFrame } from "@ui/ui/auth-frame";
import { AuthCard } from "@ui/ui/auth-shell";
import { Banner } from "@ui/ui/banner";
import { Button } from "@ui/ui/button";
import { Input } from "@ui/ui/input";
import { Textarea } from "@ui/ui/textarea";
import { ApiError, describeError } from "@/shared/api/client";
import * as relay from "@/shared/api/relay";
import { Labeled } from "@/shared/components/labeled";
import { useSession } from "@/shared/lib/session";

/** Creates a workspace (a company) and opens it. */
export function OnboardingPage() {
  const { refresh, state } = useSession();
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const fields = error instanceof ApiError ? error.fieldErrors : {};
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const workspace = await relay.app.createWorkspace({ name, description });
      await refresh();
      navigate(`/w/${workspace.id}/home`, { replace: true });
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  const existing = state.status === "ready" ? state.workspaces[0] : undefined;
  return (
    <AuthFrame name="KubeLab" mark={Radio} headline="Create your workspace" tagline="Keep your questions and practice sessions together." points={[{ icon: Building2, title: "Organize your practice", text: "Use a workspace for your learning goals." }, { icon: Sparkles, title: "Start with your own questions", text: "Import content in Question Studio when you are ready." }]}>
      <AuthCard title="Create a workspace" description="A workspace holds your KubeLab questions and practice sessions.">
        <form onSubmit={submit} className="grid gap-4">
          {error != null && Object.keys(fields).length === 0 && <Banner tone="danger" title="Could not create the workspace" description={describeError(error)} />}
          <Labeled label="Workspace name" htmlFor="ws-name" error={fields.name}><Input id="ws-name" required value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Labeled>
          <Labeled label="Description" htmlFor="ws-desc" error={fields.description}><Textarea id="ws-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Labeled>
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>Create workspace</Button>
            {existing && <Button type="button" variant="outline" onClick={() => navigate(`/w/${existing.id}/home`)}>Cancel</Button>}
          </div>
        </form>
      </AuthCard>
    </AuthFrame>
  );
}
