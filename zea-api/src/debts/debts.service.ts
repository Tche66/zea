import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DebtsService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.debt.findMany({
      where: { userId },
      include: { repayments: { orderBy: { date: 'desc' }, take: 5 } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(userId: string, id: string) {
    return this.prisma.debt.findFirstOrThrow({
      where: { id, userId },
      include: { repayments: { orderBy: { date: 'desc' } } },
    });
  }

  create(userId: string, data: { personName: string; direction: string; initialAmount: number; reason?: string; dueDate?: string }) {
    return this.prisma.debt.create({
      data: {
        userId,
        personName: data.personName,
        direction: data.direction,
        initialAmount: data.initialAmount,
        remainingAmount: data.initialAmount,
        reason: data.reason,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
      },
    });
  }

  async repay(userId: string, debtId: string, amount: number, note?: string) {
    const [repayment] = await this.prisma.$transaction([
      this.prisma.debtRepayment.create({
        data: { debtId, amount, note },
      }),
      this.prisma.debt.update({
        where: { id: debtId },
        data: { remainingAmount: { decrement: amount } },
      }),
    ]);
    return repayment;
  }

  async summary(userId: string) {
    const receivable = await this.prisma.debt.aggregate({
      where: { userId, direction: 'receivable' },
      _sum: { remainingAmount: true },
      _count: true,
    });
    const payable = await this.prisma.debt.aggregate({
      where: { userId, direction: 'payable' },
      _sum: { remainingAmount: true },
      _count: true,
    });
    return {
      receivable: { total: receivable._sum.remainingAmount ?? 0, count: receivable._count },
      payable: { total: payable._sum.remainingAmount ?? 0, count: payable._count },
    };
  }

  delete(userId: string, id: string) {
    return this.prisma.debt.delete({ where: { id } });
  }
}
