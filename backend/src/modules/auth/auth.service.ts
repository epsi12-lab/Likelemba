import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { User } from '../../common/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const OTP_TTL_MINUTES = 10;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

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
      select: [
        'id',
        'phone_number',
        'full_name',
        'pin_hash',
        'pin_attempts',
        'lock_until',
      ],
    });

    if (!user) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    // Vérifier si le compte est verrouillé
    if (user.lock_until && user.lock_until > new Date()) {
      throw new UnauthorizedException(
        `Compte temporairement bloqué jusqu'à ${user.lock_until.toLocaleTimeString()}`,
      );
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
        throw new UnauthorizedException(
          `PIN incorrect. Compte bloqué pour ${lockDuration} minutes.`,
        );
      } else {
        await this.userRepository.save(user);
        throw new UnauthorizedException(
          `PIN incorrect. Tentatives restantes : ${3 - user.pin_attempts}`,
        );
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
      throw new UnauthorizedException(
        `Compte temporairement bloqué jusqu'à ${user.lock_until.toLocaleTimeString()}`,
      );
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
        throw new UnauthorizedException(
          `PIN incorrect. Compte bloqué pour ${lockDuration} minutes après 3 tentatives.`,
        );
      } else {
        await this.userRepository.save(user);
        throw new UnauthorizedException(
          `PIN incorrect. Tentatives restantes : ${3 - user.pin_attempts}`,
        );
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
      throw new BadRequestException(
        'Le nouveau PIN doit contenir entre 4 et 6 caractères',
      );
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
    const user = await this.userRepository.findOne({
      where: { phone_number: phoneNumber },
    });

    // Ne jamais révéler si ce numéro est enregistré ou non (évite l'énumération
    // de comptes) : le message est identique dans les deux cas.
    const genericMessage =
      'Si ce numéro est enregistré, un code de vérification a été envoyé';

    if (!user) {
      return { message: genericMessage };
    }

    const otp = randomInt(100000, 1000000).toString();
    const salt = await bcrypt.genSalt();
    user.reset_otp_hash = await bcrypt.hash(otp, salt);
    user.reset_otp_expires_at = new Date(
      Date.now() + OTP_TTL_MINUTES * 60 * 1000,
    );
    await this.userRepository.save(user);

    // TODO: brancher un vrai envoi SMS (Orange/Airtel/M-Pesa ou agrégateur)
    // lors de l'intégration paiement réelle. En attendant, le code n'est
    // visible que dans les logs serveur.
    this.logger.log(
      `OTP de réinitialisation pour ${phoneNumber}: ${otp} (valide ${OTP_TTL_MINUTES} min)`,
    );

    // Uniquement en environnement de test : permet aux tests e2e de
    // dérouler le flux sans passerelle SMS réelle. Jamais en production.
    if (process.env.NODE_ENV === 'test') {
      return { message: genericMessage, debug_otp: otp };
    }

    return { message: genericMessage };
  }

  private async checkResetOtp(phoneNumber: string, otp: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { phone_number: phoneNumber },
      select: [
        'id',
        'phone_number',
        'full_name',
        'reset_otp_hash',
        'reset_otp_expires_at',
      ],
    });

    if (
      !user ||
      !user.reset_otp_hash ||
      !user.reset_otp_expires_at ||
      user.reset_otp_expires_at < new Date()
    ) {
      throw new UnauthorizedException(
        'Code de vérification invalide ou expiré',
      );
    }

    const isValid = await bcrypt.compare(otp, user.reset_otp_hash);
    if (!isValid) {
      throw new UnauthorizedException(
        'Code de vérification invalide ou expiré',
      );
    }

    return user;
  }

  async verifyOtp(phoneNumber: string, otp: string) {
    await this.checkResetOtp(phoneNumber, otp);
    return { success: true, message: 'OTP verified' };
  }

  async resetPin(phoneNumber: string, otp: string, newPin: string) {
    const user = await this.checkResetOtp(phoneNumber, otp);

    if (!newPin || newPin.length < 4 || newPin.length > 6) {
      throw new BadRequestException(
        'Le nouveau PIN doit contenir entre 4 et 6 caractères',
      );
    }

    const salt = await bcrypt.genSalt();
    user.pin_hash = await bcrypt.hash(newPin, salt);
    // Usage unique : le code ne peut pas être rejoué
    user.reset_otp_hash = null;
    user.reset_otp_expires_at = null;
    await this.userRepository.save(user);

    return { message: 'PIN reset successful' };
  }
}
