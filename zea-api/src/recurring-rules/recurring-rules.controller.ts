import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RecurringRulesService, CreateRuleDto } from './recurring-rules.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('recurring-rules')
@UseGuards(AuthGuard('jwt'))
export class RecurringRulesController {
  constructor(private svc: RecurringRulesService) {}

  @Get()
  findAll(@CurrentUser() u: { userId: string }) {
    return this.svc.findAll(u.userId);
  }

  @Get(':id')
  findOne(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.findOne(u.userId, id);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() body: CreateRuleDto) {
    return this.svc.create(u.userId, body);
  }

  @Patch(':id/toggle')
  toggle(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.toggle(u.userId, id);
  }

  @Delete(':id')
  delete(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.delete(u.userId, id);
  }

  @Post('execute')
  execute() {
    return this.svc.executeDueRules();
  }
}
