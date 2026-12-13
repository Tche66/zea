import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FinancialEngineService } from './financial-engine.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('financial')
@UseGuards(AuthGuard('jwt'))
export class FinancialEngineController {
  constructor(private engine: FinancialEngineService) {}

  @Get('summary')
  summary(
    @CurrentUser() u: { userId: string },
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const period = month && year
      ? { month: parseInt(month), year: parseInt(year) }
      : undefined;
    return this.engine.summary(u.userId, period);
  }

  @Get('cash-flow')
  cashFlow(
    @CurrentUser() u: { userId: string },
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const period = month && year
      ? { month: parseInt(month), year: parseInt(year) }
      : undefined;
    return this.engine.cashFlow(u.userId, period);
  }

  @Get('accounts-balances')
  accountsBalances(
    @CurrentUser() u: { userId: string },
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const period = month && year
      ? { month: parseInt(month), year: parseInt(year) }
      : undefined;
    return this.engine.accountsBalances(u.userId, period);
  }

  @Get('comparison')
  comparison(
    @CurrentUser() u: { userId: string },
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const period = month && year
      ? { month: parseInt(month), year: parseInt(year) }
      : undefined;
    return this.engine.monthComparison(u.userId, period);
  }
}
