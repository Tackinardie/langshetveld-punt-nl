import { describe, expect, it } from "vitest";
import {
  controleerWachtwoordHash,
  hashHerstelcode,
  hashSleutel,
  hashWachtwoord,
  leesSleutelring,
  maakHerstelcode,
  maakSleutel,
  moetOpnieuwHashen,
  ontsleutel,
  versleutel,
} from "./geheimen.js";

const sleutel = (n: number) => Buffer.alloc(32, n).toString("base64");

describe("geheimen (besluit A8)", () => {
  it("maakt sleutels van 256 bits en bewaart alleen een hash", () => {
    const s = maakSleutel();
    expect(Buffer.from(s, "base64url")).toHaveLength(32);
    expect(hashSleutel(s)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSleutel(s)).not.toContain(s);
  });

  it("hasht wachtwoorden met argon2id volgens OWASP", async () => {
    const hash = await hashWachtwoord("Kaas-is-lekker-op-zaterdag");
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await controleerWachtwoordHash(hash, "Kaas-is-lekker-op-zaterdag")).toBe(true);
    expect(await controleerWachtwoordHash(hash, "iets-anders")).toBe(false);
    expect(moetOpnieuwHashen(hash)).toBe(false);
    expect(moetOpnieuwHashen("$argon2id$v=19$m=4096,t=3,p=1$abc$def")).toBe(true);
  });

  it("versleutelt het tweestapsgeheim en leest oude sleutels na vervangen", () => {
    const oud = leesSleutelring(`1:${sleutel(1)}`);
    const waarde = versleutel(oud, "JBSWY3DPEHPK3PXP");
    expect(waarde.startsWith("1:")).toBe(true);
    expect(waarde).not.toContain("JBSWY3DPEHPK3PXP");
    const nieuw = leesSleutelring(`2:${sleutel(2)},1:${sleutel(1)}`);
    expect(ontsleutel(nieuw, waarde)).toBe("JBSWY3DPEHPK3PXP");
    expect(versleutel(nieuw, "x").startsWith("2:")).toBe(true);
    expect(() => ontsleutel(leesSleutelring(`3:${sleutel(3)}`), waarde)).toThrow();
  });

  it("maakt herstelcodes zonder verwarrende tekens; invoer met hoofdletters of zonder streepje werkt", () => {
    const code = maakHerstelcode();
    expect(code).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
    const geheim = Buffer.alloc(32, 7);
    expect(hashHerstelcode(geheim, code.toUpperCase().replace("-", " "))).toBe(hashHerstelcode(geheim, code));
    expect(hashHerstelcode(Buffer.alloc(32, 8), code)).not.toBe(hashHerstelcode(geheim, code));
  });
});
