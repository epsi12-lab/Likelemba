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
  USD = 'USD',
  CDF = 'CDF',
}

@Entity('tontines')
export class Tontine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount_per_member: number;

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
}
