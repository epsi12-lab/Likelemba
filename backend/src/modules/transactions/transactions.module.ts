import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransactionsService } from './transactions.service';
import { Transaction } from '../../common/entities/transaction.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Transaction, Cycle, Tontine, Membership])],
  providers: [TransactionsService],
  exports: [TransactionsService],
})
export class TransactionsModule {}
