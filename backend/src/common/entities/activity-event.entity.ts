import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

export enum ActivityType {
  TONTINE_STARTED = 'TONTINE_STARTED',
  MEMBER_JOINED = 'MEMBER_JOINED',
  MEMBER_LEFT = 'MEMBER_LEFT',
  DECLARATION_SUBMITTED = 'DECLARATION_SUBMITTED',
  DECLARATION_UPDATED = 'DECLARATION_UPDATED',
  PROOF_ADDED = 'PROOF_ADDED',
  DECLARATION_VALIDATED = 'DECLARATION_VALIDATED',
  DECLARATION_REFUSED = 'DECLARATION_REFUSED',
  INFO_REQUESTED = 'INFO_REQUESTED',
  DECLARATION_DISPUTED = 'DECLARATION_DISPUTED',
  RECEIPT_CONFIRMED = 'RECEIPT_CONFIRMED',
  CYCLE_CLOSED = 'CYCLE_CLOSED',
  SWAP_REQUESTED = 'SWAP_REQUESTED',
  SWAP_ACCEPTED = 'SWAP_ACCEPTED',
  SWAP_DECLINED = 'SWAP_DECLINED',
  SWAP_APPROVED = 'SWAP_APPROVED',
  SWAP_REJECTED = 'SWAP_REJECTED',
  SWAP_CANCELLED = 'SWAP_CANCELLED',
  TONTINE_COMPLETED = 'TONTINE_COMPLETED',
  ADMIN_TRANSFERRED = 'ADMIN_TRANSFERRED',
  SEASON_CREATED = 'SEASON_CREATED',
  SEASON_DECLINED = 'SEASON_DECLINED',
}

/**
 * Fil d'activité d'une tontine. Les lignes ne sont jamais modifiées ; elles
 * préparent le journal chaîné de l'étape 4. Le contenu ne porte que des
 * identifiants et des montants, aucune donnée de contact.
 */
@Entity('activity_events')
@Index('IDX_activity_events_tontine_created', ['tontine_id', 'created_at'])
export class ActivityEvent {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_activity_events',
  })
  id: string;

  @Column({ type: 'uuid' })
  tontine_id: string;

  @Column({ type: 'uuid', nullable: true })
  actor_id: string | null;

  @ManyToOne(() => User)
  @JoinColumn({
    name: 'actor_id',
    foreignKeyConstraintName: 'FK_activity_events_actor',
  })
  actor: User | null;

  @Column({ type: 'enum', enum: ActivityType })
  type: ActivityType;

  @Column({ type: 'jsonb', default: {} })
  data: Record<string, string | number | boolean | null>;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
