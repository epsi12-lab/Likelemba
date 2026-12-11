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
import { User } from './user.entity';

/** Message du fil d'échanges attaché à une déclaration. */
@Entity('declaration_comments')
export class DeclarationComment {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_declaration_comments',
  })
  id: string;

  @Index('IDX_declaration_comments_declaration')
  @Column()
  declaration_id: string;

  @ManyToOne(() => Declaration, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'declaration_id',
    foreignKeyConstraintName: 'FK_declaration_comments_declaration',
  })
  declaration: Declaration;

  @Column()
  author_id: string;

  @ManyToOne(() => User)
  @JoinColumn({
    name: 'author_id',
    foreignKeyConstraintName: 'FK_declaration_comments_author',
  })
  author: User;

  @Column({ type: 'varchar', length: 1000 })
  body: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
