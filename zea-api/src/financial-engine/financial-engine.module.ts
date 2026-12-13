import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { FinancialEngineController } from './financial-engine.controller';
import { FinancialEngineService } from './financial-engine.service';

@Module({
  imports: [PrismaModule],
  controllers: [FinancialEngineController],
  providers: [FinancialEngineService],
  exports: [FinancialEngineService],
})
export class FinancialEngineModule {}
