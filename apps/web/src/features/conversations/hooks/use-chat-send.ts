import * as React from "react";
import { toast } from "sonner";
import { navigate } from "@ui/lib/router";
import { describeError } from "@/shared/api/client";
import type { Employee, Message } from "@/shared/api/types";
import { useWorkspace } from "@/shared/lib/workspace";
import { SLASH_TEMPLATES, resolveMentions } from "../components/composer";

function commandMeta(message: Message): { navigateTo?: string; download?: string; filename?: string; command?: string; template?: string } {
  return (message.metadata ?? {}) as { navigateTo?: string; download?: string; filename?: string; command?: string; template?: string };
}

function download(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "conversation.md";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ChatSendOptions {
  /** Called for draft slash commands (/summary, /handoff, ...) so the caller opens the artifact editor. Omit to run them through the backend instead. */
  onArtifact?: (template: string) => void;
}

/** Single send path for main chat and quick chat. Resolves @mentions, posts the turn, appends the echo. */
export function useChatSend(conversationId: string, employees: Map<string, Employee>, add: (m: Message) => void, reload: () => void, opts?: ChatSendOptions) {
  const { id, api } = useWorkspace();
  const onArtifact = opts?.onArtifact;
  const send = React.useCallback(async (text: string) => {
    try {
      const mentions = resolveMentions(text, [...employees.values()]);
      const turn = await api.sendMessage(conversationId, text, mentions.length ? mentions : undefined);
      add(turn.message);
      const meta = commandMeta(turn.message);
      if (meta.navigateTo) {
        navigate(`/w/${id}/conversations/${meta.navigateTo}`);
      }
      if (typeof meta.download === "string") {
        download(meta.filename ?? "conversation.md", meta.download);
      }
      if (meta.command === "artifact" && !onArtifact) {
        toast.info("Draft is writing — open this chat in full to review it in Artifacts.");
      }
      reload();
    } catch (e) {
      toast.error(describeError(e));
      throw e;
    }
  }, [api, conversationId, employees, add, reload, id, onArtifact]);

  const handleSlash = React.useCallback((cmd: string) => {
    const template = SLASH_TEMPLATES[cmd.trim().toLowerCase()];
    if (template && onArtifact) {
      onArtifact(template);
      return;
    }
    // Everything else runs through the backend: local commands are answered
    // from the database with no AI call, /compact burns a turn.
    void send(cmd);
  }, [send, onArtifact]);

  return { send, handleSlash };
}
