import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 2 (sécurité de l'authentification) :
 * - code à usage unique générique (vérification du numéro, réinitialisation
 *   du PIN) avec compteur d'essais et date d'envoi ;
 * - date de vérification du numéro ;
 * - version de jeton pour révoquer les sessions au changement de PIN.
 */
export class AuthHardening1785700000000 implements MigrationInterface {
  name = 'AuthHardening1785700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "reset_otp_hash" TO "otp_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "reset_otp_expires_at" TO "otp_expires_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "otp_purpose" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "otp_attempts" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "otp_sent_at" TIMESTAMP`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD "phone_verified_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "token_version" integer NOT NULL DEFAULT '0'`,
    );
    // Un code de réinitialisation en cours au moment de la migration garde
    // son usage d'origine.
    await queryRunner.query(
      `UPDATE "users" SET "otp_purpose" = 'RESET_PIN' WHERE "otp_hash" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "token_version"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "phone_verified_at"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "otp_sent_at"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "otp_attempts"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "otp_purpose"`);
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "otp_expires_at" TO "reset_otp_expires_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "otp_hash" TO "reset_otp_hash"`,
    );
  }
}
