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
Object.defineProperty(exports, "__esModule", { value: true });
exports.Cycle = exports.CycleStatus = void 0;
const typeorm_1 = require("typeorm");
const user_entity_1 = require("./user.entity");
const tontine_entity_1 = require("./tontine.entity");
var CycleStatus;
(function (CycleStatus) {
    CycleStatus["ACTIVE"] = "ACTIVE";
    CycleStatus["OPEN"] = "OPEN";
    CycleStatus["COLLECTING"] = "COLLECTING";
    CycleStatus["PAID"] = "PAID";
    CycleStatus["DELAYED"] = "DELAYED";
})(CycleStatus || (exports.CycleStatus = CycleStatus = {}));
let Cycle = class Cycle {
    id;
    tontine_id;
    tontine;
    beneficiary_id;
    beneficiary;
    start_date;
    end_date;
    status;
    created_at;
    updated_at;
};
exports.Cycle = Cycle;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Cycle.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], Cycle.prototype, "tontine_id", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => tontine_entity_1.Tontine),
    (0, typeorm_1.JoinColumn)({ name: 'tontine_id' }),
    __metadata("design:type", tontine_entity_1.Tontine)
], Cycle.prototype, "tontine", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], Cycle.prototype, "beneficiary_id", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => user_entity_1.User),
    (0, typeorm_1.JoinColumn)({ name: 'beneficiary_id' }),
    __metadata("design:type", user_entity_1.User)
], Cycle.prototype, "beneficiary", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'date' }),
    __metadata("design:type", Date)
], Cycle.prototype, "start_date", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'date' }),
    __metadata("design:type", Date)
], Cycle.prototype, "end_date", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: CycleStatus,
        default: CycleStatus.ACTIVE,
    }),
    __metadata("design:type", String)
], Cycle.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], Cycle.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], Cycle.prototype, "updated_at", void 0);
exports.Cycle = Cycle = __decorate([
    (0, typeorm_1.Entity)('cycles')
], Cycle);
//# sourceMappingURL=cycle.entity.js.map