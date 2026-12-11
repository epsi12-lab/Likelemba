import {
  AfterLoad,
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { fromMinor } from '../money';
import { Cycle } from './cycle.entity';
import { Currency, Tontine } from './tontine.entity';
import { User } from './user.entity';

/** Cycle de vie d'un versement déclaré. */
export enum DeclarationStatus {
  /** Déclaré par le membre, en attente de validation. */
  DECLARED = 'DECLARED',
  /** Le valideur demande une précision ; le membre complète sa déclaration. */
  NEEDS_INFO = 'NEEDS_INFO',
  VALIDATED = 'VALIDATED',
  /** Refusée : le membre peut déclarer à nouveau. Ne pénalise pas le score. */
  REFUSED = 'REFUSED',
  /** Le bénéficiaire conteste une déclaration validée ; l'admin tranche. */
  DISPUTED = 'DISPUTED',
}

export enum PaymentMethod {
  MOBILE_MONEY = 'MOBILE_MONEY',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CASH = 'CASH',
  OTHER = 'OTHER',
}

/**
 * Versement déclaré par un membre pour un tour. L'argent ne passe jamais par
 * Likelemba : la déclaration n'est qu'une trace, validée par l'administrateur
 * (ou par le bénéficiaire quand c'est l'administrateur qui verse).
 */
@Entity('declarations')
@Check('CHK_declarations_amount_positive', '"amount_minor" > 0')
@Index('UQ_declarations_active_per_member', ['cycle_id', 'user_id'], {
  unique: true,
  where: `"status" <> 'REFUSED'`,
})
export class Declaration {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_declarations',
  })
  id: string;

  @Index('IDX_declarations_cycle')
  @Column()
  cycle_id: string;

  @ManyToOne(() => Cycle)
  @JoinColumn({
    name: 'cycle_id',
    foreignKeyConstraintName: 'FK_declarations_cycle',
  })
  cycle: Cycle;

  @Index('IDX_declarations_tontine')
  @Column()
  tontine_id: string;

  @ManyToOne(() => Tontine)
  @JoinColumn({
    name: 'tontine_id',
    foreignKeyConstraintName: 'FK_declarations_tontine',
  })
  tontine: Tontine;

  @Index('IDX_declarations_user')
  @Column()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_declarations_user',
  })
  user: User;

  /** Montant en centimes, imposé par la tontine (jamais fourni par le client). */
  @Column({ type: 'integer' })
  amount_minor: number;

  /** Montant lisible ("50.25"), calculé au chargement. */
  amount: string;

  @Column({ type: 'enum', enum: Currency })
  currency: Currency;

  @Column({ type: 'enum', enum: PaymentMethod })
  method: PaymentMethod;

  /** Référence de l'opération (Mobile Money, virement…), facultative. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  reference: string | null;

  /** Date du paiement déclarée par le membre, dans le fuseau de la tontine. */
  @Column({ type: 'date' })
  paid_on: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  @Column({
    type: 'enum',
    enum: DeclarationStatus,
    default: DeclarationStatus.DECLARED,
  })
  status: DeclarationStatus;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string | null;

  @ManyToOne(() => User)
  @JoinColumn({
    name: 'reviewed_by',
    foreignKeyConstraintName: 'FK_declarations_reviewer',
  })
  reviewer: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewed_at: Date | null;

  /** Motif d'un refus, d'une demande de précision ou d'une contestation. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  review_reason: string | null;

  /** Fixé à la validation : paiement déclaré au plus tard à la fin du délai de grâce. */
  @Column({ type: 'boolean', nullable: true })
  on_time: boolean | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @AfterLoad()
  computeAmount() {
    this.amount = fromMinor(this.amount_minor);
  }
}
