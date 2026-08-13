import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TOOLTIP_DELAY_MS } from "@/lib/tooltipPolicy";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <TooltipProvider delayDuration={TOOLTIP_DELAY_MS}>
        <App />
      </TooltipProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
