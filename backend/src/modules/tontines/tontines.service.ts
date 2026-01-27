import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership, MembershipRole } from '../../common/entities/membership.entity';
import { CreateTontineDto } from './dto/create-tontine.dto';

@Injectable()
export class TontinesService {
  constructor(
    @InjectRepository(Tontine)
    private tontineRepository: Repository<Tontine>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
  ) {}

  async create(createTontineDto: CreateTontineDto, creatorId: string): Promise<Tontine> {
    const tontine = this.tontineRepository.create({
      ...createTontineDto,
      creator_id: creatorId,
    });

    const savedTontine = await this.tontineRepository.save(tontine);

    // Le créateur devient automatiquement l'ADMIN du groupe
    const membership = this.membershipRepository.create({
      tontine_id: savedTontine.id,
      user_id: creatorId,
      role: MembershipRole.ADMIN,
      position: 1, // Par défaut, l'admin est le premier, pourra être modifié
    });

    await this.membershipRepository.save(membership);

    return savedTontine;
  }

  async join(tontineId: string, userId: string): Promise<Membership> {
    // Vérifier si déjà membre
    const existing = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: userId },
    });
    if (existing) return existing;

    // Compter les membres actuels pour définir la position
    const count = await this.membershipRepository.count({
      where: { tontine_id: tontineId },
    });

    const membership = this.membershipRepository.create({
      tontine_id: tontineId,
      user_id: userId,
      role: MembershipRole.MEMBER,
      position: count + 1,
    });

    return this.membershipRepository.save(membership);
  }

  async findAll(userId: string): Promise<Tontine[]> {
    // Trouver toutes les tontines où l'utilisateur est membre
    const memberships = await this.membershipRepository.find({
      where: { user_id: userId },
      relations: ['tontine'],
    });

    return memberships.map((m) => m.tontine);
  }

  async findOne(id: string): Promise<Tontine> {
    const tontine = await this.tontineRepository.findOne({ where: { id } });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }
    return tontine;
  }
}
