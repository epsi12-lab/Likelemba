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
exports.TontinesController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const tontines_service_1 = require("./tontines.service");
const create_tontine_dto_1 = require("./dto/create-tontine.dto");
const cycles_service_1 = require("../cycles/cycles.service");
let TontinesController = class TontinesController {
    tontinesService;
    cyclesService;
    constructor(tontinesService, cyclesService) {
        this.tontinesService = tontinesService;
        this.cyclesService = cyclesService;
    }
    create(createTontineDto, req) {
        return this.tontinesService.create(createTontineDto, req.user.userId);
    }
    join(body, req) {
        return this.tontinesService.join(body.inviteCode, req.user.userId);
    }
    async start(id) {
        return this.cyclesService.createInitialCycle(id);
    }
    findAll(req) {
        return this.tontinesService.findAll(req.user.userId);
    }
    findOne(id) {
        return this.tontinesService.findOne(id);
    }
    update(id, updateData, req) {
        return this.tontinesService.update(id, req.user.userId, updateData);
    }
    delete(id, req) {
        return this.tontinesService.delete(id, req.user.userId);
    }
    removeMember(id, memberId, req) {
        return this.tontinesService.removeMember(id, req.user.userId, memberId);
    }
};
exports.TontinesController = TontinesController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_tontine_dto_1.CreateTontineDto, Object]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "create", null);
__decorate([
    (0, common_1.Post)('join'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "join", null);
__decorate([
    (0, common_1.Post)(':id/start'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], TontinesController.prototype, "start", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "delete", null);
__decorate([
    (0, common_1.Delete)(':id/members/:memberId'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Param)('memberId')),
    __param(2, (0, common_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", void 0)
], TontinesController.prototype, "removeMember", null);
exports.TontinesController = TontinesController = __decorate([
    (0, common_1.Controller)('tontines'),
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    __metadata("design:paramtypes", [tontines_service_1.TontinesService,
        cycles_service_1.CyclesService])
], TontinesController);
//# sourceMappingURL=tontines.controller.js.map