import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOperationDto } from './operations.dto';

@Injectable()
export class OperationsService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string, filters?: { type?: string; search?: string }) {
    return this.prisma.operation.findMany({
      where: {
        userId,
        ...(filters?.type && filters.type !== 'all' ? { type: filters.type } : {}),
        ...(filters?.search ? { description: { contains: filters.search, mode: 'insensitive' as const } } : {}),
      },
      include: { account: true, category: true },
      orderBy: { date: 'desc' },
    });
  }

  findOne(userId: string, id: string) {
    return this.prisma.operation.findFirstOrThrow({
      where: { id, userId },
      include: { account: true, category: true },
    });
  }

  async create(userId: string, dto: CreateOperationDto) {
    if (dto.type === 'transfer') {
      return this.createTransfer(userId, dto);
    }

    const operation = await this.prisma.operation.create({
      data: {
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        type: dto.type,
        amount: dto.amount,
        description: dto.description,
        nature: dto.nature ?? 'personal',
        date: dto.date ? new Date(dto.date) : new Date(),
      },
    });

    const balanceChange = dto.type === 'income' ? dto.amount : -dto.amount;
    await this.prisma.account.update({
      where: { id: dto.accountId },
      data: { balance: { increment: balanceChange } },
    });

    return operation;
  }

  private async createTransfer(userId: string, dto: CreateOperationDto) {
    if (!dto.transferToAccountId) {
      throw new BadRequestException('transferToAccountId requis pour un transfert');
    }

    const [operation] = await this.prisma.$transaction([
      this.prisma.operation.create({
        data: {
          userId,
          accountId: dto.accountId,
          type: 'transfer',
          amount: dto.amount,
          description: dto.description || 'Transfert',
          transferToAccountId: dto.transferToAccountId,
          date: dto.date ? new Date(dto.date) : new Date(),
        },
      }),
      this.prisma.account.update({
        where: { id: dto.accountId },
        data: { balance: { decrement: dto.amount } },
      }),
      this.prisma.account.update({
        where: { id: dto.transferToAccountId },
        data: { balance: { increment: dto.amount } },
      }),
    ]);

    return operation;
  }

  async delete(userId: string, id: string) {
    const op = await this.prisma.operation.findFirstOrThrow({ where: { id, userId } });

    if (op.type === 'transfer' && op.transferToAccountId) {
      await this.prisma.$transaction([
        this.prisma.account.update({ where: { id: op.accountId }, data: { balance: { increment: op.amount } } }),
        this.prisma.account.update({ where: { id: op.transferToAccountId }, data: { balance: { decrement: op.amount } } }),
        this.prisma.operation.delete({ where: { id } }),
      ]);
    } else {
      const balanceRevert = op.type === 'income' ? -op.amount : op.amount;
      await this.prisma.$transaction([
        this.prisma.account.update({ where: { id: op.accountId }, data: { balance: { increment: balanceRevert } } }),
        this.prisma.operation.delete({ where: { id } }),
      ]);
    }

    return { deleted: true };
  }

  async monthSummary(userId: string, month: number, year: number) {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const expenses = await this.prisma.operation.aggregate({
      where: { userId, type: 'expense', date: { gte: start, lt: end } },
      _sum: { amount: true },
    });

    const income = await this.prisma.operation.aggregate({
      where: { userId, type: 'income', date: { gte: start, lt: end } },
      _sum: { amount: true },
    });

    return {
      totalExpenses: expenses._sum.amount ?? 0,
      totalIncome: income._sum.amount ?? 0,
    };
  }
}
