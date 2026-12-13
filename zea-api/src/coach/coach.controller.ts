import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CoachService } from './coach.service';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('coach')
@UseGuards(AuthGuard('jwt'))
export class CoachController {
  constructor(private svc: CoachService) {}

  @Get('profile')
  getProfile(@CurrentUser() u: { userId: string }) {
    return this.svc.getOrCreateProfile(u.userId);
  }

  @Patch('profile')
  updateProfile(@CurrentUser() u: { userId: string }, @Body() body: { enabled?: boolean; tone?: string; autonomy?: string; onboardingDone?: boolean }) {
    return this.svc.updateProfile(u.userId, body);
  }

  @Get('dashboard')
  getDashboard(@CurrentUser() u: { userId: string }) {
    return this.svc.getDashboard(u.userId);
  }

  @Get('insights')
  getInsights(@CurrentUser() u: { userId: string }) {
    return this.svc.getActiveInsights(u.userId);
  }

  @Post('insights/generate')
  generateInsights(@CurrentUser() u: { userId: string }) {
    return this.svc.generateInsights(u.userId);
  }

  @Patch('insights/:id/dismiss')
  dismissInsight(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.dismissInsight(u.userId, id);
  }

  @Get('conversations')
  getConversations(@CurrentUser() u: { userId: string }) {
    return this.svc.getConversations(u.userId);
  }

  @Post('conversations')
  createConversation(@CurrentUser() u: { userId: string }, @Body() body: { context?: string }) {
    return this.svc.createConversation(u.userId, body.context);
  }

  @Get('conversations/:id')
  getConversation(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.getConversation(u.userId, id);
  }

  @Post('conversations/:id/messages')
  sendMessage(@CurrentUser() u: { userId: string }, @Param('id') id: string, @Body() body: { message: string }) {
    return this.svc.sendMessage(u.userId, id, body.message);
  }

  @Delete('conversations/:id')
  deleteConversation(@CurrentUser() u: { userId: string }, @Param('id') id: string) {
    return this.svc.deleteConversation(u.userId, id);
  }
}
