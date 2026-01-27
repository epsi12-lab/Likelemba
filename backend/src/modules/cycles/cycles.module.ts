import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CyclesService } from './cycles.service';
import { Cycle } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Cycle, Tontine, Membership])],
  providers: [CyclesService],
  exports: [CyclesService],
})
export class CyclesModule {}
