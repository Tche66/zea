import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { FinancialEngineModule } from '../financial-engine/financial-engine.module';
import { AIProviderModule } from '../ai-provider/ai-provider.module';
import { CoachController } from './coach.controller';
import { CoachService } from './coach.service';

@Module({
  imports: [PrismaModule, FinancialEngineModule, AIProviderModule],
  controllers: [CoachController],
  providers: [CoachService],
  exports: [CoachService],
})
export class CoachModule {}
