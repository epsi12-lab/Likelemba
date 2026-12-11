import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cycle } from '../../common/entities/cycle.entity';
import { DeclarationComment } from '../../common/entities/declaration-comment.entity';
import { Declaration } from '../../common/entities/declaration.entity';
import { DeclarationProof } from '../../common/entities/declaration-proof.entity';
import { ProofsService } from './proofs.service';
import { Membership } from '../../common/entities/membership.entity';
import { ActivityModule } from '../activity/activity.module';
import { CyclesModule } from '../cycles/cycles.module';
import {
  CycleDeclarationsController,
  DeclarationsController,
} from './declarations.controller';
import { DeclarationsService } from './declarations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Declaration,
      DeclarationComment,
      DeclarationProof,
      Cycle,
      Membership,
    ]),
    ActivityModule,
    CyclesModule,
  ],
  controllers: [CycleDeclarationsController, DeclarationsController],
  providers: [DeclarationsService, ProofsService],
  exports: [DeclarationsService, ProofsService],
})
export class DeclarationsModule {}
