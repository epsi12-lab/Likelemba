import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CyclesService } from './cycles.service';
import { CyclesController } from './cycles.controller';
import { Cycle } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Transaction } from '../../common/entities/transaction.entity';
import { User } from '../../common/entities/user.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Cycle, Tontine, Membership, Transaction, User]),
    forwardRef(() => AuthModule),
  ],
  controllers: [CyclesController],
  providers: [CyclesService],
  exports: [CyclesService],
})
export class CyclesModule {}
