import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Étape 3d : ponctualité calculée et échanges de tours.
 * - users.trust_score (fixé à 100, jamais mis à jour) est retiré : la
 *   ponctualité est calculée à la lecture depuis les déclarations validées ;
 * - turn_swaps : demandes d'échange de tours ;
 * - nouveaux types d'événements pour le fil d'activité.
 */
export class ReliabilityAndSwaps1786100000000 implements MigrationInterface {
  name = 'ReliabilityAndSwaps1786100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."turn_swaps_status_enum" AS ENUM('PENDING_TARGET', 'PENDING_ADMIN', 'APPROVED', 'DECLINED', 'REJECTED', 'CANCELLED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "turn_swaps" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tontine_id" uuid NOT NULL,
        "requester_id" uuid NOT NULL,
        "target_id" uuid NOT NULL,
        "status" "public"."turn_swaps_status_enum" NOT NULL DEFAULT 'PENDING_TARGET',
        "message" character varying(500),
        "decision_reason" character varying(500),
        "decided_by" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_turn_swaps" PRIMARY KEY ("id"),
        CONSTRAINT "FK_turn_swaps_tontine" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id"),
        CONSTRAINT "FK_turn_swaps_requester" FOREIGN KEY ("requester_id") REFERENCES "users"("id"),
        CONSTRAINT "FK_turn_swaps_target" FOREIGN KEY ("target_id") REFERENCES "users"("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_turn_swaps_tontine" ON "turn_swaps" ("tontine_id", "created_at")`,
    );

    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "trust_score"`);

    let previous = 'CYCLE_CLOSED';
    for (const value of [
      'SWAP_REQUESTED',
      'SWAP_ACCEPTED',
      'SWAP_DECLINED',
      'SWAP_APPROVED',
      'SWAP_REJECTED',
      'SWAP_CANCELLED',
    ]) {
      await queryRunner.query(
        `ALTER TYPE "public"."activity_events_type_enum" ADD VALUE IF NOT EXISTS '${value}' AFTER '${previous}'`,
      );
      previous = value;
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Les valeurs ajoutées restent dans le type ; leurs événements sont effacés.
    await queryRunner.query(
      `DELETE FROM "activity_events" WHERE "type"::text LIKE 'SWAP_%'`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "trust_score" double precision NOT NULL DEFAULT '100'`,
    );
    await queryRunner.query(`DROP TABLE "turn_swaps"`);
    await queryRunner.query(`DROP TYPE "public"."turn_swaps_status_enum"`);
  }
}
