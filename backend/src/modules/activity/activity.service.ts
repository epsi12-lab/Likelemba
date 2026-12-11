import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import {
  ActivityEvent,
  ActivityType,
} from '../../common/entities/activity-event.entity';
import { Membership } from '../../common/entities/membership.entity';

export type ActivityData = Record<string, string | number | boolean | null>;

@Injectable()
export class ActivityService {
  constructor(
    @InjectRepository(ActivityEvent)
    private readonly events: Repository<ActivityEvent>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
  ) {}

  async record(
    tontineId: string,
    actorId: string | null,
    type: ActivityType,
    data: ActivityData = {},
  ): Promise<void> {
    await this.events.insert({
      tontine_id: tontineId,
      actor_id: actorId,
      type,
      data,
    });
  }

  /** Fil d'activité, du plus récent au plus ancien, réservé aux membres. */
  async list(
    tontineId: string,
    userId: string,
    options: { limit?: number; before?: Date } = {},
  ) {
    const member = await this.memberships.exists({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (!member) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }
    const limit = Math.min(Math.max(options.limit ?? 30, 1), 100);
    const events = await this.events.find({
      where: {
        tontine_id: tontineId,
        ...(options.before ? { created_at: LessThan(options.before) } : {}),
      },
      relations: ['actor'],
      order: { created_at: 'DESC' },
      take: limit,
    });
    return events.map((e) => ({
      id: e.id,
      type: e.type,
      data: e.data,
      created_at: e.created_at,
      actor: e.actor ? { id: e.actor.id, full_name: e.actor.full_name } : null,
    }));
  }
}
