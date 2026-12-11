import sharp from 'sharp';
import { ImageService, MAX_UPLOAD_BYTES } from './image.service';

/** Photo JPEG avec des métadonnées, comme celles d'un téléphone. */
async function phonePhoto(width = 3000, height = 2000) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 200, g: 80, b: 40 },
    },
  })
    .jpeg()
    .withExif({ IFD0: { Make: 'TelephoneTest', Copyright: 'Famille' } })
    .toBuffer();
}

describe('ImageService', () => {
  const service = new ImageService();

  it('convertit en WebP, réduit à 1600 px et retire les métadonnées', async () => {
    const input = await phonePhoto();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const out = await service.proof(input);
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe('webp');
    expect(out.contentType).toBe('image/webp');
    expect(Math.max(out.width, out.height)).toBe(1600);
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
  });

  it("n'agrandit pas une petite capture", async () => {
    const out = await service.proof(await phonePhoto(400, 800));
    expect([out.width, out.height]).toEqual([400, 800]);
  });

  it('produit un avatar carré de 512 px', async () => {
    const out = await service.avatar(await phonePhoto());
    expect([out.width, out.height]).toEqual([512, 512]);
  });

  it('refuse un fichier qui se fait passer pour une image', async () => {
    await expect(
      service.proof(Buffer.from('<?php echo "pas une image"; ?>')),
    ).rejects.toThrow('Fichier illisible');
  });

  it('refuse un format hors liste (GIF)', async () => {
    const gif = await sharp({
      create: { width: 10, height: 10, channels: 3, background: 'red' },
    })
      .gif()
      .toBuffer();
    await expect(service.proof(gif)).rejects.toThrow(
      'Format non pris en charge',
    );
  });

  it('refuse un fichier vide ou trop lourd', async () => {
    await expect(service.proof(Buffer.alloc(0))).rejects.toThrow(
      'Aucun fichier',
    );
    await expect(
      service.proof(Buffer.alloc(MAX_UPLOAD_BYTES + 1)),
    ).rejects.toThrow('trop lourde');
  });
});
