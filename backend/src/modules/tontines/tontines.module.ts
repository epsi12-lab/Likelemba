import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TontinesService } from './tontines.service';
import { TontinesController } from './tontines.controller';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Transaction } from '../../common/entities/transaction.entity';
import { CyclesModule } from '../cycles/cycles.module';
import { ActivityModule } from '../activity/activity.module';
import { Declaration } from '../../common/entities/declaration.entity';
import { ActivityEvent } from '../../common/entities/activity-event.entity';
import { DeclarationProof } from '../../common/entities/declaration-proof.entity';
import { JoinRequest } from '../../common/entities/join-request.entity';
import { InviteAttemptsGuard } from './invite-attempts.guard';
import { TurnSwap } from '../../common/entities/turn-swap.entity';
import { AuthModule } from '../auth/auth.module';
import { SeasonsService } from './seasons.service';
import { SeasonInvitation } from '../../common/entities/season-invitation.entity';
import { User } from '../../common/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tontine,
      Membership,
      Cycle,
      Transaction,
      Declaration,
      ActivityEvent,
      DeclarationProof,
      TurnSwap,
      JoinRequest,
      SeasonInvitation,
      User,
    ]),
    CyclesModule,
    ActivityModule,
    AuthModule,
  ],
  controllers: [TontinesController],
  providers: [TontinesService, SeasonsService, InviteAttemptsGuard],
  exports: [TontinesService],
})
export class TontinesModule {}
