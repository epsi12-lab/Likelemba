import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1785443793619 implements MigrationInterface {
  name = 'InitialSchema1785443793619';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Requis par uuid_generate_v4() utilisé comme valeur par défaut des
    // clés primaires ; peut être absent sur une base Postgres neuve.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "phone_number" character varying NOT NULL, "full_name" character varying NOT NULL, "pin_hash" character varying NOT NULL, "trust_score" double precision NOT NULL DEFAULT '100', "profile_photo_url" character varying, "pin_attempts" integer NOT NULL DEFAULT '0', "lock_until" TIMESTAMP, "reset_otp_hash" character varying, "reset_otp_expires_at" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_17d1817f241f10a3dbafb169fd2" UNIQUE ("phone_number"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tontines_currency_enum" AS ENUM('USD', 'CDF')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tontines_frequency_enum" AS ENUM('DAILY', 'WEEKLY', 'MONTHLY')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tontines_status_enum" AS ENUM('PENDING', 'ACTIVE', 'COMPLETED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tontines_selection_method_enum" AS ENUM('FIXED', 'RANDOM')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tontines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "description" text, "amount_per_member" numeric(12,2) NOT NULL, "currency" "public"."tontines_currency_enum" NOT NULL DEFAULT 'USD', "frequency" "public"."tontines_frequency_enum" NOT NULL DEFAULT 'WEEKLY', "status" "public"."tontines_status_enum" NOT NULL DEFAULT 'PENDING', "selection_method" "public"."tontines_selection_method_enum" NOT NULL DEFAULT 'FIXED', "creator_id" uuid NOT NULL, "invite_code" character varying, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_bd244f6cefa1256d8bf963e475b" UNIQUE ("invite_code"), CONSTRAINT "PK_e2ba1a485e389feb1e552d44b06" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."memberships_role_enum" AS ENUM('ADMIN', 'MEMBER')`,
    );
    await queryRunner.query(
      `CREATE TABLE "memberships" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tontine_id" uuid NOT NULL, "user_id" uuid NOT NULL, "role" "public"."memberships_role_enum" NOT NULL DEFAULT 'MEMBER', "position" integer, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_25d28bd932097a9e90495ede7b4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cycles_status_enum" AS ENUM('ACTIVE', 'OPEN', 'COLLECTING', 'PAID', 'DELAYED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "cycles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tontine_id" uuid NOT NULL, "beneficiary_id" uuid NOT NULL, "start_date" date NOT NULL, "end_date" date NOT NULL, "status" "public"."cycles_status_enum" NOT NULL DEFAULT 'ACTIVE', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_52e5eeb9c7c6e4ad1aed657967a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transactions_type_enum" AS ENUM('CONTRIBUTION', 'PAYOUT', 'FEE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transactions_currency_enum" AS ENUM('USD', 'CDF')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transactions_status_enum" AS ENUM('PENDING', 'SUCCESS', 'FAILED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "cycle_id" uuid NOT NULL, "user_id" uuid NOT NULL, "type" "public"."transactions_type_enum" NOT NULL, "amount" numeric(12,2) NOT NULL, "fee_amount" numeric(12,2) NOT NULL DEFAULT '0', "aggregator_fee" numeric(12,2) NOT NULL DEFAULT '0', "currency" "public"."transactions_currency_enum" NOT NULL DEFAULT 'USD', "provider_ref" character varying, "status" "public"."transactions_status_enum" NOT NULL DEFAULT 'PENDING', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_a219afd8dd77ed80f5a862f1db9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" ADD CONSTRAINT "FK_338693704cc908d8c579634c757" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD CONSTRAINT "FK_33e28b52e747c3c0000717b4f7e" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD CONSTRAINT "FK_7c1e2fdfed4f6838e0c05ae5051" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycles" ADD CONSTRAINT "FK_9c781839fa24aca256576088d68" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycles" ADD CONSTRAINT "FK_a88d0656b847de360d11235e775" FOREIGN KEY ("beneficiary_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_19ede37113187aad03020feb18c" FOREIGN KEY ("cycle_id") REFERENCES "cycles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_e9acc6efa76de013e8c1553ed2b" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_e9acc6efa76de013e8c1553ed2b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_19ede37113187aad03020feb18c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycles" DROP CONSTRAINT "FK_a88d0656b847de360d11235e775"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycles" DROP CONSTRAINT "FK_9c781839fa24aca256576088d68"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP CONSTRAINT "FK_7c1e2fdfed4f6838e0c05ae5051"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP CONSTRAINT "FK_33e28b52e747c3c0000717b4f7e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tontines" DROP CONSTRAINT "FK_338693704cc908d8c579634c757"`,
    );
    await queryRunner.query(`DROP TABLE "transactions"`);
    await queryRunner.query(`DROP TYPE "public"."transactions_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."transactions_currency_enum"`);
    await queryRunner.query(`DROP TYPE "public"."transactions_type_enum"`);
    await queryRunner.query(`DROP TABLE "cycles"`);
    await queryRunner.query(`DROP TYPE "public"."cycles_status_enum"`);
    await queryRunner.query(`DROP TABLE "memberships"`);
    await queryRunner.query(`DROP TYPE "public"."memberships_role_enum"`);
    await queryRunner.query(`DROP TABLE "tontines"`);
    await queryRunner.query(
      `DROP TYPE "public"."tontines_selection_method_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."tontines_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."tontines_frequency_enum"`);
    await queryRunner.query(`DROP TYPE "public"."tontines_currency_enum"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
