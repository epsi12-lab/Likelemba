import {
  Check,
  AfterLoad,
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from './user.entity';
import { fromMinor } from '../money';

export enum TontineStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
}

export enum SelectionMethod {
  FIXED = 'FIXED',
  RANDOM = 'RANDOM',
}

export enum Frequency {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
}

export enum Currency {
  EUR = 'EUR',
  USD = 'USD',
  CDF = 'CDF',
}

/** Délai de grâce maximal après l'échéance, en jours. */
export const MAX_GRACE_DAYS = 3;

@Entity('tontines')
@Check('CHK_tontines_grace_days', '"grace_days" >= 0 AND "grace_days" <= 3')
@Check('CHK_tontines_contribution_positive', '"contribution_minor" > 0')
export class Tontine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** Cotisation par membre et par tour, en unités mineures (centimes). */
  @Column({ type: 'integer' })
  contribution_minor: number;

  /**
   * Cotisation en unités majeures (« 50.00 »), calculée à partir de
   * contribution_minor. Conservée dans les réponses de l'API pour l'app.
   */
  amount_per_member: string;

  @Column({
    type: 'enum',
    enum: Currency,
    default: Currency.USD,
  })
  currency: Currency;

  @Column({
    type: 'enum',
    enum: Frequency,
    default: Frequency.WEEKLY,
  })
  frequency: Frequency;

  @Column({
    type: 'enum',
    enum: TontineStatus,
    default: TontineStatus.PENDING,
  })
  status: TontineStatus;

  @Column({
    type: 'enum',
    enum: SelectionMethod,
    default: SelectionMethod.FIXED,
  })
  selection_method: SelectionMethod;

  @Column()
  creator_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'creator_id' })
  creator: User;

  /** Fuseau horaire IANA de la tontine (échéances et rappels à l'heure locale). */
  @Column({ type: 'varchar', length: 64, default: 'Africa/Kinshasa' })
  timezone: string;

  /** Jours de tolérance après l'échéance avant qu'un versement soit en retard. */
  @Column({ type: 'smallint', default: MAX_GRACE_DAYS })
  grace_days: number;

  /** Numéro de saison : 1 à la création, puis +1 à chaque relance. */
  @Column({ type: 'smallint', default: 1 })
  season: number;

  /** Première saison de la série ; null pour une première saison. */
  @Column({ type: 'uuid', nullable: true })
  series_id: string | null;

  /** Saison relancée ; une saison ne se relance qu'une fois. */
  @Index('UQ_tontines_previous', {
    unique: true,
    where: '"previous_id" IS NOT NULL',
  })
  @Column({ type: 'uuid', nullable: true })
  previous_id: string | null;

  @Column({ unique: true, nullable: true })
  invite_code: string;

  // Le code expire pour éviter qu'un lien/QR partagé il y a des mois reste
  // utilisable indéfiniment ; régénérable par l'admin (voir regenerateInviteCode).
  @Column({ type: 'timestamp', nullable: true })
  invite_code_expires_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @AfterLoad()
  computeAmount(): void {
    if (typeof this.contribution_minor === 'number') {
      this.amount_per_member = fromMinor(this.contribution_minor);
    }
  }
}
