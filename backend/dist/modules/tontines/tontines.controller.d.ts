import { TontinesService } from './tontines.service';
import { CreateTontineDto } from './dto/create-tontine.dto';
import { CyclesService } from '../cycles/cycles.service';
export declare class TontinesController {
    private tontinesService;
    private cyclesService;
    constructor(tontinesService: TontinesService, cyclesService: CyclesService);
    create(createTontineDto: CreateTontineDto, req: any): Promise<import("../../common/entities/tontine.entity").Tontine>;
    join(body: {
        inviteCode: string;
    }, req: any): Promise<import("../../common/entities/membership.entity").Membership>;
    start(id: string): Promise<import("../../common/entities/cycle.entity").Cycle>;
    findAll(req: any): Promise<import("../../common/entities/tontine.entity").Tontine[]>;
    findOne(id: string): Promise<import("../../common/entities/tontine.entity").Tontine>;
    update(id: string, updateData: Partial<CreateTontineDto>, req: any): Promise<import("../../common/entities/tontine.entity").Tontine>;
    delete(id: string, req: any): Promise<void>;
    removeMember(id: string, memberId: string, req: any): Promise<void>;
}
