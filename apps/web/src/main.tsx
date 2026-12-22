import * as React from "react";
import { createRoot } from "react-dom/client";
import { installPressFeedback } from "@ui/lib/press-feedback";
import { App } from "./app";
import { loadLookStyles } from "@ui/lib/look-styles";
import { initErrorReporting } from "@/shared/lib/observability";
import { installDomMutationGuard } from "@/shared/lib/dom-guard";
import { installReporters } from "@/shared/lib/reporters";
import { startVitals } from "@/shared/lib/vitals";
import "./index.css";

// Before the first render, so a boot failure is reported too.
installDomMutationGuard();
initErrorReporting();
installReporters();
startVitals();
installPressFeedback();

// A caught error reaches the reporters through the boundary that caught it; React's own console copy is switched off.
const silent = () => {};
// The pre-paint script already set the look; its stylesheet arrives before the first render, so nothing flashes.
void loadLookStyles(document.documentElement.dataset.look).then(() => {
  createRoot(document.getElementById("root")!, { onCaughtError: silent }).render(<React.StrictMode><App /></React.StrictMode>);
});
