/** Saves text as a file in the browser. */
export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** The recovery-codes file: named for the product and account, with a note on how to keep it. */
export function recoveryCodesFile(account: string | null, codes: string[]) {
  const slug = (account ?? "account").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "account";
  const date = new Date().toISOString().slice(0, 10);
  return {
    filename: `pulse-recovery-codes-${slug}-${date}.txt`,
    text: `Pulse recovery codes${account ? ` for ${account}` : ""}\nCreated ${date}\n\nEach code works once. Keep this file somewhere safe and private.\n\n${codes.join("\n")}\n`,
  };
}
