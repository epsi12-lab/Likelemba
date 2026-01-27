import { Repository } from 'typeorm';
import { Transaction } from '../../common/entities/transaction.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
export declare class TransactionsService {
    private transactionRepository;
    private cycleRepository;
    private tontineRepository;
    private membershipRepository;
    constructor(transactionRepository: Repository<Transaction>, cycleRepository: Repository<Cycle>, tontineRepository: Repository<Tontine>, membershipRepository: Repository<Membership>);
    createContribution(cycleId: string, userId: string, amount: number): Promise<Transaction>;
    confirmTransaction(transactionId: string, providerRef: string): Promise<Transaction>;
}
