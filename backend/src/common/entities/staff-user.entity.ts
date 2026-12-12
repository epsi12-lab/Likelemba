import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum StaffRole {
  /** Support : recherche, déblocage, réinitialisation du PIN, lecture. */
  SUPPORT = 'SUPPORT',
  /** Administrateur technique : tout le support, plus le journal d'audit. */
  ADMIN = 'ADMIN',
}

/**
 * Membre de l'équipe Likelemba (back-office, ADR-0009). Compte distinct des
 * comptes membres : mot de passe et code de double authentification
 * obligatoires, créé uniquement en ligne de commande.
 */
@Entity('staff_users')
export class StaffUser {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_staff_users',
  })
  id: string;

  @Column({ unique: true })
  email: string;

  @Column()
  full_name: string;

  @Column({ type: 'enum', enum: StaffRole, default: StaffRole.SUPPORT })
  role: StaffRole;

  @Column({ select: false })
  password_hash: string;

  /** Secret TOTP chiffré (AES-256-GCM), jamais en clair en base. */
  @Column({ type: 'text', select: false })
  totp_secret_encrypted: string;

  /** Dernier pas de temps TOTP accepté : un code ne sert qu'une fois. */
  @Column({ type: 'bigint', default: 0, select: false })
  totp_last_step: string;

  @Column({ type: 'integer', default: 0 })
  failed_attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  locked_until: Date | null;

  /** Augmentée à chaque changement sensible : invalide les sessions. */
  @Column({ type: 'integer', default: 0 })
  token_version: number;

  @Column({ type: 'timestamptz', nullable: true })
  last_login_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  disabled_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
