import {
  Controller,
  Post,
  Body,
  Get,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthService } from '../auth/auth.service';
import { ContributeDto, PayoutDto } from './dto/payments.dto';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Initie une cotisation pour un membre
   * POST /payments/contribute
   */
  @UseGuards(JwtAuthGuard)
  @Post('contribute')
  async initiateContribution(
    @CurrentUser() user: AuthUser,
    @Body() body: ContributeDto,
  ) {
    const { cycleId, amount, phoneNumber, pin } = body;

    // Validation du PIN pour cette action sensible
    const isPinValid = await this.authService.validatePin(user.userId, pin);
    if (!isPinValid) {
      throw new UnauthorizedException('PIN invalide');
    }

    const result = await this.paymentsService.initiateContribution(
      cycleId,
      user.userId,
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
  async initiatePayout(@CurrentUser() user: AuthUser, @Body() body: PayoutDto) {
    const { cycleId, pin } = body;

    // Validation du PIN pour cette action sensible
    const isPinValid = await this.authService.validatePin(user.userId, pin);
    if (!isPinValid) {
      throw new UnauthorizedException('PIN invalide');
    }

    const result = await this.paymentsService.initiatePayout(
      cycleId,
      user.userId,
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
  async handleWebhook(
    @Body() payload: any,
    @Headers('x-webhook-secret') providedSecret: string,
  ) {
    const expectedSecret = this.configService.get<string>(
      'PAYMENT_WEBHOOK_SECRET',
    );
    if (
      !expectedSecret ||
      !this.isValidWebhookSecret(providedSecret, expectedSecret)
    ) {
      throw new UnauthorizedException('Signature webhook invalide');
    }

    const result = await this.paymentsService.handleWebhook(payload);
    return result;
  }

  /**
   * Comparaison en temps constant pour éviter une attaque par timing sur le
   * secret webhook. TODO: remplacer par la vérification de signature propre
   * à l'agrégateur (HMAC) lors de l'intégration de FlexPay/PayDunya.
   */
  private isValidWebhookSecret(
    provided: string | undefined,
    expected: string,
  ): boolean {
    if (!provided) {
      return false;
    }
    const providedBuf = Buffer.from(provided);
    const expectedBuf = Buffer.from(expected);
    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }
    return timingSafeEqual(providedBuf, expectedBuf);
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
  async getMyTransactions(
    @CurrentUser() user: AuthUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('year') year?: string,
  ) {
    return this.paymentsService.getUserTransactions(user.userId, {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      year: year ? parseInt(year, 10) : undefined,
    });
  }
}
