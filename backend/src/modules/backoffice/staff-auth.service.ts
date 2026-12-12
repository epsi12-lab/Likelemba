import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { StaffRole, StaffUser } from '../../common/entities/staff-user.entity';
import { BackofficeKeys, decryptSecret } from './secret-box';
import { verifyTotp } from './totp';
import { AuditService } from './audit.service';

/** Durée d'une session d'équipe : courte, à renouveler en se reconnectant. */
export const STAFF_SESSION_MINUTES = 30;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const INVALID = 'Identifiants ou code invalides';

export interface StaffSession {
  staffId: string;
  role: StaffRole;
}

interface StaffJwtPayload {
  sub: string;
  role: StaffRole;
  tv: number;
  aud: string;
}

@Injectable()
export class StaffAuthService {
  readonly keys = new BackofficeKeys(process.env);

  constructor(
    @InjectRepository(StaffUser)
    private readonly staff: Repository<StaffUser>,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  private dummy: Promise<string> | null = null;
  private dummyHash(): Promise<string> {
    this.dummy ??= bcrypt.hash('compte-inexistant', 12);
    return this.dummy;
  }

  private requireKeys(): { key: Buffer; secret: string } {
    if (!this.keys.encryptionKey || !this.keys.jwtSecret) {
      throw new ServiceUnavailableException(
        'Back-office non configuré (BACKOFFICE_ENCRYPTION_KEY absente).',
      );
    }
    return { key: this.keys.encryptionKey, secret: this.keys.jwtSecret };
  }

  /** Mot de passe et code de double authentification, puis jeton court. */
  async login(
    email: string,
    password: string,
    code: string,
    ip: string | null,
  ) {
    const { key, secret } = this.requireKeys();
    const user = await this.staff.findOne({
      where: { email: email.trim().toLowerCase() },
      select: [
        'id',
        'email',
        'full_name',
        'role',
        'password_hash',
        'totp_secret_encrypted',
        'totp_last_step',
        'failed_attempts',
        'locked_until',
        'token_version',
        'disabled_at',
      ],
    });
    if (!user || user.disabled_at) {
      // Coût comparable à un vrai essai, pour ne pas révéler les comptes.
      await bcrypt.compare(password, await this.dummyHash());
      await this.audit.record(null, 'LOGIN_FAILED', {
        ip,
        metadata: { email },
      });
      throw new UnauthorizedException(INVALID);
    }
    if (user.locked_until && user.locked_until > new Date()) {
      await this.audit.record(user.id, 'LOGIN_LOCKED', { ip });
      throw new UnauthorizedException(
        'Compte temporairement bloqué après plusieurs échecs. Réessayez plus tard.',
      );
    }

    const passwordOk = await bcrypt.compare(password, user.password_hash);
    const step = passwordOk
      ? verifyTotp(
          decryptSecret(key, user.totp_secret_encrypted),
          code,
          Number(user.totp_last_step),
        )
      : null;
    if (!passwordOk || step === null) {
      const failed = user.failed_attempts + 1;
      await this.staff.update(
        { id: user.id },
        {
          failed_attempts: failed >= MAX_FAILED ? 0 : failed,
          locked_until:
            failed >= MAX_FAILED
              ? new Date(Date.now() + LOCK_MINUTES * 60_000)
              : user.locked_until,
        },
      );
      await this.audit.record(user.id, 'LOGIN_FAILED', { ip });
      throw new UnauthorizedException(INVALID);
    }

    await this.staff.update(
      { id: user.id },
      {
        failed_attempts: 0,
        locked_until: null,
        totp_last_step: String(step),
        last_login_at: new Date(),
      },
    );
    await this.audit.record(user.id, 'LOGIN', { ip });
    const token = await this.jwt.signAsync(
      { sub: user.id, role: user.role, tv: user.token_version },
      {
        secret,
        audience: 'likelemba-backoffice',
        expiresIn: `${STAFF_SESSION_MINUTES}m`,
      },
    );
    return {
      access_token: token,
      expires_in: STAFF_SESSION_MINUTES * 60,
      staff: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    };
  }

  /** Vérifie un jeton d'équipe : signature, audience, compte actif, version. */
  async verify(token: string): Promise<StaffSession> {
    const { secret } = this.requireKeys();
    let payload: StaffJwtPayload;
    try {
      payload = await this.jwt.verifyAsync<StaffJwtPayload>(token, {
        secret,
        audience: 'likelemba-backoffice',
      });
    } catch {
      throw new UnauthorizedException();
    }
    const user = await this.staff.findOne({ where: { id: payload.sub } });
    if (!user || user.disabled_at || user.token_version !== payload.tv) {
      throw new UnauthorizedException();
    }
    return { staffId: user.id, role: user.role };
  }
}
