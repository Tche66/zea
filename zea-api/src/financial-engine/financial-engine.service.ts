import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface PeriodFilter {
  month: number;
  year: number;
}

export interface FinancialSummary {
  period: { month: number; year: number };
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  savingsRate: number;
  accountsBalance: number;
  accountsCount: number;
  dailyBudget: number;
}

export interface CashFlow {
  period: { month: number; year: number };
  income: number;
  expenses: number;
  transfers: number;
  net: number;
  byCategory: CategoryBreakdown[];
}

export interface CategoryBreakdown {
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string;
  total: number;
  percent: number;
  count: number;
}

export interface AccountBalance {
  id: string;
  name: string;
  type: string;
  operator: string | null;
  balance: number;
  monthIncome: number;
  monthExpenses: number;
  monthNet: number;
}

export interface MonthComparison {
  current: { income: number; expenses: number; net: number };
  previous: { income: number; expenses: number; net: number };
  incomeChange: number;
  expensesChange: number;
  netChange: number;
}

@Injectable()
export class FinancialEngineService {
  constructor(private prisma: PrismaService) {}

  async summary(userId: string, period?: PeriodFilter): Promise<FinancialSummary> {
    const { month, year, start, end } = this.resolvePeriod(period);

    const [incomeAgg, expenseAgg, accounts] = await Promise.all([
      this.prisma.operation.aggregate({
        where: { userId, type: 'income', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.operation.aggregate({
        where: { userId, type: 'expense', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.account.aggregate({
        where: { userId },
        _sum: { balance: true },
        _count: true,
      }),
    ]);

    const totalIncome = incomeAgg._sum.amount ?? 0;
    const totalExpenses = expenseAgg._sum.amount ?? 0;
    const netBalance = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? Math.round((netBalance / totalIncome) * 100) : 0;
    const accountsBalance = accounts._sum.balance ?? 0;

    const daysLeft = this.daysRemainingInMonth(month, year);
    const budgetData = await this.getMonthBudgetRemaining(userId, month, year, totalExpenses);
    const dailyBudget = daysLeft > 0 ? Math.round(budgetData / daysLeft) : 0;

    return {
      period: { month, year },
      totalIncome,
      totalExpenses,
      netBalance,
      savingsRate,
      accountsBalance,
      accountsCount: accounts._count,
      dailyBudget,
    };
  }

  async cashFlow(userId: string, period?: PeriodFilter): Promise<CashFlow> {
    const { month, year, start, end } = this.resolvePeriod(period);

    const [incomeAgg, expenseAgg, transferAgg, categorySpending] = await Promise.all([
      this.prisma.operation.aggregate({
        where: { userId, type: 'income', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.operation.aggregate({
        where: { userId, type: 'expense', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.operation.aggregate({
        where: { userId, type: 'transfer', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.operation.groupBy({
        by: ['categoryId'],
        where: { userId, type: 'expense', date: { gte: start, lt: end } },
        _sum: { amount: true },
        _count: true,
        orderBy: { _sum: { amount: 'desc' } },
      }),
    ]);

    const income = incomeAgg._sum.amount ?? 0;
    const expenses = expenseAgg._sum.amount ?? 0;
    const transfers = transferAgg._sum.amount ?? 0;

    const categoryIds = categorySpending
      .map((s) => s.categoryId)
      .filter((id): id is string => id !== null);

    const categories = categoryIds.length > 0
      ? await this.prisma.category.findMany({ where: { id: { in: categoryIds } } })
      : [];

    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    const byCategory: CategoryBreakdown[] = categorySpending.map((s) => {
      const cat = s.categoryId ? categoryMap.get(s.categoryId) : null;
      const total = s._sum.amount ?? 0;
      return {
        categoryId: s.categoryId,
        categoryName: cat?.name ?? 'Sans catégorie',
        categoryIcon: cat?.icon ?? '📦',
        total,
        percent: expenses > 0 ? Math.round((total / expenses) * 100) : 0,
        count: s._count,
      };
    });

    return { period: { month, year }, income, expenses, transfers, net: income - expenses, byCategory };
  }

  async accountsBalances(userId: string, period?: PeriodFilter): Promise<AccountBalance[]> {
    const { start, end } = this.resolvePeriod(period);

    const accounts = await this.prisma.account.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    const opsPerAccount = await this.prisma.operation.groupBy({
      by: ['accountId', 'type'],
      where: { userId, date: { gte: start, lt: end }, type: { in: ['income', 'expense'] } },
      _sum: { amount: true },
    });

    const opsMap = new Map<string, { income: number; expenses: number }>();
    for (const row of opsPerAccount) {
      const entry = opsMap.get(row.accountId) ?? { income: 0, expenses: 0 };
      if (row.type === 'income') entry.income = row._sum.amount ?? 0;
      if (row.type === 'expense') entry.expenses = row._sum.amount ?? 0;
      opsMap.set(row.accountId, entry);
    }

    return accounts.map((acc) => {
      const ops = opsMap.get(acc.id) ?? { income: 0, expenses: 0 };
      return {
        id: acc.id,
        name: acc.name,
        type: acc.type,
        operator: acc.operator,
        balance: acc.balance,
        monthIncome: ops.income,
        monthExpenses: ops.expenses,
        monthNet: ops.income - ops.expenses,
      };
    });
  }

  async monthComparison(userId: string, period?: PeriodFilter): Promise<MonthComparison> {
    const { month, year } = this.resolvePeriod(period);

    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;

    const [current, previous] = await Promise.all([
      this.periodTotals(userId, month, year),
      this.periodTotals(userId, prevMonth, prevYear),
    ]);

    const pctChange = (curr: number, prev: number) =>
      prev > 0 ? Math.round(((curr - prev) / prev) * 100) : curr > 0 ? 100 : 0;

    return {
      current,
      previous,
      incomeChange: pctChange(current.income, previous.income),
      expensesChange: pctChange(current.expenses, previous.expenses),
      netChange: pctChange(current.net, previous.net),
    };
  }

  private async periodTotals(userId: string, month: number, year: number) {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const [inc, exp] = await Promise.all([
      this.prisma.operation.aggregate({
        where: { userId, type: 'income', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.operation.aggregate({
        where: { userId, type: 'expense', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
    ]);

    const income = inc._sum.amount ?? 0;
    const expenses = exp._sum.amount ?? 0;
    return { income, expenses, net: income - expenses };
  }

  private async getMonthBudgetRemaining(userId: string, month: number, year: number, totalExpenses: number): Promise<number> {
    const budget = await this.prisma.budget.findUnique({
      where: { userId_month_year: { userId, month, year } },
    });
    if (!budget) return 0;
    return Math.max(0, budget.total - totalExpenses);
  }

  private resolvePeriod(period?: PeriodFilter) {
    const now = new Date();
    const month = period?.month ?? now.getMonth() + 1;
    const year = period?.year ?? now.getFullYear();
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);
    return { month, year, start, end };
  }

  private daysRemainingInMonth(month: number, year: number): number {
    const now = new Date();
    const lastDay = new Date(year, month, 0).getDate();
    if (now.getMonth() + 1 !== month || now.getFullYear() !== year) return lastDay;
    return lastDay - now.getDate() + 1;
  }
}
