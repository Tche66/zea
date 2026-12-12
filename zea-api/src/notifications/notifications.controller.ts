import { Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NotificationsService } from './notifications.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('notifications')
@UseGuards(AuthGuard('jwt'))
export class NotificationsController {
  constructor(private svc: NotificationsService) {}

  @Get()
  findAll(@CurrentUser() u: { userId: string }) {
    return this.svc.findAll(u.userId);
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() u: { userId: string }) {
    return this.svc.unreadCount(u.userId);
  }

  @Patch(':id/read')
  markRead(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.markRead(u.userId, id);
  }

  @Post('read-all')
  markAllRead(@CurrentUser() u: { userId: string }) {
    return this.svc.markAllRead(u.userId);
  }
}
