import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';
import { Tontine } from './tontine.entity';

export enum CycleStatus {
  ACTIVE = 'ACTIVE',
  OPEN = 'OPEN',
  COLLECTING = 'COLLECTING',
  PAID = 'PAID',
  DELAYED = 'DELAYED',
}

@Entity('cycles')
export class Cycle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tontine_id: string;

  @ManyToOne(() => Tontine)
  @JoinColumn({ name: 'tontine_id' })
  tontine: Tontine;

  @Column()
  beneficiary_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'beneficiary_id' })
  beneficiary: User;

  // Colonnes « date » : PostgreSQL les renvoie sous forme de chaîne AAAA-MM-JJ.
  @Column({ type: 'date' })
  start_date: string;

  @Column({ type: 'date' })
  end_date: string;

  /** Échéance du tour : 18 h, heure locale de la tontine, le jour de end_date. */
  @Column({ type: 'timestamptz', nullable: true })
  due_at: Date | null;

  /** Fin du délai de grâce : au-delà, un versement compte en retard. */
  @Column({ type: 'timestamptz', nullable: true })
  grace_until: Date | null;

  @Column({
    type: 'enum',
    enum: CycleStatus,
    default: CycleStatus.ACTIVE,
  })
  status: CycleStatus;

  /** Le bénéficiaire confirme avoir reçu la cagnotte. */
  @Column({ type: 'timestamptz', nullable: true })
  receipt_confirmed_at: Date | null;

  /** L'administrateur clôt le tour ; le tour suivant commence. */
  @Column({ type: 'timestamptz', nullable: true })
  closed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
