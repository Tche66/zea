import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateRuleDto {
  accountId: string;
  categoryId?: string;
  type: string;
  amount: number;
  description: string;
  nature?: string;
  frequency: string;
  dayOfMonth?: number;
  dayOfWeek?: number;
}

@Injectable()
export class RecurringRulesService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.recurringRule.findMany({
      where: { userId },
      include: { account: true, category: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(userId: string, id: string) {
    return this.prisma.recurringRule.findFirstOrThrow({
      where: { id, userId },
      include: { account: true, category: true },
    });
  }

  async create(userId: string, dto: CreateRuleDto) {
    if (!['expense', 'income'].includes(dto.type)) {
      throw new BadRequestException('Type doit être expense ou income');
    }
    if (!['daily', 'weekly', 'monthly'].includes(dto.frequency)) {
      throw new BadRequestException('Fréquence doit être daily, weekly ou monthly');
    }
    if (dto.amount <= 0) throw new BadRequestException('Le montant doit être positif');

    await this.verifyAccountOwnership(userId, dto.accountId);

    const nextRunAt = this.computeNextRun(dto.frequency, dto.dayOfMonth, dto.dayOfWeek);

    return this.prisma.recurringRule.create({
      data: {
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        type: dto.type,
        amount: dto.amount,
        description: dto.description,
        nature: dto.nature ?? 'personal',
        frequency: dto.frequency,
        dayOfMonth: dto.frequency === 'monthly' ? (dto.dayOfMonth ?? 1) : null,
        dayOfWeek: dto.frequency === 'weekly' ? (dto.dayOfWeek ?? 1) : null,
        nextRunAt,
      },
      include: { account: true, category: true },
    });
  }

  async toggle(userId: string, id: string) {
    const rule = await this.verifyOwnership(userId, id);
    return this.prisma.recurringRule.update({
      where: { id },
      data: { active: !rule.active },
      include: { account: true, category: true },
    });
  }

  async delete(userId: string, id: string) {
    await this.verifyOwnership(userId, id);
    return this.prisma.recurringRule.delete({ where: { id } });
  }

  async executeDueRules() {
    const now = new Date();
    const dueRules = await this.prisma.recurringRule.findMany({
      where: { active: true, nextRunAt: { lte: now } },
      include: { account: true },
    });

    const results: string[] = [];

    for (const rule of dueRules) {
      try {
        const balanceChange = rule.type === 'income' ? rule.amount : -rule.amount;

        await this.prisma.$transaction([
          this.prisma.operation.create({
            data: {
              userId: rule.userId,
              accountId: rule.accountId,
              categoryId: rule.categoryId,
              type: rule.type,
              amount: rule.amount,
              description: `${rule.description} (récurrent)`,
              nature: rule.nature,
              date: now,
            },
          }),
          this.prisma.account.update({
            where: { id: rule.accountId },
            data: { balance: { increment: balanceChange } },
          }),
          this.prisma.recurringRule.update({
            where: { id: rule.id },
            data: {
              lastRunAt: now,
              nextRunAt: this.computeNextRun(rule.frequency, rule.dayOfMonth, rule.dayOfWeek),
            },
          }),
        ]);

        results.push(`OK: ${rule.description}`);
      } catch {
        results.push(`FAIL: ${rule.description}`);
      }
    }

    return { executed: results.length, results };
  }

  private computeNextRun(frequency: string, dayOfMonth?: number | null, dayOfWeek?: number | null): Date {
    const now = new Date();

    if (frequency === 'daily') {
      const next = new Date(now);
      next.setDate(next.getDate() + 1);
      next.setHours(6, 0, 0, 0);
      return next;
    }

    if (frequency === 'weekly') {
      const target = dayOfWeek ?? 1;
      const next = new Date(now);
      const diff = (target - next.getDay() + 7) % 7 || 7;
      next.setDate(next.getDate() + diff);
      next.setHours(6, 0, 0, 0);
      return next;
    }

    const target = dayOfMonth ?? 1;
    const next = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(target, 28));
    next.setHours(6, 0, 0, 0);
    return next;
  }

  private async verifyAccountOwnership(userId: string, accountId: string) {
    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account || account.userId !== userId) {
      throw new ForbiddenException('Compte non autorisé');
    }
  }

  private async verifyOwnership(userId: string, ruleId: string) {
    const rule = await this.prisma.recurringRule.findUnique({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException('Règle introuvable');
    if (rule.userId !== userId) throw new ForbiddenException('Accès refusé');
    return rule;
  }
}
