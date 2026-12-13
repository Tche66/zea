import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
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
    if (!['receivable', 'payable'].includes(data.direction)) {
      throw new BadRequestException('Direction doit être receivable ou payable');
    }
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
    if (amount <= 0) throw new BadRequestException('Le montant doit être positif');
    const debt = await this.verifyOwnership(userId, debtId);
    if (amount > debt.remainingAmount) {
      throw new BadRequestException('Le montant dépasse le reste dû');
    }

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
    const [receivable, payable] = await Promise.all([
      this.prisma.debt.aggregate({
        where: { userId, direction: 'receivable' },
        _sum: { remainingAmount: true },
        _count: true,
      }),
      this.prisma.debt.aggregate({
        where: { userId, direction: 'payable' },
        _sum: { remainingAmount: true },
        _count: true,
      }),
    ]);
    return {
      receivable: { total: receivable._sum.remainingAmount ?? 0, count: receivable._count },
      payable: { total: payable._sum.remainingAmount ?? 0, count: payable._count },
    };
  }

  async delete(userId: string, id: string) {
    await this.verifyOwnership(userId, id);
    return this.prisma.debt.delete({ where: { id } });
  }

  private async verifyOwnership(userId: string, debtId: string) {
    const debt = await this.prisma.debt.findUnique({ where: { id: debtId } });
    if (!debt) throw new NotFoundException('Dette introuvable');
    if (debt.userId !== userId) throw new ForbiddenException('Accès refusé');
    return debt;
  }
}
