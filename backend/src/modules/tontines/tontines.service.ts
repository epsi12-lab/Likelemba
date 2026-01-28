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
    const tontine = await this.tontineRepository.findOne({
      where: { id },
      relations: ['creator'],
    });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    // Récupérer les membres
    const memberships = await this.membershipRepository.find({
      where: { tontine_id: id },
      relations: ['user'],
      order: { position: 'ASC' },
    });

    // On peut attacher les membres dynamiquement ou renvoyer un objet personnalisé
    (tontine as any).members = memberships;
    
    return tontine;
  }

  async update(id: string, userId: string, updateData: Partial<CreateTontineDto>): Promise<Tontine> {
    const tontine = await this.findOne(id);
    
    // Vérifier si l'utilisateur est l'admin
    const membership = await this.membershipRepository.findOne({
      where: { tontine_id: id, user_id: userId, role: MembershipRole.ADMIN },
    });

    if (!membership) {
      throw new NotFoundException('Only admin can update tontine info');
    }

    Object.assign(tontine, updateData);
    return this.tontineRepository.save(tontine);
  }

  async removeMember(tontineId: string, adminId: string, memberId: string): Promise<void> {
    // Vérifier si adminId est bien admin
    const adminMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: adminId, role: MembershipRole.ADMIN },
    });

    if (!adminMembership) {
      throw new NotFoundException('Only admin can remove members');
    }

    // On ne peut pas se supprimer soi-même si on est admin
    if (adminId === memberId) {
      throw new NotFoundException('Admin cannot remove themselves');
    }

    const memberMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, user_id: memberId },
    });

    if (!memberMembership) {
      throw new NotFoundException('Member not found');
    }

    await this.membershipRepository.remove(memberMembership);
  }
}
