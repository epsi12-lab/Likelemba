import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffAuditLog } from '../../common/entities/staff-audit-log.entity';

/** Journal des actions de l'équipe : ajout seulement. */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(StaffAuditLog)
    private readonly logs: Repository<StaffAuditLog>,
  ) {}

  async record(
    staffId: string | null,
    action: string,
    details: {
      targetType?: string;
      targetId?: string;
      reason?: string;
      metadata?: Record<string, unknown>;
      ip?: string | null;
    } = {},
  ): Promise<void> {
    await this.logs.insert({
      staff_id: staffId,
      action,
      target_type: details.targetType ?? null,
      target_id: details.targetId ?? null,
      reason: details.reason ?? null,
      metadata: (details.metadata ?? null) as never,
      ip: details.ip ?? null,
    });
  }

  list(limit: number) {
    return this.logs.find({ order: { created_at: 'DESC' }, take: limit });
  }
}
