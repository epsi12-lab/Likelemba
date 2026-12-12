import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { DeclarationProof } from '../../common/entities/declaration-proof.entity';
import { DeviceToken } from '../../common/entities/device-token.entity';
import { Notification } from '../../common/entities/notification.entity';
import { JoinRequest } from '../../common/entities/join-request.entity';
import { SeasonInvitation } from '../../common/entities/season-invitation.entity';
import { Tontine, TontineStatus } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { User } from '../../common/entities/user.entity';
import {
  Bucket,
  FILE_STORAGE,
  type FileStorage,
} from '../storage/file-storage';
import { ImageService } from '../storage/image.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ReliabilityService } from '../reliability/reliability.service';

const avatarPath = (userId: string, key: string) =>
  `users/${userId}/${key}.webp`;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
    @Inject(FILE_STORAGE) private storage: FileStorage,
    private images: ImageService,
    private reliability: ReliabilityService,
  ) {}

  /** Profil de l'utilisateur connecté, avec sa ponctualité et ses chiffres. */
  async me(id: string) {
    const [user, reliability, stats] = await Promise.all([
      this.findOneWithPhone(id),
      this.reliability.forUser(id),
      this.stats(id),
    ]);
    return { ...user, reliability, stats };
  }

  /**
   * Tontines en attente ou en cours, tontines terminées et tours déjà reçus
   * (cycles payés dont l'utilisateur était le bénéficiaire).
   */
  async stats(userId: string) {
    const counts = await this.membershipRepository
      .createQueryBuilder('m')
      .innerJoin(Tontine, 't', 't.id = m.tontine_id')
      .select(
        `COUNT(*) FILTER (WHERE t.status IN (:...open))`,
        'active_tontines',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE t.status = :done)`,
        'completed_tontines',
      )
      .where('m.user_id = :userId', { userId })
      .setParameters({
        open: [TontineStatus.PENDING, TontineStatus.ACTIVE],
        done: TontineStatus.COMPLETED,
      })
      .getRawOne<{ active_tontines: string; completed_tontines: string }>();
    const turnsReceived = await this.userRepository.manager.count(Cycle, {
      where: { beneficiary_id: userId, status: CycleStatus.PAID },
    });
    return {
      active_tontines: Number(counts?.active_tontines ?? 0),
      completed_tontines: Number(counts?.completed_tontines ?? 0),
      turns_received: turnsReceived,
    };
  }

  /**
   * Supprime le compte à la demande de son titulaire (PIN déjà vérifié).
   *
   * Tant qu'il participe à une tontine en attente ou en cours, l'utilisateur
   * a des engagements envers le groupe : il doit d'abord la quitter, la
   * supprimer ou attendre sa fin. Ensuite, le compte est anonymisé plutôt
   * qu'effacé, pour que l'historique des tontines terminées reste lisible
   * par les autres membres : nom remplacé, numéro libéré, PIN inutilisable,
   * sessions révoquées. Sa photo, les preuves jointes à ses déclarations,
   * ses notifications et ses appareils sont supprimés.
   */
  async deleteAccount(userId: string): Promise<void> {
    const user = await this.findOne(userId);
    const engaged = await this.membershipRepository
      .createQueryBuilder('m')
      .innerJoin(Tontine, 't', 't.id = m.tontine_id')
      .select('t.name', 'name')
      .where('m.user_id = :userId', { userId })
      .andWhere('t.status IN (:...open)', {
        open: [TontineStatus.PENDING, TontineStatus.ACTIVE],
      })
      .orderBy('t.name')
      .getRawMany<{ name: string }>();
    if (engaged.length) {
      throw new ConflictException(
        `Vous participez encore à ${engaged.length > 1 ? 'des tontines' : 'une tontine'} : ${engaged
          .map((t) => t.name)
          .join(
            ', ',
          )}. Quittez-la, supprimez-la si elle n'a pas démarré, ou attendez sa fin avant de supprimer votre compte.`,
      );
    }

    const unusablePin = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      await bcrypt.genSalt(),
    );
    const proofPaths = await this.userRepository.manager.transaction(
      async (m) => {
        const proofs = await m
          .createQueryBuilder(DeclarationProof, 'p')
          .innerJoin('p.declaration', 'd')
          .select('p.id', 'id')
          .addSelect('p.storage_path', 'path')
          .where('d.user_id = :userId', { userId })
          .getRawMany<{ id: string; path: string }>();
        if (proofs.length) {
          await m.delete(DeclarationProof, { id: In(proofs.map((p) => p.id)) });
        }
        await m.delete(Notification, { user_id: userId });
        await m.delete(JoinRequest, { user_id: userId });
        await m.delete(SeasonInvitation, { user_id: userId });
        await m.delete(DeviceToken, { user_id: userId });
        await m
          .createQueryBuilder()
          .update(User)
          .set({
            full_name: 'Compte supprimé',
            phone_number: `supprime:${userId}`,
            pin_hash: unusablePin,
            avatar_key: null,
            push_reminders: false,
            push_activity: false,
            pin_attempts: 0,
            lock_until: null,
            otp_hash: null,
            otp_purpose: null,
            otp_expires_at: null,
            otp_sent_at: null,
            phone_verified_at: null,
            deleted_at: () => 'now()',
            token_version: () => 'token_version + 1',
          })
          .where('id = :userId', { userId })
          .execute();
        return proofs.map((p) => p.path);
      },
    );

    // Les fichiers partent après la base : au pire il reste un fichier
    // orphelin, jamais une ligne qui pointe vers un fichier disparu.
    if (user.avatar_key) {
      await this.removeFile(avatarPath(userId, user.avatar_key));
    }
    if (proofPaths.length) {
      try {
        await this.storage.remove(Bucket.PROOFS, proofPaths);
      } catch {
        this.logger.warn(
          `${proofPaths.length} preuve(s) d'un compte supprimé à retirer manuellement`,
        );
      }
    }
    this.logger.log(`Compte ${userId} supprimé à la demande de son titulaire`);
  }

  /** Seul le titulaire voit son numéro : il n'est pas chargé par défaut. */
  private async findOneWithPhone(id: string): Promise<User> {
    const user = await this.userRepository
      .createQueryBuilder('u')
      .addSelect('u.phone_number')
      .where('u.id = :id', { id })
      .getOne();
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    return user;
  }

  async findOne(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    return user;
  }

  async updateProfile(id: string, updateData: UpdateProfileDto): Promise<User> {
    const user = await this.findOne(id);
    if (updateData.full_name) user.full_name = updateData.full_name;
    return this.userRepository.save(user);
  }

  /** Remplace la photo de profil ; l'ancienne est supprimée du stockage. */
  async setAvatar(userId: string, file?: Buffer): Promise<User> {
    const user = await this.findOne(userId);
    const image = await this.images.avatar(file as Buffer);
    const key = randomUUID();
    await this.storage.put(
      Bucket.AVATARS,
      avatarPath(userId, key),
      image.data,
      image.contentType,
    );
    const previous = user.avatar_key;
    await this.userRepository.update({ id: userId }, { avatar_key: key });
    if (previous) await this.removeFile(avatarPath(userId, previous));
    return this.findOne(userId);
  }

  async removeAvatar(userId: string): Promise<User> {
    const user = await this.findOne(userId);
    if (user.avatar_key) {
      await this.userRepository.update({ id: userId }, { avatar_key: null });
      await this.removeFile(avatarPath(userId, user.avatar_key));
    }
    return this.findOne(userId);
  }

  /**
   * Photo d'un utilisateur, servie à lui-même ou à une personne avec qui il
   * partage une tontine. Dans tous les autres cas : 404, sans dire si la
   * personne existe ou a une photo.
   */
  async getAvatar(
    requesterId: string,
    targetId: string,
  ): Promise<{ data: Buffer; key: string }> {
    const notFound = new NotFoundException('Photo introuvable');
    if (
      requesterId !== targetId &&
      !(await this.shareTontine(requesterId, targetId))
    ) {
      throw notFound;
    }
    const target = await this.userRepository.findOne({
      where: { id: targetId },
    });
    if (!target?.avatar_key) throw notFound;
    const data = await this.storage.get(
      Bucket.AVATARS,
      avatarPath(targetId, target.avatar_key),
    );
    return { data, key: target.avatar_key };
  }

  private async shareTontine(a: string, b: string): Promise<boolean> {
    const count = await this.membershipRepository
      .createQueryBuilder('ma')
      .innerJoin(
        Membership,
        'mb',
        'mb.tontine_id = ma.tontine_id AND mb.user_id = :b',
        { b },
      )
      .where('ma.user_id = :a', { a })
      .getCount();
    return count > 0;
  }

  private async removeFile(path: string) {
    try {
      await this.storage.remove(Bucket.AVATARS, [path]);
    } catch {
      this.logger.warn('Ancienne photo de profil à supprimer manuellement');
    }
  }
}
