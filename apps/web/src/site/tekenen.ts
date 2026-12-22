/** Tekent het sportpark: vlakke kleuren, één zonrichting, de lijn langs het veld in clubkleur 3. */
import { klem, projectie, VELD, vloei, type Camera, type Projectie, type Punt } from "./camera";
import { bal, plek, THUIS, UIT, type Veldspeler } from "./spel";

export type Kleuren = { k1: string; k2: string; k3: string; op1: string; op2: string; op3: string };

const PAPIER = "#EDEEF1";
const INKT = "#161618";
const GRAS = "#1F6B3A";
const GRAS_LICHT = "#287A44";
const GRAS_BUITEN = "#19592F";
const SCHADUW = "rgba(8,32,17,.42)";
const HUID = ["#E8B48E", "#8A5A3C", "#F0C8A4", "#C68A5E", "#5E3B28", "#EBBE9A", "#D9A074", "#F2CDAE"];
const HAAR = ["#3A2417", "#17110E", "#D9A441", "#5A3520", "#120D0B", "#A8562B", "#2A1A12", "#E3C16F"];

function mengKleur(a: string, b: string, u: number): string {
  const deel = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(deel(a, i) + (deel(b, i) - deel(a, i)) * u)).join(",")})`;
}

type Ctx = CanvasRenderingContext2D;

function vulVlak(ctx: Ctx, p: Projectie, punten: readonly Punt[], kleur: string) {
  const v = p.vlak(punten);
  if (v.length < 3) return;
  ctx.fillStyle = kleur;
  ctx.beginPath();
  v.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}
const grond = (x1: number, y1: number, x2: number, y2: number): Punt[] => [[x1, y1, 0], [x2, y1, 0], [x2, y2, 0], [x1, y2, 0]];

/** Een staaf met ronde uiteinden: van opzij een been, van boven een stip. */
function staaf(ctx: Ctx, p: Projectie, a: Punt, b: Punt, straal: number, kleur: string) {
  const [q, r] = [p.punt(a), p.punt(b)];
  if (!q || !r) return;
  ctx.strokeStyle = kleur;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(0.6, straal * (p.schaal(a) + p.schaal(b)));
  ctx.beginPath();
  ctx.moveTo(q[0], q[1]);
  ctx.lineTo(r[0], r[1] + 0.01);
  ctx.stroke();
}
function bol(ctx: Ctx, p: Projectie, a: Punt, straal: number, kleur: string) {
  const q = p.punt(a);
  if (!q) return;
  ctx.fillStyle = kleur;
  ctx.beginPath();
  ctx.arc(q[0], q[1], straal * p.schaal(a), 0, 7);
  ctx.fill();
}

/** Tekst op een rechthoek in de ruimte (borden, clubhuis). Smal genoeg om zonder perspectief te kloppen. */
function tekstOp(ctx: Ctx, p: Projectie, lo: Punt, ro: Punt, lb: Punt, tekst: string, kleur: string) {
  const [a, b, c] = [p.punt(lb), p.punt([ro[0], lb[1], lb[2]]), p.punt(lo)];
  if (!a || !b || !c || Math.abs(c[1] - a[1]) < 4) return;
  ctx.save();
  ctx.transform((b[0] - a[0]) / 100, (b[1] - a[1]) / 100, (c[0] - a[0]) / 20, (c[1] - a[1]) / 20, a[0], a[1]);
  ctx.fillStyle = kleur;
  ctx.font = "800 15px 'Barlow Condensed', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tekst, 50, 11, 92);
  ctx.restore();
}

const BORDEN = ["SPEELTIJD", "SELECTIE", "AANWEZIGHEID", "OPSTELLING", "TRAININGEN", "TEAMS", "SPELERS", "STAF"];

function omgeving(ctx: Ctx, p: Projectie, k: Kleuren, t: number) {
  const ver = mengKleur(k.k3, GRAS, 0.42);
  const nabij = mengKleur(k.k3, GRAS, 0.82);
  for (let i = -15; i <= 15; i++) bol(ctx, p, [i * 11 + (i % 3) * 2, 112, 1.5 + (i % 2)], 5.2 + ((i * 7) % 4) * 0.5, ver);
  // Een kerktoren achter de bomen.
  vulVlak(ctx, p, [[10, 110, 0], [13, 110, 0], [13, 110, 9], [10, 110, 9]], ver);
  vulVlak(ctx, p, [[9.6, 110, 9], [13.4, 110, 9], [11.5, 110, 14]], ver);
  for (let i = -12; i <= 12; i++) if (i < 2 || i > 6) bol(ctx, p, [i * 7.5 + 2, 66 + (i % 2) * 3, 1.8], 2.9 + ((i * i) % 3) * 0.45, nabij);

  // Clubhuis met zadeldak.
  const [x1, x2, y1, y2] = [16, 42, 57, 66];
  vulVlak(ctx, p, [[x1, y2, 4.2], [x2, y2, 4.2], [x2, 61.5, 7], [x1, 61.5, 7]], INKT);
  vulVlak(ctx, p, [[x1, y1, 0], [x1, y2, 0], [x1, y2, 4.2], [x1, 61.5, 7], [x1, y1, 4.2]], mengKleur(PAPIER, INKT, 0.25));
  vulVlak(ctx, p, [[x1, y1, 0], [x2, y1, 0], [x2, y1, 4.2], [x1, y1, 4.2]], PAPIER);
  vulVlak(ctx, p, [[x1 - 1, y1 - 1, 4.1], [x2 + 1, y1 - 1, 4.1], [x2 + 1, 61.5, 7], [x1 - 1, 61.5, 7]], INKT);
  for (let i = 0; i < 6; i++) vulVlak(ctx, p, [[18 + i * 4, y1, 0.5], [20.6 + i * 4, y1, 0.5], [20.6 + i * 4, y1, 2.2], [18 + i * 4, y1, 2.2]], mengKleur(INKT, k.k3, i % 3 ? 0.12 : 0.6));
  tekstOp(ctx, p, [x1, y1, 2.4], [x2, y1, 2.4], [x1, y1, 4.1], "V.V. DE WATERKANT", INKT);

  // Publiek achter de borden.
  for (let i = 0; i < 34; i++) {
    const x = -34 + i * 2.05 + Math.sin(i * 5.3) * 0.7;
    const y = 46.4 + (i % 3) * 0.5;
    const h = 1.35 + ((i * 13) % 5) * 0.09 + Math.max(0, Math.sin(t * 2 + i * 1.9)) * 0.05;
    staaf(ctx, p, [x, y, 0.2], [x, y, h - 0.35], 0.24, [k.k1, k.k2, PAPIER, "#C44A2B", INKT, k.k3][i % 6]!);
    bol(ctx, p, [x, y, h], 0.16, HUID[i % HUID.length]!);
  }
  // Reclameborden met wat het platform bijhoudt.
  BORDEN.forEach((tekst, i) => {
    const x = -32 + i * 8;
    vulVlak(ctx, p, [[x, 45, 0], [x + 7.8, 45, 0], [x + 7.8, 45, 1.05], [x, 45, 1.05]], i % 2 ? k.k1 : PAPIER);
    tekstOp(ctx, p, [x, 45, 0], [x + 7.8, 45, 0], [x, 45, 1.05], tekst, i % 2 ? k.op1 : INKT);
  });
}

function veld(ctx: Ctx, p: Projectie, k: Kleuren) {
  const { lengte, breedte } = VELD;
  const h = lengte / 2;
  vulVlak(ctx, p, grond(-420, -60, 420, 420), GRAS_BUITEN);
  for (let i = 0; i < 8; i++) vulVlak(ctx, p, grond(-h + i * 8, 0, -h + (i + 1) * 8, breedte), i % 2 ? GRAS : GRAS_LICHT);
  const w = 0.07;
  const lijn = (x1: number, y1: number, x2: number, y2: number) =>
    vulVlak(ctx, p, grond(Math.min(x1, x2) - w, Math.min(y1, y2) - w, Math.max(x1, x2) + w, Math.max(y1, y2) + w), PAPIER);
  lijn(-h, breedte, h, breedte);
  lijn(0, 0, 0, breedte);
  for (const z of [-1, 1]) {
    lijn(z * h, 0, z * h, breedte);
    for (const [diep, half] of [[10, 13], [4, 7]] as const) {
      lijn(z * (h - diep), breedte / 2 - half, z * (h - diep), breedte / 2 + half);
      lijn(z * h, breedte / 2 - half, z * (h - diep), breedte / 2 - half);
      lijn(z * h, breedte / 2 + half, z * (h - diep), breedte / 2 + half);
    }
  }
  const boog = (r: number, i: number): Punt => [Math.cos((i / 48) * Math.PI * 2) * r, breedte / 2 + Math.sin((i / 48) * Math.PI * 2) * r, 0];
  for (let i = 0; i < 48; i++) vulVlak(ctx, p, [boog(6 - w, i), boog(6 - w, i + 1), boog(6 + w, i + 1), boog(6 + w, i)], PAPIER);
  // De lijn langs het veld uit het beeldmerk: hier staat de coach.
  vulVlak(ctx, p, grond(-h - w, -0.62, h + w, 0), k.k3);

  for (const z of [-1, 1]) {
    const [a, b] = [breedte / 2 - 2.5, breedte / 2 + 2.5];
    for (let i = 0; i <= 5; i++) staaf(ctx, p, [z * h, a + i, 2], [z * (h + 1.6), a + i, 0], 0.012, "rgba(237,238,241,.55)");
    for (const zz of [0.6, 1.3]) staaf(ctx, p, [z * (h + 1.6 - zz * 0.8), a, zz], [z * (h + 1.6 - zz * 0.8), b, zz], 0.012, "rgba(237,238,241,.55)");
    staaf(ctx, p, [z * h, a, 0], [z * h, a, 2], 0.06, PAPIER);
    staaf(ctx, p, [z * h, b, 0], [z * h, b, 2], 0.06, PAPIER);
    staaf(ctx, p, [z * h, a, 2], [z * h, b, 2], 0.06, PAPIER);
    for (const y of [0, breedte]) {
      staaf(ctx, p, [z * h, y, 0], [z * h, y, 1.5], 0.025, PAPIER);
      vulVlak(ctx, p, [[z * h, y, 1.5], [z * h + 0.45, y, 1.35], [z * h, y, 1.15]], k.k3);
    }
  }
}

type Tenue = { shirt: string; broek: string; sokken: string; op: string };

function speler(ctx: Ctx, p: Projectie, s: Veldspeler, i: number, t: number, tenue: Tenue, thuis: boolean) {
  const nr = thuis ? i : i + 20;
  const [x, y] = plek(s, nr, t);
  const [vx0, vy0] = plek(s, nr, t - 0.12);
  const [vx, vy] = [(x - vx0) / 0.12, (y - vy0) / 0.12];
  const v = Math.hypot(vx, vy) || 0.001;
  const [dx, dy] = v > 0.3 ? [vx / v, vy / v] : [thuis ? 1 : -1, 0];
  const pas = klem(v / 3.2, 0.12, 1);
  const zwaai = Math.sin(t * 8.5 + nr * 1.3) * 0.36 * pas;
  const huid = HUID[(nr * 3) % HUID.length]!;

  staaf(ctx, p, [x, y, 0], [x + 1.15, y + 0.5, 0], 0.17, SCHADUW);
  for (const z of [-1, 1]) {
    const stap = zwaai * z;
    const [hx, hy] = [x - dy * 0.1 * z, y + dx * 0.1 * z];
    const knie: Punt = [hx + dx * (stap * 0.6 + 0.09), hy + dy * (stap * 0.6 + 0.09), 0.4];
    const voet: Punt = [hx + dx * stap * 1.25, hy + dy * stap * 1.25, 0.07 + Math.max(0, -stap) * 0.55];
    staaf(ctx, p, knie, voet, 0.062, tenue.sokken);
    staaf(ctx, p, [hx, hy, 0.76], knie, 0.09, tenue.broek);
    staaf(ctx, p, [voet[0], voet[1], voet[2]], [voet[0] + dx * 0.12, voet[1] + dy * 0.12, voet[2]], 0.05, INKT);
  }
  const romp: Punt = [x + dx * 0.08, y + dy * 0.08, 1.12];
  for (const z of [-1, 1]) {
    const schouder: Punt = [romp[0] - dy * 0.21 * z, romp[1] + dx * 0.21 * z, 1.15];
    const hand: Punt = [schouder[0] - dx * zwaai * z * 0.85 - dy * 0.07 * z, schouder[1] - dy * zwaai * z * 0.85 + dx * 0.07 * z, 0.8 + Math.abs(zwaai) * 0.25];
    staaf(ctx, p, schouder, hand, 0.045, huid);
  }
  staaf(ctx, p, [x, y, 0.82], romp, 0.19, tenue.shirt);
  bol(ctx, p, [romp[0] + dx * 0.03, romp[1] + dy * 0.03, 1.46], 0.145, huid);
  bol(ctx, p, [romp[0] - dx * 0.04, romp[1] - dy * 0.04, 1.51], 0.14, HAAR[(nr * 5) % HAAR.length]!);

  const schaal = p.schaal([x, y, 1]);
  const q = p.punt([x, y, 0.97]);
  if (q && schaal > 38) {
    ctx.fillStyle = tenue.op;
    ctx.font = `800 ${schaal * 0.27}px 'Barlow Condensed', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(s.nr), q[0], q[1]);
  }
}

/** De coach staat met de rug naar je toe, telefoon in de hand. */
function coach(ctx: Ctx, p: Projectie, x: number, k: Kleuren) {
  const y = -2.3;
  const jas = "#222225";
  staaf(ctx, p, [x, y, 0], [x + 1.5, y + 0.6, 0], 0.22, SCHADUW);
  for (const z of [-1, 1]) {
    staaf(ctx, p, [x + z * 0.13, y, 0.9], [x + z * 0.17, y, 0.1], 0.1, INKT);
    staaf(ctx, p, [x + z * 0.17, y, 0.06], [x + z * 0.19, y + 0.14, 0.06], 0.07, PAPIER);
  }
  staaf(ctx, p, [x + 0.27, y, 1.42], [x + 0.36, y, 1.0], 0.085, jas);
  staaf(ctx, p, [x - 0.27, y, 1.42], [x - 0.5, y + 0.08, 1.16], 0.085, jas);
  staaf(ctx, p, [x - 0.5, y + 0.08, 1.16], [x - 0.44, y + 0.3, 1.38], 0.075, jas);
  staaf(ctx, p, [x, y, 0.82], [x, y, 1.36], 0.27, jas);
  vulVlak(ctx, p, [[x - 0.27, y - 0.2, 1.16], [x + 0.27, y - 0.2, 1.16], [x + 0.27, y - 0.2, 1.23], [x - 0.27, y - 0.2, 1.23]], k.k3);
  bol(ctx, p, [x - 0.44, y + 0.3, 1.42], 0.07, HUID[0]!);
  vulVlak(ctx, p, [[x - 0.53, y + 0.28, 1.4], [x - 0.41, y + 0.28, 1.43], [x - 0.46, y + 0.28, 1.66], [x - 0.58, y + 0.28, 1.63]], INKT);
  vulVlak(ctx, p, [[x - 0.515, y + 0.27, 1.43], [x - 0.43, y + 0.27, 1.45], [x - 0.475, y + 0.27, 1.63], [x - 0.56, y + 0.27, 1.61]], PAPIER);
  bol(ctx, p, [x, y, 1.72], 0.145, HUID[0]!);
  bol(ctx, p, [x, y, 1.77], 0.15, k.k3);
  staaf(ctx, p, [x - 0.02, y + 0.1, 1.75], [x - 0.02, y + 0.26, 1.74], 0.07, k.k3);
}

/** Naam en speeltijd boven een speler (halverwege de klim). */
function speeltijdlabel(ctx: Ctx, p: Projectie, s: Veldspeler, i: number, t: number, k: Kleuren, zicht: number, smal: boolean) {
  const [x, y] = plek(s, i, t);
  const q = p.punt([x, y, 1.9]);
  if (!q) return;
  const g = smal ? 13 : 16;
  ctx.globalAlpha = zicht;
  ctx.font = `600 ${g}px Barlow, sans-serif`;
  const naam = `${s.naam} `;
  const tijd = `${s.minuten} min`;
  const bn = ctx.measureText(naam).width;
  const b = bn + ctx.measureText(tijd).width + g * 1.1;
  const h = g * 1.85;
  const [lx, ly] = [q[0] - b / 2, q[1] - h - 10];
  ctx.fillStyle = INKT;
  ctx.fillRect(lx, ly, b, h);
  ctx.beginPath();
  ctx.moveTo(q[0] - 5, ly + h);
  ctx.lineTo(q[0] + 5, ly + h);
  ctx.lineTo(q[0], ly + h + 6);
  ctx.fill();
  ctx.fillStyle = k.k3;
  ctx.fillRect(lx, ly + h - 3, (b * s.minuten) / 41, 3);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAPIER;
  ctx.fillText(naam, lx + g * 0.55, ly + h / 2);
  ctx.fillStyle = mengKleur(PAPIER, INKT, 0.25);
  ctx.fillText(tijd, lx + g * 0.55 + bn, ly + h / 2);
  ctx.globalAlpha = 1;
}

/** Van boven: de opstelling, met rugnummer en naam. */
function fiche(ctx: Ctx, p: Projectie, s: Veldspeler, i: number, t: number, kleur: string, op: string, zicht: number, thuis: boolean) {
  const [x, y] = plek(s, thuis ? i : i + 20, t);
  const q = p.punt([x, y, 1]);
  if (!q) return;
  const r = Math.max(10, p.schaal([x, y, 1]) * (thuis ? 1.5 : 1.05));
  ctx.globalAlpha = zicht;
  ctx.fillStyle = SCHADUW;
  ctx.beginPath();
  ctx.arc(q[0] + r * 0.28, q[1] + r * 0.28, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = kleur;
  ctx.beginPath();
  ctx.arc(q[0], q[1], r, 0, 7);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = op;
  ctx.font = `800 ${r * 1.15}px 'Barlow Condensed', sans-serif`;
  ctx.fillText(String(s.nr), q[0], q[1] + r * 0.05);
  if (thuis) {
    ctx.fillStyle = PAPIER;
    ctx.font = `600 ${Math.max(12, r * 0.72)}px Barlow, sans-serif`;
    ctx.fillText(s.naam, q[0], q[1] + r * 1.65);
  }
  ctx.globalAlpha = 1;
}

export function tekenPark(ctx: Ctx, b: number, h: number, cam: Camera, stand: number, t: number, k: Kleuren) {
  const p = projectie(cam);
  ctx.fillStyle = k.k3;
  ctx.fillRect(0, 0, b, h);
  veldEnOmgeving(ctx, p, k, t);

  const tenueThuis: Tenue = { shirt: k.k3, broek: k.k1, sokken: k.k3, op: k.op3 };
  const tenueUit: Tenue = { shirt: PAPIER, broek: "#9C2F1F", sokken: PAPIER, op: INKT };
  const keeper: Tenue = { shirt: "#F29D38", broek: INKT, sokken: "#F29D38", op: INKT };
  const boven = vloei(stand, 1.45, 1.85);
  if (boven < 1) {
    const ballen = bal(t);
    const dingen = [
      ...THUIS.map((s, i) => ({ y: plek(s, i, t)[1], teken: () => speler(ctx, p, s, i, t, s.keeper ? keeper : tenueThuis, true) })),
      ...UIT.map((s, i) => ({ y: plek(s, i + 20, t)[1], teken: () => speler(ctx, p, s, i, t, s.keeper ? keeper : tenueUit, false) })),
      {
        y: ballen[1],
        teken: () => {
          bol(ctx, p, [ballen[0] + ballen[2] * 0.8, ballen[1] + 0.1, 0], 0.12, SCHADUW);
          bol(ctx, p, ballen, 0.15, "#FFFFFF");
        },
      },
      // De coach staat rechts in beeld, ook op een smal scherm.
      { y: -2.3, teken: () => coach(ctx, p, (b * (b < 900 ? 0.3 : 0.31) * 5.9) / cam.f, k) },
    ];
    dingen.sort((q, r) => r.y - q.y).forEach((d) => d.teken());
  }
  const label = vloei(stand, 0.6, 0.95) * (1 - vloei(stand, 1.05, 1.3));
  if (label > 0) THUIS.forEach((s, i) => speeltijdlabel(ctx, p, s, i, t, k, label, b < 900));
  if (boven > 0) {
    UIT.forEach((s, i) => fiche(ctx, p, s, i, t, PAPIER, INKT, boven * 0.6, false));
    THUIS.forEach((s, i) => fiche(ctx, p, s, i, t, s.keeper ? "#F29D38" : k.k3, s.keeper ? INKT : k.op3, boven, true));
  }
}

function veldEnOmgeving(ctx: Ctx, p: Projectie, k: Kleuren, t: number) {
  // Eerst de grond: die loopt door tot de horizon, achter bomen en clubhuis.
  veld(ctx, p, k);
  omgeving(ctx, p, k, t);
}
