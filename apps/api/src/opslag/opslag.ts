/**
 * Bestanden in de privé bucket (T5, besluit B6): clublogo's, profielfoto's, plattegronden en importbestanden.
 * De bucket is nooit openbaar; de app krijgt tijdelijke links van de API.
 */
import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface Opslag {
  schrijf(sleutel: string, inhoud: Buffer, type: string): Promise<void>;
  /** De inhoud, of null als het bestand niet (meer) bestaat. */
  lees(sleutel: string): Promise<Buffer | null>;
  /** Verwijderen van een bestand dat niet bestaat, is geen fout. */
  verwijder(sleutel: string): Promise<void>;
  /** Alle bestanden waarvan de sleutel zo begint, met het moment van schrijven (voor het opruimen). */
  lijst(voorvoegsel: string): Promise<{ sleutel: string; geschrevenOp: Date }[]>;
  /** Tijdelijke link om het bestand te tonen (B6e: 1 uur). */
  link(sleutel: string): Promise<string>;
}

/** B6e: een link is maximaal een uur geldig. */
export const LINK_GELDIG_SECONDEN = 3600;
/**
 * De ondertekening start op het begin van het lopende kwartier, zodat dezelfde link een kwartier lang
 * gelijk blijft en de browser de afbeelding uit zijn cache kan halen. Een link is daardoor 45 tot 60 minuten geldig.
 */
const KWARTIER_MS = 15 * 60 * 1000;
export const ondertekenMoment = (nu = Date.now()) => new Date(Math.floor(nu / KWARTIER_MS) * KWARTIER_MS);

export type S3Instellingen = {
  bucket: string;
  regio: string;
  /** Bijv. https://s3.nl-ams.scw.cloud of lokaal http://localhost:9000 (MinIO). */
  endpoint: string;
  toegangssleutel: string;
  geheim: string;
};

export function s3Opslag(i: S3Instellingen): Opslag {
  const client = new S3Client({
    region: i.regio,
    endpoint: i.endpoint,
    // MinIO en Scaleway werken allebei met het pad in plaats van een subdomein per bucket.
    forcePathStyle: true,
    credentials: { accessKeyId: i.toegangssleutel, secretAccessKey: i.geheim },
  });
  return {
    async schrijf(sleutel, inhoud, type) {
      await client.send(new PutObjectCommand({ Bucket: i.bucket, Key: sleutel, Body: inhoud, ContentType: type }));
    },
    async lees(sleutel) {
      try {
        const r = await client.send(new GetObjectCommand({ Bucket: i.bucket, Key: sleutel }));
        return r.Body ? Buffer.from(await r.Body.transformToByteArray()) : null;
      } catch (fout) {
        if ((fout as { name?: string }).name === "NoSuchKey") return null;
        throw fout;
      }
    },
    async verwijder(sleutel) {
      await client.send(new DeleteObjectCommand({ Bucket: i.bucket, Key: sleutel }));
    },
    async lijst(voorvoegsel) {
      const uit: { sleutel: string; geschrevenOp: Date }[] = [];
      let vervolg: string | undefined;
      do {
        const r = await client.send(new ListObjectsV2Command({ Bucket: i.bucket, Prefix: voorvoegsel, ContinuationToken: vervolg }));
        for (const o of r.Contents ?? []) if (o.Key && o.LastModified) uit.push({ sleutel: o.Key, geschrevenOp: o.LastModified });
        vervolg = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (vervolg);
      return uit;
    },
    link(sleutel) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: i.bucket, Key: sleutel }), {
        expiresIn: LINK_GELDIG_SECONDEN,
        signingDate: ondertekenMoment(),
      });
    },
  };
}

/** Voor tests en lokaal zonder MinIO: alles in het geheugen. */
export type Geheugenopslag = Opslag & { bestanden: Map<string, { inhoud: Buffer; type: string; geschrevenOp?: Date }> };

/**
 * `dataLinks`: lokaal zonder MinIO geeft link() de inhoud zelf als data-link, zodat de browser niets van een
 * andere host laadt (V3). Tests gebruiken de standaard: een nep-link waar de sleutel in staat.
 */
export function geheugenOpslag({ dataLinks = false }: { dataLinks?: boolean } = {}): Geheugenopslag {
  const bestanden = new Map<string, { inhoud: Buffer; type: string; geschrevenOp?: Date }>();
  return {
    bestanden,
    async schrijf(sleutel, inhoud, type) {
      bestanden.set(sleutel, { inhoud, type, geschrevenOp: new Date() });
    },
    async lees(sleutel) {
      return bestanden.get(sleutel)?.inhoud ?? null;
    },
    async verwijder(sleutel) {
      bestanden.delete(sleutel);
    },
    async lijst(voorvoegsel) {
      return [...bestanden]
        .filter(([sleutel]) => sleutel.startsWith(voorvoegsel))
        .map(([sleutel, b]) => ({ sleutel, geschrevenOp: b.geschrevenOp ?? new Date() }));
    },
    async link(sleutel) {
      const b = dataLinks ? bestanden.get(sleutel) : undefined;
      if (b) return `data:${b.type};base64,${b.inhoud.toString("base64")}`;
      return `https://opslag.test/${sleutel}?verloopt=${ondertekenMoment().getTime() + LINK_GELDIG_SECONDEN * 1000}`;
    },
  };
}

/** Een link of null; een sleutel zonder bestand geeft gewoon een link die niets oplevert. */
export async function linkOfNull(opslag: Opslag, sleutel: string | null | undefined): Promise<string | null> {
  return sleutel ? opslag.link(sleutel) : null;
}

/** Opruimen na een wijziging: een mislukte verwijdering mag de wijziging niet laten mislukken. */
export async function verwijderStil(opslag: Opslag, sleutel: string | null | undefined, log?: (f: unknown) => void) {
  if (!sleutel) return;
  try {
    await opslag.verwijder(sleutel);
  } catch (fout) {
    log?.(fout);
  }
}
