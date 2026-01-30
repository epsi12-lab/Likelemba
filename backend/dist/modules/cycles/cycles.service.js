"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CyclesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const cycle_entity_1 = require("../../common/entities/cycle.entity");
const tontine_entity_1 = require("../../common/entities/tontine.entity");
const membership_entity_1 = require("../../common/entities/membership.entity");
let CyclesService = class CyclesService {
    cycleRepository;
    tontineRepository;
    membershipRepository;
    constructor(cycleRepository, tontineRepository, membershipRepository) {
        this.cycleRepository = cycleRepository;
        this.tontineRepository = tontineRepository;
        this.membershipRepository = membershipRepository;
    }
    async createInitialCycle(tontineId) {
        const tontine = await this.tontineRepository.findOne({ where: { id: tontineId } });
        if (!tontine) {
            throw new common_1.NotFoundException('Tontine not found');
        }
        const beneficiaryMembership = await this.membershipRepository.findOne({
            where: { tontine_id: tontineId, position: 1 },
        });
        if (!beneficiaryMembership) {
            throw new common_1.NotFoundException('No member found for the first position');
        }
        const startDate = new Date();
        const endDate = this.calculateEndDate(startDate, tontine.frequency);
        const cycle = this.cycleRepository.create({
            tontine_id: tontineId,
            beneficiary_id: beneficiaryMembership.user_id,
            start_date: startDate,
            end_date: endDate,
            status: cycle_entity_1.CycleStatus.OPEN,
        });
        return this.cycleRepository.save(cycle);
    }
    async deleteByTontine(tontineId) {
        const cycles = await this.cycleRepository.find({
            where: { tontine_id: tontineId },
        });
        if (cycles.length > 0) {
            await this.cycleRepository.remove(cycles);
        }
    }
    calculateEndDate(startDate, frequency) {
        const endDate = new Date(startDate);
        if (frequency === 'DAILY') {
            endDate.setDate(endDate.getDate() + 1);
        }
        else if (frequency === 'WEEKLY') {
            endDate.setDate(endDate.getDate() + 7);
        }
        else if (frequency === 'MONTHLY') {
            endDate.setMonth(endDate.getMonth() + 1);
        }
        return endDate;
    }
    async findByTontine(tontineId) {
        return this.cycleRepository.find({
            where: { tontine_id: tontineId },
            order: { start_date: 'DESC' },
        });
    }
};
exports.CyclesService = CyclesService;
exports.CyclesService = CyclesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(cycle_entity_1.Cycle)),
    __param(1, (0, typeorm_1.InjectRepository)(tontine_entity_1.Tontine)),
    __param(2, (0, typeorm_1.InjectRepository)(membership_entity_1.Membership)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository])
], CyclesService);
//# sourceMappingURL=cycles.service.js.map