import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository, MoreThan, ILike } from 'typeorm';
import { User } from '../../common/entities/user.entity';
import { Tontine, TontineStatus } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import {
  Declaration,
  DeclarationStatus,
} from '../../common/entities/declaration.entity';
import { maskPhone } from '../../common/utils/mask';
import { normalizePhone } from '../../common/phone';
import { AuthService } from '../auth/auth.service';
import { AuditService } from './audit.service';
import { StaffSession } from './staff-auth.service';

/**
 * Lecture et actions de support du back-office (premier palier, ADR-0009).
 * Lecture seule par défaut ; chaque action est journalisée avec son motif.
 * Les numéros sont toujours masqués dans les réponses.
 */
@Injectable()
export class BackofficeService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Tontine) private readonly tontines: Repository<Tontine>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(Cycle) private readonly cycles: Repository<Cycle>,
    @InjectRepository(Declaration)
    private readonly declarations: Repository<Declaration>,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  async stats() {
    const now = new Date();
    const [users, deleted, locked, byStatus, toReview] = await Promise.all([
      this.users.count({ where: { deleted_at: IsNull() } }),
      this.users.count({ where: { deleted_at: Not(IsNull()) } }),
      this.users.count({ where: { lock_until: MoreThan(now) } }),
      this.tontines
        .createQueryBuilder('t')
        .select('t.status', 'status')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('t.status')
        .getRawMany<{ status: TontineStatus; count: number }>(),
      this.declarations.count({
        where: {
          status: In([
            DeclarationStatus.DECLARED,
            DeclarationStatus.NEEDS_INFO,
            DeclarationStatus.DISPUTED,
          ]),
        },
      }),
    ]);
    const tontines = Object.fromEntries(
      byStatus.map((r) => [r.status, r.count]),
    );
    return {
      users: { active: users, deleted, locked },
      tontines: {
        pending: tontines.PENDING ?? 0,
        active: tontines.ACTIVE ?? 0,
        completed: tontines.COMPLETED ?? 0,
      },
      declarations_open: toReview,
    };
  }

  /** Recherche exacte par numéro complet : pas de parcours de la base. */
  async findUser(phone: string, staff: StaffSession, ip: string | null) {
    const normalized = normalizePhone(phone);
    const user = normalized
      ? await this.users.findOne({ where: { phone_number: normalized } })
      : null;
    await this.audit.record(staff.staffId, 'USER_SEARCH', {
      ip,
      metadata: { phone: maskPhone(normalized ?? phone), found: !!user },
    });
    return user ? [await this.summary(user.id)] : [];
  }

  async userDetail(userId: string, staff: StaffSession, ip: string | null) {
    const summary = await this.summary(userId);
    const memberships = await this.memberships.find({
      where: { user_id: userId },
      relations: ['tontine'],
      order: { created_at: 'DESC' },
    });
    await this.audit.record(staff.staffId, 'USER_VIEW', {
      targetType: 'user',
      targetId: userId,
      ip,
    });
    return {
      ...summary,
      tontines: memberships.map((m) => ({
        id: m.tontine_id,
        name: m.tontine?.name,
        status: m.tontine?.status,
        season: m.tontine?.season,
        role: m.role,
      })),
    };
  }

  async unlock(
    userId: string,
    reason: string,
    staff: StaffSession,
    ip: string | null,
  ) {
    await this.summary(userId);
    await this.auth.unlockAccount(userId);
    await this.audit.record(staff.staffId, 'USER_UNLOCK', {
      targetType: 'user',
      targetId: userId,
      reason,
      ip,
    });
    return this.summary(userId);
  }

  async resetCode(
    userId: string,
    reason: string,
    staff: StaffSession,
    ip: string | null,
  ) {
    const issued = await this.auth.issueSupportResetCode(userId);
    // Le code lui-même n'est jamais journalisé.
    await this.audit.record(staff.staffId, 'PIN_RESET_CODE', {
      targetType: 'user',
      targetId: userId,
      reason,
      ip,
      metadata: { expires_at: issued.expires_at.toISOString() },
    });
    return issued;
  }

  async findTontines(query: string, staff: StaffSession, ip: string | null) {
    const q = query.trim();
    if (q.length < 2) return [];
    const isCode = /^LIK-/i.test(q);
    const rows = await this.tontines.find({
      where: isCode
        ? { invite_code: q.toUpperCase() }
        : { name: ILike(`%${q.replace(/[%_\\]/g, '\\$&')}%`) },
      order: { created_at: 'DESC' },
      take: 20,
    });
    await this.audit.record(staff.staffId, 'TONTINE_SEARCH', {
      ip,
      metadata: { query: isCode ? 'code' : q, results: rows.length },
    });
    return rows.map((t) => ({
      id: t.id,
      name: t.name,
      status: t.status,
      season: t.season,
      currency: t.currency,
      amount_per_member: t.amount_per_member,
      created_at: t.created_at,
    }));
  }

  /** Vue en lecture seule d'une tontine, numéros masqués. */
  async tontineDetail(
    tontineId: string,
    staff: StaffSession,
    ip: string | null,
  ) {
    const tontine = await this.tontines.findOne({ where: { id: tontineId } });
    if (!tontine) throw new NotFoundException('Tontine introuvable');
    const [members, cycles, declarations] = await Promise.all([
      // Le numéro est exclu des lectures par défaut : on le demande
      // explicitement, uniquement pour l'afficher masqué.
      this.memberships
        .createQueryBuilder('m')
        .leftJoinAndSelect('m.user', 'u')
        .addSelect('u.phone_number')
        .where('m.tontine_id = :id', { id: tontineId })
        .orderBy('m.position', 'ASC')
        .getMany(),
      this.cycles.find({
        where: { tontine_id: tontineId },
        relations: ['beneficiary'],
        order: { start_date: 'ASC', created_at: 'ASC' },
      }),
      this.declarations
        .createQueryBuilder('d')
        .select('d.cycle_id', 'cycle_id')
        .addSelect('d.status', 'status')
        .addSelect('COUNT(*)::int', 'count')
        .where('d.tontine_id = :id', { id: tontineId })
        .groupBy('d.cycle_id')
        .addGroupBy('d.status')
        .getRawMany<{ cycle_id: string; status: string; count: number }>(),
    ]);
    await this.audit.record(staff.staffId, 'TONTINE_VIEW', {
      targetType: 'tontine',
      targetId: tontineId,
      ip,
    });
    return {
      id: tontine.id,
      name: tontine.name,
      status: tontine.status,
      season: tontine.season,
      previous_id: tontine.previous_id,
      currency: tontine.currency,
      amount_per_member: tontine.amount_per_member,
      frequency: tontine.frequency,
      selection_method: tontine.selection_method,
      timezone: tontine.timezone,
      grace_days: tontine.grace_days,
      created_at: tontine.created_at,
      members: members.map((m) => ({
        user_id: m.user_id,
        name: m.user?.full_name ?? null,
        phone: maskPhone(m.user?.phone_number),
        role: m.role,
        position: m.position,
      })),
      cycles: cycles.map((c, index) => ({
        id: c.id,
        number: index + 1,
        beneficiary: c.beneficiary?.full_name ?? null,
        status: c.status,
        start_date: c.start_date,
        due_at: c.due_at,
        receipt_confirmed_at: c.receipt_confirmed_at,
        closed_at: c.closed_at,
        declarations: Object.fromEntries(
          declarations
            .filter((d) => d.cycle_id === c.id)
            .map((d) => [d.status, d.count]),
        ),
      })),
    };
  }

  private async summary(userId: string) {
    const user = await this.users.findOne({
      where: { id: userId },
      select: [
        'id',
        'full_name',
        'phone_number',
        'created_at',
        'deleted_at',
        'lock_until',
        'pin_attempts',
        'phone_verified_at',
      ],
    });
    if (!user) throw new NotFoundException('Compte introuvable');
    const memberships = await this.memberships.count({
      where: { user_id: userId },
    });
    return {
      id: user.id,
      full_name: user.full_name,
      phone: maskPhone(user.phone_number),
      created_at: user.created_at,
      deleted: !!user.deleted_at,
      locked_until:
        user.lock_until && user.lock_until > new Date()
          ? user.lock_until
          : null,
      failed_pin_attempts: user.pin_attempts,
      phone_verified: !!user.phone_verified_at,
      tontines: memberships,
    };
  }
}
