import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

/** Utilisateur authentifié, tel que posé par JwtStrategy.validate. */
export interface AuthUser {
  userId: string;
  phone: string;
}

/**
 * Injecte l'utilisateur authentifié dans un contrôleur, typé, au lieu de
 * `@Request() req: any`.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { user: AuthUser }>();
    return request.user;
  },
);
