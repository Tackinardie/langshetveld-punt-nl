/** Alle routes onder /v1/clubs/{clubId}, per onderdeel (besluit B1). */
import type { FastifyPluginAsync } from "fastify";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { registreerUploadtypen } from "../../opslag/upload.js";
import { analyseroutes } from "./analyse.js";
import { overzichtroutes } from "./overzicht.js";
import { aikoppelingroutes } from "./aikoppeling.js";
import { accommodatieroutes } from "./accommodaties.js";
import { gegevensroutes } from "./gegevens.js";
import { importroutes } from "./importen.js";
import { lichtingroutes } from "./lichtingen.js";
import { privacyroutes } from "./privacy.js";
import { seizoenroutes } from "./seizoenen.js";
import { selectieroutes } from "./selectie.js";
import { spelerroutes } from "./spelers.js";
import { spelvormroutes } from "./spelvormen.js";
import { stafroutes } from "./staf.js";
import { teamroutes } from "./teams.js";
import { spelerseizoenroutes } from "./spelerseizoen.js";
import { teamdashboardroutes } from "./teamdashboard.js";
import { teamspelerroutes } from "./teamspelers.js";
import { trainingroutes } from "./trainingen.js";
import { wedstrijdroutes } from "./wedstrijden.js";

export function clubroutes(omg: AuthOmgeving): FastifyPluginAsync {
  const pool = omg.pool;
  return async (app) => {
    // B6: afbeeldingen komen als ruwe inhoud; alleen de uploadroutes lezen ze.
    registreerUploadtypen(app);
    await gegevensroutes(app, omg);
    await aikoppelingroutes(app, omg);
    await accommodatieroutes(app, omg);
    await spelvormroutes(app, pool);
    await lichtingroutes(app, pool);
    await seizoenroutes(app, omg);
    await teamroutes(app, omg);
    await selectieroutes(app, pool);
    await spelerroutes(app, omg);
    await importroutes(app, omg);
    await stafroutes(app, omg);
    await privacyroutes(app, omg);
    await analyseroutes(app, pool);
    await overzichtroutes(app, omg);
    await wedstrijdroutes(app, omg);
    await trainingroutes(app, pool);
    await teamspelerroutes(app, omg);
    await teamdashboardroutes(app, omg);
    await spelerseizoenroutes(app, omg);
  };
}
