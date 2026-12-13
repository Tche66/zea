import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RecurringRulesController } from './recurring-rules.controller';
import { RecurringRulesService } from './recurring-rules.service';

@Module({
  imports: [PrismaModule],
  controllers: [RecurringRulesController],
  providers: [RecurringRulesService],
  exports: [RecurringRulesService],
})
export class RecurringRulesModule {}
