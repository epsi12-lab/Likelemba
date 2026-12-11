import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 3e : centre de notifications, jetons push des appareils et
 * préférences d'envoi. Le type de notification est stocké en texte pour
 * pouvoir en ajouter sans migration.
 */
export class Notifications1786200000000 implements MigrationInterface {
  name = 'Notifications1786200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "tontine_id" uuid,
        "type" character varying(40) NOT NULL,
        "category" character varying(20) NOT NULL,
        "title" character varying(120) NOT NULL,
        "body" character varying(500) NOT NULL,
        "data" jsonb NOT NULL DEFAULT '{}',
        "dedupe_key" character varying(200),
        "read_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notifications_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_user_created" ON "notifications" ("user_id", "created_at")`,
    );
    // Un rappel n'est envoyé qu'une fois par personne, même si le traitement
    // horaire repasse ou tourne sur deux instances.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notifications_user_dedupe" ON "notifications" ("user_id", "dedupe_key") WHERE "dedupe_key" IS NOT NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "device_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "token" character varying(1024) NOT NULL,
        "platform" character varying(10) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_device_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "FK_device_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_device_tokens_user" ON "device_tokens" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_device_tokens_token" ON "device_tokens" ("token")`,
    );

    await queryRunner.query(
      `ALTER TABLE "users" ADD "push_reminders" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "push_activity" boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "push_activity"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "push_reminders"`);
    await queryRunner.query(`DROP TABLE "device_tokens"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
  }
}
