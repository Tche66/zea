import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOperationDto } from './operations.dto';

@Injectable()
export class OperationsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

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
    await this.verifyAccountOwnership(userId, dto.accountId);

    if (dto.type === 'transfer') {
      return this.createTransfer(userId, dto);
    }

    const balanceChange = dto.type === 'income' ? dto.amount : -dto.amount;

    const [operation] = await this.prisma.$transaction([
      this.prisma.operation.create({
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
      }),
      this.prisma.account.update({
        where: { id: dto.accountId },
        data: { balance: { increment: balanceChange } },
      }),
    ]);

    this.notifications.runAllChecks(userId).catch(() => {});
    return operation;
  }

  private async createTransfer(userId: string, dto: CreateOperationDto) {
    if (!dto.transferToAccountId) {
      throw new BadRequestException('transferToAccountId requis pour un transfert');
    }
    if (dto.accountId === dto.transferToAccountId) {
      throw new BadRequestException('Le compte source et destination doivent être différents');
    }
    await this.verifyAccountOwnership(userId, dto.transferToAccountId);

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

    this.notifications.runAllChecks(userId).catch(() => {});
    return { deleted: true };
  }

  async update(userId: string, id: string, dto: { amount?: number; description?: string; categoryId?: string; nature?: string; date?: string }) {
    const existing = await this.prisma.operation.findFirstOrThrow({ where: { id, userId } });
    if (existing.type === 'transfer') {
      throw new BadRequestException('Les transferts ne peuvent pas être modifiés. Supprimez et recréez.');
    }

    const newAmount = dto.amount ?? existing.amount;
    const oldImpact = existing.type === 'income' ? existing.amount : -existing.amount;
    const newImpact = existing.type === 'income' ? newAmount : -newAmount;
    const balanceDelta = newImpact - oldImpact;

    const [operation] = await this.prisma.$transaction([
      this.prisma.operation.update({
        where: { id },
        data: {
          ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.nature !== undefined ? { nature: dto.nature } : {}),
          ...(dto.date !== undefined ? { date: new Date(dto.date) } : {}),
        },
      }),
      ...(balanceDelta !== 0
        ? [this.prisma.account.update({
            where: { id: existing.accountId },
            data: { balance: { increment: balanceDelta } },
          })]
        : []),
    ]);

    this.notifications.runAllChecks(userId).catch(() => {});
    return operation;
  }

  async monthSummary(userId: string, month: number, year: number) {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);

    const [expenses, income] = await Promise.all([
      this.prisma.operation.aggregate({
        where: { userId, type: 'expense', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      this.prisma.operation.aggregate({
        where: { userId, type: 'income', date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
    ]);

    return {
      totalExpenses: expenses._sum.amount ?? 0,
      totalIncome: income._sum.amount ?? 0,
    };
  }

  private async verifyAccountOwnership(userId: string, accountId: string) {
    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account || account.userId !== userId) {
      throw new ForbiddenException('Compte non autorisé');
    }
  }
}
