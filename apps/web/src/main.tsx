import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./stijl/index.css";

const toon = (inhoud: ReactNode) => createRoot(document.getElementById("root")!).render(<StrictMode>{inhoud}</StrictMode>);

// Op "/" staat de website. Die laadt los van de app, zodat een bezoeker de beheermodule niet ophaalt.
if (window.location.pathname === "/") void import("./site/Site").then(({ Site }) => toon(<Site />));
else void import("./App").then(({ App }) => toon(<App />));
