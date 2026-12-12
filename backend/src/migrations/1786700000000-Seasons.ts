import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Saisons : une tontine terminée peut être relancée. La nouvelle saison est
 * une nouvelle tontine reliée à la précédente (même série), et chaque ancien
 * membre accepte ou refuse d'en faire partie.
 */
export class Seasons1786700000000 implements MigrationInterface {
  name = 'Seasons1786700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD "season" smallint NOT NULL DEFAULT '1'`,
    );
    await queryRunner.query(`ALTER TABLE "tontines" ADD "series_id" uuid`);
    await queryRunner.query(`ALTER TABLE "tontines" ADD "previous_id" uuid`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_tontines_previous" ON "tontines" ("previous_id") WHERE "previous_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."season_invitations_status_enum" AS ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "season_invitations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tontine_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "position" integer NOT NULL,
        "status" "public"."season_invitations_status_enum" NOT NULL DEFAULT 'PENDING',
        "decided_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_season_invitations" PRIMARY KEY ("id"),
        CONSTRAINT "FK_season_invitations_tontine" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_season_invitations_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_season_invitations_member" ON "season_invitations" ("tontine_id", "user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_season_invitations_user" ON "season_invitations" ("user_id", "status")`,
    );
    for (const [value, previous] of [
      ['SEASON_CREATED', 'ADMIN_TRANSFERRED'],
      ['SEASON_DECLINED', 'SEASON_CREATED'],
    ]) {
      await queryRunner.query(
        `ALTER TYPE "public"."activity_events_type_enum" ADD VALUE IF NOT EXISTS '${value}' AFTER '${previous}'`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Les valeurs SEASON_* restent dans le type (PostgreSQL ne sait pas les
    // retirer simplement) ; on efface seulement les événements qui les utilisent.
    await queryRunner.query(
      `DELETE FROM "activity_events" WHERE "type" IN ('SEASON_CREATED', 'SEASON_DECLINED')`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_season_invitations_user"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_season_invitations_member"`,
    );
    await queryRunner.query(`DROP TABLE "season_invitations"`);
    await queryRunner.query(
      `DROP TYPE "public"."season_invitations_status_enum"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_tontines_previous"`);
    await queryRunner.query(`ALTER TABLE "tontines" DROP COLUMN "previous_id"`);
    await queryRunner.query(`ALTER TABLE "tontines" DROP COLUMN "series_id"`);
    await queryRunner.query(`ALTER TABLE "tontines" DROP COLUMN "season"`);
  }
}
