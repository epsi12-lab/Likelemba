import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  phone_number: string;

  @Column()
  full_name: string;

  @Column({ select: false })
  pin_hash: string;

  @Column({ type: 'float', default: 100 })
  trust_score: number;

  @Column({ nullable: true })
  profile_photo_url: string;

  @Column({ default: 0 })
  pin_attempts: number;

  @Column({ type: 'timestamp', nullable: true })
  lock_until: Date | null;

  @Column({ type: 'varchar', select: false, nullable: true })
  reset_otp_hash: string | null;

  @Column({ type: 'timestamp', nullable: true })
  reset_otp_expires_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
