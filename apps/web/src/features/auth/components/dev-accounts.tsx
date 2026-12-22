import { Zap } from "lucide-react";
import { DEV_ACCOUNTS, devAccountsEnabled, type DevAccount } from "../lib/dev-accounts";

/** Dev-only box: one click fills the credentials and signs in (or creates the account on first run). */
export function DevAccounts({ onPick, busy }: { onPick: (account: DevAccount) => void; busy?: boolean }) {
  if (!devAccountsEnabled) return null;
  return (
    <div className="rounded-lg border border-dashed border-amber-500/60 bg-amber-500/5 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Zap className="size-3.5" /> Dev accounts (dev mode only)</div>
      <div className="flex flex-wrap gap-2">
        {DEV_ACCOUNTS.map((a) => (
          <button key={a.email} type="button" disabled={busy} onClick={() => onPick(a)} className="rounded-md border border-border bg-background px-3 py-1.5 text-left text-xs hover:bg-muted disabled:opacity-50">
            <span className="block font-semibold">{a.label}</span>
            <span className="block text-muted-foreground">{a.email}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
