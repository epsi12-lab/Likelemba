import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  verifyOtp(@Body('phone_number') phoneNumber: string, @Body('otp') otp: string) {
    return this.authService.verifyOtp(phoneNumber, otp);
  }

  @Post('request-reset-pin')
  @HttpCode(HttpStatus.OK)
  requestResetPin(@Body('phone_number') phoneNumber: string) {
    return this.authService.requestResetPin(phoneNumber);
  }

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
