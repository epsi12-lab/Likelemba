import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { DevicePlatform } from '../../common/entities/device-token.entity';
import { NotificationsService } from './notifications.service';

export class DeviceDto {
  @IsString()
  @Length(20, 1024)
  token: string;

  @IsEnum(DevicePlatform)
  platform: DevicePlatform;
}

export class UnregisterDeviceDto {
  @IsString()
  @Length(20, 1024)
  token: string;
}

export class NotificationSettingsDto {
  @IsBoolean()
  @IsOptional()
  push_reminders?: boolean;

  @IsBoolean()
  @IsOptional()
  push_activity?: boolean;
}

@Controller('notifications')
@UseGuards(AuthGuard('jwt'))
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: string,
    @Query('before') before?: string,
  ) {
    const beforeDate = before ? new Date(before) : undefined;
    if (beforeDate && Number.isNaN(beforeDate.getTime())) {
      throw new BadRequestException('Paramètre « before » invalide');
    }
    return this.service.list(user.userId, {
      limit: limit ? parseInt(limit, 10) || undefined : undefined,
      before: beforeDate,
    });
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: AuthUser) {
    return { unread: await this.service.unreadCount(user.userId) };
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  readAll(@CurrentUser() user: AuthUser) {
    return this.service.markAllRead(user.userId);
  }

  @Post('devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  register(@CurrentUser() user: AuthUser, @Body() dto: DeviceDto) {
    return this.service.registerDevice(user.userId, dto.token, dto.platform);
  }

  @Post('devices/unregister')
  @HttpCode(HttpStatus.NO_CONTENT)
  unregister(@CurrentUser() user: AuthUser, @Body() dto: UnregisterDeviceDto) {
    return this.service.unregisterDevice(user.userId, dto.token);
  }

  @Get('settings')
  settings(@CurrentUser() user: AuthUser) {
    return this.service.settings(user.userId);
  }

  @Patch('settings')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: NotificationSettingsDto,
  ) {
    return this.service.updateSettings(user.userId, dto);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  read(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.service.markRead(user.userId, id);
  }
}
