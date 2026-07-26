import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../../common/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto) {
    const { phone_number, full_name, pin } = registerDto;

    const existingUser = await this.userRepository.findOne({
      where: { phone_number },
    });

    if (existingUser) {
      throw new ConflictException('User with this phone number already exists');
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

  async login(loginDto: LoginDto) {
    const { phone_number, pin } = loginDto;
    const user = await this.userRepository.findOne({
      where: { phone_number },
      select: ['id', 'phone_number', 'full_name', 'pin_hash', 'pin_attempts', 'lock_until'],
    });

    if (!user) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    // Vérifier si le compte est verrouillé
    if (user.lock_until && user.lock_until > new Date()) {
      throw new UnauthorizedException(`Compte temporairement bloqué jusqu'à ${user.lock_until.toLocaleTimeString()}`);
    }

    const isPinValid = await bcrypt.compare(pin, user.pin_hash);

    if (isPinValid) {
      // Réinitialiser les tentatives en cas de succès
      user.pin_attempts = 0;
      user.lock_until = null;
      await this.userRepository.save(user);
      return this.generateToken(user);
    } else {
      // Incrémenter les tentatives en cas d'échec
      user.pin_attempts = (user.pin_attempts || 0) + 1;
      if (user.pin_attempts >= 3) {
        const lockDuration = 15; // 15 minutes
        const lockUntil = new Date();
        lockUntil.setMinutes(lockUntil.getMinutes() + lockDuration);
        user.lock_until = lockUntil;
        user.pin_attempts = 0;
        await this.userRepository.save(user);
        throw new UnauthorizedException(`PIN incorrect. Compte bloqué pour ${lockDuration} minutes.`);
      } else {
        await this.userRepository.save(user);
        throw new UnauthorizedException(`PIN incorrect. Tentatives restantes : ${3 - user.pin_attempts}`);
      }
    }
  }

  async validatePin(userId: string, pin: string): Promise<boolean> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'pin_hash', 'pin_attempts', 'lock_until'],
    });

    if (!user) {
      return false;
    }

    // Vérifier si le compte est verrouillé
    if (user.lock_until && user.lock_until > new Date()) {
      throw new UnauthorizedException(`Compte temporairement bloqué jusqu'à ${user.lock_until.toLocaleTimeString()}`);
    }

    const isValid = await bcrypt.compare(pin, user.pin_hash);

    if (isValid) {
      // Réinitialiser les tentatives en cas de succès
      user.pin_attempts = 0;
      user.lock_until = null;
      await this.userRepository.save(user);
      return true;
    } else {
      // Incrémenter les tentatives en cas d'échec
      user.pin_attempts = (user.pin_attempts || 0) + 1;
      if (user.pin_attempts >= 3) {
        const lockDuration = 15; // 15 minutes
        const lockUntil = new Date();
        lockUntil.setMinutes(lockUntil.getMinutes() + lockDuration);
        user.lock_until = lockUntil;
        user.pin_attempts = 0; // Réinitialiser pour le prochain cycle après déblocage
        await this.userRepository.save(user);
        throw new UnauthorizedException(`PIN incorrect. Compte bloqué pour ${lockDuration} minutes après 3 tentatives.`);
      } else {
        await this.userRepository.save(user);
        throw new UnauthorizedException(`PIN incorrect. Tentatives restantes : ${3 - user.pin_attempts}`);
      }
    }
  }

  async changePin(userId: string, currentPin: string, newPin: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'pin_hash'],
    });

    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable');
    }

    const isCurrentPinValid = await bcrypt.compare(currentPin, user.pin_hash);
    if (!isCurrentPinValid) {
      throw new UnauthorizedException('PIN actuel incorrect');
    }

    if (!newPin || newPin.length < 4 || newPin.length > 6) {
      throw new BadRequestException('Le nouveau PIN doit contenir entre 4 et 6 caractères');
    }

    const salt = await bcrypt.genSalt();
    user.pin_hash = await bcrypt.hash(newPin, salt);
    await this.userRepository.save(user);

    return { message: 'PIN mis à jour avec succès' };
  }

  private generateToken(user: User) {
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

  async requestResetPin(phoneNumber: string) {
    const user = await this.userRepository.findOne({ where: { phone_number: phoneNumber } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    // Simulation d'envoi OTP
    console.log(`OTP pour réinitialisation PIN envoyé au ${phoneNumber}: 123456`);
    return { message: 'OTP sent' };
  }

  async verifyOtp(phoneNumber: string, otp: string) {
    // Dans le MVP, on accepte le code 123456 pour le test
    if (otp !== '123456') {
      throw new UnauthorizedException('Invalid OTP');
    }

    const user = await this.userRepository.findOne({ where: { phone_number: phoneNumber } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return { success: true, message: 'OTP verified' };
  }

  async resetPin(phoneNumber: string, otp: string, newPin: string) {
    // Dans le MVP, on accepte n'importe quel OTP pour le test, idéalement on valide
    if (otp !== '123456') {
      throw new UnauthorizedException('Invalid OTP');
    }

    const user = await this.userRepository.findOne({ where: { phone_number: phoneNumber } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const salt = await bcrypt.genSalt();
    user.pin_hash = await bcrypt.hash(newPin, salt);
    await this.userRepository.save(user);

    return { message: 'PIN reset successful' };
  }
}
