import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { PhoneNumberDto, ResetPinDto, VerifyOtpDto } from './dto/auth.dto';

// Limite dédiée pour les routes sensibles (force brute, envoi massif de codes)
const AUTH_THROTTLE = { default: { limit: 10, ttl: 60000 } };
// Routes qui ne font qu'envoyer un code : plus strict. Le délai de 60 s par
// numéro (AuthConfig) protège en plus chaque destinataire contre l'envoi
// massif de SMS.
const OTP_SEND_THROTTLE = { default: { limit: 5, ttl: 60000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Même limite que la connexion : une famille inscrite depuis un même
  // réseau (même adresse IP) ne doit pas être bloquée.
  @Throttle(AUTH_THROTTLE)
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('verify-phone')
  @HttpCode(HttpStatus.OK)
  verifyPhone(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyPhone(dto);
  }

  @Throttle(OTP_SEND_THROTTLE)
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  resendVerification(@Body() dto: PhoneNumberDto) {
    return this.authService.resendVerification(dto.phone_number);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Throttle(OTP_SEND_THROTTLE)
  @Post('request-reset-pin')
  @HttpCode(HttpStatus.OK)
  requestResetPin(@Body() dto: PhoneNumberDto) {
    return this.authService.requestResetPin(dto.phone_number);
  }

  @Throttle(AUTH_THROTTLE)
  @Post('reset-pin')
  @HttpCode(HttpStatus.OK)
  resetPin(@Body() dto: ResetPinDto) {
    return this.authService.resetPin(dto);
  }
}
