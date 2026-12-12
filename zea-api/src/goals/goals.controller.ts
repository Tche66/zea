import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { GoalsService } from './goals.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('goals')
@UseGuards(AuthGuard('jwt'))
export class GoalsController {
  constructor(private svc: GoalsService) {}

  @Get()
  findAll(@CurrentUser() u: { userId: string }) {
    return this.svc.findAll(u.userId);
  }

  @Get(':id')
  findOne(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.findOne(u.userId, id);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() body: { title: string; group?: string; targetAmount: number; currentAmount?: number; targetDate?: string; rhythm?: string }) {
    return this.svc.create(u.userId, body);
  }

  @Post(':id/contribute')
  contribute(@CurrentUser() u: { userId: string }, @Param('id') id: string, @Body() body: { amount: number }) {
    return this.svc.contribute(u.userId, id, body.amount);
  }

  @Delete(':id')
  delete(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.delete(u.userId, id);
  }
}
