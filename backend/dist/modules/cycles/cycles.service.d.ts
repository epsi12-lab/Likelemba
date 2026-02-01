import { OnModuleInit } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Cycle } from '../../common/entities/cycle.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Transaction } from '../../common/entities/transaction.entity';
import { AuthService } from '../auth/auth.service';
export declare class CyclesService implements OnModuleInit {
    private cycleRepository;
    private tontineRepository;
    private membershipRepository;
    private transactionRepository;
    private authService;
    private readonly logger;
    onModuleInit(): Promise<void>;
    constructor(cycleRepository: Repository<Cycle>, tontineRepository: Repository<Tontine>, membershipRepository: Repository<Membership>, transactionRepository: Repository<Transaction>, authService: AuthService);
    handleDailyChecks(): Promise<void>;
    checkDelayedCycles(): Promise<void>;
    sendPaymentReminders(): Promise<void>;
    private isSameDay;
    private simulateNotification;
    createInitialCycle(tontineId: string): Promise<Cycle>;
    deleteByTontine(tontineId: string): Promise<void>;
    private calculateEndDate;
    findByTontine(tontineId: string): Promise<Cycle[]>;
}
