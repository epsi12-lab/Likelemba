import { PaymentsService } from './payments.service';

describe('PaymentsService.initiatePayout', () => {
  const baseCycle = {
    id: 'cycle-1',
    tontine_id: 'tontine-1',
    status: 'ACTIVE',
    beneficiary_id: 'user-1',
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
    const userRepository = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'user-1', phone_number: '+243800000000' }),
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
      userRepository as any,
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

    expect(paymentProvider.initiatePayout).toHaveBeenCalledWith(
      expect.objectContaining({ likelembaFee: 0 }),
    );
    expect(result.paymentResult.success).toBe(true);
    // Aucune commission : seul l'agrégateur facture ses frais.
    expect(result.transaction.fee_amount).toBe(0);
    expect(result.transaction.amount).toBe(500 - 2);
  });
});
