/** Versturen via SMTP, met een kleine server in de test die het bericht opvangt. */
import { createServer, type Server } from "node:net";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { smtpVerzender } from "./verzender.js";

let server: Server;
afterEach(() => void server?.close());

async function vangOp(): Promise<{ url: string; bericht: () => string }> {
  let bericht = "";
  server = createServer((s) => {
    let data = false;
    s.write("220 test\r\n");
    s.on("data", (d) => {
      const tekst = d.toString("latin1");
      if (data) {
        bericht += tekst;
        if (bericht.endsWith("\r\n.\r\n")) {
          data = false;
          s.write("250 ok\r\n");
        }
        return;
      }
      if (tekst.startsWith("DATA")) {
        data = true;
        s.write("354 ga door\r\n");
      } else if (tekst.startsWith("QUIT")) s.end("221 dag\r\n");
      else s.write("250 ok\r\n");
    });
  });
  await new Promise<void>((klaar) => server.listen(0, "127.0.0.1", klaar));
  return { url: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`, bericht: () => bericht };
}

const mail = { afzenderNaam: "v.v. De Waterkant via langshetveld.nl", aan: "kees@voorbeeld.nl", onderwerp: "Test", html: '<img src="cid:clublogo@langshetveld.nl">', tekst: "Test" };

describe("SMTP-verzender", () => {
  it("stuurt het clublogo inline mee, bij de HTML en niet als losse bijlage (B6e)", async () => {
    const { url, bericht } = await vangOp();
    await smtpVerzender(url, "langshetveld.nl <noreply@langshetveld.nl>", { zonderTls: true }).verstuur({ ...mail, logo: Buffer.from("logo") });
    expect(bericht()).toContain("multipart/related");
    expect(bericht()).not.toContain("multipart/mixed");
    expect(bericht()).toMatch(/Content-ID: <clublogo@langshetveld\.nl>/i);
    expect(bericht()).toMatch(/Content-Disposition: inline/);
    expect(bericht()).toContain(Buffer.from("logo").toString("base64"));
  });

  it("verstuurt niets als de mailserver geen TLS aanbiedt", async () => {
    const { url, bericht } = await vangOp();
    await expect(smtpVerzender(url, "noreply@langshetveld.nl").verstuur(mail)).rejects.toThrow(/STARTTLS|TLS/i);
    expect(bericht()).toBe("");
  });

  it("zonder logo geen bijlage", async () => {
    const { url, bericht } = await vangOp();
    await smtpVerzender(url, "noreply@langshetveld.nl", { zonderTls: true }).verstuur(mail);
    expect(bericht()).toContain("multipart/alternative");
    expect(bericht()).not.toMatch(/Content-ID/i);
  });
});
