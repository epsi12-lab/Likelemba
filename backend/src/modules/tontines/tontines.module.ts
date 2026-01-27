import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TontinesService } from './tontines.service';
import { TontinesController } from './tontines.controller';
import { Tontine } from '../../common/entities/tontine.entity';
import { Membership } from '../../common/entities/membership.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Tontine, Membership])],
  controllers: [TontinesController],
  providers: [TontinesService],
  exports: [TontinesService],
})
export class TontinesModule {}
