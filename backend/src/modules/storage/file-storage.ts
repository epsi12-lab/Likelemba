/** Dossiers (buckets) créés dans Supabase Storage, privés. */
export enum Bucket {
  PROOFS = 'preuves',
  AVATARS = 'avatars',
}

export const FILE_STORAGE = Symbol('FILE_STORAGE');

/**
 * Stockage de fichiers privés. Seule l'API y accède ; les membres reçoivent
 * des liens signés de courte durée ou le contenu relayé par l'API.
 */
export interface FileStorage {
  put(
    bucket: Bucket,
    path: string,
    data: Buffer,
    contentType: string,
  ): Promise<void>;
  get(bucket: Bucket, path: string): Promise<Buffer>;
  /** Liens signés, dans l'ordre des chemins demandés. */
  signedUrls(
    bucket: Bucket,
    paths: string[],
    expiresInSeconds: number,
  ): Promise<string[]>;
  remove(bucket: Bucket, paths: string[]): Promise<void>;
}

/** Erreur du fournisseur de stockage : traduite en 503 pour l'appelant. */
export class StorageUnavailableError extends Error {}
