import { Repository } from 'typeorm';
import { Cycle } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
export declare class CyclesService {
    private cycleRepository;
    private tontineRepository;
    private membershipRepository;
    constructor(cycleRepository: Repository<Cycle>, tontineRepository: Repository<Tontine>, membershipRepository: Repository<Membership>);
    createInitialCycle(tontineId: string): Promise<Cycle>;
    deleteByTontine(tontineId: string): Promise<void>;
    private calculateEndDate;
    findByTontine(tontineId: string): Promise<Cycle[]>;
}
