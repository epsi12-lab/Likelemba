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
var CyclesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CyclesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const cycle_entity_1 = require("../../common/entities/cycle.entity");
const tontine_entity_1 = require("../../common/entities/tontine.entity");
const membership_entity_1 = require("../../common/entities/membership.entity");
const transaction_entity_1 = require("../../common/entities/transaction.entity");
const auth_service_1 = require("../auth/auth.service");
const schedule_1 = require("@nestjs/schedule");
let CyclesService = CyclesService_1 = class CyclesService {
    cycleRepository;
    tontineRepository;
    membershipRepository;
    transactionRepository;
    authService;
    logger = new common_1.Logger(CyclesService_1.name);
    async onModuleInit() {
        try {
            const result = await this.cycleRepository.update({ status: cycle_entity_1.CycleStatus.OPEN }, { status: cycle_entity_1.CycleStatus.ACTIVE });
            if (result.affected && result.affected > 0) {
                this.logger.log(`Migration: ${result.affected} cycles 'OPEN' mis à jour en 'ACTIVE'`);
            }
        }
        catch (e) {
            this.logger.error('Erreur lors de la migration des cycles OPEN', e);
        }
    }
    constructor(cycleRepository, tontineRepository, membershipRepository, transactionRepository, authService) {
        this.cycleRepository = cycleRepository;
        this.tontineRepository = tontineRepository;
        this.membershipRepository = membershipRepository;
        this.transactionRepository = transactionRepository;
        this.authService = authService;
    }
    async handleDailyChecks() {
        this.logger.log('Lancement de la vérification quotidienne des cycles...');
        await this.checkDelayedCycles();
        await this.sendPaymentReminders();
    }
    async checkDelayedCycles() {
        const now = new Date();
        const delayedCycles = await this.cycleRepository.find({
            where: {
                status: cycle_entity_1.CycleStatus.ACTIVE,
            },
            relations: ['tontine'],
        });
        for (const cycle of delayedCycles) {
            if (new Date(cycle.end_date) < now) {
                cycle.status = cycle_entity_1.CycleStatus.DELAYED;
                await this.cycleRepository.save(cycle);
                this.logger.warn(`Cycle ${cycle.id} marqué comme EN RETARD`);
                this.simulateNotification(cycle.beneficiary_id, 'Retard de paiement', `Le cycle de votre tontine ${cycle.tontine.name} est en retard.`);
            }
        }
    }
    async sendPaymentReminders() {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const today = new Date();
        const activeCycles = await this.cycleRepository.find({
            where: { status: cycle_entity_1.CycleStatus.ACTIVE },
            relations: ['tontine'],
        });
        for (const cycle of activeCycles) {
            const endDate = new Date(cycle.end_date);
            if (this.isSameDay(endDate, tomorrow)) {
                const members = await this.membershipRepository.find({ where: { tontine_id: cycle.tontine_id } });
                for (const member of members) {
                    this.simulateNotification(member.user_id, 'Rappel Cotisation (J-1)', `Demain est le jour de cotisation pour le groupe ${cycle.tontine.name}.`);
                }
            }
            if (this.isSameDay(endDate, today)) {
                const members = await this.membershipRepository.find({ where: { tontine_id: cycle.tontine_id } });
                for (const member of members) {
                    this.simulateNotification(member.user_id, 'C\'est le Jour J !', `Aujourd'hui est le jour limite pour votre cotisation dans ${cycle.tontine.name}.`);
                }
            }
        }
    }
    isSameDay(d1, d2) {
        return d1.getFullYear() === d2.getFullYear() &&
            d1.getMonth() === d2.getMonth() &&
            d1.getDate() === d2.getDate();
    }
    simulateNotification(userId, title, body) {
        this.logger.log(`[NOTIFICATION pour ${userId}] ${title}: ${body}`);
    }
    async createInitialCycle(tontineId) {
        const tontine = await this.tontineRepository.findOne({ where: { id: tontineId } });
        if (!tontine) {
            throw new common_1.NotFoundException('Tontine not found');
        }
        const memberCount = await this.membershipRepository.count({
            where: { tontine_id: tontineId },
        });
        if (memberCount < 2) {
            throw new common_1.BadRequestException('Une tontine doit avoir au moins 2 membres pour pouvoir être démarrée.');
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
            status: cycle_entity_1.CycleStatus.ACTIVE,
        });
        tontine.status = tontine_entity_1.TontineStatus.ACTIVE;
        await this.tontineRepository.save(tontine);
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
        endDate.setHours(18, 0, 0, 0);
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
__decorate([
    (0, schedule_1.Cron)(schedule_1.CronExpression.EVERY_DAY_AT_MIDNIGHT),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CyclesService.prototype, "handleDailyChecks", null);
exports.CyclesService = CyclesService = CyclesService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(cycle_entity_1.Cycle)),
    __param(1, (0, typeorm_1.InjectRepository)(tontine_entity_1.Tontine)),
    __param(2, (0, typeorm_1.InjectRepository)(membership_entity_1.Membership)),
    __param(3, (0, typeorm_1.InjectRepository)(transaction_entity_1.Transaction)),
    __param(4, (0, common_1.Inject)((0, common_1.forwardRef)(() => auth_service_1.AuthService))),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        auth_service_1.AuthService])
], CyclesService);
//# sourceMappingURL=cycles.service.js.map