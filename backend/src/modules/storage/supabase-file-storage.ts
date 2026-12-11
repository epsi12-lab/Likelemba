import { Logger } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Bucket, FileStorage, StorageUnavailableError } from './file-storage';

/**
 * Supabase Storage, appelé avec la clé secrète du projet (SUPABASE_SECRET_KEY).
 * La clé contourne les règles d'accès : elle ne quitte jamais le serveur.
 */
export class SupabaseFileStorage implements FileStorage {
  private readonly logger = new Logger(SupabaseFileStorage.name);
  private readonly client: SupabaseClient;

  constructor(url: string, secretKey: string) {
    this.client = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async put(bucket: Bucket, path: string, data: Buffer, contentType: string) {
    const { error } = await this.client.storage
      .from(bucket)
      .upload(path, data, { contentType, upsert: false });
    if (error) this.fail('put', bucket, error);
  }

  async get(bucket: Bucket, path: string): Promise<Buffer> {
    const { data, error } = await this.client.storage
      .from(bucket)
      .download(path);
    if (error || !data) this.fail('get', bucket, error);
    return Buffer.from(await data.arrayBuffer());
  }

  async signedUrls(bucket: Bucket, paths: string[], expiresInSeconds: number) {
    if (paths.length === 0) return [];
    const { data, error } = await this.client.storage
      .from(bucket)
      .createSignedUrls(paths, expiresInSeconds);
    if (error || !data) this.fail('sign', bucket, error);
    const byPath = new Map(data.map((d) => [d.path, d.signedUrl]));
    return paths.map((p) => {
      const url = byPath.get(p);
      if (!url) this.fail('sign', bucket, null);
      return url;
    });
  }

  async remove(bucket: Bucket, paths: string[]) {
    if (paths.length === 0) return;
    const { error } = await this.client.storage.from(bucket).remove(paths);
    if (error) this.fail('remove', bucket, error);
  }

  private fail(op: string, bucket: Bucket, error: unknown): never {
    // Jamais le chemin complet ni la clé dans les journaux.
    const message =
      error instanceof Error ? error.message : 'réponse vide du stockage';
    this.logger.error(`Stockage ${op} (${bucket}) en échec : ${message}`);
    throw new StorageUnavailableError(message);
  }
}
