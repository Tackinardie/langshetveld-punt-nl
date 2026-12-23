/**
 * De web-app: toegang (S01–S05, S33–S35), de beheermodule en platformbeheer. Besluit V4: geen club in
 * het adres; beheer staat onder /beheer, platformbeheer onder /platform.
 */
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { ApiFout } from "./api/client";
import { BeheerOmgeving, PlatformOmgeving } from "./beheer/Shell";
import { HOOFDMENU } from "./beheer/menu";
import { Voorlopig } from "./beheer/Voorlopig";
import { Clubs } from "./platform/Clubs";
import { Knvb } from "./platform/Knvb";
import { Overzicht } from "./beheer/overzicht/Overzicht";
import { Club, ClubStart, Tabwacht } from "./beheer/club/Club";
import { Gegevens } from "./beheer/club/Gegevens";
import { HuisstijlTab } from "./beheer/club/Huisstijl";
import { AiKoppelingTab } from "./beheer/club/AiKoppeling";
import { VoorstelPagina } from "./beheer/club/Voorstel";
import { InstellingenTab } from "./beheer/club/Instellingen";
import { AccommodatiesTab } from "./beheer/club/Accommodaties";
import { SpelvormenTab } from "./beheer/club/Spelvormen";
import { LichtingenTab } from "./beheer/club/Lichtingen";
import { Seizoenen } from "./beheer/seizoenen/Seizoenen";
import { Wizard } from "./beheer/seizoenen/Wizard";
import { Teams } from "./beheer/teams/Teams";
import { Team } from "./beheer/teams/Team";
import { TeamBewerken, TeamNieuw } from "./beheer/teams/TeamFormulier";
import { Spelers } from "./beheer/spelers/Spelers";
import { SpelerPagina } from "./beheer/spelers/Speler";
import { SpelerNieuw } from "./beheer/spelers/SpelerFormulier";
import { Meerdere } from "./beheer/spelers/Meerdere";
import { Importeren } from "./beheer/spelers/Import";
import { StafPagina } from "./beheer/staf/Staf";
import { StaflidPagina } from "./beheer/staf/Staflid";
import { StafUitnodigen } from "./beheer/staf/Uitnodigen";
import { TeamStaf } from "./beheer/staf/TeamStaf";
import { Bewaartermijnen } from "./beheer/privacy/Bewaartermijnen";
import { Logboek } from "./beheer/privacy/Logboek";
import { PrivacyStart } from "./beheer/privacy/Privacy";
import { Analyse } from "./beheer/analyse/Analyse";
import { VerzoekNieuw, VerzoekPagina, Verzoeken } from "./beheer/privacy/Verzoeken";
import { ToastBron } from "./componenten/toast";
import { SkeletBlok } from "./componenten/skelet";
import { ProfielPagina } from "./schermen/profiel/ProfielPagina";
import { Activeren } from "./schermen/toegang/Activeren";
import { Contextkeuze } from "./schermen/toegang/Contextkeuze";
import { EmailBevestigen } from "./schermen/toegang/EmailBevestigen";
import { NietGevonden, NietGevondenLos } from "./schermen/toegang/GeenToegang";
import { Inloggen } from "./schermen/toegang/Inloggen";
import { Juridisch } from "./schermen/toegang/Juridisch";
import { TweestapInstellen } from "./schermen/toegang/TweestapInstellen";
import { Wachtscherm } from "./schermen/toegang/Wachtscherm";
import { NieuwWachtwoord, WachtwoordVergeten } from "./schermen/toegang/Wachtwoord";
import { bestemming, IK_SLEUTEL, useIk, useKeuzeInTabblad } from "./sessie/sessie";

/** Verlopen sessie (401) of tweestap die eerst moet (403): het account opnieuw ophalen, de routes sturen door. */
function bijFout(qc: () => QueryClient) {
  return (e: unknown) => {
    if (!(e instanceof ApiFout)) return;
    if (e.status === 401) qc().setQueryData(IK_SLEUTEL, null);
    if (e.fout === "tweestap_instellen_vereist") void qc().invalidateQueries({ queryKey: IK_SLEUTEL });
  };
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: bijFout(() => queryClient) }),
  mutationCache: new MutationCache({ onError: bijFout(() => queryClient) }),
  defaultOptions: {
    queries: {
      retry: (n, e) => !(e instanceof ApiFout && e.status > 0 && e.status < 500) && n < 2,
      refetchOnWindowFocus: true,
    },
  },
});

/** "/" stuurt naar inloggen of naar de werkplek. */
function Start() {
  const ik = useIk();
  const keuze = useKeuzeInTabblad();
  if (ik.isPending) return <SkeletBlok regels={4} />;
  if (!ik.data) return <Navigate to="/inloggen" replace />;
  return <Navigate to={bestemming(ik.data, keuze)} replace />;
}

const router = createBrowserRouter([
  { path: "/", element: <Start /> },
  { path: "/inloggen", element: <Inloggen /> },
  { path: "/wachtwoord-vergeten", element: <WachtwoordVergeten /> },
  { path: "/wachtwoord/:sleutel", element: <NieuwWachtwoord /> },
  { path: "/uitnodiging/:sleutel", element: <Activeren /> },
  { path: "/bevestigen/:sleutel", element: <EmailBevestigen /> },
  { path: "/tweestap-instellen", element: <TweestapInstellen /> },
  { path: "/kiezen", element: <Contextkeuze /> },
  { path: "/wachten", element: <Wachtscherm /> },
  { path: "/profiel", element: <ProfielPagina /> },
  { path: "/gebruiksvoorwaarden", element: <Juridisch soort="voorwaarden" /> },
  { path: "/privacyverklaring", element: <Juridisch soort="privacy" /> },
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
  { path: "*", element: <NietGevondenLos /> },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastBron>
        <RouterProvider router={router} />
      </ToastBron>
    </QueryClientProvider>
  );
}
