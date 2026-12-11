import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot « adhésion » : un code d'invitation ne fait plus entrer directement
 * dans une tontine. Il crée une demande que l'administrateur accepte ou
 * refuse. Une seule demande en attente par personne et par tontine.
 */
export class JoinRequests1786400000000 implements MigrationInterface {
  name = 'JoinRequests1786400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."join_requests_status_enum" AS ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "join_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tontine_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "status" "public"."join_requests_status_enum" NOT NULL DEFAULT 'PENDING',
        "decided_by" uuid,
        "decided_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_join_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_join_requests_tontine" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_join_requests_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_join_requests_tontine" ON "join_requests" ("tontine_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_join_requests_pending" ON "join_requests" ("tontine_id", "user_id") WHERE "status" = 'PENDING'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_join_requests_pending"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_join_requests_tontine"`);
    await queryRunner.query(`DROP TABLE "join_requests"`);
    await queryRunner.query(`DROP TYPE "public"."join_requests_status_enum"`);
  }
}
