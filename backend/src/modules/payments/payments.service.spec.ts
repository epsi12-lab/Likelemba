import { PaymentsService } from './payments.service';
import type { IPaymentProvider } from '../../common/interfaces/payment-provider.interface';

describe('PaymentsService.estimateTotalFees', () => {
  const makeService = () => {
    const paymentProvider: Partial<IPaymentProvider> = {
      estimateFee: jest.fn((amount: number, type: 'CONTRIBUTION' | 'PAYOUT') =>
        type === 'CONTRIBUTION' ? 2 : 2.5,
      ),
    };

    return new PaymentsService(
      {} as any, // transactionRepository
      {} as any, // cycleRepository
      {} as any, // membershipRepository
      paymentProvider as IPaymentProvider,
      {} as any, // cyclesService
    );
  };

  it('applique la commission Likelemba de 2% au-delà du seuil de gratuité (4 membres)', () => {
    const service = makeService();
    const result = service.estimateTotalFees(600, 'PAYOUT', 6);

    expect(result.likelembaFee).toBe(12);
    expect(result.aggregatorFee).toBe(2.5);
    expect(result.totalFees).toBe(14.5);
    expect(result.netAmount).toBe(600 - 14.5);
  });

  it('reste gratuit (0 commission Likelemba) pour 4 membres ou moins', () => {
    const service = makeService();
    const result = service.estimateTotalFees(400, 'PAYOUT', 4);

    expect(result.likelembaFee).toBe(0);
    expect(result.netAmount).toBe(400 - result.aggregatorFee);
  });

  it("n'applique jamais de commission Likelemba sur une CONTRIBUTION, même à 6 membres", () => {
    const service = makeService();
    const result = service.estimateTotalFees(100, 'CONTRIBUTION', 6);

    expect(result.likelembaFee).toBe(0);
    expect(result.aggregatorFee).toBe(2);
  });

  it('la commission juste au-dessus du seuil (5 membres) est bien appliquée', () => {
    const service = makeService();
    const result = service.estimateTotalFees(500, 'PAYOUT', 5);

    expect(result.likelembaFee).toBe(10);
  });
});

describe('PaymentsService.initiatePayout', () => {
  const baseCycle = {
    id: 'cycle-1',
    tontine_id: 'tontine-1',
    status: 'ACTIVE',
    beneficiary_id: 'user-1',
    beneficiary: { phone_number: '+243800000000' },
    tontine: { amount_per_member: 100, currency: 'USD' },
  };

  const makeService = (overrides: {
    memberCount: number;
    sum: number;
    count: number;
  }) => {
    const cycleRepository = {
      findOne: jest.fn().mockResolvedValue({ ...baseCycle }),
      save: jest.fn((c: any) => Promise.resolve(c)),
    };
    const membershipRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 'membership-admin' }), // requester est admin
      count: jest.fn().mockResolvedValue(overrides.memberCount),
    };
    const queryBuilderMock: any = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest
        .fn()
        .mockResolvedValue({ sum: overrides.sum, count: overrides.count }),
    };
    const transactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilderMock),
      create: jest.fn((data: any) => data),
      save: jest.fn((data: any) => Promise.resolve({ ...data, id: 'tx-1' })),
    };
    const paymentProvider = {
      estimateFee: jest.fn().mockReturnValue(2),
      initiatePayout: jest.fn().mockResolvedValue({
        success: true,
        provider_ref: 'MOCK-REF',
        message: 'ok',
      }),
    };
    const cyclesService = {
      advanceCycle: jest.fn().mockResolvedValue(null),
    };

    const service = new PaymentsService(
      transactionRepository as any,
      cycleRepository as any,
      membershipRepository as any,
      paymentProvider as any,
      cyclesService as any,
    );

    return { service, paymentProvider };
  };

  it("bloque le versement tant que tous les membres (hors bénéficiaire du cycle) n'ont pas cotisé", async () => {
    // 6 membres => 5 cotisants attendus (le bénéficiaire ne paie pas son propre tour) ; seuls 3 ont payé
    const { service, paymentProvider } = makeService({
      memberCount: 6,
      sum: 300,
      count: 3,
    });

    await expect(service.initiatePayout('cycle-1', 'admin-1')).rejects.toThrow(
      "Toutes les cotisations n'ont pas encore été validées (3/5 membres)",
    );
    expect(paymentProvider.initiatePayout).not.toHaveBeenCalled();
  });

  it('autorise le versement une fois tous les membres (hors bénéficiaire) ont cotisé', async () => {
    const { service, paymentProvider } = makeService({
      memberCount: 6,
      sum: 500,
      count: 5,
    });

    const result = await service.initiatePayout('cycle-1', 'admin-1');

    expect(paymentProvider.initiatePayout).toHaveBeenCalled();
    expect(result.paymentResult.success).toBe(true);
  });
});
