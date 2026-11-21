import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BoxerProfileApp } from "./components/BoxerProfileApp";
import "./styles/boxer-profile.css";

const rootEl = document.getElementById("react-boxer-profile-root");

if (rootEl) {
  const rawId = rootEl.dataset.boxerId;
  const boxerId = rawId ? Number.parseInt(rawId, 10) : NaN;
  if (Number.isFinite(boxerId)) {
    createRoot(rootEl).render(
      <StrictMode>
        <BoxerProfileApp boxerId={boxerId} />
      </StrictMode>,
    );
  } else {
    rootEl.textContent = "Boxer ID inválido.";
  }
}
