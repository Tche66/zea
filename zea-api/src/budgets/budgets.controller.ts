import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BudgetsService } from './budgets.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('budgets')
@UseGuards(AuthGuard('jwt'))
export class BudgetsController {
  constructor(private svc: BudgetsService) {}

  @Get('current')
  getCurrent(@CurrentUser() u: { userId: string }) {
    return this.svc.getCurrent(u.userId);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() body: { total: number; lines: { categoryId: string; limit: number }[] }) {
    return this.svc.create(u.userId, body);
  }
}
