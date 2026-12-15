import { describe, expect, it } from "vitest";
import { ondertekenMoment, s3Opslag } from "./opslag.js";

describe("opslag (T5, B6)", () => {
  const opslag = s3Opslag({
    bucket: "langshetveld-test-bestanden",
    regio: "nl-ams",
    endpoint: "https://s3.nl-ams.scw.cloud",
    toegangssleutel: "SCWVOORBEELD00000000",
    geheim: "voorbeeld-geheim",
  });

  it("geeft een tijdelijke link van een uur, zonder openbare bucket", async () => {
    const link = new URL(await opslag.link("clubs/x/logo/y.png"));
    expect(link.host).toBe("s3.nl-ams.scw.cloud");
    expect(link.pathname).toBe("/langshetveld-test-bestanden/clubs/x/logo/y.png");
    expect(link.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(link.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("houdt de link een kwartier gelijk, zodat de browser de afbeelding kan bewaren", async () => {
    expect(await opslag.link("a.png")).toBe(await opslag.link("a.png"));
    const kwartier = 15 * 60 * 1000;
    expect(ondertekenMoment(kwartier * 10 + 5).getTime()).toBe(kwartier * 10);
  });
});
