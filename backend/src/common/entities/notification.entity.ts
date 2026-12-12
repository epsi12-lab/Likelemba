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

/**
 * Types de notifications. Stockés en texte (pas en type énuméré PostgreSQL)
 * pour pouvoir en ajouter sans migration.
 */
export enum NotificationType {
  TONTINE_STARTED = 'TONTINE_STARTED',
  MEMBER_JOINED = 'MEMBER_JOINED',
  JOIN_REQUESTED = 'JOIN_REQUESTED',
  JOIN_ACCEPTED = 'JOIN_ACCEPTED',
  JOIN_DECLINED = 'JOIN_DECLINED',
  DECLARATION_TO_REVIEW = 'DECLARATION_TO_REVIEW',
  DECLARATION_VALIDATED = 'DECLARATION_VALIDATED',
  DECLARATION_REFUSED = 'DECLARATION_REFUSED',
  INFO_REQUESTED = 'INFO_REQUESTED',
  DECLARATION_DISPUTED = 'DECLARATION_DISPUTED',
  NEW_COMMENT = 'NEW_COMMENT',
  ALL_VALIDATED = 'ALL_VALIDATED',
  RECEIPT_CONFIRMED = 'RECEIPT_CONFIRMED',
  CYCLE_STARTED = 'CYCLE_STARTED',
  TONTINE_COMPLETED = 'TONTINE_COMPLETED',
  SWAP_REQUESTED = 'SWAP_REQUESTED',
  SWAP_TO_APPROVE = 'SWAP_TO_APPROVE',
  SWAP_DECIDED = 'SWAP_DECIDED',
  ADMIN_TRANSFERRED = 'ADMIN_TRANSFERRED',
  SEASON_INVITED = 'SEASON_INVITED',
  SEASON_ANSWERED = 'SEASON_ANSWERED',
  REMINDER = 'REMINDER',
  LATE = 'LATE',
}

/** Rappels (désactivables séparément) ou activité du groupe. */
export enum NotificationCategory {
  REMINDER = 'REMINDER',
  ACTIVITY = 'ACTIVITY',
}

/** Notification du centre de notifications ; le push n'en est qu'une copie. */
@Entity('notifications')
@Index('IDX_notifications_user_created', ['user_id', 'created_at'])
@Index('UQ_notifications_user_dedupe', ['user_id', 'dedupe_key'], {
  unique: true,
  where: '"dedupe_key" IS NOT NULL',
})
export class Notification {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_notifications',
  })
  id: string;

  @Column()
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_notifications_user',
  })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  tontine_id: string | null;

  @Column({ type: 'varchar', length: 40 })
  type: NotificationType;

  @Column({ type: 'varchar', length: 20 })
  category: NotificationCategory;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'varchar', length: 500 })
  body: string;

  /** Identifiants utiles à l'app pour ouvrir le bon écran. */
  @Column({ type: 'jsonb', default: {} })
  data: Record<string, string>;

  /** Évite les doublons (rappels envoyés par un traitement horaire). */
  @Column({ type: 'varchar', length: 200, nullable: true, select: false })
  dedupe_key: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  read_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
