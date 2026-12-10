import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  UseGuards,
  Request,
  Param,
  Query,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TontinesService } from './tontines.service';
import { CreateTontineDto } from './dto/create-tontine.dto';
import { CyclesService } from '../cycles/cycles.service';

@Controller('tontines')
@UseGuards(AuthGuard('jwt'))
export class TontinesController {
  constructor(
    private tontinesService: TontinesService,
    private cyclesService: CyclesService,
  ) {}

  @Post()
  create(@Body() createTontineDto: CreateTontineDto, @Request() req: any) {
    return this.tontinesService.create(createTontineDto, req.user.userId);
  }

  @Post('join')
  join(@Body() body: { inviteCode: string }, @Request() req: any) {
    return this.tontinesService.join(body.inviteCode, req.user.userId);
  }

  @Get('preview/:code')
  previewByCode(@Param('code') code: string) {
    return this.tontinesService.previewByCode(code);
  }

  @Post(':id/regenerate-invite')
  regenerateInvite(@Param('id') id: string, @Request() req: any) {
    return this.tontinesService.regenerateInviteCode(id, req.user.userId);
  }

  @Post(':id/leave')
  leave(@Param('id') id: string, @Request() req: any) {
    return this.tontinesService.leave(id, req.user.userId);
  }

  @Post(':id/start')
  async start(@Param('id') id: string, @Request() req: any) {
    return this.cyclesService.createInitialCycle(id, req.user.userId);
  }

  @Get()
  findAll(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('year') year?: string,
  ) {
    return this.tontinesService.findAll(req.user.userId, {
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
  findOne(@Param('id') id: string, @Request() req: any) {
    return this.tontinesService.findOne(id, req.user.userId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateData: Partial<CreateTontineDto>,
    @Request() req: any,
  ) {
    return this.tontinesService.update(id, req.user.userId, updateData);
  }

  @Delete(':id')
  delete(@Param('id') id: string, @Request() req: any) {
    return this.tontinesService.delete(id, req.user.userId);
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Request() req: any,
  ) {
    return this.tontinesService.removeMember(id, req.user.userId, memberId);
  }
}
