import { Controller, Get, Header, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ExportService } from './export.service';
import { CurrentUser } from '../common/current-user.decorator';
import { Response } from 'express';

@Controller('export')
@UseGuards(AuthGuard('jwt'))
export class ExportController {
  constructor(private svc: ExportService) {}

  @Get('json')
  @Header('Content-Type', 'application/json')
  async exportJSON(@CurrentUser() u: { userId: string }) {
    return this.svc.exportJSON(u.userId);
  }

  @Get('csv')
  async exportCSV(@CurrentUser() u: { userId: string }, @Res() res: Response) {
    const csv = await this.svc.exportCSV(u.userId);
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="zea-export-${date}.csv"`);
    res.send('﻿' + csv);
  }
}
