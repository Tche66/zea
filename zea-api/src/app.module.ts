import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { AccountsModule } from './accounts/accounts.module';
import { OperationsModule } from './operations/operations.module';
import { BudgetsModule } from './budgets/budgets.module';
import { GoalsModule } from './goals/goals.module';
import { DebtsModule } from './debts/debts.module';
import { NotificationsModule } from './notifications/notifications.module';
import { FinancialEngineModule } from './financial-engine/financial-engine.module';
import { CategoriesModule } from './categories/categories.module';
import { RecurringRulesModule } from './recurring-rules/recurring-rules.module';
import { ExportModule } from './export/export.module';
import { CoachModule } from './coach/coach.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AccountsModule,
    OperationsModule,
    BudgetsModule,
    GoalsModule,
    DebtsModule,
    NotificationsModule,
    FinancialEngineModule,
    CategoriesModule,
    RecurringRulesModule,
    ExportModule,
    CoachModule,
  ],
})
export class AppModule {}
