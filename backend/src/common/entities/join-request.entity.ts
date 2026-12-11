import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Tontine } from './tontine.entity';
import { User } from './user.entity';

export enum JoinRequestStatus {
  /** En attente de la décision de l'administrateur. */
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
  /** La tontine a démarré avant la décision : plus personne ne peut entrer. */
  EXPIRED = 'EXPIRED',
}

/**
 * Demande d'adhésion faite avec un code d'invitation. Le code ne suffit pas
 * pour entrer : l'administrateur accepte ou refuse chaque demande.
 */
@Entity('join_requests')
@Index('IDX_join_requests_tontine', ['tontine_id', 'created_at'])
@Index('UQ_join_requests_pending', ['tontine_id', 'user_id'], {
  unique: true,
  where: `"status" = 'PENDING'`,
})
export class JoinRequest {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_join_requests',
  })
  id: string;

  @Column()
  tontine_id: string;

  @ManyToOne(() => Tontine, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'tontine_id',
    foreignKeyConstraintName: 'FK_join_requests_tontine',
  })
  tontine: Tontine;

  @Column()
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_join_requests_user',
  })
  user: User;

  @Column({
    type: 'enum',
    enum: JoinRequestStatus,
    default: JoinRequestStatus.PENDING,
  })
  status: JoinRequestStatus;

  @Column({ type: 'uuid', nullable: true })
  decided_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  decided_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
