import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

// Limite dédiée pour les routes sensibles (brute force / spam SMS-OTP)
const AUTH_THROTTLE = { default: { limit: 10, ttl: 60000 } };

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Throttle(AUTH_THROTTLE)
  @Post('register')
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  verifyOtp(
    @Body('phone_number') phoneNumber: string,
    @Body('otp') otp: string,
  ) {
    return this.authService.verifyOtp(phoneNumber, otp);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('request-reset-pin')
  @HttpCode(HttpStatus.OK)
  requestResetPin(@Body('phone_number') phoneNumber: string) {
    return this.authService.requestResetPin(phoneNumber);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('reset-pin')
  @HttpCode(HttpStatus.OK)
  resetPin(
    @Body('phone_number') phoneNumber: string,
    @Body('otp') otp: string,
    @Body('new_pin') newPin: string,
  ) {
    return this.authService.resetPin(phoneNumber, otp, newPin);
  }
}
