import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Length } from 'class-validator';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { trim } from '../../common/transforms';
import { ReasonDto } from '../declarations/dto/declaration.dto';
import { SwapsService } from './swaps.service';

export class RequestSwapDto {
  @IsUUID()
  target_user_id: string;

  @Transform(trim)
  @IsString()
  @Length(0, 500)
  @IsOptional()
  message?: string;
}

export class OptionalReasonDto {
  @Transform(trim)
  @IsString()
  @Length(0, 500)
  @IsOptional()
  reason?: string;
}

@Controller()
@UseGuards(AuthGuard('jwt'))
export class SwapsController {
  constructor(private readonly swaps: SwapsService) {}

  @Get('tontines/:id/swaps')
  list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.swaps.list(id, user.userId);
  }

  @Post('tontines/:id/swaps')
  request(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestSwapDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.request(id, user.userId, dto.target_user_id, dto.message);
  }

  @Post('swaps/:id/accept')
  @HttpCode(HttpStatus.OK)
  accept(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.accept(id, user.userId);
  }

  @Post('swaps/:id/decline')
  @HttpCode(HttpStatus.OK)
  decline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OptionalReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.decline(id, user.userId, dto.reason);
  }

  @Post('swaps/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.cancel(id, user.userId);
  }

  @Post('swaps/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.approve(id, user.userId);
  }

  @Post('swaps/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.reject(id, user.userId, dto.reason);
  }
}
