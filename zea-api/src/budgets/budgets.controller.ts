import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BudgetsService } from './budgets.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('budgets')
@UseGuards(AuthGuard('jwt'))
export class BudgetsController {
  constructor(private svc: BudgetsService) {}

  @Get('current')
  async getCurrent(@CurrentUser() u: { userId: string }) {
    const budget = await this.svc.getCurrent(u.userId);
    return budget ?? { id: null, total: 0, totalSpent: 0, percent: 0, remaining: 0, lines: [] };
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() body: { total: number; lines: { categoryId: string; limit: number }[] }) {
    return this.svc.create(u.userId, body);
  }
}
