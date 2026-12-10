import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  UseGuards,
  Param,
  Query,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { TontinesService } from './tontines.service';
import { CreateTontineDto } from './dto/create-tontine.dto';
import { JoinTontineDto, UpdateTontineDto } from './dto/tontine-actions.dto';
import { CyclesService } from '../cycles/cycles.service';

@Controller('tontines')
@UseGuards(AuthGuard('jwt'))
export class TontinesController {
  constructor(
    private tontinesService: TontinesService,
    private cyclesService: CyclesService,
  ) {}

  @Post()
  create(
    @Body() createTontineDto: CreateTontineDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tontinesService.create(createTontineDto, user.userId);
  }

  @Post('join')
  join(@Body() body: JoinTontineDto, @CurrentUser() user: AuthUser) {
    return this.tontinesService.join(body.inviteCode, user.userId);
  }

  @Get('preview/:code')
  previewByCode(@Param('code') code: string) {
    return this.tontinesService.previewByCode(code);
  }

  @Post(':id/regenerate-invite')
  regenerateInvite(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.regenerateInviteCode(id, user.userId);
  }

  @Post(':id/leave')
  leave(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.leave(id, user.userId);
  }

  @Post(':id/start')
  async start(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.cyclesService.createInitialCycle(id, user.userId);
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

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tontinesService.findOne(id, user.userId);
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
