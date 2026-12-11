import {
  Membership,
  MembershipRole,
} from '../../common/entities/membership.entity';
import { SelectionMethod } from '../../common/entities/tontine.entity';
import { computeRotation, upcomingOrder } from './rotation';
import { toReliability } from '../reliability/reliability.service';

const member = (user_id: string, position: number, admin = false) =>
  ({
    user_id,
    position,
    role: admin ? MembershipRole.ADMIN : MembershipRole.MEMBER,
  }) as Membership;

const members = [
  member('admin', 1, true),
  member('b', 2),
  member('c', 3),
  member('d', 4),
];
const at = (minutes: number) => new Date(Date.UTC(2027, 0, 1, 0, minutes));

describe('ordre de passage', () => {
  it("place l'administrateur en dernier, puis suit les positions", () => {
    expect(upcomingOrder(members).map((m) => m.user_id)).toEqual([
      'b',
      'c',
      'd',
      'admin',
    ]);
  });

  it('enchaîne tours passés, tour en cours et tours à venir', () => {
    const rotation = computeRotation(
      members,
      [
        { beneficiary_id: 'c', closed_at: at(5), created_at: at(1) },
        { beneficiary_id: 'b', closed_at: null, created_at: at(6) },
      ],
      SelectionMethod.FIXED,
    );
    expect(rotation).toEqual([
      { user_id: 'c', turn: 1, status: 'DONE' },
      { user_id: 'b', turn: 2, status: 'CURRENT' },
      { user_id: 'd', turn: 3, status: 'UPCOMING' },
      { user_id: 'admin', turn: 4, status: 'UPCOMING' },
    ]);
  });

  it('ne numérote pas les tours à venir en tirage au sort', () => {
    const rotation = computeRotation(members, [], SelectionMethod.RANDOM);
    expect(
      rotation.every((t) => t.turn === null && t.status === 'UPCOMING'),
    ).toBe(true);
  });
});

describe('ponctualité', () => {
  it('« nouveau » sans versement validé', () => {
    expect(toReliability(0, 0)).toEqual({ on_time: 0, total: 0, rate: null });
  });

  it('pourcentage arrondi', () => {
    expect(toReliability(11, 12)).toEqual({ on_time: 11, total: 12, rate: 92 });
    expect(toReliability(0, 3).rate).toBe(0);
  });
});
