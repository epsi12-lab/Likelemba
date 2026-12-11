import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cycle } from '../../common/entities/cycle.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { TurnSwap } from '../../common/entities/turn-swap.entity';
import { ActivityModule } from '../activity/activity.module';
import { SwapsController } from './swaps.controller';
import { SwapsService } from './swaps.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TurnSwap, Membership, Cycle, Tontine]),
    ActivityModule,
  ],
  controllers: [SwapsController],
  providers: [SwapsService],
})
export class SwapsModule {}
