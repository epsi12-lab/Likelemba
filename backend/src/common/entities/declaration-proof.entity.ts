import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Declaration } from './declaration.entity';

/**
 * Preuve jointe à une déclaration (capture Mobile Money, reçu de virement…).
 * Le fichier est dans le dossier privé « preuves » ; seule l'API y accède.
 */
@Entity('declaration_proofs')
export class DeclarationProof {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_declaration_proofs',
  })
  id: string;

  @Index('IDX_declaration_proofs_declaration')
  @Column()
  declaration_id: string;

  @ManyToOne(() => Declaration, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'declaration_id',
    foreignKeyConstraintName: 'FK_declaration_proofs_declaration',
  })
  declaration: Declaration;

  /** Chemin dans le dossier : tontines/<tontine>/<déclaration>/<id>.webp */
  @Column({ type: 'varchar', length: 255, select: false })
  storage_path: string;

  @Column({ type: 'integer' })
  size_bytes: number;

  @Column({ type: 'smallint' })
  width: number;

  @Column({ type: 'smallint' })
  height: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
