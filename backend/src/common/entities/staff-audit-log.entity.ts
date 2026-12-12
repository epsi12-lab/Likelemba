import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Journal des actions de l'équipe dans le back-office : qui, quoi, sur quoi,
 * pourquoi, quand. Une ligne n'est jamais modifiée ni supprimée.
 */
@Entity('staff_audit_logs')
@Index('IDX_staff_audit_logs_created', ['created_at'])
export class StaffAuditLog {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_staff_audit_logs',
  })
  id: string;

  /** Null pour une tentative de connexion sur un compte inconnu. */
  @Column({ type: 'uuid', nullable: true })
  staff_id: string | null;

  @Column({ type: 'varchar', length: 64 })
  action: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  target_type: string | null;

  @Column({ type: 'uuid', nullable: true })
  target_id: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
