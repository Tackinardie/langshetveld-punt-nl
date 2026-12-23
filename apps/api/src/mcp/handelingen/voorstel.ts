/** MCP-VST-05: de stand van een voorstel. */
import { AI_VOORSTEL_STATUS } from "@langshetveld/shared";
import { z } from "zod";
import { handeling, invoerId } from "../handeling.js";
import { standVan } from "../voorstellen.js";
import { voorstelPad } from "../wijziging.js";

export const voorstelStatus = handeling({
  naam: "voorstel_status",
  titel: "Status van een voorstel",
  beschrijving:
    "Geeft of een voorstel nog open staat, is goedgekeurd, afgewezen of vervallen. Is een open voorstel verouderd, dan zijn de gegevens intussen gewijzigd en is een nieuw voorstel nodig. Goedkeuren kan alleen een clubbeheerder, in de beheermodule.",
  niveau: "bewerken",
  invoer: z.strictObject({ voorstel: invoerId("Id van het voorstel, uit het antwoord waarmee het is gemaakt.") }),
  uitvoer: z.strictObject({
    id: z.string(),
    titel: z.string(),
    status: z.enum(AI_VOORSTEL_STATUS),
    verouderd: z.boolean(),
    vervaltOp: z.string(),
    afgehandeldOp: z.string().nullable(),
    link: z.string(),
  }),
  werk: async ({ db, b, appUrl }, p) => ({ antwoord: { ...(await standVan(db, b, p.voorstel)), link: `${appUrl}${voorstelPad(p.voorstel)}` } }),
});
