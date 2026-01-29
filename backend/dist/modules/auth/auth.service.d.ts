import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { User } from '../../common/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
export declare class AuthService {
    private userRepository;
    private jwtService;
    constructor(userRepository: Repository<User>, jwtService: JwtService);
    register(registerDto: RegisterDto): Promise<{
        access_token: string;
        user: {
            id: string;
            phone_number: string;
            full_name: string;
        };
    }>;
    login(loginDto: LoginDto): Promise<{
        access_token: string;
        user: {
            id: string;
            phone_number: string;
            full_name: string;
        };
    }>;
    validatePin(userId: string, pin: string): Promise<boolean>;
    private generateToken;
    requestResetPin(phoneNumber: string): Promise<{
        message: string;
    }>;
    verifyOtp(phoneNumber: string, otp: string): Promise<{
        success: boolean;
        message: string;
    }>;
    resetPin(phoneNumber: string, otp: string, newPin: string): Promise<{
        message: string;
    }>;
}
