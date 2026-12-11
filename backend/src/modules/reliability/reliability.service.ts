import { Global, Injectable, Module } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** Nombre de versements pris en compte : les plus récents. */
export const RELIABILITY_WINDOW = 12;

/**
 * Ponctualité d'un membre : « X % à l'heure sur N versements ».
 * Seuls comptent les versements validés ; un refus ou une contestation
 * tranchée par un refus ne pénalise pas (décision produit de l'étape 3).
 * rate vaut null tant qu'aucun versement n'est validé (membre « nouveau »).
 */
export interface Reliability {
  on_time: number;
  total: number;
  rate: number | null;
}

export const NEW_MEMBER: Reliability = { on_time: 0, total: 0, rate: null };

export function toReliability(onTime: number, total: number): Reliability {
  return total === 0
    ? NEW_MEMBER
    : { on_time: onTime, total, rate: Math.round((onTime / total) * 100) };
}

@Injectable()
export class ReliabilityService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async forUsers(userIds: string[]): Promise<Map<string, Reliability>> {
    const result = new Map<string, Reliability>();
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return result;
    const rows: { user_id: string; on_time: number; total: number }[] =
      await this.db.query(
        `SELECT user_id,
                COUNT(*) FILTER (WHERE on_time)::int AS on_time,
                COUNT(*)::int AS total
           FROM (
             SELECT user_id, on_time,
                    ROW_NUMBER() OVER (
                      PARTITION BY user_id
                      ORDER BY paid_on DESC, reviewed_at DESC
                    ) AS rn
               FROM declarations
              WHERE status = 'VALIDATED'
                AND on_time IS NOT NULL
                AND user_id = ANY($1)
           ) recent
          WHERE rn <= $2
          GROUP BY user_id`,
        [ids, RELIABILITY_WINDOW],
      );
    for (const id of ids) result.set(id, NEW_MEMBER);
    for (const r of rows) {
      result.set(r.user_id, toReliability(r.on_time, r.total));
    }
    return result;
  }

  async forUser(userId: string): Promise<Reliability> {
    return (await this.forUsers([userId])).get(userId) ?? NEW_MEMBER;
  }
}

@Global()
@Module({
  providers: [ReliabilityService],
  exports: [ReliabilityService],
})
export class ReliabilityModule {}
