"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const bcrypt = __importStar(require("bcrypt"));
const user_entity_1 = require("../../common/entities/user.entity");
let AuthService = class AuthService {
    userRepository;
    jwtService;
    constructor(userRepository, jwtService) {
        this.userRepository = userRepository;
        this.jwtService = jwtService;
    }
    async register(registerDto) {
        const { phone_number, full_name, pin } = registerDto;
        const existingUser = await this.userRepository.findOne({
            where: { phone_number },
        });
        if (existingUser) {
            throw new common_1.ConflictException('User with this phone number already exists');
        }
        const salt = await bcrypt.genSalt();
        const pin_hash = await bcrypt.hash(pin, salt);
        const user = this.userRepository.create({
            phone_number,
            full_name,
            pin_hash,
        });
        await this.userRepository.save(user);
        return this.generateToken(user);
    }
    async login(loginDto) {
        const { phone_number, pin } = loginDto;
        const user = await this.userRepository.findOne({
            where: { phone_number },
            select: ['id', 'phone_number', 'full_name', 'pin_hash', 'pin_attempts', 'lock_until'],
        });
        if (!user) {
            throw new common_1.UnauthorizedException('Identifiants invalides');
        }
        if (user.lock_until && user.lock_until > new Date()) {
            throw new common_1.UnauthorizedException(`Compte temporairement bloqué jusqu'à ${user.lock_until.toLocaleTimeString()}`);
        }
        const isPinValid = await bcrypt.compare(pin, user.pin_hash);
        if (isPinValid) {
            user.pin_attempts = 0;
            user.lock_until = null;
            await this.userRepository.save(user);
            return this.generateToken(user);
        }
        else {
            user.pin_attempts = (user.pin_attempts || 0) + 1;
            if (user.pin_attempts >= 3) {
                const lockDuration = 15;
                const lockUntil = new Date();
                lockUntil.setMinutes(lockUntil.getMinutes() + lockDuration);
                user.lock_until = lockUntil;
                user.pin_attempts = 0;
                await this.userRepository.save(user);
                throw new common_1.UnauthorizedException(`PIN incorrect. Compte bloqué pour ${lockDuration} minutes.`);
            }
            else {
                await this.userRepository.save(user);
                throw new common_1.UnauthorizedException(`PIN incorrect. Tentatives restantes : ${3 - user.pin_attempts}`);
            }
        }
    }
    async validatePin(userId, pin) {
        const user = await this.userRepository.findOne({
            where: { id: userId },
            select: ['pin_hash', 'pin_attempts', 'lock_until'],
        });
        if (!user) {
            return false;
        }
        if (user.lock_until && user.lock_until > new Date()) {
            throw new common_1.UnauthorizedException(`Compte temporairement bloqué jusqu'à ${user.lock_until.toLocaleTimeString()}`);
        }
        const isValid = await bcrypt.compare(pin, user.pin_hash);
        if (isValid) {
            user.pin_attempts = 0;
            user.lock_until = null;
            await this.userRepository.save(user);
            return true;
        }
        else {
            user.pin_attempts = (user.pin_attempts || 0) + 1;
            if (user.pin_attempts >= 3) {
                const lockDuration = 15;
                const lockUntil = new Date();
                lockUntil.setMinutes(lockUntil.getMinutes() + lockDuration);
                user.lock_until = lockUntil;
                user.pin_attempts = 0;
                await this.userRepository.save(user);
                throw new common_1.UnauthorizedException(`PIN incorrect. Compte bloqué pour ${lockDuration} minutes après 3 tentatives.`);
            }
            else {
                await this.userRepository.save(user);
                throw new common_1.UnauthorizedException(`PIN incorrect. Tentatives restantes : ${3 - user.pin_attempts}`);
            }
        }
    }
    generateToken(user) {
        const payload = { sub: user.id, phone: user.phone_number };
        return {
            access_token: this.jwtService.sign(payload),
            user: {
                id: user.id,
                phone_number: user.phone_number,
                full_name: user.full_name,
            },
        };
    }
    async requestResetPin(phoneNumber) {
        const user = await this.userRepository.findOne({ where: { phone_number: phoneNumber } });
        if (!user) {
            throw new common_1.UnauthorizedException('User not found');
        }
        console.log(`OTP pour réinitialisation PIN envoyé au ${phoneNumber}: 123456`);
        return { message: 'OTP sent' };
    }
    async verifyOtp(phoneNumber, otp) {
        if (otp !== '123456') {
            throw new common_1.UnauthorizedException('Invalid OTP');
        }
        const user = await this.userRepository.findOne({ where: { phone_number: phoneNumber } });
        if (!user) {
            throw new common_1.UnauthorizedException('User not found');
        }
        return { success: true, message: 'OTP verified' };
    }
    async resetPin(phoneNumber, otp, newPin) {
        if (otp !== '123456') {
            throw new common_1.UnauthorizedException('Invalid OTP');
        }
        const user = await this.userRepository.findOne({ where: { phone_number: phoneNumber } });
        if (!user) {
            throw new common_1.UnauthorizedException('User not found');
        }
        const salt = await bcrypt.genSalt();
        user.pin_hash = await bcrypt.hash(newPin, salt);
        await this.userRepository.save(user);
        return { message: 'PIN reset successful' };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.User)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        jwt_1.JwtService])
], AuthService);
//# sourceMappingURL=auth.service.js.map