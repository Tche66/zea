import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccountsService } from './accounts.service';
import { CreateAccountDto, UpdateAccountDto } from './accounts.dto';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('accounts')
@UseGuards(AuthGuard('jwt'))
export class AccountsController {
  constructor(private svc: AccountsService) {}

  @Get()
  findAll(@CurrentUser() u: { userId: string }) {
    return this.svc.findAll(u.userId);
  }

  @Get('total')
  total(@CurrentUser() u: { userId: string }) {
    return this.svc.totalBalance(u.userId);
  }

  @Get(':id')
  findOne(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.findOne(u.userId, id);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() dto: CreateAccountDto) {
    return this.svc.create(u.userId, dto);
  }

  @Patch(':id')
  update(@CurrentUser() u: { userId: string }, @Param('id') id: string, @Body() dto: UpdateAccountDto) {
    return this.svc.update(u.userId, id, dto);
  }

  @Delete(':id')
  delete(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.delete(u.userId, id);
  }
}
