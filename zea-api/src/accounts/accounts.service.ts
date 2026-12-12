import { Injectable } from '@nestjs/common';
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

  update(userId: string, id: string, dto: UpdateAccountDto) {
    return this.prisma.account.update({
      where: { id },
      data: dto,
    });
  }

  delete(userId: string, id: string) {
    return this.prisma.account.delete({ where: { id } });
  }

  async totalBalance(userId: string) {
    const result = await this.prisma.account.aggregate({
      where: { userId },
      _sum: { balance: true },
    });
    return result._sum.balance ?? 0;
  }
}
