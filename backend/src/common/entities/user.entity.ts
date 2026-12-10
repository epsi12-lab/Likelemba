import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum OtpPurpose {
  VERIFY_PHONE = 'VERIFY_PHONE',
  RESET_PIN = 'RESET_PIN',
}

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

  @Column({ default: 0, select: false })
  pin_attempts: number;

  @Column({ type: 'timestamp', nullable: true, select: false })
  lock_until: Date | null;

  // Code à usage unique (vérification du numéro ou réinitialisation du PIN).
  // Seule son empreinte bcrypt est stockée, jamais le code lui-même.
  @Column({ type: 'varchar', select: false, nullable: true })
  otp_hash: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true, select: false })
  otp_purpose: OtpPurpose | null;

  @Column({ type: 'timestamp', nullable: true, select: false })
  otp_expires_at: Date | null;

  // Essais ratés sur le code en cours : au-delà de la limite, le code est
  // invalidé et il faut en demander un nouveau.
  @Column({ default: 0, select: false })
  otp_attempts: number;

  // Date du dernier envoi, pour imposer un délai entre deux envois.
  @Column({ type: 'timestamp', nullable: true, select: false })
  otp_sent_at: Date | null;

  // Null tant que le titulaire n'a pas prouvé qu'il reçoit les codes envoyés
  // à ce numéro.
  @Column({ type: 'timestamp', nullable: true })
  phone_verified_at: Date | null;

  // Incrémenté à chaque changement ou réinitialisation du PIN : tous les
  // jetons émis avant deviennent invalides.
  @Column({ default: 0, select: false })
  token_version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
