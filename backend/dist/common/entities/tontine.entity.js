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
exports.Tontine = exports.Currency = exports.Frequency = exports.SelectionMethod = exports.TontineStatus = void 0;
const typeorm_1 = require("typeorm");
const user_entity_1 = require("./user.entity");
var TontineStatus;
(function (TontineStatus) {
    TontineStatus["PENDING"] = "PENDING";
    TontineStatus["ACTIVE"] = "ACTIVE";
    TontineStatus["COMPLETED"] = "COMPLETED";
})(TontineStatus || (exports.TontineStatus = TontineStatus = {}));
var SelectionMethod;
(function (SelectionMethod) {
    SelectionMethod["FIXED"] = "FIXED";
    SelectionMethod["RANDOM"] = "RANDOM";
})(SelectionMethod || (exports.SelectionMethod = SelectionMethod = {}));
var Frequency;
(function (Frequency) {
    Frequency["DAILY"] = "DAILY";
    Frequency["WEEKLY"] = "WEEKLY";
    Frequency["MONTHLY"] = "MONTHLY";
})(Frequency || (exports.Frequency = Frequency = {}));
var Currency;
(function (Currency) {
    Currency["USD"] = "USD";
    Currency["CDF"] = "CDF";
})(Currency || (exports.Currency = Currency = {}));
let Tontine = class Tontine {
    id;
    name;
    description;
    amount_per_member;
    currency;
    frequency;
    status;
    selection_method;
    creator_id;
    creator;
    invite_code;
    created_at;
    updated_at;
};
exports.Tontine = Tontine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Tontine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], Tontine.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", String)
], Tontine.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2 }),
    __metadata("design:type", Number)
], Tontine.prototype, "amount_per_member", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: Currency,
        default: Currency.USD,
    }),
    __metadata("design:type", String)
], Tontine.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: Frequency,
        default: Frequency.WEEKLY,
    }),
    __metadata("design:type", String)
], Tontine.prototype, "frequency", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: TontineStatus,
        default: TontineStatus.PENDING,
    }),
    __metadata("design:type", String)
], Tontine.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: SelectionMethod,
        default: SelectionMethod.FIXED,
    }),
    __metadata("design:type", String)
], Tontine.prototype, "selection_method", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], Tontine.prototype, "creator_id", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => user_entity_1.User),
    (0, typeorm_1.JoinColumn)({ name: 'creator_id' }),
    __metadata("design:type", user_entity_1.User)
], Tontine.prototype, "creator", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, nullable: true }),
    __metadata("design:type", String)
], Tontine.prototype, "invite_code", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], Tontine.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], Tontine.prototype, "updated_at", void 0);
exports.Tontine = Tontine = __decorate([
    (0, typeorm_1.Entity)('tontines')
], Tontine);
//# sourceMappingURL=tontine.entity.js.map