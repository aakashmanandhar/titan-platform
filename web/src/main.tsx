import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { initPWA } from "./app/pwa";
import { initTheme } from "./app/theme";
import "./design/tokens.css";
import "./design/base.css";
import "./design/ui.css";
import "./design/web.css";
import "./design/mobile.css";
import { hydrate } from "./store/store";

initTheme();
initPWA();

// personal data is read from IndexedDB before the first render, so no screen flashes default values
hydrate().finally(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
