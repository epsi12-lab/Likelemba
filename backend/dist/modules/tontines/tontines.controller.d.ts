import { TontinesService } from './tontines.service';
import { CreateTontineDto } from './dto/create-tontine.dto';
export declare class TontinesController {
    private tontinesService;
    constructor(tontinesService: TontinesService);
    create(createTontineDto: CreateTontineDto, req: any): Promise<import("../../common/entities/tontine.entity").Tontine>;
    findAll(req: any): Promise<import("../../common/entities/tontine.entity").Tontine[]>;
    findOne(id: string): Promise<import("../../common/entities/tontine.entity").Tontine>;
}
