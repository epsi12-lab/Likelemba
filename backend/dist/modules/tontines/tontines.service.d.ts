import { Repository } from 'typeorm';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Transaction } from '../../common/entities/transaction.entity';
import { CreateTontineDto } from './dto/create-tontine.dto';
export declare class TontinesService {
    private tontineRepository;
    private membershipRepository;
    private cycleRepository;
    private transactionRepository;
    private readonly logger;
    constructor(tontineRepository: Repository<Tontine>, membershipRepository: Repository<Membership>, cycleRepository: Repository<Cycle>, transactionRepository: Repository<Transaction>);
    create(createTontineDto: CreateTontineDto, creatorId: string): Promise<Tontine>;
    private generateInviteCode;
    join(inviteCode: string, userId: string): Promise<Membership>;
    findAll(userId: string): Promise<Tontine[]>;
    findOne(id: string): Promise<Tontine>;
    update(id: string, userId: string, updateData: Partial<CreateTontineDto>): Promise<Tontine>;
    removeMember(tontineId: string, adminId: string, memberId: string): Promise<void>;
    delete(id: string, userId: string): Promise<void>;
}
