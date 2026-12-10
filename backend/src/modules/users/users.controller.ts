import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { UsersService } from './users.service';
import { AuthService } from '../auth/auth.service';

@Controller('users')
export class UsersController {
  constructor(
    private usersService: UsersService,
    private authService: AuthService,
  ) {}

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  async getMe(@Request() req: any) {
    return this.usersService.findOne(req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('me')
  async updateMe(
    @Request() req: any,
    @Body() updateData: { full_name?: string; profile_photo_url?: string },
  ) {
    return this.usersService.updateProfile(req.user.userId, updateData);
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('update-pin')
  async updatePin(
    @Request() req: any,
    @Body() body: { current_pin: string; new_pin: string },
  ) {
    return this.authService.changePin(
      req.user.userId,
      body.current_pin,
      body.new_pin,
    );
  }
}
