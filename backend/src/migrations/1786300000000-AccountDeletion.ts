import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 3f : suppression du compte par son titulaire (exigée par Google Play
 * et l'App Store). Le compte est anonymisé plutôt qu'effacé, pour que
 * l'historique des tontines terminées reste cohérent pour les autres membres.
 */
export class AccountDeletion1786300000000 implements MigrationInterface {
  name = 'AccountDeletion1786300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "deleted_at"`);
  }
}
