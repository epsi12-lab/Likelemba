import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionType, TransactionStatus } from '../../common/entities/transaction.entity';
import { Cycle, CycleStatus } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(Cycle)
    private cycleRepository: Repository<Cycle>,
    @InjectRepository(Tontine)
    private tontineRepository: Repository<Tontine>,
    @InjectRepository(Membership)
    private membershipRepository: Repository<Membership>,
  ) {}

  async createContribution(cycleId: string, userId: string, amount: number): Promise<Transaction> {
    const cycle = await this.cycleRepository.findOne({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Cycle not found');

    const transaction = this.transactionRepository.create({
      cycle_id: cycleId,
      user_id: userId,
      type: TransactionType.CONTRIBUTION,
      amount: amount,
      status: TransactionStatus.PENDING,
    });

    return this.transactionRepository.save(transaction);
  }

  async confirmTransaction(transactionId: string, providerRef: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOne({ where: { id: transactionId } });
    if (!transaction) throw new NotFoundException('Transaction not found');

    transaction.status = TransactionStatus.SUCCESS;
    transaction.provider_ref = providerRef;

    return this.transactionRepository.save(transaction);
  }
}
