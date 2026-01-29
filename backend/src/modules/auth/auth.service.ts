import {
  Injectable,
  UnauthorizedException,
  ConflictException,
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
      select: ['id', 'phone_number', 'full_name', 'pin_hash'],
    });

    if (user && (await bcrypt.compare(pin, user.pin_hash))) {
      return this.generateToken(user);
    }

    throw new UnauthorizedException('Invalid credentials');
  }

  async validatePin(userId: string, pin: string): Promise<boolean> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['pin_hash'],
    });

    if (!user) {
      return false;
    }

    return bcrypt.compare(pin, user.pin_hash);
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
