import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Réparation des données laissées par l'ancienne version (avant 0.1.0),
 * constatée en rejouant toutes les migrations sur une copie du schéma de
 * production :
 * - numéros saisis au format national congolais (« 0812345678 », accepté par
 *   l'ancienne API) devenus « +0812345678 » : ils passent en +243 ;
 * - tours de l'ancien circuit de collecte (OPEN, COLLECTING) non clôturés :
 *   ils redeviennent des tours en cours (ACTIVE), sinon la tontine resterait
 *   bloquée sans tour où déclarer ;
 * - membres sans position : numérotés après les autres, dans leur ordre
 *   d'arrivée, pour que l'ordre de passage soit défini.
 * Sans effet sur une base déjà propre. Pas de retour arrière : ces données
 * étaient inutilisables.
 */
export class LegacyDataRepair1786600000000 implements MigrationInterface {
  name = 'LegacyDataRepair1786600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "users" u
      SET "phone_number" = '+243' || substr(u."phone_number", 3)
      WHERE u."phone_number" ~ '^\\+0[0-9]{9}$'
        AND NOT EXISTS (
          SELECT 1 FROM "users" o
          WHERE o."phone_number" = '+243' || substr(u."phone_number", 3)
        )
    `);
    await queryRunner.query(`
      UPDATE "cycles" SET "status" = 'ACTIVE'
      WHERE "status" IN ('OPEN', 'COLLECTING') AND "closed_at" IS NULL
    `);
    await queryRunner.query(`
      UPDATE "memberships" m
      SET "position" = n."position"
      FROM (
        SELECT x."id",
               COALESCE(
                 (SELECT MAX(p."position") FROM "memberships" p
                  WHERE p."tontine_id" = x."tontine_id"), 0)
               + ROW_NUMBER() OVER (
                   PARTITION BY x."tontine_id" ORDER BY x."created_at", x."id"
                 ) AS "position"
        FROM "memberships" x
        WHERE x."position" IS NULL
      ) n
      WHERE m."id" = n."id"
    `);
  }

  public async down(): Promise<void> {
    // Réparation de données : rien à défaire.
  }
}
