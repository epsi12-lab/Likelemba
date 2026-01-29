import { Controller, Post, Body, Get, Query, HttpCode, HttpStatus, UseGuards, Request, UnauthorizedException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthService } from '../auth/auth.service';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly authService: AuthService,
  ) {}

  /**
   * Initie une cotisation pour un membre
   * POST /payments/contribute
   */
  @UseGuards(JwtAuthGuard)
  @Post('contribute')
  async initiateContribution(
    @Request() req: any,
    @Body() body: {
      cycleId: string;
      userId: string;
      amount: number;
      phoneNumber: string;
      pin: string;
    },
  ) {
    const { cycleId, userId, amount, phoneNumber, pin } = body;

    // Validation du PIN pour cette action sensible
    const isPinValid = await this.authService.validatePin(req.user.id, pin);
    if (!isPinValid) {
      throw new UnauthorizedException('PIN invalide');
    }

    const result = await this.paymentsService.initiateContribution(
      cycleId,
      userId,
      amount,
      phoneNumber,
    );

    return {
      success: result.paymentResult.success,
      message: result.paymentResult.message,
      transaction: {
        id: result.transaction.id,
        amount: result.transaction.amount,
        status: result.transaction.status,
        provider_ref: result.transaction.provider_ref,
        aggregator_fee: result.transaction.aggregator_fee,
      },
    };
  }

  /**
   * Initie le versement du pot au bénéficiaire
   * POST /payments/payout
   */
  @UseGuards(JwtAuthGuard)
  @Post('payout')
  async initiatePayout(
    @Request() req: any,
    @Body() body: {
      cycleId: string;
      beneficiaryId: string;
      totalAmount: number;
      phoneNumber: string;
      memberCount: number;
      pin: string;
    },
  ) {
    const { cycleId, beneficiaryId, totalAmount, phoneNumber, memberCount, pin } = body;

    // Validation du PIN pour cette action sensible
    const isPinValid = await this.authService.validatePin(req.user.id, pin);
    if (!isPinValid) {
      throw new UnauthorizedException('PIN invalide');
    }

    const result = await this.paymentsService.initiatePayout(
      cycleId,
      beneficiaryId,
      totalAmount,
      phoneNumber,
      memberCount,
    );

    return {
      success: result.paymentResult.success,
      message: result.paymentResult.message,
      transaction: {
        id: result.transaction.id,
        amount: result.transaction.amount,
        fee_amount: result.transaction.fee_amount,
        aggregator_fee: result.transaction.aggregator_fee,
        status: result.transaction.status,
        provider_ref: result.transaction.provider_ref,
      },
    };
  }

  /**
   * Endpoint webhook pour recevoir les confirmations de l'agrégateur
   * POST /payments/webhook
   */
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Body() payload: any) {
    const result = await this.paymentsService.handleWebhook(payload);
    return result;
  }

  /**
   * Estime les frais pour une transaction
   * GET /payments/estimate-fees
   */
  @Get('estimate-fees')
  estimateFees(
    @Query('amount') amount: string,
    @Query('type') type: 'CONTRIBUTION' | 'PAYOUT',
    @Query('memberCount') memberCount: string,
  ) {
    const fees = this.paymentsService.estimateTotalFees(
      parseFloat(amount),
      type,
      parseInt(memberCount, 10),
    );

    return {
      amount: parseFloat(amount),
      type,
      memberCount: parseInt(memberCount, 10),
      fees: {
        aggregator: fees.aggregatorFee,
        likelemba: fees.likelembaFee,
        total: fees.totalFees,
      },
      netAmount: fees.netAmount,
    };
  }

  /**
   * Récupère l'historique des transactions de l'utilisateur connecté
   * GET /payments/my-transactions
   */
  @UseGuards(JwtAuthGuard)
  @Get('my-transactions')
  async getMyTransactions(@Request() req: any) {
    return this.paymentsService.getUserTransactions(req.user.id);
  }
}
