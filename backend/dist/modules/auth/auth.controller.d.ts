import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
export declare class AuthController {
    private authService;
    constructor(authService: AuthService);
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
    verifyOtp(phoneNumber: string, otp: string): Promise<{
        success: boolean;
        message: string;
    }>;
    requestResetPin(phoneNumber: string): Promise<{
        message: string;
    }>;
    resetPin(phoneNumber: string, otp: string, newPin: string): Promise<{
        message: string;
    }>;
}
