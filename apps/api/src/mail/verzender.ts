/**
 * Versturen van e-mail (T6, besluit A7). Via SMTP van het mailpakket; lokaal via Mailpit.
 * Een andere maildienst (bijv. Scaleway Transactional Email) is een andere SMTP_URL.
 */
import nodemailer from "nodemailer";
import { LOGO_CID } from "./opmaak.js";

export type UitgaandBericht = {
  afzenderNaam: string;
  aan: string;
  onderwerp: string;
  html: string;
  tekst: string;
  /** Clublogo als PNG, in de HTML te gebruiken als cid:LOGO_CID (B6e). */
  logo?: Buffer;
};

export interface Verzender {
  verstuur(bericht: UitgaandBericht): Promise<void>;
}

/** Het adres uit "Naam <adres>" of een los adres. */
export function afzenderAdres(mailAfzender: string): string {
  return /<([^>]+)>/.exec(mailAfzender)?.[1]?.trim() ?? mailAfzender.trim();
}

/**
 * Buiten lokaal gaat mail alleen over een versleutelde verbinding (TLS) naar de mailserver: biedt de server
 * geen STARTTLS aan, dan mislukt het versturen en blijft de mail in de wachtrij. Lokaal heeft Mailpit geen TLS.
 */
export function smtpVerzender(smtpUrl: string, mailAfzender: string, opties: { zonderTls?: boolean } = {}): Verzender {
  const transport = nodemailer.createTransport({ url: smtpUrl, requireTLS: !opties.zonderTls });
  const adres = afzenderAdres(mailAfzender);
  return {
    async verstuur(b) {
      await transport.sendMail({
        from: { name: b.afzenderNaam, address: adres },
        to: b.aan,
        subject: b.onderwerp,
        html: b.html,
        text: b.tekst,
        ...(b.logo
          ? { attachments: [{ filename: "clublogo.png", content: b.logo, contentType: "image/png", cid: LOGO_CID, contentDisposition: "inline" as const }] }
          : {}),
      });
    },
  };
}

/** Voor tests: bewaart de berichten in plaats van ze te versturen. */
export class NepVerzender implements Verzender {
  berichten: UitgaandBericht[] = [];
  fout: Error | null = null;
  async verstuur(b: UitgaandBericht): Promise<void> {
    if (this.fout) throw this.fout;
    this.berichten.push(b);
  }
}
