import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Tontine } from './tontine.entity';
import { User } from './user.entity';

export enum SwapStatus {
  /** En attente de l'accord du membre sollicité. */
  PENDING_TARGET = 'PENDING_TARGET',
  /** Les deux membres sont d'accord ; en attente de l'administrateur. */
  PENDING_ADMIN = 'PENDING_ADMIN',
  APPROVED = 'APPROVED',
  DECLINED = 'DECLINED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

/** Demande d'échange de tours entre deux membres (ordre fixe seulement). */
@Entity('turn_swaps')
@Index('IDX_turn_swaps_tontine', ['tontine_id', 'created_at'])
export class TurnSwap {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_turn_swaps' })
  id: string;

  @Column()
  tontine_id: string;

  @ManyToOne(() => Tontine)
  @JoinColumn({
    name: 'tontine_id',
    foreignKeyConstraintName: 'FK_turn_swaps_tontine',
  })
  tontine: Tontine;

  @Column()
  requester_id: string;

  @ManyToOne(() => User)
  @JoinColumn({
    name: 'requester_id',
    foreignKeyConstraintName: 'FK_turn_swaps_requester',
  })
  requester: User;

  @Column()
  target_id: string;

  @ManyToOne(() => User)
  @JoinColumn({
    name: 'target_id',
    foreignKeyConstraintName: 'FK_turn_swaps_target',
  })
  target: User;

  @Column({
    type: 'enum',
    enum: SwapStatus,
    default: SwapStatus.PENDING_TARGET,
  })
  status: SwapStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  message: string | null;

  /** Motif d'un refus (membre sollicité ou administrateur). */
  @Column({ type: 'varchar', length: 500, nullable: true })
  decision_reason: string | null;

  @Column({ type: 'uuid', nullable: true })
  decided_by: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
