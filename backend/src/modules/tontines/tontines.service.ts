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
