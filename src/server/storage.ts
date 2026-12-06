import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";

/**
 * Ablage für Dateiinhalte. Zwei Varianten, gewählt über STORAGE_DRIVER:
 *  - "db" (Standard): Bytes in der Tabelle DocumentFile. Ideal für Hoster ohne
 *    dauerhafte Festplatte (z. B. Render Free) und kleine Datenmengen.
 *  - "s3": beliebiger S3-kompatibler Speicher (AWS, Cloudflare R2, MinIO).
 */
export interface Storage {
  put(key: string, documentId: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string, documentId: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}

const dbStorage: Storage = {
  async put(_key, documentId, data) {
    // upsert: Text-Dokumente können in der App überschrieben werden
    const bytes = new Uint8Array(data);
    await db.documentFile.upsert({ where: { documentId }, create: { documentId, data: bytes }, update: { data: bytes } });
  },
  async get(_key, documentId) {
    const f = await db.documentFile.findUnique({ where: { documentId } });
    return f ? new Uint8Array(f.data) : null;
  },
  async remove() {
    // wird per ON DELETE CASCADE mit dem Dokument gelöscht
  },
};

function s3Storage(): Storage {
  const bucket = process.env.S3_BUCKET!;
  const client = new S3Client({
    region: process.env.S3_REGION ?? "auto",
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: !!process.env.S3_ENDPOINT,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
  });
  return {
    async put(key, _id, data, contentType) {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ContentType: contentType }));
    },
    async get(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return res.Body ? await res.Body.transformToByteArray() : null;
      } catch {
        return null;
      }
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}

export const storage: Storage = process.env.STORAGE_DRIVER === "s3" ? s3Storage() : dbStorage;

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
