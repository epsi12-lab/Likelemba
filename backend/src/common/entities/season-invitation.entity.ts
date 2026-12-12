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

export enum SeasonInvitationStatus {
  /** En attente de la réponse du membre. */
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
  /** La saison a démarré sans réponse : le membre n'en fait pas partie. */
  EXPIRED = 'EXPIRED',
}

/**
 * Invitation d'un membre de la saison précédente dans la nouvelle saison.
 * Une nouvelle saison est un nouvel engagement : chacun accepte ou refuse.
 */
@Entity('season_invitations')
@Index('UQ_season_invitations_member', ['tontine_id', 'user_id'], {
  unique: true,
})
@Index('IDX_season_invitations_user', ['user_id', 'status'])
export class SeasonInvitation {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_season_invitations',
  })
  id: string;

  /** La nouvelle saison. */
  @Column()
  tontine_id: string;

  @ManyToOne(() => Tontine, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'tontine_id',
    foreignKeyConstraintName: 'FK_season_invitations_tontine',
  })
  tontine: Tontine;

  @Column()
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_season_invitations_user',
  })
  user: User;

  /** Rang du membre dans la saison précédente, repris en ordre fixe. */
  @Column({ type: 'integer' })
  position: number;

  @Column({
    type: 'enum',
    enum: SeasonInvitationStatus,
    default: SeasonInvitationStatus.PENDING,
  })
  status: SeasonInvitationStatus;

  @Column({ type: 'timestamptz', nullable: true })
  decided_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
