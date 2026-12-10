import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { User } from '../../common/entities/user.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';

interface JwtPayload {
  sub: string;
  phone: string;
  /** Version de jeton ; absente des jetons émis avant l'étape 2. */
  tv?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error(
        'JWT_SECRET must be defined in the environment configuration',
      );
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  /**
   * Un jeton n'est valable que si sa version correspond à celle du compte :
   * changer ou réinitialiser son PIN déconnecte toutes les autres sessions
   * (constat C11). Le message reste « Unauthorized », que l'app interprète
   * comme une session expirée.
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      select: ['id', 'phone_number', 'token_version'],
    });
    if (!user || (payload.tv ?? 0) !== user.token_version) {
      throw new UnauthorizedException();
    }
    return { userId: user.id, phone: user.phone_number };
  }
}
