import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CategoriesService } from './categories.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('categories')
@UseGuards(AuthGuard('jwt'))
export class CategoriesController {
  constructor(private svc: CategoriesService) {}

  @Get()
  findAll(@CurrentUser() u: { userId: string }) {
    return this.svc.findAll(u.userId);
  }

  @Get(':id')
  findOne(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.findOne(u.userId, id);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() body: { name: string; icon?: string; type: string }) {
    return this.svc.create(u.userId, body);
  }

  @Patch(':id')
  update(@CurrentUser() u: { userId: string }, @Param('id') id: string, @Body() body: { name?: string; icon?: string }) {
    return this.svc.update(u.userId, id, body);
  }

  @Delete(':id')
  delete(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.delete(u.userId, id);
  }
}
