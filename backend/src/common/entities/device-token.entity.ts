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
import { User } from './user.entity';

export enum DevicePlatform {
  ANDROID = 'android',
  IOS = 'ios',
  WEB = 'web',
}

/** Jeton d'envoi push (Firebase Cloud Messaging) d'un appareil connecté. */
@Entity('device_tokens')
export class DeviceToken {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_device_tokens',
  })
  id: string;

  @Index('IDX_device_tokens_user')
  @Column()
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_device_tokens_user',
  })
  user: User;

  /** Un jeton appartient à un seul appareil, donc à un seul compte à la fois. */
  @Index('UQ_device_tokens_token', { unique: true })
  @Column({ type: 'varchar', length: 1024 })
  token: string;

  @Column({ type: 'varchar', length: 10 })
  platform: DevicePlatform;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  /** Dernier enregistrement : les jetons inactifs depuis longtemps sont purgés. */
  @UpdateDateColumn({ type: 'timestamptz' })
  last_seen_at: Date;
}
