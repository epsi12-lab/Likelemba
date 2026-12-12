import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { StaffUser } from '../../common/entities/staff-user.entity';
import { StaffAuditLog } from '../../common/entities/staff-audit-log.entity';
import { User } from '../../common/entities/user.entity';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';
import { Cycle } from '../../common/entities/cycle.entity';
import { Declaration } from '../../common/entities/declaration.entity';
import { AuthModule } from '../auth/auth.module';
import { BackofficeController } from './backoffice.controller';
import { BackofficeService } from './backoffice.service';
import { AuditService } from './audit.service';
import { StaffAuthService } from './staff-auth.service';
import { StaffAuthGuard } from './staff-auth.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StaffUser,
      StaffAuditLog,
      User,
      Tontine,
      Membership,
      Cycle,
      Declaration,
    ]),
    // Secret fourni à chaque signature (dérivé de BACKOFFICE_ENCRYPTION_KEY).
    JwtModule.register({}),
    AuthModule,
  ],
  controllers: [BackofficeController],
  providers: [
    BackofficeService,
    AuditService,
    StaffAuthService,
    StaffAuthGuard,
  ],
  exports: [StaffAuthService],
})
export class BackofficeModule {}
