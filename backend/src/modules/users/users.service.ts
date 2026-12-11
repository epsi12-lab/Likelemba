import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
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

  /** Profil de l'utilisateur connecté, avec sa ponctualité. */
  async me(id: string) {
    const [user, reliability] = await Promise.all([
      this.findOne(id),
      this.reliability.forUser(id),
    ]);
    return { ...user, reliability };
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
