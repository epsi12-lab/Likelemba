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

  // Jamais chargé par défaut : le numéro n'est transmis qu'à son titulaire
  // (profil, authentification), pas aux autres membres via les relations.
  @Column({ unique: true, select: false })
  phone_number: string;

  @Column()
  full_name: string;

  @Column({ select: false })
  pin_hash: string;

  /**
   * Identifiant de la photo de profil dans le dossier privé « avatars »
   * (users/<id>/<avatar_key>.webp). Change à chaque nouvelle photo, ce qui
   * sert aussi de version pour le cache de l'app. Null : pas de photo.
   */
  @Column({ type: 'uuid', nullable: true })
  avatar_key: string | null;

  /** Préférences d'envoi push ; le centre de notifications reste complet. */
  @Column({ default: true })
  push_reminders: boolean;

  @Column({ default: true })
  push_activity: boolean;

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

  // Date de suppression du compte à la demande de son titulaire. Le compte
  // est alors anonymisé : il ne reste que l'historique des tontines terminées.
  @Column({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
