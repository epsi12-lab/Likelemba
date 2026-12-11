import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 3c : preuves jointes aux déclarations et vraie photo de profil.
 * - declaration_proofs : métadonnées des fichiers du dossier privé « preuves » ;
 * - users.profile_photo_url (lien libre, jamais réellement utilisé : l'app
 *   enregistrait une image générique) remplacé par avatar_key, la référence
 *   d'un fichier du dossier privé « avatars ».
 */
export class ProofsAndAvatars1786000000000 implements MigrationInterface {
  name = 'ProofsAndAvatars1786000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "declaration_proofs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "declaration_id" uuid NOT NULL,
        "storage_path" character varying(255) NOT NULL,
        "size_bytes" integer NOT NULL,
        "width" smallint NOT NULL,
        "height" smallint NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_declaration_proofs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_declaration_proofs_declaration" FOREIGN KEY ("declaration_id") REFERENCES "declarations"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_declaration_proofs_declaration" ON "declaration_proofs" ("declaration_id")`,
    );

    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "profile_photo_url"`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "avatar_key" uuid`);

    await queryRunner.query(
      `ALTER TYPE "public"."activity_events_type_enum" ADD VALUE IF NOT EXISTS 'PROOF_ADDED' AFTER 'DECLARATION_UPDATED'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // La valeur PROOF_ADDED reste dans le type (PostgreSQL ne sait pas la
    // retirer simplement) ; on efface seulement les événements qui l'utilisent.
    await queryRunner.query(
      `DELETE FROM "activity_events" WHERE "type" = 'PROOF_ADDED'`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "avatar_key"`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD "profile_photo_url" character varying`,
    );
    await queryRunner.query(`DROP TABLE "declaration_proofs"`);
  }
}
