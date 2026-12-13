import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(private prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.category.findMany({
      where: { userId },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  findOne(userId: string, id: string) {
    return this.prisma.category.findFirstOrThrow({ where: { id, userId } });
  }

  async create(userId: string, data: { name: string; icon?: string; type: string }) {
    if (!['expense', 'income'].includes(data.type)) {
      throw new BadRequestException('Type doit être expense ou income');
    }
    const existing = await this.prisma.category.findUnique({
      where: { userId_name: { userId, name: data.name } },
    });
    if (existing) throw new BadRequestException('Une catégorie avec ce nom existe déjà');

    return this.prisma.category.create({
      data: {
        userId,
        name: data.name,
        icon: data.icon ?? '📦',
        type: data.type,
      },
    });
  }

  async update(userId: string, id: string, data: { name?: string; icon?: string }) {
    await this.verifyOwnership(userId, id);
    if (data.name) {
      const existing = await this.prisma.category.findUnique({
        where: { userId_name: { userId, name: data.name } },
      });
      if (existing && existing.id !== id) {
        throw new BadRequestException('Une catégorie avec ce nom existe déjà');
      }
    }
    return this.prisma.category.update({ where: { id }, data });
  }

  async delete(userId: string, id: string) {
    await this.verifyOwnership(userId, id);
    const usedCount = await this.prisma.operation.count({ where: { categoryId: id }, take: 1 });
    if (usedCount > 0) {
      throw new ForbiddenException('Impossible de supprimer une catégorie utilisée par des opérations');
    }
    return this.prisma.category.delete({ where: { id } });
  }

  private async verifyOwnership(userId: string, categoryId: string) {
    const cat = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!cat) throw new NotFoundException('Catégorie introuvable');
    if (cat.userId !== userId) throw new ForbiddenException('Accès refusé');
    return cat;
  }
}
