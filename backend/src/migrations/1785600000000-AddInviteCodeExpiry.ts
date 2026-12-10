import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInviteCodeExpiry1785600000000 implements MigrationInterface {
  name = 'AddInviteCodeExpiry1785600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD "invite_code_expires_at" TIMESTAMP`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tontines" DROP COLUMN "invite_code_expires_at"`,
    );
  }
}
