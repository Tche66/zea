import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OperationsService } from './operations.service';
import { CreateOperationDto } from './operations.dto';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('operations')
@UseGuards(AuthGuard('jwt'))
export class OperationsController {
  constructor(private svc: OperationsService) {}

  @Get()
  findAll(
    @CurrentUser() u: { userId: string },
    @Query('type') type?: string,
    @Query('search') search?: string,
  ) {
    return this.svc.findAll(u.userId, { type, search });
  }

  @Get('summary')
  summary(
    @CurrentUser() u: { userId: string },
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const now = new Date();
    return this.svc.monthSummary(
      u.userId,
      month ? parseInt(month) : now.getMonth() + 1,
      year ? parseInt(year) : now.getFullYear(),
    );
  }

  @Get(':id')
  findOne(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.findOne(u.userId, id);
  }

  @Post()
  create(@CurrentUser() u: { userId: string }, @Body() dto: CreateOperationDto) {
    return this.svc.create(u.userId, dto);
  }

  @Delete(':id')
  delete(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.delete(u.userId, id);
  }
}
