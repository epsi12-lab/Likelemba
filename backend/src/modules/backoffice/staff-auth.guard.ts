import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { StaffRole } from '../../common/entities/staff-user.entity';
import { StaffAuthService, StaffSession } from './staff-auth.service';

export const STAFF_ROLES = 'staffRoles';
/** Rôles autorisés sur une route du back-office (par défaut : tous). */
export const StaffRoles = (...roles: StaffRole[]) =>
  SetMetadata(STAFF_ROLES, roles);

type StaffRequest = Request & { staff?: StaffSession };

@Injectable()
export class StaffAuthGuard implements CanActivate {
  constructor(
    private readonly auth: StaffAuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const header = request.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException();
    const session = await this.auth.verify(header.slice(7));
    const roles = this.reflector.getAllAndOverride<StaffRole[] | undefined>(
      STAFF_ROLES,
      [context.getHandler(), context.getClass()],
    );
    if (roles?.length && !roles.includes(session.role)) {
      throw new ForbiddenException('Action réservée à un autre rôle.');
    }
    request.staff = session;
    return true;
  }
}

export const CurrentStaff = createParamDecorator(
  (_data: unknown, context: ExecutionContext): StaffSession => {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    return request.staff!;
  },
);

export const ClientIp = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | null => {
    const request = context.switchToHttp().getRequest<Request>();
    return request.ip ?? null;
  },
);
