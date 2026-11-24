import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/index.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA: register service worker when available (ÉPICA 8 B.9)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void import("workbox-window")
      .then(({ Workbox }) => {
        const wb = new Workbox("/sw.js");
        wb.register().catch(() => {
          /* SW optional in dev */
        });
      })
      .catch(() => {
        /* workbox not critical for first paint */
      });
  });
}
