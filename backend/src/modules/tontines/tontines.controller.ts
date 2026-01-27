import { Controller, Post, Get, Body, UseGuards, Request, Param } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TontinesService } from './tontines.service';
import { CreateTontineDto } from './dto/create-tontine.dto';

@Controller('tontines')
@UseGuards(AuthGuard('jwt'))
export class TontinesController {
  constructor(private tontinesService: TontinesService) {}

  @Post()
  create(@Body() createTontineDto: CreateTontineDto, @Request() req: any) {
    return this.tontinesService.create(createTontineDto, req.user.userId);
  }

  @Get()
  findAll(@Request() req: any) {
    return this.tontinesService.findAll(req.user.userId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tontinesService.findOne(id);
  }
}
