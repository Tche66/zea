import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto, UpdateAccountDto } from './accounts.dto';

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.account.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(userId: string, id: string) {
    return this.prisma.account.findFirstOrThrow({ where: { id, userId } });
  }

  create(userId: string, dto: CreateAccountDto) {
    return this.prisma.account.create({
      data: { ...dto, balance: dto.balance ?? 0, userId },
    });
  }

  async update(userId: string, id: string, dto: UpdateAccountDto) {
    await this.verifyOwnership(userId, id);
    return this.prisma.account.update({
      where: { id },
      data: dto,
    });
  }

  async delete(userId: string, id: string) {
    await this.verifyOwnership(userId, id);
    const hasOperations = await this.prisma.operation.count({ where: { accountId: id }, take: 1 });
    if (hasOperations > 0) {
      throw new ForbiddenException('Impossible de supprimer un compte avec des opérations. Archivez-le à la place.');
    }
    return this.prisma.account.delete({ where: { id } });
  }

  async totalBalance(userId: string) {
    const result = await this.prisma.account.aggregate({
      where: { userId },
      _sum: { balance: true },
    });
    return result._sum.balance ?? 0;
  }

  private async verifyOwnership(userId: string, accountId: string) {
    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundException('Compte introuvable');
    if (account.userId !== userId) throw new ForbiddenException('Accès refusé');
  }
}
