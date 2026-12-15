/**
 * Hulpmiddelen voor de tests van de inlogmodule: een app met database, verzoeken met Origin en
 * cookies, en accounts met een wachtwoord.
 */
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { sql } from "drizzle-orm";
import { bouwApp } from "../app.js";
import { hashSleutel, hashWachtwoord } from "../auth/geheimen.js";
import { leesConfig } from "../config.js";
import * as s from "../db/schema/index.js";
import type { Database } from "../db/verbinding.js";
import type pg from "pg";
import type { Opslag } from "../opslag/opslag.js";

export const APP_URL = "http://localhost:5173";
export const UA_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function maakTestapp(pool: pg.Pool, opslag?: Opslag): FastifyInstance {
  return bouwApp(leesConfig({ NODE_ENV: "test", OMGEVING: "lokaal", APP_URL }), { pool, ...(opslag ? { opslag } : {}) });
}

/** Een browser: houdt cookies bij en stuurt Origin en user-agent mee. */
export class Browser {
  cookies = new Map<string, string>();
  constructor(
    private app: FastifyInstance,
    public ip = "127.0.0.1",
  ) {}

  async verzoek(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    url: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<LightMyRequestResponse> {
    const res = await this.app.inject({
      method,
      url,
      remoteAddress: this.ip,
      headers: {
        ...extraHeaders,
        origin: APP_URL,
        "user-agent": UA_WINDOWS,
        ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      },
      ...(body !== undefined ? { payload: Buffer.isBuffer(body) ? body : (body as object) } : {}),
    });
    for (const c of res.cookies as { name: string; value: string; maxAge?: number; expires?: Date }[]) {
      const weg = c.value === "" || c.maxAge === 0 || (c.expires && c.expires.getTime() < Date.now());
      if (weg) this.cookies.delete(c.name);
      else this.cookies.set(c.name, c.value);
    }
    return res;
  }

  post(url: string, body?: unknown) {
    return this.verzoek("POST", url, body ?? {});
  }
  get(url: string) {
    return this.verzoek("GET", url);
  }
  patch(url: string, body: unknown) {
    return this.verzoek("PATCH", url, body);
  }
  put(url: string, body: unknown) {
    return this.verzoek("PUT", url, body);
  }
  delete(url: string) {
    return this.verzoek("DELETE", url);
  }
  /** Een bestand als ruwe inhoud, zoals de front-end het uploadt. */
  upload(url: string, inhoud: Buffer, type: string, method: "PUT" | "POST" = "PUT") {
    return this.verzoek(method, url, inhoud, { "content-type": type });
  }
}

/** Een actief account met wachtwoord, optioneel als staflid van een club. */
export async function maakActiefAccount(
  db: Database,
  p: { email: string; wachtwoord: string; clubId?: string; clubrol?: "geen" | "clubbeheerder" | "technisch_coordinator" },
): Promise<{ accountId: string; staflidId?: string }> {
  const [account] = await db
    .insert(s.account)
    .values({
      email: p.email,
      voornaam: "Test",
      achternaam: "Persoon",
      status: "actief",
      wachtwoordHash: await hashWachtwoord(p.wachtwoord),
    })
    .returning();
  if (!p.clubId) return { accountId: account!.id };
  const [staflid] = await db
    .insert(s.staflid)
    .values({ clubId: p.clubId, accountId: account!.id, clubrol: p.clubrol ?? "geen" })
    .returning();
  return { accountId: account!.id, staflidId: staflid!.id };
}

/** Zet een bekende sleutel op een uitnodiging (de fixture heeft een nep-hash). */
export async function zetUitnodigingssleutel(db: Database, staflidId: string, sleutel: string): Promise<void> {
  await db.execute(sql`update uitnodiging set token_hash = ${hashSleutel(sleutel)} where staflid_id = ${staflidId}`);
}

export type Wachtrijmail = { soort: string; ontvanger: string; onderwerp: string; tekst: string };

export async function mailsAan(db: Database, ontvanger: string): Promise<Wachtrijmail[]> {
  const r = await db.execute<Wachtrijmail>(sql`
    select soort, ontvanger, onderwerp, tekst from uitgaande_mail
    where lower(ontvanger) = lower(${ontvanger}) order by aangemaakt_op, id`);
  return r.rows;
}

/** De sleutel uit de link in een mail, bijv. .../wachtwoord/<sleutel>. */
export function sleutelUitMail(tekst: string, pad: string): string {
  const m = new RegExp(`${APP_URL}/${pad}/([A-Za-z0-9_-]+)`).exec(tekst);
  if (!m) throw new Error(`Geen link naar /${pad}/ in de mail`);
  return m[1]!;
}
