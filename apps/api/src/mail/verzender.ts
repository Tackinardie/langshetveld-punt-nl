/**
 * Versturen van e-mail (T6, besluit A7). Via SMTP van het mailpakket; lokaal via Mailpit.
 * Een andere maildienst (bijv. Scaleway Transactional Email) is een andere SMTP_URL.
 */
import nodemailer from "nodemailer";

export type UitgaandBericht = {
  afzenderNaam: string;
  aan: string;
  onderwerp: string;
  html: string;
  tekst: string;
};

export interface Verzender {
  verstuur(bericht: UitgaandBericht): Promise<void>;
}

/** Het adres uit "Naam <adres>" of een los adres. */
export function afzenderAdres(mailAfzender: string): string {
  return /<([^>]+)>/.exec(mailAfzender)?.[1]?.trim() ?? mailAfzender.trim();
}

export function smtpVerzender(smtpUrl: string, mailAfzender: string): Verzender {
  const transport = nodemailer.createTransport(smtpUrl);
  const adres = afzenderAdres(mailAfzender);
  return {
    async verstuur(b) {
      await transport.sendMail({
        from: { name: b.afzenderNaam, address: adres },
        to: b.aan,
        subject: b.onderwerp,
        html: b.html,
        text: b.tekst,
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
