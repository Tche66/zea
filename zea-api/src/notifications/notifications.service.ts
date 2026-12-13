import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
      take: 50,
    });
  }

  markRead(userId: string, id: string) {
    return this.prisma.notification.update({
      where: { id },
      data: { read: true },
    });
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, read: false },
    });
  }

  async checkBudgetAlert(userId: string) {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const budget = await this.prisma.budget.findUnique({
      where: { userId_month_year: { userId, month, year } },
    });
    if (!budget) return;

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const spending = await this.prisma.operation.aggregate({
      where: { userId, type: 'expense', date: { gte: start, lt: end } },
      _sum: { amount: true },
    });

    const totalSpent = spending._sum.amount ?? 0;
    const percent = budget.total > 0 ? Math.round((totalSpent / budget.total) * 100) : 0;

    if (percent >= 90) {
      await this.createIfNotExists(userId, 'budget_alert',
        'Budget presque épuisé',
        `Tu as dépensé ${percent}% de ton budget ce mois. Il reste ${Math.max(0, budget.total - totalSpent)} F.`
      );
    } else if (percent >= 75) {
      await this.createIfNotExists(userId, 'budget_alert',
        'Budget en alerte',
        `Tu as utilisé ${percent}% de ton budget mensuel. Reste vigilant.`
      );
    }
  }

  async checkDebtDueDates(userId: string) {
    const now = new Date();
    const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const dueSoon = await this.prisma.debt.findMany({
      where: {
        userId,
        remainingAmount: { gt: 0 },
        dueDate: { lte: inThreeDays, gte: now },
      },
    });

    for (const debt of dueSoon) {
      await this.createIfNotExists(userId, 'debt_due',
        `Échéance proche : ${debt.personName}`,
        `${debt.remainingAmount} F ${debt.direction === 'payable' ? 'à rembourser' : 'à récupérer'} avant le ${debt.dueDate!.toLocaleDateString('fr-FR')}.`
      );
    }
  }

  async checkGoalProgress(userId: string) {
    const goals = await this.prisma.goal.findMany({
      where: { userId, currentAmount: { gt: 0 } },
    });

    for (const goal of goals) {
      const percent = goal.targetAmount > 0 ? Math.round((goal.currentAmount / goal.targetAmount) * 100) : 0;
      if (percent >= 100) {
        await this.createIfNotExists(userId, 'goal_progress',
          `Objectif atteint : ${goal.title}`,
          `Tu as atteint ${percent}% de ton objectif ! ${goal.currentAmount} F sur ${goal.targetAmount} F.`
        );
      } else if (percent >= 75) {
        await this.createIfNotExists(userId, 'goal_progress',
          `Objectif bientôt atteint : ${goal.title}`,
          `Tu es à ${percent}% de ton objectif. Plus que ${goal.targetAmount - goal.currentAmount} F !`
        );
      }
    }
  }

  async runAllChecks(userId: string) {
    await Promise.all([
      this.checkBudgetAlert(userId),
      this.checkDebtDueDates(userId),
      this.checkGoalProgress(userId),
    ]);
  }

  private async createIfNotExists(userId: string, type: string, title: string, body: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existing = await this.prisma.notification.findFirst({
      where: { userId, type, title, date: { gte: today } },
    });
    if (existing) return;

    return this.prisma.notification.create({
      data: { userId, type, title, body },
    });
  }
}
