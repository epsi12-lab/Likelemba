import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../../common/entities/user.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { TontineStatus } from '../../common/entities/tontine.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
    @InjectRepository(Cycle)
    private cycleRepository: Repository<Cycle>,
  ) {}

  async findOne(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const memberships = await this.membershipRepository.find({
      where: { user_id: id },
      relations: ['tontine'],
    });
    const tontineIds = memberships.map((m) => m.tontine_id);

    const totalTontines = memberships.filter((m) => m.tontine?.status === TontineStatus.ACTIVE).length;
    const completedCycles = tontineIds.length > 0
      ? await this.cycleRepository.count({ where: { tontine_id: In(tontineIds), status: CycleStatus.PAID } })
      : 0;

    (user as any).total_tontines = totalTontines;
    (user as any).completed_cycles = completedCycles;

    return user;
  }

  async updateProfile(id: string, updateData: { full_name?: string; profile_photo_url?: string }): Promise<User> {
    const user = await this.findOne(id);
    if (updateData.full_name) user.full_name = updateData.full_name;
    if (updateData.profile_photo_url) user.profile_photo_url = updateData.profile_photo_url;
    return this.userRepository.save(user);
  }
}
