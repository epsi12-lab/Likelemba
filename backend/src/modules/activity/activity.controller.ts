import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { ActivityService } from './activity.service';

@Controller('tontines')
@UseGuards(AuthGuard('jwt'))
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get(':id/activity')
  list(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: string,
    @Query('before') before?: string,
  ) {
    const beforeDate = before ? new Date(before) : undefined;
    if (beforeDate && Number.isNaN(beforeDate.getTime())) {
      throw new BadRequestException('Paramètre « before » invalide');
    }
    return this.activity.list(id, user.userId, {
      limit: limit ? parseInt(limit, 10) || undefined : undefined,
      before: beforeDate,
    });
  }
}
