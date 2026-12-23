import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { vangInstallatievraag } from "./sessie/installatie";
import { herlaadBijOudeCode } from "./sessie/versie";
import "./stijl/index.css";

vangInstallatievraag();
herlaadBijOudeCode();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
