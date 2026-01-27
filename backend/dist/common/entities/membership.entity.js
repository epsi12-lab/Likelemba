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
exports.Membership = exports.MembershipRole = void 0;
const typeorm_1 = require("typeorm");
const user_entity_1 = require("./user.entity");
const tontine_entity_1 = require("./tontine.entity");
var MembershipRole;
(function (MembershipRole) {
    MembershipRole["ADMIN"] = "ADMIN";
    MembershipRole["MEMBER"] = "MEMBER";
})(MembershipRole || (exports.MembershipRole = MembershipRole = {}));
let Membership = class Membership {
    id;
    tontine_id;
    tontine;
    user_id;
    user;
    role;
    position;
    is_active;
    created_at;
    updated_at;
};
exports.Membership = Membership;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Membership.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], Membership.prototype, "tontine_id", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => tontine_entity_1.Tontine),
    (0, typeorm_1.JoinColumn)({ name: 'tontine_id' }),
    __metadata("design:type", tontine_entity_1.Tontine)
], Membership.prototype, "tontine", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], Membership.prototype, "user_id", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => user_entity_1.User),
    (0, typeorm_1.JoinColumn)({ name: 'user_id' }),
    __metadata("design:type", user_entity_1.User)
], Membership.prototype, "user", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: MembershipRole,
        default: MembershipRole.MEMBER,
    }),
    __metadata("design:type", String)
], Membership.prototype, "role", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'integer', nullable: true }),
    __metadata("design:type", Number)
], Membership.prototype, "position", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], Membership.prototype, "is_active", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], Membership.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], Membership.prototype, "updated_at", void 0);
exports.Membership = Membership = __decorate([
    (0, typeorm_1.Entity)('memberships')
], Membership);
//# sourceMappingURL=membership.entity.js.map