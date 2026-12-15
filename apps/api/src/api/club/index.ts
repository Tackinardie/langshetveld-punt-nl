/** Alle routes onder /v1/clubs/{clubId}, per onderdeel (besluit B1). */
import type { FastifyPluginAsync } from "fastify";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { accommodatieroutes } from "./accommodaties.js";
import { gegevensroutes } from "./gegevens.js";
import { lichtingroutes } from "./lichtingen.js";
import { seizoenroutes } from "./seizoenen.js";
import { selectieroutes } from "./selectie.js";
import { spelerroutes } from "./spelers.js";
import { spelvormroutes } from "./spelvormen.js";
import { teamroutes } from "./teams.js";

export function clubroutes(omg: AuthOmgeving): FastifyPluginAsync {
  const pool = omg.pool;
  return async (app) => {
    await gegevensroutes(app, pool);
    await accommodatieroutes(app, pool);
    await spelvormroutes(app, pool);
    await lichtingroutes(app, pool);
    await seizoenroutes(app, omg);
    await teamroutes(app, omg);
    await selectieroutes(app, pool);
    await spelerroutes(app, pool);
  };
}
