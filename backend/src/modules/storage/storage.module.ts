import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FILE_STORAGE } from './file-storage';
import { ImageService } from './image.service';
import { MemoryFileStorage } from './memory-file-storage';
import { SupabaseFileStorage } from './supabase-file-storage';

/**
 * Choix du stockage : Supabase dès que SUPABASE_URL et SUPABASE_SECRET_KEY
 * sont définis ; sinon la mémoire, interdite en production.
 */
@Global()
@Module({
  providers: [
    ImageService,
    {
      provide: FILE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('SUPABASE_URL');
        const key = config.get<string>('SUPABASE_SECRET_KEY');
        if (url && key) return new SupabaseFileStorage(url, key);
        if (config.get<string>('NODE_ENV') === 'production') {
          throw new Error(
            'SUPABASE_URL et SUPABASE_SECRET_KEY sont obligatoires en production',
          );
        }
        new Logger('StorageModule').warn(
          'Stockage en mémoire : les fichiers seront perdus au redémarrage',
        );
        return new MemoryFileStorage();
      },
    },
  ],
  exports: [FILE_STORAGE, ImageService],
})
export class StorageModule {}
