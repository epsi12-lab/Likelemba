import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Back-office (ADR-0009) : comptes d'équipe à double authentification et
 * journal de leurs actions.
 */

export class Backoffice1786800000000 implements MigrationInterface {
  name = 'Backoffice1786800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."staff_users_role_enum" AS ENUM('SUPPORT', 'ADMIN')`,
    );
    await queryRunner.query(
      `CREATE TABLE "staff_users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying NOT NULL, "full_name" character varying NOT NULL, "role" "public"."staff_users_role_enum" NOT NULL DEFAULT 'SUPPORT', "password_hash" character varying NOT NULL, "totp_secret_encrypted" text NOT NULL, "totp_last_step" bigint NOT NULL DEFAULT '0', "failed_attempts" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP WITH TIME ZONE, "token_version" integer NOT NULL DEFAULT '0', "last_login_at" TIMESTAMP WITH TIME ZONE, "disabled_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_4f32dd66546226ea64f5573b770" UNIQUE ("email"), CONSTRAINT "PK_staff_users" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "staff_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "staff_id" uuid, "action" character varying(64) NOT NULL, "target_type" character varying(32), "target_id" uuid, "reason" text, "metadata" jsonb, "ip" character varying(64), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_staff_audit_logs" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_staff_audit_logs_created" ON "staff_audit_logs" ("created_at") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_staff_audit_logs_created"`,
    );
    await queryRunner.query(`DROP TABLE "staff_audit_logs"`);
    await queryRunner.query(`DROP TABLE "staff_users"`);
    await queryRunner.query(`DROP TYPE "public"."staff_users_role_enum"`);
  }
}
