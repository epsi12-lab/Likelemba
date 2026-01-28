import { Repository } from 'typeorm';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { CreateTontineDto } from './dto/create-tontine.dto';
export declare class TontinesService {
    private tontineRepository;
    private membershipRepository;
    constructor(tontineRepository: Repository<Tontine>, membershipRepository: Repository<Membership>);
    create(createTontineDto: CreateTontineDto, creatorId: string): Promise<Tontine>;
    join(tontineId: string, userId: string): Promise<Membership>;
    findAll(userId: string): Promise<Tontine[]>;
    findOne(id: string): Promise<Tontine>;
    update(id: string, userId: string, updateData: Partial<CreateTontineDto>): Promise<Tontine>;
    removeMember(tontineId: string, adminId: string, memberId: string): Promise<void>;
}
