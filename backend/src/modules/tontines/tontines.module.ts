import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TontinesService } from './tontines.service';
import { TontinesController } from './tontines.controller';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { CyclesModule } from '../cycles/cycles.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Tontine, Membership]),
    CyclesModule,
  ],
  controllers: [TontinesController],
  providers: [TontinesService],
  exports: [TontinesService],
})
export class TontinesModule {}
