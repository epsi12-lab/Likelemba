import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 3a : ouverture internationale.
 * - devise EUR ;
 * - cotisation stockée en centimes (entier) au lieu d'un decimal ;
 * - fuseau horaire et délai de grâce par tontine ;
 * - échéance horodatée (18 h heure locale) et fin du délai de grâce par tour ;
 * - numéros de téléphone normalisés au format international E.164.
 */
export class InternationalFoundations1785800000000 implements MigrationInterface {
  name = 'InternationalFoundations1785800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."tontines_currency_enum" ADD VALUE IF NOT EXISTS 'EUR'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."transactions_currency_enum" ADD VALUE IF NOT EXISTS 'EUR'`,
    );

    await queryRunner.query(
      `ALTER TABLE "tontines" ADD "contribution_minor" integer`,
    );
    await queryRunner.query(
      `UPDATE "tontines" SET "contribution_minor" = ROUND("amount_per_member" * 100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" ALTER COLUMN "contribution_minor" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" DROP COLUMN "amount_per_member"`,
    );

    await queryRunner.query(
      `ALTER TABLE "tontines" ADD "timezone" character varying(64) NOT NULL DEFAULT 'Africa/Kinshasa'`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD "grace_days" smallint NOT NULL DEFAULT '3'`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD CONSTRAINT "CHK_tontines_grace_days" CHECK ("grace_days" BETWEEN 0 AND 3)`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD CONSTRAINT "CHK_tontines_contribution_positive" CHECK ("contribution_minor" > 0)`,
    );

    await queryRunner.query(
      `ALTER TABLE "cycles" ADD "due_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycles" ADD "grace_until" TIMESTAMP WITH TIME ZONE`,
    );
    // Tours existants : 18 h heure locale le jour de l'échéance.
    await queryRunner.query(`
      UPDATE "cycles" c
      SET "due_at" = (c."end_date" + time '18:00') AT TIME ZONE t."timezone",
          "grace_until" = ((c."end_date" + t."grace_days") + time '18:00') AT TIME ZONE t."timezone"
      FROM "tontines" t
      WHERE t."id" = c."tontine_id"
    `);

    // Numéros enregistrés sans « + » (ex. 243810000001) : ajout du préfixe,
    // sauf si la forme internationale existe déjà (doublon, laissé tel quel).
    await queryRunner.query(`
      UPDATE "users" u
      SET "phone_number" = '+' || regexp_replace(u."phone_number", '[^0-9]', '', 'g')
      WHERE u."phone_number" !~ '^\\+'
        AND NOT EXISTS (
          SELECT 1 FROM "users" o
          WHERE o."phone_number" = '+' || regexp_replace(u."phone_number", '[^0-9]', '', 'g')
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cycles" DROP COLUMN "grace_until"`);
    await queryRunner.query(`ALTER TABLE "cycles" DROP COLUMN "due_at"`);
    await queryRunner.query(
      `ALTER TABLE "tontines" DROP CONSTRAINT "CHK_tontines_contribution_positive"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" DROP CONSTRAINT "CHK_tontines_grace_days"`,
    );
    await queryRunner.query(`ALTER TABLE "tontines" DROP COLUMN "grace_days"`);
    await queryRunner.query(`ALTER TABLE "tontines" DROP COLUMN "timezone"`);
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD "amount_per_member" numeric(12,2)`,
    );
    await queryRunner.query(
      `UPDATE "tontines" SET "amount_per_member" = "contribution_minor" / 100.0`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" ALTER COLUMN "amount_per_member" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" DROP COLUMN "contribution_minor"`,
    );
    // La valeur EUR des types enum et la normalisation des numéros ne sont
    // pas annulées : PostgreSQL ne sait pas retirer une valeur d'enum, et les
    // numéros au format international restent valides.
  }
}
