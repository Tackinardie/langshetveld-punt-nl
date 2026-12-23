/** Alle handelingen van de MCP-koppeling, in een vaste volgorde. Deel 1: alleen lezen (5.1). */
import type { Handeling } from "../handeling.js";
import { analyseBezetting, analyseDoorstroom } from "./analyse.js";
import { clubContext, lichtingenLijst, overzicht, spelvormenLijst, stafLijst } from "./club.js";
import { spelerBekijken, spelersZoeken } from "./spelers.js";
import { accommodatiesLijst, teamBekijken, teamsLijst, veldbezetting } from "./teams.js";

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
];
