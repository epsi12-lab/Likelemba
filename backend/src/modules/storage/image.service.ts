import {
  BadRequestException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import sharp from 'sharp';

/** Taille maximale d'un fichier reçu (avant traitement). */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Formats acceptés, détectés d'après le contenu et non d'après le nom. */
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp']);

export interface ProcessedImage {
  data: Buffer;
  width: number;
  height: number;
  contentType: 'image/webp';
}

/**
 * Normalise les images reçues : vrai format vérifié, orientation appliquée,
 * taille réduite, conversion en WebP. Sharp n'écrit aucune métadonnée dans
 * le fichier produit : la position GPS et le modèle du téléphone disparaissent.
 */
@Injectable()
export class ImageService {
  /** Preuve de paiement : lisible en plein écran (1600 px au plus). */
  proof(input: Buffer) {
    return this.process(input, (img) =>
      img.resize({
        width: 1600,
        height: 1600,
        fit: 'inside',
        withoutEnlargement: true,
      }),
    );
  }

  /** Photo de profil : carré de 512 px. */
  avatar(input: Buffer) {
    return this.process(input, (img) =>
      img.resize({
        width: 512,
        height: 512,
        fit: 'cover',
        position: 'attention',
      }),
    );
  }

  private async process(
    input: Buffer | undefined,
    shape: (img: sharp.Sharp) => sharp.Sharp,
  ): Promise<ProcessedImage> {
    if (!input || input.length === 0) {
      throw new BadRequestException('Aucun fichier reçu');
    }
    if (input.length > MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeException('Image trop lourde (8 Mo au plus)');
    }
    let format: string | undefined;
    try {
      // limitInputPixels : refuse les images géantes conçues pour saturer la mémoire.
      ({ format } = await sharp(input, {
        limitInputPixels: 40_000_000,
      }).metadata());
    } catch {
      throw new BadRequestException('Fichier illisible : envoyez une photo');
    }
    if (!format || !ACCEPTED_FORMATS.has(format)) {
      throw new BadRequestException(
        'Format non pris en charge (JPEG, PNG ou WebP)',
      );
    }
    try {
      const { data, info } = await shape(
        sharp(input, { limitInputPixels: 40_000_000 }).rotate(),
      )
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true });
      return {
        data,
        width: info.width,
        height: info.height,
        contentType: 'image/webp',
      };
    } catch {
      throw new BadRequestException('Image corrompue ou illisible');
    }
  }
}
