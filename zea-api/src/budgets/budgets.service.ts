import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BudgetsService {
  constructor(private prisma: PrismaService) {}

  async getCurrent(userId: string) {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const budget = await this.prisma.budget.findUnique({
      where: { userId_month_year: { userId, month, year } },
      include: { lines: { include: { category: true } } },
    });

    if (!budget) return null;

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const spending = await this.prisma.operation.groupBy({
      by: ['categoryId'],
      where: { userId, type: 'expense', date: { gte: start, lt: end } },
      _sum: { amount: true },
    });

    const spendingMap = new Map(
      spending.map((s) => [s.categoryId, s._sum.amount ?? 0]),
    );

    const lines = budget.lines.map((line) => ({
      categoryId: line.categoryId,
      categoryName: line.category.name,
      categoryIcon: line.category.icon,
      limit: line.limit,
      spent: spendingMap.get(line.categoryId) ?? 0,
      percent: line.limit > 0
        ? Math.round(((spendingMap.get(line.categoryId) ?? 0) / line.limit) * 100)
        : 0,
    }));

    const totalSpent = lines.reduce((sum, l) => sum + l.spent, 0);

    return {
      id: budget.id,
      total: budget.total,
      totalSpent,
      percent: budget.total > 0 ? Math.round((totalSpent / budget.total) * 100) : 0,
      remaining: budget.total - totalSpent,
      lines,
    };
  }

  async create(userId: string, data: { total: number; lines: { categoryId: string; limit: number }[] }) {
    const now = new Date();
    return this.prisma.budget.create({
      data: {
        userId,
        name: `Budget ${now.toLocaleString('fr-FR', { month: 'long', year: 'numeric' })}`,
        total: data.total,
        month: now.getMonth() + 1,
        year: now.getFullYear(),
        lines: { create: data.lines },
      },
      include: { lines: true },
    });
  }
}
