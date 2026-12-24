/** De routes van de coach-app (fase 2). De browser laadt deze code pas als iemand hier werkt (besluit CA2). */
import { Navigate, type RouteObject } from "react-router";
import "../stijl/coach.css";
import "../stijl/coach-app.css";
import { CoachOmgeving } from "./Shell";
import { Volgt } from "./Volgt";
import { Start } from "./start/Start";
import { Dashboard } from "./statistieken/Dashboard";
import { Speeltijd } from "./statistieken/Speeltijd";
import { Statistieken } from "./statistieken/Statistieken";
import { Speler } from "./team/Speler";
import { Team } from "./team/Team";
import { AanwezigheidPagina } from "./trainingen/AanwezigheidPagina";
import { Kalender } from "./trainingen/Kalender";
import { TrainingPaneel } from "./trainingen/TrainingPaneel";
import { Verloop } from "./verloop/Verloop";
import { Verslag } from "./verloop/Verslag";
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
      { path: "wedstrijden/:wedstrijdId/verloop", element: <Verloop /> },
      { path: "wedstrijden/:wedstrijdId/verslag", element: <Verslag /> },
      {
        path: "trainingen",
        element: <Kalender />,
        children: [
          { path: "nieuw", element: <TrainingPaneel /> },
          { path: ":trainingId/wijzigen", element: <TrainingPaneel /> },
        ],
      },
      { path: "trainingen/:trainingId", element: <AanwezigheidPagina /> },
      { path: "team", element: <Team /> },
      { path: "team/:spelerId", element: <Speler /> },
      {
        path: "statistieken",
        element: <Statistieken />,
        children: [
          // Zonder tabblad kiest Statistieken het eerste dat de gebruiker mag zien.
          { index: true, element: null },
          { path: "dashboard", element: <Dashboard /> },
          { path: "speeltijd", element: <Speeltijd /> },
        ],
      },
      { path: "*", element: <Volgt titel="Niet gevonden" tekst="Deze pagina bestaat niet (meer)." /> },
    ],
  },
];
