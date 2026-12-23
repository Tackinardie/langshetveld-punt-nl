/** De routes van de coach-app (fase 2). De browser laadt deze code pas als iemand hier werkt (besluit CA2). */
import { Navigate, type RouteObject } from "react-router";
import "../stijl/coach.css";
import "../stijl/coach-app.css";
import { CoachOmgeving } from "./Shell";
import { Volgt } from "./Volgt";
import { Start } from "./start/Start";
import { Programma } from "./wedstrijden/Programma";
import { Opstelling } from "./wedstrijden/Opstelling";
import { Selectie } from "./wedstrijden/Selectie";
import { Wedstrijd } from "./wedstrijden/Wedstrijd";
import { WedstrijdPaneel } from "./wedstrijden/WedstrijdPaneel";

export const coachroutes: RouteObject[] = [
  {
    path: "/coach",
    element: <CoachOmgeving />,
    children: [
      { index: true, element: <Start /> },
      {
        path: "wedstrijden",
        element: <Programma />,
        children: [
          { path: "nieuw", element: <WedstrijdPaneel /> },
          { path: ":wedstrijdId/wijzigen", element: <WedstrijdPaneel /> },
        ],
      },
      {
        path: "wedstrijden/:wedstrijdId",
        element: <Wedstrijd />,
        children: [
          { index: true, element: <Navigate to="selectie" replace /> },
          { path: "selectie", element: <Selectie /> },
          { path: "opstelling", element: <Opstelling /> },
        ],
      },
      { path: "wedstrijden/:wedstrijdId/verloop", element: <Volgt titel="Verloop invullen" tekst="Hier vul je straks na afloop de doelpunten, wissels en kaarten in." /> },
      { path: "trainingen/*", element: <Volgt titel="Trainingen" tekst="Hier komen de trainingskalender en de aanwezigheid." /> },
      { path: "team/*", element: <Volgt titel="Team" tekst="Hier komen de spelers van je team, met hun speeltijd en opkomst." /> },
      { path: "statistieken/*", element: <Volgt titel="Statistieken" tekst="Hier komen de speeltijd per speler en het teamdashboard." /> },
      { path: "*", element: <Volgt titel="Niet gevonden" tekst="Deze pagina bestaat niet (meer)." /> },
    ],
  },
];
