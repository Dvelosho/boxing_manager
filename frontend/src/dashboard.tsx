import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DashboardApp } from "./components/DashboardApp";
import "./styles/dashboard.css";

const rootEl = document.getElementById("react-dashboard-root");

if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <DashboardApp />
    </StrictMode>,
  );
}
