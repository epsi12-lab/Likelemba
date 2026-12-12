import {
  Controller,
  Post,
  Get,
  Patch,
  Put,
  Delete,
  Body,
  UseGuards,
  Param,
  ParseUUIDPipe,
  HttpCode,
  Query,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { TontinesService } from './tontines.service';
import { CreateTontineDto } from './dto/create-tontine.dto';
import {
  JoinTontineDto,
  SetOrderDto,
  TransferAdminDto,
  UpdateTontineDto,
} from './dto/tontine-actions.dto';
import { AuthService } from '../auth/auth.service';
import { SeasonsService } from './seasons.service';
import { CyclesService } from '../cycles/cycles.service';
import { InviteAttemptsGuard } from './invite-attempts.guard';

@Controller('tontines')
@UseGuards(AuthGuard('jwt'))
export class TontinesController {
  constructor(
    private tontinesService: TontinesService,
    private cyclesService: CyclesService,
    private authService: AuthService,
    private seasonsService: SeasonsService,
  ) {}

  @Post()
  create(
    @Body() createTontineDto: CreateTontineDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.create(createTontineDto, user.userId);
  }

  /** Demande d'adhésion : l'administrateur l'accepte ou la refuse. */
  @Post('join')
  @UseGuards(InviteAttemptsGuard)
  join(@Body() body: JoinTontineDto, @CurrentUser() user: AuthUser) {
    return this.tontinesService.requestJoin(body.inviteCode, user.userId);
  }

  @Get('preview/:code')
  @UseGuards(InviteAttemptsGuard)
  previewByCode(@Param('code') code: string) {
    return this.tontinesService.previewByCode(code);
  }

  /** Mes invitations à une nouvelle saison, en attente de réponse. */
  @Get('season-invitations/mine')
  mySeasonInvitations(@CurrentUser() user: AuthUser) {
    return this.seasonsService.mine(user.userId);
  }

  @Post('season-invitations/:invitationId/accept')
  @HttpCode(200)
  acceptSeason(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.seasonsService.answer(invitationId, user.userId, true);
  }

  @Post('season-invitations/:invitationId/decline')
  @HttpCode(200)
  declineSeason(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.seasonsService.answer(invitationId, user.userId, false);
  }

  /** L'administrateur d'une tontine terminée lance la saison suivante. */
  @Post(':id/relaunch')
  relaunch(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.seasonsService.relaunch(id, user.userId);
  }

  /** Réponses des anciens membres, pour l'administrateur de la saison. */
  @Get(':id/season-invitations')
  seasonInvitations(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.seasonsService.list(id, user.userId);
  }

  /** Mes demandes d'adhésion en attente. */
  @Get('join-requests/mine')
  myJoinRequests(@CurrentUser() user: AuthUser) {
    return this.tontinesService.myJoinRequests(user.userId);
  }

  @Post('join-requests/:requestId/accept')
  @HttpCode(200)
  acceptJoinRequest(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.decideJoinRequest(requestId, user.userId, true);
  }

  @Post('join-requests/:requestId/decline')
  @HttpCode(200)
  declineJoinRequest(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.decideJoinRequest(
      requestId,
      user.userId,
      false,
    );
  }

  /** Demandes en attente d'une tontine (administrateur). */
  @Get(':id/join-requests')
  joinRequests(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.listJoinRequests(id, user.userId);
  }

  @Post(':id/regenerate-invite')
  regenerateInvite(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.regenerateInviteCode(id, user.userId);
  }

  @Post(':id/leave')
  leave(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.leave(id, user.userId);
  }

  /** L'administrateur confie son rôle à un autre membre (PIN requis). */
  @Post(':id/transfer-admin')
  @HttpCode(200)
  async transferAdmin(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferAdminDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.authService.confirmPin(user.userId, dto.pin);
    return this.tontinesService.transferAdmin(id, user.userId, dto.user_id);
  }

  @Post(':id/start')
  async start(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    const cycle = await this.cyclesService.createInitialCycle(id, user.userId);
    await this.tontinesService.expireJoinRequests(id);
    await this.seasonsService.expire(id);
    return cycle;
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('year') year?: string,
  ) {
    return this.tontinesService.findAll(user.userId, {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status: status
        ? status.split(',').map((s) => s.trim().toUpperCase())
        : undefined,
      search: search?.trim() || undefined,
      year: year ? parseInt(year, 10) : undefined,
    });
  }

  /** Ordre de passage choisi par l'administrateur (ordre fixe, avant le démarrage). */
  @Put(':id/order')
  setOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.setOrder(id, user.userId, dto.user_ids);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    const tontine = await this.tontinesService.findOne(id, user.userId);
    const members = (
      tontine as unknown as { members: { user_id: string; role: string }[] }
    ).members;
    const isAdmin = members.some(
      (m) => m.user_id === user.userId && m.role === 'ADMIN',
    );
    return {
      ...tontine,
      seasons: await this.seasonsService.neighbours(
        tontine,
        user.userId,
        isAdmin,
      ),
    };
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateData: UpdateTontineDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.update(id, user.userId, updateData);
  }

  @Delete(':id')
  delete(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.delete(id, user.userId);
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.removeMember(id, user.userId, memberId);
  }
}
