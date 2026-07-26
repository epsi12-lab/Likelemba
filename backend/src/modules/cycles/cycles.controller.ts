import { Controller, Get, Param, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CyclesService } from './cycles.service';

@Controller('cycles')
@UseGuards(AuthGuard('jwt'))
export class CyclesController {
  constructor(private cyclesService: CyclesService) {}

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req: any) {
    return this.cyclesService.findOneForUser(id, req.user.userId);
  }
}
