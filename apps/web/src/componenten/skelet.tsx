/** Laden (2.4 punt 3): grijze blokken in de vorm van de inhoud, geen draaiend icoon. */
export function Skelet({ breedte = "100%", hoogte = 16 }: { breedte?: number | string; hoogte?: number }) {
  return <span className="lhv-skelet" style={{ width: breedte, height: hoogte }} aria-hidden="true" />;
}

export function SkeletBlok({ regels = 4 }: { regels?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }} aria-busy="true" aria-label="Bezig met laden">
      <Skelet breedte="40%" hoogte={32} />
      {Array.from({ length: regels }, (_, i) => (
        <Skelet key={i} breedte={`${90 - i * 7}%`} />
      ))}
    </div>
  );
}
