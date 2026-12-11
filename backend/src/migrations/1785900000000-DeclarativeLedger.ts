import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 3b : registre déclaratif.
 * - déclarations de versement (un versement en cours par membre et par tour) ;
 * - fil d'échanges par déclaration ;
 * - fil d'activité par tontine ;
 * - confirmation de réception et clôture des tours.
 * Les tables de l'ancien paiement intégré (transactions) restent en place.
 */
export class DeclarativeLedger1785900000000 implements MigrationInterface {
  name = 'DeclarativeLedger1785900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."declarations_currency_enum" AS ENUM('EUR', 'USD', 'CDF')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."declarations_method_enum" AS ENUM('MOBILE_MONEY', 'BANK_TRANSFER', 'CASH', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."declarations_status_enum" AS ENUM('DECLARED', 'NEEDS_INFO', 'VALIDATED', 'REFUSED', 'DISPUTED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "declarations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "cycle_id" uuid NOT NULL,
        "tontine_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "amount_minor" integer NOT NULL,
        "currency" "public"."declarations_currency_enum" NOT NULL,
        "method" "public"."declarations_method_enum" NOT NULL,
        "reference" character varying(100),
        "paid_on" date NOT NULL,
        "note" character varying(500),
        "status" "public"."declarations_status_enum" NOT NULL DEFAULT 'DECLARED',
        "reviewed_by" uuid,
        "reviewed_at" TIMESTAMP WITH TIME ZONE,
        "review_reason" character varying(500),
        "on_time" boolean,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_declarations" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_declarations_amount_positive" CHECK ("amount_minor" > 0),
        CONSTRAINT "FK_declarations_cycle" FOREIGN KEY ("cycle_id") REFERENCES "cycles"("id"),
        CONSTRAINT "FK_declarations_tontine" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id"),
        CONSTRAINT "FK_declarations_user" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
        CONSTRAINT "FK_declarations_reviewer" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_declarations_cycle" ON "declarations" ("cycle_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_declarations_tontine" ON "declarations" ("tontine_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_declarations_user" ON "declarations" ("user_id")`,
    );
    // Un seul versement en cours par membre et par tour ; un refus libère la place.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_declarations_active_per_member" ON "declarations" ("cycle_id", "user_id") WHERE "status" <> 'REFUSED'`,
    );

    await queryRunner.query(`
      CREATE TABLE "declaration_comments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "declaration_id" uuid NOT NULL,
        "author_id" uuid NOT NULL,
        "body" character varying(1000) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_declaration_comments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_declaration_comments_declaration" FOREIGN KEY ("declaration_id") REFERENCES "declarations"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_declaration_comments_author" FOREIGN KEY ("author_id") REFERENCES "users"("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_declaration_comments_declaration" ON "declaration_comments" ("declaration_id")`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."activity_events_type_enum" AS ENUM('TONTINE_STARTED', 'MEMBER_JOINED', 'MEMBER_LEFT', 'DECLARATION_SUBMITTED', 'DECLARATION_UPDATED', 'DECLARATION_VALIDATED', 'DECLARATION_REFUSED', 'INFO_REQUESTED', 'DECLARATION_DISPUTED', 'RECEIPT_CONFIRMED', 'CYCLE_CLOSED', 'TONTINE_COMPLETED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "activity_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tontine_id" uuid NOT NULL,
        "actor_id" uuid,
        "type" "public"."activity_events_type_enum" NOT NULL,
        "data" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_activity_events" PRIMARY KEY ("id"),
        CONSTRAINT "FK_activity_events_actor" FOREIGN KEY ("actor_id") REFERENCES "users"("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_events_tontine_created" ON "activity_events" ("tontine_id", "created_at")`,
    );

    await queryRunner.query(
      `ALTER TABLE "cycles" ADD "receipt_confirmed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "cycles" ADD "closed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "cycles" ADD "closed_by" uuid`);
    // Tours déjà versés par l'ancien module : considérés comme reçus et clôturés.
    await queryRunner.query(
      `UPDATE "cycles" SET "receipt_confirmed_at" = "updated_at", "closed_at" = "updated_at" WHERE "status" = 'PAID'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cycles" DROP COLUMN "closed_by"`);
    await queryRunner.query(`ALTER TABLE "cycles" DROP COLUMN "closed_at"`);
    await queryRunner.query(
      `ALTER TABLE "cycles" DROP COLUMN "receipt_confirmed_at"`,
    );
    await queryRunner.query(`DROP TABLE "activity_events"`);
    await queryRunner.query(`DROP TYPE "public"."activity_events_type_enum"`);
    await queryRunner.query(`DROP TABLE "declaration_comments"`);
    await queryRunner.query(`DROP TABLE "declarations"`);
    await queryRunner.query(`DROP TYPE "public"."declarations_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."declarations_method_enum"`);
    await queryRunner.query(`DROP TYPE "public"."declarations_currency_enum"`);
  }
}
