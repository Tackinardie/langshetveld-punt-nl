/** Alle handelingen van de MCP-koppeling, in een vaste volgorde: eerst lezen (5.1), dan bewerken (5.2). */
import type { Handeling } from "../handeling.js";
import { maakVoorstel } from "../voorstellen.js";
import { alsHandeling } from "../wijziging.js";
import { analyseBezetting, analyseDoorstroom } from "./analyse.js";
import { clubContext, lichtingenLijst, overzicht, spelvormenLijst, stafLijst } from "./club.js";
import { spelerBekijken, spelersZoeken } from "./spelers.js";
import { accommodatiesLijst, teamBekijken, teamsLijst, veldbezetting } from "./teams.js";
import { voorstelStatus } from "./voorstel.js";
import { WIJZIGINGEN } from "./wijzigen.js";

export const HANDELINGEN: readonly Handeling[] = [
  clubContext,
  overzicht,
  spelersZoeken,
  spelerBekijken,
  teamsLijst,
  teamBekijken,
  stafLijst,
  analyseBezetting,
  analyseDoorstroom,
  spelvormenLijst,
  lichtingenLijst,
  accommodatiesLijst,
  veldbezetting,
  ...WIJZIGINGEN.map((h) => alsHandeling(h, maakVoorstel)),
  voorstelStatus,
];
