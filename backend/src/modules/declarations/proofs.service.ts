import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { ActivityType } from '../../common/entities/activity-event.entity';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { DeclarationProof } from '../../common/entities/declaration-proof.entity';
import {
  Declaration,
  DeclarationStatus,
} from '../../common/entities/declaration.entity';
import { Membership } from '../../common/entities/membership.entity';
import { ActivityService } from '../activity/activity.service';
import {
  Bucket,
  FILE_STORAGE,
  type FileStorage,
} from '../storage/file-storage';
import { ImageService } from '../storage/image.service';

/** Nombre de preuves par déclaration (capture, reçu, échange…). */
export const MAX_PROOFS_PER_DECLARATION = 3;

/** Durée de validité des liens de consultation. */
const SIGNED_URL_SECONDS = 10 * 60;

/** Une preuve se modifie tant que la déclaration n'est pas tranchée. */
const EDITABLE = [DeclarationStatus.DECLARED, DeclarationStatus.NEEDS_INFO];

@Injectable()
export class ProofsService {
  private readonly logger = new Logger(ProofsService.name);

  constructor(
    @InjectRepository(DeclarationProof)
    private readonly proofs: Repository<DeclarationProof>,
    @InjectRepository(Declaration)
    private readonly declarations: Repository<Declaration>,
    @InjectRepository(Cycle)
    private readonly cycles: Repository<Cycle>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly images: ImageService,
    private readonly activity: ActivityService,
  ) {}

  async add(declarationId: string, userId: string, file?: Buffer) {
    const declaration = await this.editableByAuthor(declarationId, userId);
    const count = await this.proofs.count({
      where: { declaration_id: declarationId },
    });
    if (count >= MAX_PROOFS_PER_DECLARATION) {
      throw new BadRequestException(
        `${MAX_PROOFS_PER_DECLARATION} preuves au maximum par déclaration`,
      );
    }

    const image = await this.images.proof(file as Buffer);
    const id = randomUUID();
    const path = `tontines/${declaration.tontine_id}/${declaration.id}/${id}.webp`;
    await this.storage.put(Bucket.PROOFS, path, image.data, image.contentType);
    try {
      await this.proofs.insert({
        id,
        declaration_id: declaration.id,
        storage_path: path,
        size_bytes: image.data.length,
        width: image.width,
        height: image.height,
      });
    } catch (error) {
      await this.removeFiles([path]);
      throw error;
    }

    await this.activity.record(
      declaration.tontine_id,
      userId,
      ActivityType.PROOF_ADDED,
      { declaration_id: declaration.id, cycle_id: declaration.cycle_id },
    );
    return (await this.list(declarationId, userId)).find((p) => p.id === id);
  }

  /** Preuves d'une déclaration, visibles par tous les membres de la tontine. */
  async list(declarationId: string, userId: string) {
    const declaration = await this.findDeclaration(declarationId);
    await this.assertMember(declaration.tontine_id, userId);
    const rows = await this.proofs
      .createQueryBuilder('p')
      .addSelect('p.storage_path')
      .where('p.declaration_id = :id', { id: declarationId })
      .orderBy('p.created_at', 'ASC')
      .getMany();
    const urls = await this.storage.signedUrls(
      Bucket.PROOFS,
      rows.map((r) => r.storage_path),
      SIGNED_URL_SECONDS,
    );
    return rows.map((r, i) => ({
      id: r.id,
      url: urls[i],
      expires_in: SIGNED_URL_SECONDS,
      width: r.width,
      height: r.height,
      size_bytes: r.size_bytes,
      created_at: r.created_at,
    }));
  }

  async remove(declarationId: string, proofId: string, userId: string) {
    await this.editableByAuthor(declarationId, userId);
    const proof = await this.proofs
      .createQueryBuilder('p')
      .addSelect('p.storage_path')
      .where('p.id = :proofId AND p.declaration_id = :declarationId', {
        proofId,
        declarationId,
      })
      .getOne();
    if (!proof) throw new NotFoundException('Preuve introuvable');
    await this.proofs.delete({ id: proof.id });
    await this.removeFiles([proof.storage_path]);
  }

  /** Nombre de preuves par déclaration (tableau du tour, file à valider). */
  async countByDeclaration(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.proofs
      .createQueryBuilder('p')
      .select('p.declaration_id', 'id')
      .addSelect('COUNT(*)::int', 'count')
      .where({ declaration_id: In(ids) })
      .groupBy('p.declaration_id')
      .getRawMany<{ id: string; count: number }>();
    return new Map(rows.map((r) => [r.id, Number(r.count)]));
  }

  /** Suppression des fichiers : une panne du stockage ne bloque pas l'action. */
  async removeFiles(paths: string[]) {
    try {
      await this.storage.remove(Bucket.PROOFS, paths);
    } catch {
      this.logger.warn(
        `${paths.length} fichier(s) de preuve à supprimer manuellement`,
      );
    }
  }

  private async editableByAuthor(declarationId: string, userId: string) {
    const declaration = await this.findDeclaration(declarationId);
    if (declaration.user_id !== userId) {
      throw new ForbiddenException(
        'Seul l’auteur de la déclaration gère ses preuves',
      );
    }
    if (!EDITABLE.includes(declaration.status)) {
      throw new BadRequestException(
        'Les preuves ne se modifient plus une fois la déclaration tranchée',
      );
    }
    const cycle = await this.cycles.findOneBy({ id: declaration.cycle_id });
    if (
      !cycle ||
      cycle.closed_at ||
      ![CycleStatus.ACTIVE, CycleStatus.DELAYED].includes(cycle.status)
    ) {
      throw new BadRequestException('Ce tour est clôturé');
    }
    return declaration;
  }

  private async findDeclaration(id: string) {
    const declaration = await this.declarations.findOneBy({ id });
    if (!declaration) throw new NotFoundException('Déclaration introuvable');
    return declaration;
  }

  private async assertMember(tontineId: string, userId: string) {
    const member = await this.memberships.exists({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (!member) {
      throw new ForbiddenException("Vous n'êtes pas membre de cette tontine");
    }
  }
}
