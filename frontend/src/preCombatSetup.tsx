import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PreCombatSetupApp } from "./components/PreCombatSetupApp";
import "./styles/precombat.css";

const rootEl = document.getElementById("react-precombat-root");

if (rootEl) {
  const rawId = rootEl.dataset.matchId;
  const matchId = rawId ? Number.parseInt(rawId, 10) : NaN;
  if (Number.isFinite(matchId)) {
    createRoot(rootEl).render(
      <StrictMode>
        <PreCombatSetupApp matchId={matchId} />
      </StrictMode>,
    );
  } else {
    rootEl.textContent = "Match ID inválido.";
  }
}
