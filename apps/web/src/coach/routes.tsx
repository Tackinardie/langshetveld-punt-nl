/** De routes van de coach-app (fase 2). De browser laadt deze code pas als iemand hier werkt (besluit CA2). */
import type { RouteObject } from "react-router";
import "../stijl/coach.css";
import "../stijl/coach-app.css";
import { CoachOmgeving } from "./Shell";
import { Volgt } from "./Volgt";
import { Start } from "./start/Start";

export const coachroutes: RouteObject[] = [
  {
    path: "/coach",
    element: <CoachOmgeving />,
    children: [
      { index: true, element: <Start /> },
      { path: "wedstrijden/*", element: <Volgt titel="Wedstrijden" tekst="Hier komen het programma, de selectie, de opstelling en het verslag." /> },
      { path: "trainingen/*", element: <Volgt titel="Trainingen" tekst="Hier komen de trainingskalender en de aanwezigheid." /> },
      { path: "team/*", element: <Volgt titel="Team" tekst="Hier komen de spelers van je team, met hun speeltijd en opkomst." /> },
      { path: "statistieken/*", element: <Volgt titel="Statistieken" tekst="Hier komen de speeltijd per speler en het teamdashboard." /> },
      { path: "*", element: <Volgt titel="Niet gevonden" tekst="Deze pagina bestaat niet (meer)." /> },
    ],
  },
];
