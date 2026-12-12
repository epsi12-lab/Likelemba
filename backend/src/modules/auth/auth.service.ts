import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { OtpPurpose, User } from '../../common/entities/user.entity';
import {
  type INotificationProvider,
  NOTIFICATION_PROVIDER,
} from '../../common/interfaces/notification-provider.interface';
import { maskPhone } from '../../common/utils/mask';
import { AuthConfig } from './auth.config';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePinDto, ResetPinDto, VerifyOtpDto } from './dto/auth.dto';
import { isWeakPin, NEW_PIN_REGEX, WEAK_PIN_MESSAGE } from './pin-policy';

const INVALID_CREDENTIALS = 'Numéro ou PIN incorrect';
const INVALID_OTP = 'Code de vérification invalide ou expiré';
const GENERIC_OTP_SENT =
  'Si ce numéro est enregistré, un code de vérification a été envoyé';

/** Colonnes nécessaires aux contrôles d'authentification (souvent en select:false). */
const AUTH_COLUMNS: (keyof User)[] = [
  'id',
  'phone_number',
  'full_name',
  'pin_hash',
  'pin_attempts',
  'lock_until',
  'phone_verified_at',
  'token_version',
  'otp_hash',
  'otp_purpose',
  'otp_expires_at',
  'otp_attempts',
  'otp_sent_at',
];

export interface AuthResult {
  access_token?: string;
  user?: {
    id: string;
    phone_number: string;
    full_name: string;
    phone_verified: boolean;
  };
  verification_required: boolean;
  must_change_pin?: boolean;
  message?: string;
  /** Uniquement quand NODE_ENV=test, pour les tests de bout en bout. */
  debug_otp?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Empreinte factice pour garder un temps de réponse constant (anti-énumération). */
  private readonly dummyHash = bcrypt.hash('likelemba-dummy-pin', 10);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly config: AuthConfig,
    @Inject(NOTIFICATION_PROVIDER)
    private readonly notifier: INotificationProvider,
  ) {}

  // ---------------------------------------------------------------------
  // Inscription et vérification du numéro
  // ---------------------------------------------------------------------

  async register(dto: RegisterDto): Promise<AuthResult> {
    this.assertStrongPin(dto.pin);
    const verificationRequired = this.config.phoneVerification === 'required';

    const existing = await this.findByPhone(dto.phone_number);
    // Un compte jamais vérifié ne bloque pas le vrai titulaire du numéro :
    // il pourra le reprendre en prouvant qu'il reçoit les codes.
    if (existing && (existing.phone_verified_at || !verificationRequired)) {
      throw new ConflictException('Un compte existe déjà avec ce numéro');
    }

    const user = existing ?? this.userRepository.create();
    user.phone_number = dto.phone_number;
    user.full_name = dto.full_name;
    user.pin_hash = await bcrypt.hash(dto.pin, await bcrypt.genSalt());
    user.pin_attempts = 0;
    user.lock_until = null;
    if (existing) user.token_version = (existing.token_version ?? 0) + 1;
    await this.userRepository.save(user);

    if (!verificationRequired) {
      return { ...this.generateToken(user), verification_required: false };
    }

    const issued = await this.issueOtp(user, OtpPurpose.VERIFY_PHONE);
    return {
      verification_required: true,
      message: `Un code de vérification a été envoyé au ${maskPhone(user.phone_number)}`,
      ...this.debugOtp(issued),
    };
  }

  async verifyPhone(dto: VerifyOtpDto): Promise<AuthResult> {
    const user = await this.checkOtp(
      dto.phone_number,
      dto.otp,
      OtpPurpose.VERIFY_PHONE,
      true,
    );
    user.phone_verified_at = new Date();
    await this.userRepository.save(user);
    return { ...this.generateToken(user), verification_required: false };
  }

  async resendVerification(phoneNumber: string): Promise<AuthResult> {
    const user = await this.findByPhone(phoneNumber);
    let issued: string | null = null;
    if (user && !user.phone_verified_at) {
      issued = await this.issueOtp(user, OtpPurpose.VERIFY_PHONE);
    }
    return {
      verification_required: true,
      message: GENERIC_OTP_SENT,
      ...this.debugOtp(issued),
    };
  }

  // ---------------------------------------------------------------------
  // Connexion et PIN
  // ---------------------------------------------------------------------

  async login(dto: LoginDto): Promise<AuthResult> {
    const user = await this.findByPhone(dto.phone_number);
    if (!user) {
      // Même coût de calcul qu'un vrai contrôle : la durée de la réponse ne
      // révèle pas si le numéro est inscrit.
      await bcrypt.compare(dto.pin, await this.dummyHash);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.checkPin(user, dto.pin);

    if (
      this.config.phoneVerification === 'required' &&
      !user.phone_verified_at
    ) {
      const issued = await this.issueOtp(user, OtpPurpose.VERIFY_PHONE);
      throw new ForbiddenException({
        statusCode: 403,
        code: 'PHONE_NOT_VERIFIED',
        message:
          'Votre numéro doit être vérifié. Un code vient de vous être envoyé.',
        ...this.debugOtp(issued),
      });
    }

    return {
      ...this.generateToken(user),
      verification_required: false,
      must_change_pin: !NEW_PIN_REGEX.test(dto.pin),
    };
  }

  /** Contrôle du PIN avant une action sensible (cotisation, versement). */
  async validatePin(userId: string, pin: string): Promise<boolean> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: AUTH_COLUMNS,
    });
    if (!user) {
      throw new UnauthorizedException();
    }
    await this.checkPin(user, pin);
    return true;
  }

  /**
   * Confirme l'identité avant une action définitive (suppression du compte),
   * avec le même blocage progressif qu'à la connexion.
   */
  async confirmPin(userId: string, pin: string): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: AUTH_COLUMNS,
    });
    if (!user) {
      throw new UnauthorizedException();
    }
    await this.checkPin(user, pin);
  }

  async changePin(userId: string, dto: ChangePinDto): Promise<AuthResult> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: AUTH_COLUMNS,
    });
    if (!user) {
      throw new UnauthorizedException();
    }
    await this.checkPin(user, dto.current_pin);
    this.assertStrongPin(dto.new_pin);
    if (dto.new_pin === dto.current_pin) {
      throw new BadRequestException(
        "Le nouveau PIN doit être différent de l'actuel",
      );
    }

    await this.setPin(user, dto.new_pin);
    // Les autres sessions sont coupées ; celle-ci reçoit un nouveau jeton.
    return {
      message: 'PIN mis à jour avec succès',
      ...this.generateToken(user),
      verification_required: false,
    };
  }

  // ---------------------------------------------------------------------
  // Réinitialisation du PIN
  // ---------------------------------------------------------------------

  async requestResetPin(phoneNumber: string): Promise<AuthResult> {
    const user = await this.findByPhone(phoneNumber);
    let issued: string | null = null;
    if (user) {
      issued = await this.issueOtp(user, OtpPurpose.RESET_PIN);
    }
    // Réponse identique que le numéro soit inscrit ou non.
    return {
      verification_required: false,
      message: GENERIC_OTP_SENT,
      ...this.debugOtp(issued),
    };
  }

  /** Vérifie un code de réinitialisation sans le consommer. */
  async verifyOtp(dto: VerifyOtpDto) {
    await this.checkOtp(dto.phone_number, dto.otp, OtpPurpose.RESET_PIN, false);
    return { success: true, message: 'Code valide' };
  }

  async resetPin(dto: ResetPinDto) {
    const user = await this.checkOtp(
      dto.phone_number,
      dto.otp,
      OtpPurpose.RESET_PIN,
      true,
    );
    this.assertStrongPin(dto.new_pin);
    // Recevoir le code prouve aussi la possession du numéro.
    user.phone_verified_at ??= new Date();
    await this.setPin(user, dto.new_pin);
    return { message: 'PIN réinitialisé avec succès' };
  }

  // ---------------------------------------------------------------------
  // Actions du support (back-office, ADR-0009)
  // ---------------------------------------------------------------------

  /**
   * Code de réinitialisation remis par le support, après vérification que la
   * demande vient du numéro du compte. Même code et même écran que la
   * réinitialisation par SMS ; aucun envoi, le code est renvoyé une fois au
   * membre de l'équipe. Remplace tout code précédent.
   */
  async issueSupportResetCode(
    userId: string,
  ): Promise<{ code: string; expires_at: Date }> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: [...AUTH_COLUMNS, 'deleted_at'],
    });
    if (!user || user.deleted_at) {
      throw new BadRequestException('Compte introuvable ou supprimé');
    }
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const now = Date.now();
    user.otp_hash = await bcrypt.hash(code, await bcrypt.genSalt());
    user.otp_purpose = OtpPurpose.RESET_PIN;
    user.otp_expires_at = new Date(now + this.config.otpTtlMinutes * 60_000);
    user.otp_attempts = 0;
    user.otp_sent_at = new Date(now);
    await this.userRepository.save(user);
    return { code, expires_at: user.otp_expires_at };
  }

  /** Lève le blocage après des échecs de PIN, sans toucher au PIN. */
  async unlockAccount(userId: string): Promise<void> {
    await this.userRepository.update(
      { id: userId },
      { pin_attempts: 0, lock_until: null },
    );
  }

  // ---------------------------------------------------------------------
  // Mécanique interne
  // ---------------------------------------------------------------------

  private findByPhone(phoneNumber: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { phone_number: phoneNumber },
      select: AUTH_COLUMNS,
    });
  }

  private assertStrongPin(pin: string): void {
    if (!NEW_PIN_REGEX.test(pin)) {
      throw new BadRequestException(
        'Le PIN doit contenir exactement 6 chiffres',
      );
    }
    if (isWeakPin(pin)) {
      throw new BadRequestException(WEAK_PIN_MESSAGE);
    }
  }

  private async setPin(user: User, pin: string): Promise<void> {
    user.pin_hash = await bcrypt.hash(pin, await bcrypt.genSalt());
    user.pin_attempts = 0;
    user.lock_until = null;
    user.token_version = (user.token_version ?? 0) + 1;
    await this.userRepository.save(user);
  }

  /**
   * Vérifie le PIN avec blocage progressif (constat C4) : 15 min après 3
   * échecs consécutifs, 1 h après 6, 24 h après 9 et au-delà. Le compteur
   * n'est remis à zéro que par un PIN correct ou une réinitialisation.
   */
  private async checkPin(user: User, pin: string): Promise<void> {
    const now = new Date();
    if (user.lock_until && user.lock_until > now) {
      throw new UnauthorizedException(
        `Trop d'essais. Réessayez dans ${this.minutesUntil(user.lock_until)} min ou réinitialisez votre PIN.`,
      );
    }

    if (await bcrypt.compare(pin, user.pin_hash)) {
      if (user.pin_attempts || user.lock_until) {
        user.pin_attempts = 0;
        user.lock_until = null;
        await this.userRepository.save(user);
      }
      return;
    }

    user.pin_attempts = (user.pin_attempts ?? 0) + 1;
    const lockMinutes = this.lockMinutesFor(user.pin_attempts);
    if (lockMinutes) {
      user.lock_until = new Date(now.getTime() + lockMinutes * 60_000);
      await this.userRepository.save(user);
      this.logger.warn(
        `Compte ${maskPhone(user.phone_number)} bloqué ${lockMinutes} min après ${user.pin_attempts} échecs de PIN`,
      );
      throw new UnauthorizedException(
        `Trop d'essais. Compte bloqué ${lockMinutes} min. Vous pouvez aussi réinitialiser votre PIN.`,
      );
    }
    await this.userRepository.save(user);
    throw new UnauthorizedException(INVALID_CREDENTIALS);
  }

  /** Durée de blocage à appliquer après `failures` échecs, ou 0. */
  lockMinutesFor(failures: number): number {
    if (failures === 0 || failures % 3 !== 0) return 0;
    const steps = this.config.pinLockSteps;
    const step = [...steps].reverse().find((s) => failures >= s.failures);
    return (step ?? steps[0]).minutes;
  }

  /**
   * Crée et envoie un nouveau code. Respecte un délai minimal entre deux
   * envois pour éviter qu'on bombarde un numéro de SMS. Renvoie le code
   * envoyé, ou null si l'envoi a été différé.
   */
  private async issueOtp(
    user: User,
    purpose: OtpPurpose,
  ): Promise<string | null> {
    const now = Date.now();
    if (
      user.otp_sent_at &&
      user.otp_purpose === purpose &&
      user.otp_expires_at &&
      user.otp_expires_at.getTime() > now &&
      now - user.otp_sent_at.getTime() <
        this.config.otpResendCooldownSeconds * 1000
    ) {
      return null;
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    user.otp_hash = await bcrypt.hash(code, await bcrypt.genSalt());
    user.otp_purpose = purpose;
    user.otp_expires_at = new Date(now + this.config.otpTtlMinutes * 60_000);
    user.otp_attempts = 0;
    user.otp_sent_at = new Date(now);
    await this.userRepository.save(user);

    await this.notifier.sendOtp(user.phone_number, code, purpose);
    return code;
  }

  /**
   * Vérifie un code. Chaque échec est compté ; au-delà de la limite, le code
   * est invalidé (constat C4 : un code à 6 chiffres sans limite d'essais se
   * devine). Le message d'erreur est le même dans tous les cas.
   */
  private async checkOtp(
    phoneNumber: string,
    otp: string,
    purpose: OtpPurpose,
    consume: boolean,
  ): Promise<User> {
    const user = await this.findByPhone(phoneNumber);
    if (
      !user ||
      !user.otp_hash ||
      user.otp_purpose !== purpose ||
      !user.otp_expires_at ||
      user.otp_expires_at < new Date() ||
      user.otp_attempts >= this.config.otpMaxAttempts
    ) {
      throw new UnauthorizedException(INVALID_OTP);
    }

    if (!(await bcrypt.compare(otp, user.otp_hash))) {
      user.otp_attempts += 1;
      if (user.otp_attempts >= this.config.otpMaxAttempts) {
        this.clearOtp(user);
      }
      await this.userRepository.save(user);
      throw new UnauthorizedException(INVALID_OTP);
    }

    if (consume) {
      this.clearOtp(user);
      await this.userRepository.save(user);
    }
    return user;
  }

  private clearOtp(user: User): void {
    user.otp_hash = null;
    user.otp_purpose = null;
    user.otp_expires_at = null;
    user.otp_attempts = 0;
  }

  private minutesUntil(date: Date): number {
    return Math.max(1, Math.ceil((date.getTime() - Date.now()) / 60_000));
  }

  private debugOtp(code: string | null): { debug_otp?: string } {
    return process.env.NODE_ENV === 'test' && code ? { debug_otp: code } : {};
  }

  private generateToken(user: User) {
    const payload = {
      sub: user.id,
      phone: user.phone_number,
      tv: user.token_version ?? 0,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        phone_number: user.phone_number,
        full_name: user.full_name,
        phone_verified: !!user.phone_verified_at,
      },
    };
  }
}
