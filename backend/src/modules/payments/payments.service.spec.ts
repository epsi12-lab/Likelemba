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
