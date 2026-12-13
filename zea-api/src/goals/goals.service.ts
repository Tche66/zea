import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GoalsService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.goal.findMany({
      where: { userId },
      include: { contributions: { orderBy: { date: 'desc' }, take: 5 } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(userId: string, id: string) {
    return this.prisma.goal.findFirstOrThrow({
      where: { id, userId },
      include: { contributions: { orderBy: { date: 'desc' } } },
    });
  }

  create(userId: string, data: { title: string; group?: string; targetAmount: number; currentAmount?: number; targetDate?: string; rhythm?: string }) {
    return this.prisma.goal.create({
      data: {
        userId,
        title: data.title,
        group: data.group,
        targetAmount: data.targetAmount,
        currentAmount: data.currentAmount ?? 0,
        targetDate: data.targetDate ? new Date(data.targetDate) : null,
        rhythm: data.rhythm ?? 'monthly',
      },
    });
  }

  async contribute(userId: string, goalId: string, amount: number) {
    if (amount <= 0) throw new BadRequestException('Le montant doit être positif');
    await this.verifyOwnership(userId, goalId);

    const [contribution] = await this.prisma.$transaction([
      this.prisma.goalContribution.create({
        data: { goalId, amount },
      }),
      this.prisma.goal.update({
        where: { id: goalId },
        data: { currentAmount: { increment: amount } },
      }),
    ]);
    return contribution;
  }

  async delete(userId: string, id: string) {
    await this.verifyOwnership(userId, id);
    return this.prisma.goal.delete({ where: { id } });
  }

  private async verifyOwnership(userId: string, goalId: string) {
    const goal = await this.prisma.goal.findUnique({ where: { id: goalId } });
    if (!goal) throw new NotFoundException('Objectif introuvable');
    if (goal.userId !== userId) throw new ForbiddenException('Accès refusé');
  }
}
