import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DebtsService } from './debts.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('debts')
@UseGuards(AuthGuard('jwt'))
export class DebtsController {
  constructor(private svc: DebtsService) {}

  @Get()
  findAll(@CurrentUser() u: { userId: string }) {
    return this.svc.findAll(u.userId);
  }

  @Get('summary')
  summary(@CurrentUser() u: { userId: string }) {
    return this.svc.summary(u.userId);
  }

  @Get(':id')
  findOne(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.findOne(u.userId, id);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() body: { personName: string; direction: string; initialAmount: number; reason?: string; dueDate?: string }) {
    return this.svc.create(u.userId, body);
  }

  @Post(':id/repay')
  repay(@CurrentUser() u: { userId: string }, @Param('id') id: string, @Body() body: { amount: number; note?: string }) {
    return this.svc.repay(u.userId, id, body.amount, body.note);
  }

  @Delete(':id')
  delete(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.delete(u.userId, id);
  }
}
