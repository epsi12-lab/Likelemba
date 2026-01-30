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
exports.TontinesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const tontine_entity_1 = require("../../common/entities/tontine.entity");
const membership_entity_1 = require("../../common/entities/membership.entity");
const cycle_entity_1 = require("../../common/entities/cycle.entity");
const transaction_entity_1 = require("../../common/entities/transaction.entity");
let TontinesService = class TontinesService {
    tontineRepository;
    membershipRepository;
    cycleRepository;
    transactionRepository;
    constructor(tontineRepository, membershipRepository, cycleRepository, transactionRepository) {
        this.tontineRepository = tontineRepository;
        this.membershipRepository = membershipRepository;
        this.cycleRepository = cycleRepository;
        this.transactionRepository = transactionRepository;
    }
    async create(createTontineDto, creatorId) {
        const invite_code = this.generateInviteCode();
        const tontine = this.tontineRepository.create({
            ...createTontineDto,
            creator_id: creatorId,
            invite_code,
        });
        const savedTontine = await this.tontineRepository.save(tontine);
        const membership = this.membershipRepository.create({
            tontine_id: savedTontine.id,
            user_id: creatorId,
            role: membership_entity_1.MembershipRole.ADMIN,
            position: 1,
        });
        await this.membershipRepository.save(membership);
        return savedTontine;
    }
    generateInviteCode() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = '';
        for (let i = 0; i < 4; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return `LIK-${code}`;
    }
    async join(inviteCode, userId) {
        const tontine = await this.tontineRepository.findOne({
            where: [{ invite_code: inviteCode }, { id: (inviteCode && inviteCode.length === 36) ? inviteCode : undefined }],
        });
        if (!tontine) {
            throw new common_1.NotFoundException('Tontine non trouvée avec ce code');
        }
        const tontineId = tontine.id;
        const existing = await this.membershipRepository.findOne({
            where: { tontine_id: tontineId, user_id: userId },
        });
        if (existing)
            return existing;
        const count = await this.membershipRepository.count({
            where: { tontine_id: tontineId },
        });
        const membership = this.membershipRepository.create({
            tontine_id: tontineId,
            user_id: userId,
            role: membership_entity_1.MembershipRole.MEMBER,
            position: count + 1,
        });
        return this.membershipRepository.save(membership);
    }
    async findAll(userId) {
        const memberships = await this.membershipRepository.find({
            where: { user_id: userId },
            relations: ['tontine'],
        });
        return memberships.map((m) => m.tontine);
    }
    async findOne(id) {
        const tontine = await this.tontineRepository.findOne({
            where: { id },
            relations: ['creator'],
        });
        if (!tontine) {
            throw new common_1.NotFoundException('Tontine not found');
        }
        const memberships = await this.membershipRepository.find({
            where: { tontine_id: id },
            relations: ['user'],
            order: { position: 'ASC' },
        });
        tontine.members = memberships;
        return tontine;
    }
    async update(id, userId, updateData) {
        const tontine = await this.findOne(id);
        const membership = await this.membershipRepository.findOne({
            where: { tontine_id: id, user_id: userId, role: membership_entity_1.MembershipRole.ADMIN },
        });
        if (!membership) {
            throw new common_1.NotFoundException('Only admin can update tontine info');
        }
        Object.assign(tontine, updateData);
        return this.tontineRepository.save(tontine);
    }
    async removeMember(tontineId, adminId, memberId) {
        const adminMembership = await this.membershipRepository.findOne({
            where: { tontine_id: tontineId, user_id: adminId, role: membership_entity_1.MembershipRole.ADMIN },
        });
        if (!adminMembership) {
            throw new common_1.NotFoundException('Only admin can remove members');
        }
        if (adminId === memberId) {
            throw new common_1.NotFoundException('Admin cannot remove themselves');
        }
        const memberMembership = await this.membershipRepository.findOne({
            where: { tontine_id: tontineId, user_id: memberId },
        });
        if (!memberMembership) {
            throw new common_1.NotFoundException('Member not found');
        }
        await this.membershipRepository.remove(memberMembership);
    }
    async delete(id, userId) {
        const tontine = await this.findOne(id);
        if (tontine.creator_id !== userId) {
            throw new common_1.NotFoundException('Only creator can delete tontine');
        }
        const memberships = await this.membershipRepository.find({
            where: { tontine_id: id },
        });
        await this.membershipRepository.remove(memberships);
        const cycles = await this.cycleRepository.find({
            where: { tontine_id: id },
        });
        for (const cycle of cycles) {
            const transactions = await this.transactionRepository.find({
                where: { cycle_id: cycle.id },
            });
            if (transactions.length > 0) {
                await this.transactionRepository.remove(transactions);
            }
        }
        if (cycles.length > 0) {
            await this.cycleRepository.remove(cycles);
        }
        await this.tontineRepository.remove(tontine);
    }
};
exports.TontinesService = TontinesService;
exports.TontinesService = TontinesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(tontine_entity_1.Tontine)),
    __param(1, (0, typeorm_1.InjectRepository)(membership_entity_1.Membership)),
    __param(2, (0, typeorm_1.InjectRepository)(cycle_entity_1.Cycle)),
    __param(3, (0, typeorm_1.InjectRepository)(transaction_entity_1.Transaction)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository])
], TontinesService);
//# sourceMappingURL=tontines.service.js.map