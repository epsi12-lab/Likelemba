import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';

@Injectable()
export class CyclesService {
  constructor(
    @InjectRepository(Cycle)
    private cycleRepository: Repository<Cycle>,
    @InjectRepository(Tontine)
    private tontineRepository: Repository<Tontine>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
  ) {}

  async createInitialCycle(tontineId: string): Promise<Cycle> {
    const tontine = await this.tontineRepository.findOne({ where: { id: tontineId } });
    if (!tontine) {
      throw new NotFoundException('Tontine not found');
    }

    // Trouver le membre en position 1 pour le premier cycle
    const beneficiaryMembership = await this.membershipRepository.findOne({
      where: { tontine_id: tontineId, position: 1 },
    });

    if (!beneficiaryMembership) {
      throw new NotFoundException('No member found for the first position');
    }

    const startDate = new Date();
    const endDate = this.calculateEndDate(startDate, tontine.frequency);

    const cycle = this.cycleRepository.create({
      tontine_id: tontineId,
      beneficiary_id: beneficiaryMembership.user_id,
      start_date: startDate,
      end_date: endDate,
      status: CycleStatus.OPEN,
    });

    return this.cycleRepository.save(cycle);
  }

  async deleteByTontine(tontineId: string): Promise<void> {
    const cycles = await this.cycleRepository.find({
      where: { tontine_id: tontineId },
    });
    
    // Si on veut aussi supprimer les transactions ici, 
    // il faudrait injecter TransactionRepository ou utiliser QueryRunner.
    // Pour l'instant on garde la logique dans TontinesService pour la simplicité du fix.
    if (cycles.length > 0) {
      await this.cycleRepository.remove(cycles);
    }
  }

  private calculateEndDate(startDate: Date, frequency: string): Date {
    const endDate = new Date(startDate);
    if (frequency === 'DAILY') {
      endDate.setDate(endDate.getDate() + 1);
    } else if (frequency === 'WEEKLY') {
      endDate.setDate(endDate.getDate() + 7);
    } else if (frequency === 'MONTHLY') {
      endDate.setMonth(endDate.getMonth() + 1);
    }
    return endDate;
  }

  async findByTontine(tontineId: string): Promise<Cycle[]> {
    return this.cycleRepository.find({
      where: { tontine_id: tontineId },
      order: { start_date: 'DESC' },
    });
  }
}
