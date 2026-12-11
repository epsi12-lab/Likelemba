import { NotFoundException } from '@nestjs/common';
import { Bucket, FileStorage } from './file-storage';

/** Stockage en mémoire pour les tests et le développement local. */
export class MemoryFileStorage implements FileStorage {
  readonly files = new Map<string, { data: Buffer; contentType: string }>();

  private key(bucket: Bucket, path: string) {
    return `${bucket}/${path}`;
  }

  put(bucket: Bucket, path: string, data: Buffer, contentType: string) {
    this.files.set(this.key(bucket, path), { data, contentType });
    return Promise.resolve();
  }

  get(bucket: Bucket, path: string) {
    const file = this.files.get(this.key(bucket, path));
    if (!file) throw new NotFoundException('Fichier introuvable');
    return Promise.resolve(file.data);
  }

  signedUrls(bucket: Bucket, paths: string[], expiresInSeconds: number) {
    return Promise.resolve(
      paths.map(
        (p) => `memory://${this.key(bucket, p)}?expires_in=${expiresInSeconds}`,
      ),
    );
  }

  remove(bucket: Bucket, paths: string[]) {
    for (const p of paths) this.files.delete(this.key(bucket, p));
    return Promise.resolve();
  }
}
