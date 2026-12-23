/**
 * De routes van beheer en platformbeheer. Een eigen bestand, zodat de browser deze code pas laadt als
 * iemand in beheer werkt (besluit CA2).
 */
import type { RouteObject } from "react-router";
import { NietGevonden } from "../schermen/toegang/GeenToegang";
import { BeheerOmgeving, PlatformOmgeving } from "./Shell";
import { HOOFDMENU } from "./menu";
import { Voorlopig } from "./Voorlopig";
import { Clubs } from "../platform/Clubs";
import { Knvb } from "../platform/Knvb";
import { Overzicht } from "./overzicht/Overzicht";
import { Club, ClubStart, Tabwacht } from "./club/Club";
import { Gegevens } from "./club/Gegevens";
import { HuisstijlTab } from "./club/Huisstijl";
import { AiKoppelingTab } from "./club/AiKoppeling";
import { VoorstelPagina } from "./club/Voorstel";
import { InstellingenTab } from "./club/Instellingen";
import { AccommodatiesTab } from "./club/Accommodaties";
import { SpelvormenTab } from "./club/Spelvormen";
import { LichtingenTab } from "./club/Lichtingen";
import { Seizoenen } from "./seizoenen/Seizoenen";
import { Wizard } from "./seizoenen/Wizard";
import { Teams } from "./teams/Teams";
import { Team } from "./teams/Team";
import { TeamBewerken, TeamNieuw } from "./teams/TeamFormulier";
import { Spelers } from "./spelers/Spelers";
import { SpelerPagina } from "./spelers/Speler";
import { SpelerNieuw } from "./spelers/SpelerFormulier";
import { Meerdere } from "./spelers/Meerdere";
import { Importeren } from "./spelers/Import";
import { StafPagina } from "./staf/Staf";
import { StaflidPagina } from "./staf/Staflid";
import { StafUitnodigen } from "./staf/Uitnodigen";
import { TeamStaf } from "./staf/TeamStaf";
import { Bewaartermijnen } from "./privacy/Bewaartermijnen";
import { Logboek } from "./privacy/Logboek";
import { PrivacyStart } from "./privacy/Privacy";
import { Analyse } from "./analyse/Analyse";
import { VerzoekNieuw, VerzoekPagina, Verzoeken } from "./privacy/Verzoeken";

export const beheerroutes: RouteObject[] = [
  {
    path: "/beheer",
    element: <BeheerOmgeving />,
    children: [
      // Deel 2: Overzicht (S06) en Club (S07, S30, S31, S08, S26, S27).
      {
        index: true,
        element: (
          <Tabwacht actie="overzicht.inzien">
            <Overzicht />
          </Tabwacht>
        ),
      },
      {
        path: "club",
        element: <Club />,
        children: [
          { index: true, element: <ClubStart /> },
          { path: "gegevens", element: <Tabwacht actie="club.inzien"><Gegevens /></Tabwacht> },
          { path: "huisstijl", element: <Tabwacht actie="club.inzien"><HuisstijlTab /></Tabwacht> },
          { path: "instellingen", element: <Tabwacht actie="club.inzien"><InstellingenTab /></Tabwacht> },
          { path: "accommodaties", element: <Tabwacht actie="accommodatie.inzien"><AccommodatiesTab /></Tabwacht> },
          { path: "spelvormen", element: <Tabwacht actie="spelvorm.inzien"><SpelvormenTab /></Tabwacht> },
          { path: "lichtingen", element: <Tabwacht actie="lichting.inzien"><LichtingenTab /></Tabwacht> },
          { path: "mcp-koppeling", element: <AiKoppelingTab /> },
          { path: "*", element: <NietGevonden /> },
        ],
      },
      // S37: een eigen pagina, zonder de tabbladen van Club.
      { path: "club/mcp-koppeling/voorstel/:voorstelId", element: <VoorstelPagina /> },
      // Deel 3: Seizoenen (S09) en de wizard Nieuw seizoen (S10, volledig scherm).
      { path: "seizoenen", element: <Tabwacht actie="seizoen.beheren"><Seizoenen /></Tabwacht> },
      { path: "seizoenen/nieuw", element: <Tabwacht actie="seizoen.beheren"><Wizard /></Tabwacht> },
      { path: "teams", element: <Tabwacht actie="team.inzien"><Teams key="actief" status="actief" /></Tabwacht> },
      { path: "teams/gearchiveerd", element: <Tabwacht actie="team.inzien"><Teams key="gearchiveerd" status="gearchiveerd" /></Tabwacht> },
      { path: "teams/nieuw", element: <Tabwacht actie="team.beheren"><TeamNieuw /></Tabwacht> },
      { path: "teams/:teamId", element: <Tabwacht actie="team.inzien"><Team /></Tabwacht> },
      { path: "teams/:teamId/bewerken", element: <Tabwacht actie="team.beheren"><TeamBewerken /></Tabwacht> },
      { path: "teams/:teamId/:tab", element: <Tabwacht actie="team.inzien"><Team /></Tabwacht> },
      // Deel 5: Spelers (S14, S15, S16, S17, S24).
      { path: "spelers", element: <Tabwacht actie="speler.inzien"><Spelers key="actief" tabblad="actief" /></Tabwacht> },
      { path: "spelers/zonder-team", element: <Tabwacht actie="speler.inzien"><Spelers key="zonder_team" tabblad="zonder_team" /></Tabwacht> },
      { path: "spelers/vertrokken", element: <Tabwacht actie="speler.inzien"><Spelers key="vertrokken" tabblad="vertrokken" /></Tabwacht> },
      { path: "spelers/importeren", element: <Tabwacht actie="speler.importeren"><Importeren /></Tabwacht> },
      { path: "spelers/nieuw", element: <Tabwacht actie="speler.aanmaken"><Spelers key="actief" tabblad="actief" /><SpelerNieuw /></Tabwacht> },
      { path: "spelers/meerdere", element: <Tabwacht actie="speler.aanmaken"><Meerdere /></Tabwacht> },
      { path: "spelers/:spelerId", element: <Tabwacht actie="speler.inzien"><SpelerPagina /></Tabwacht> },
      { path: "spelers/:spelerId/bewerken", element: <Tabwacht actie="speler.wijzigen"><SpelerPagina bewerken /></Tabwacht> },
      { path: "staf", element: <Tabwacht actie="staf.inzien"><StafPagina key="alle" tabblad="alle" /></Tabwacht> },
      { path: "staf/uitnodigingen", element: <Tabwacht actie="staf.inzien"><StafPagina key="uitnodigingen" tabblad="uitnodigingen" /></Tabwacht> },
      { path: "staf/uitnodigen", element: <Tabwacht actie="staf.beheren"><StafPagina key="alle" tabblad="alle" kinderen={<StafUitnodigen />} /></Tabwacht> },
      { path: "staf/team", element: <Tabwacht actie="staf.beheren"><TeamStaf /></Tabwacht> },
      { path: "staf/team/:teamId", element: <Tabwacht actie="staf.beheren"><TeamStaf /></Tabwacht> },
      { path: "staf/:staflidId", element: <Tabwacht actie="staf.inzien"><StaflidPagina /></Tabwacht> },
      // Volgende delen (besluit V1).
      { path: "privacy", element: <PrivacyStart /> },
      { path: "privacy/logboek", element: <Tabwacht actie="logboek.inzien"><Logboek /></Tabwacht> },
      { path: "privacy/verzoeken", element: <Tabwacht actie="privacy.beheren"><Verzoeken /></Tabwacht> },
      { path: "privacy/verzoeken/nieuw", element: <Tabwacht actie="privacy.beheren"><VerzoekNieuw /></Tabwacht> },
      { path: "privacy/verzoeken/:verzoekId", element: <Tabwacht actie="privacy.beheren"><VerzoekPagina key="verzoek" /></Tabwacht> },
      { path: "privacy/bewaartermijnen", element: <Tabwacht actie="privacy.beheren"><Bewaartermijnen /></Tabwacht> },
      // Deel 8: Analyse (S28); de rechten en "niet in deze versie" regelt het scherm zelf.
      { path: "analyse/:tab?", element: <Analyse /> },
      ...HOOFDMENU.filter((item) => item.deel > 8).map((item) => ({ path: `${item.pad}/*`, element: <Voorlopig item={item} /> })),
      { path: "*", element: <NietGevonden /> },
    ],
  },
  {
    path: "/platform",
    element: <PlatformOmgeving />,
    children: [
      // Deel 9: Platformbeheer (P01–P03).
      { index: true, element: <Clubs tabblad="actief" /> },
      { path: "gearchiveerd", element: <Clubs tabblad="gearchiveerd" /> },
      { path: "knvb", element: <Knvb /> },
      { path: "*", element: <NietGevonden terug="/platform" /> },
    ],
  },
];
