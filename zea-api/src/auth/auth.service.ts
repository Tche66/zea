import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  async register(email: string, password: string, displayName: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email deja utilise');

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.prisma.user.create({
      data: { email, passwordHash, displayName },
    });

    await this.seedCategories(user.id);

    return { token: this.signToken(user.id), user: this.sanitize(user) };
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Identifiants invalides');

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Identifiants invalides');

    return { token: this.signToken(user.id), user: this.sanitize(user) };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return this.sanitize(user);
  }

  private signToken(userId: string) {
    return this.jwt.sign({ sub: userId });
  }

  private sanitize(user: { id: string; email: string; displayName: string; country: string; currency: string }) {
    return { id: user.id, email: user.email, displayName: user.displayName, country: user.country, currency: user.currency };
  }

  private async seedCategories(userId: string) {
    const defaults = [
      { name: 'Alimentation', icon: '🍲', type: 'expense' },
      { name: 'Transport', icon: '🚕', type: 'expense' },
      { name: 'Data & telephone', icon: '📱', type: 'expense' },
      { name: 'Maison', icon: '🏠', type: 'expense' },
      { name: 'Sante', icon: '💊', type: 'expense' },
      { name: 'Loisirs', icon: '🎉', type: 'expense' },
      { name: 'Autres', icon: '📦', type: 'expense' },
      { name: 'Salaire', icon: '💰', type: 'income' },
      { name: 'Revenus', icon: '📈', type: 'income' },
    ];
    await this.prisma.category.createMany({
      data: defaults.map((c) => ({ ...c, userId })),
    });
  }
}
