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

  @Column({ type: 'date' })
  start_date: Date;

  @Column({ type: 'date' })
  end_date: Date;

  @Column({
    type: 'enum',
    enum: CycleStatus,
    default: CycleStatus.ACTIVE,
  })
  status: CycleStatus;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
