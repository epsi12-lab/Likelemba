import { Cycle } from '../../common/entities/cycle.entity';
import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { SelectionMethod } from '../../common/entities/tontine.entity';

export type TurnStatus = 'DONE' | 'CURRENT' | 'UPCOMING';

export interface Turn {
  user_id: string;
  /** Numéro du tour ; null pour un tour à venir tiré au sort. */
  turn: number | null;
  status: TurnStatus;
}

/**
 * Ordre de passage d'une tontine : tours passés et en cours dans l'ordre de
 * création des cycles, puis tours à venir. En ordre fixe, les membres
 * restants passent selon leur position et l'administrateur toujours en
 * dernier ; en tirage au sort, l'ordre à venir n'est pas connu.
 */
export function computeRotation(
  memberships: Membership[],
  cycles: Pick<Cycle, 'beneficiary_id' | 'closed_at' | 'created_at'>[],
  selectionMethod: SelectionMethod,
): Turn[] {
  const ordered = [...cycles].sort(
    (a, b) => a.created_at.getTime() - b.created_at.getTime(),
  );
  const turns: Turn[] = ordered.map((c, i) => ({
    user_id: c.beneficiary_id,
    turn: i + 1,
    status: c.closed_at ? 'DONE' : 'CURRENT',
  }));
  const served = new Set(turns.map((t) => t.user_id));
  const upcoming = upcomingOrder(
    memberships.filter((m) => !served.has(m.user_id)),
  );
  const random = selectionMethod === SelectionMethod.RANDOM;
  for (const m of upcoming) {
    turns.push({
      user_id: m.user_id,
      turn: random ? null : turns.length + 1,
      status: 'UPCOMING',
    });
  }
  return turns;
}

/** Membres restants dans l'ordre fixe : par position, administrateur en dernier. */
export function upcomingOrder(remaining: Membership[]): Membership[] {
  const byPosition = [...remaining].sort((a, b) => a.position - b.position);
  return [
    ...byPosition.filter((m) => m.role !== MembershipRole.ADMIN),
    ...byPosition.filter((m) => m.role === MembershipRole.ADMIN),
  ];
}
