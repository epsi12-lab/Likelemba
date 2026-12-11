import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Transmission du rôle d'administrateur : nouvel événement du fil d'activité.
 */
export class AdminTransfer1786500000000 implements MigrationInterface {
  name = 'AdminTransfer1786500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."activity_events_type_enum" ADD VALUE IF NOT EXISTS 'ADMIN_TRANSFERRED' AFTER 'TONTINE_COMPLETED'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // La valeur reste dans le type (PostgreSQL ne sait pas la retirer
    // simplement) ; on efface seulement les événements qui l'utilisent.
    await queryRunner.query(
      `DELETE FROM "activity_events" WHERE "type" = 'ADMIN_TRANSFERRED'`,
    );
  }
}
