/** Bevestigen van een nieuw e-mailadres via de link uit E04 (S21). */
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { MeldingFout, MeldingOk } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { Toegang } from "../../componenten/toegang";

export function EmailBevestigen() {
  const { sleutel = "" } = useParams();
  const r = useQuery({
    queryKey: ["email-bevestigen", sleutel],
    queryFn: () => api<{ status: "bevestigd" }>("/v1/auth/email/bevestigen", { body: { sleutel } }),
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const fout = r.error as ApiFout | null;
  return (
    <Toegang kicker="E-mailadres wijzigen" titel={r.isSuccess ? "E-mailadres bevestigd" : r.isError ? "Dit lukte niet" : "Even bevestigen"}>
      {r.isPending && <SkeletBlok regels={2} />}
      {r.isSuccess && (
        <MeldingOk titel="Je nieuwe e-mailadres is actief.">Je logt voortaan in met dit adres. Op je andere apparaten blijf je ingelogd.</MeldingOk>
      )}
      {fout &&
        (fout.fout === "in_gebruik" ? (
          <MeldingFout titel="Dit e-mailadres is al in gebruik.">Kies in Mijn profiel een ander adres.</MeldingFout>
        ) : fout.status === 410 ? (
          <MeldingFout titel="Deze link is verlopen of al gebruikt.">Vraag in Mijn profiel opnieuw een wijziging aan.</MeldingFout>
        ) : (
          <MeldingFout titel={fout.message} />
        ))}
      <Link to="/start" className="lhv-knop lhv-knop--primair" style={{ alignSelf: "flex-start" }}>
        Naar langshetveld.nl
      </Link>
    </Toegang>
  );
}
