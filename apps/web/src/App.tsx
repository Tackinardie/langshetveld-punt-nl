/**
 * De web-app: toegang (S01–S05, S33–S35) en de werkplekken. Besluit V4: geen club in het adres; beheer
 * staat onder /beheer, platformbeheer onder /platform en de coach-app onder /coach. Eén app, maar de code
 * van een werkplek wordt pas geladen als iemand die opent (besluit CA2).
 */
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { ApiFout } from "./api/client";
import { ToastBron } from "./componenten/toast";
import { SkeletBlok } from "./componenten/skelet";
import { Activeren } from "./schermen/toegang/Activeren";
import { Contextkeuze } from "./schermen/toegang/Contextkeuze";
import { EmailBevestigen } from "./schermen/toegang/EmailBevestigen";
import { Laadfout } from "./schermen/toegang/Laadfout";
import { NietGevondenLos } from "./schermen/toegang/GeenToegang";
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
  { path: "/", element: <Start />, errorElement: <Laadfout /> },
  { path: "/inloggen", element: <Inloggen /> },
  { path: "/wachtwoord-vergeten", element: <WachtwoordVergeten /> },
  { path: "/wachtwoord/:sleutel", element: <NieuwWachtwoord /> },
  { path: "/uitnodiging/:sleutel", element: <Activeren /> },
  { path: "/bevestigen/:sleutel", element: <EmailBevestigen /> },
  { path: "/tweestap-instellen", element: <TweestapInstellen /> },
  { path: "/kiezen", element: <Contextkeuze /> },
  { path: "/wachten", element: <Wachtscherm /> },
  { path: "/profiel", lazy: async () => ({ Component: (await import("./schermen/profiel/ProfielPagina")).ProfielPagina }) },
  { path: "/gebruiksvoorwaarden", element: <Juridisch soort="voorwaarden" /> },
  { path: "/privacyverklaring", element: <Juridisch soort="privacy" /> },
  { path: "*", element: <NietGevondenLos /> },
], {
  patchRoutesOnNavigation: async ({ path, patch }) => {
    if (/^\/(beheer|platform)(\/|$)/.test(path)) patch(null, (await import("./beheer/routes")).beheerroutes);
    else if (/^\/coach(\/|$)/.test(path)) patch(null, (await import("./coach/routes")).coachroutes);
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastBron>
        <RouterProvider router={router} />
      </ToastBron>
    </QueryClientProvider>
  );
}
