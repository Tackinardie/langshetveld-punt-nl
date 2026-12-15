/** Herstelcodes tonen (S04, S21): één keer zichtbaar, met kopiëren, downloaden en een bevestiging. */
import { IconCopy, IconDownload } from "@tabler/icons-react";
import { useState } from "react";
import { ICOON, Vink } from "./formulier";
import { useToast } from "./toast";

export function Herstelcodes({ codes, knop, bijKlaar }: { codes: string[]; knop: string; bijKlaar: () => void }) {
  const [bewaard, setBewaard] = useState(false);
  const toast = useToast();
  const tekst = `Herstelcodes langshetveld.nl\nElke code werkt één keer.\n\n${codes.join("\n")}\n`;
  const kopieer = async () => {
    try {
      await navigator.clipboard.writeText(tekst);
      toast("Herstelcodes gekopieerd");
    } catch {
      toast("Kopiëren lukte niet. Download de codes of schrijf ze over.", "fout");
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([tekst], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "langshetveld-herstelcodes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <p style={{ margin: 0 }}>
        Kwijt je je telefoon, dan log je in met een van deze codes. Elke code werkt één keer. <strong>We tonen ze maar één keer.</strong>
      </p>
      <div className="lhv-herstelcodes" aria-label="Herstelcodes">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div style={{ display: "flex", gap: "var(--ruimte-2)" }}>
        <button type="button" className="lhv-knop lhv-knop--secundair" onClick={kopieer}>
          <IconCopy {...ICOON} />
          Kopiëren
        </button>
        <button type="button" className="lhv-knop lhv-knop--secundair" onClick={download}>
          <IconDownload {...ICOON} />
          Downloaden
        </button>
      </div>
      <Vink aan={bewaard} bijWijzigen={setBewaard}>
        Ik heb de codes op een veilige plek bewaard
      </Vink>
      <button type="button" className="lhv-knop lhv-knop--primair" disabled={!bewaard} onClick={bijKlaar}>
        {knop}
      </button>
    </>
  );
}
