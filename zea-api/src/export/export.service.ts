import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ExportService {
  constructor(private prisma: PrismaService) {}

  async exportJSON(userId: string) {
    const [accounts, operations, goals, debts, budgets, categories] = await Promise.all([
      this.prisma.account.findMany({ where: { userId } }),
      this.prisma.operation.findMany({ where: { userId }, include: { category: true }, orderBy: { date: 'desc' } }),
      this.prisma.goal.findMany({ where: { userId }, include: { contributions: true } }),
      this.prisma.debt.findMany({ where: { userId }, include: { repayments: true } }),
      this.prisma.budget.findMany({ where: { userId }, include: { lines: { include: { category: true } } } }),
      this.prisma.category.findMany({ where: { userId } }),
    ]);

    return {
      exportDate: new Date().toISOString(),
      currency: 'XOF',
      accounts,
      operations,
      goals,
      debts,
      budgets,
      categories,
    };
  }

  async exportCSV(userId: string): Promise<string> {
    const operations = await this.prisma.operation.findMany({
      where: { userId },
      include: { account: true, category: true },
      orderBy: { date: 'desc' },
    });

    const header = 'Date,Type,Montant,Description,Catégorie,Compte,Nature';
    const rows = operations.map((op) => {
      const date = new Date(op.date).toLocaleDateString('fr-FR');
      const type = op.type === 'income' ? 'Revenu' : op.type === 'transfer' ? 'Transfert' : 'Dépense';
      const cat = op.category?.name ?? '';
      const acc = op.account?.name ?? '';
      const desc = op.description.replace(/"/g, '""');
      return `${date},${type},${op.amount},"${desc}",${cat},${acc},${op.nature}`;
    });

    return [header, ...rows].join('\n');
  }
}
