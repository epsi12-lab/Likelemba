import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { StaffRole } from '../../common/entities/staff-user.entity';
import { BackofficeService } from './backoffice.service';
import { AuditService } from './audit.service';
import { ReasonDto, ResetCodeDto, StaffLoginDto } from './backoffice.dto';
import { StaffAuthService } from './staff-auth.service';
import type { StaffSession } from './staff-auth.service';
import {
  ClientIp,
  CurrentStaff,
  StaffAuthGuard,
  StaffRoles,
} from './staff-auth.guard';

/** API du back-office d'exploitation (ADR-0009), réservée à l'équipe. */
@Controller('backoffice/api')
export class BackofficeController {
  constructor(
    private readonly staffAuth: StaffAuthService,
    private readonly service: BackofficeService,
    private readonly audit: AuditService,
  ) {}

  // 10 essais par minute et par adresse ; le compte se bloque en plus après
  // 5 échecs consécutifs (15 minutes).
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: StaffLoginDto, @ClientIp() ip: string | null) {
    return this.staffAuth.login(dto.email, dto.password, dto.code, ip);
  }

  @UseGuards(StaffAuthGuard)
  @Get('stats')
  stats() {
    return this.service.stats();
  }

  @UseGuards(StaffAuthGuard)
  @Get('users')
  findUser(
    @Query('phone') phone: string,
    @CurrentStaff() staff: StaffSession,
    @ClientIp() ip: string | null,
  ) {
    return this.service.findUser(phone ?? '', staff, ip);
  }

  @UseGuards(StaffAuthGuard)
  @Get('users/:id')
  user(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentStaff() staff: StaffSession,
    @ClientIp() ip: string | null,
  ) {
    return this.service.userDetail(id, staff, ip);
  }

  @UseGuards(StaffAuthGuard)
  @Post('users/:id/unlock')
  @HttpCode(200)
  unlock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentStaff() staff: StaffSession,
    @ClientIp() ip: string | null,
  ) {
    return this.service.unlock(id, dto.reason, staff, ip);
  }

  @UseGuards(StaffAuthGuard)
  @Post('users/:id/reset-code')
  @HttpCode(200)
  resetCode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetCodeDto,
    @CurrentStaff() staff: StaffSession,
    @ClientIp() ip: string | null,
  ) {
    return this.service.resetCode(id, dto.reason, staff, ip);
  }

  @UseGuards(StaffAuthGuard)
  @Get('tontines')
  tontines(
    @Query('q') q: string,
    @CurrentStaff() staff: StaffSession,
    @ClientIp() ip: string | null,
  ) {
    return this.service.findTontines(q ?? '', staff, ip);
  }

  @UseGuards(StaffAuthGuard)
  @Get('tontines/:id')
  tontine(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentStaff() staff: StaffSession,
    @ClientIp() ip: string | null,
  ) {
    return this.service.tontineDetail(id, staff, ip);
  }

  @UseGuards(StaffAuthGuard)
  @StaffRoles(StaffRole.ADMIN)
  @Get('audit')
  auditLog(@Query('limit') limit?: string) {
    const n = Math.min(Math.max(Number(limit) || 100, 1), 500);
    return this.audit.list(n);
  }
}
