import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialEngineService } from '../financial-engine/financial-engine.service';

@Injectable()
export class CoachService {
  constructor(
    private prisma: PrismaService,
    private engine: FinancialEngineService,
  ) {}

  async getOrCreateProfile(userId: string) {
    let profile = await this.prisma.coachProfile.findUnique({ where: { userId } });
    if (!profile) {
      profile = await this.prisma.coachProfile.create({
        data: { userId },
      });
    }
    return profile;
  }

  async updateProfile(userId: string, data: { enabled?: boolean; tone?: string; autonomy?: string; onboardingDone?: boolean }) {
    return this.prisma.coachProfile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  async getDashboard(userId: string) {
    const [summary, cashFlow, comparison, insights, profile] = await Promise.all([
      this.engine.summary(userId),
      this.engine.cashFlow(userId),
      this.engine.monthComparison(userId),
      this.getActiveInsights(userId),
      this.getOrCreateProfile(userId),
    ]);

    const advice = this.generateAdvice(summary, cashFlow, comparison);

    return {
      profile,
      summary,
      topCategories: cashFlow.byCategory.slice(0, 3),
      comparison: {
        expensesChange: comparison.expensesChange,
        incomeChange: comparison.incomeChange,
      },
      advice,
      insights,
    };
  }

  async getActiveInsights(userId: string) {
    return this.prisma.coachInsight.findMany({
      where: { userId, status: { in: ['new', 'viewed'] } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  }

  async generateInsights(userId: string) {
    const [summary, cashFlow, comparison] = await Promise.all([
      this.engine.summary(userId),
      this.engine.cashFlow(userId),
      this.engine.monthComparison(userId),
    ]);

    const insights: { type: string; title: string; description: string; severity: string }[] = [];

    if (summary.savingsRate < 0) {
      insights.push({
        type: 'spending',
        title: 'Dépenses supérieures aux revenus',
        description: `Ce mois, tes dépenses dépassent tes revenus de ${Math.abs(summary.netBalance)} F. Il est important de réduire les dépenses ou d'augmenter tes revenus.`,
        severity: 'critical',
      });
    } else if (summary.savingsRate > 0 && summary.savingsRate < 10) {
      insights.push({
        type: 'savings',
        title: 'Marge d\'épargne faible',
        description: `Ton taux d'épargne est de ${summary.savingsRate}%. L'objectif recommandé est de 20%. Essaie de réduire tes dépenses non essentielles.`,
        severity: 'medium',
      });
    } else if (summary.savingsRate >= 20) {
      insights.push({
        type: 'savings',
        title: 'Excellente capacité d\'épargne',
        description: `Tu épargnes ${summary.savingsRate}% de tes revenus ce mois. Continue comme ça !`,
        severity: 'positive',
      });
    }

    if (comparison.expensesChange > 20) {
      insights.push({
        type: 'spending',
        title: 'Hausse significative des dépenses',
        description: `Tes dépenses ont augmenté de ${comparison.expensesChange}% par rapport au mois précédent. Vérifie les catégories concernées.`,
        severity: 'high',
      });
    }

    if (comparison.incomeChange < -15) {
      insights.push({
        type: 'spending',
        title: 'Baisse de revenus détectée',
        description: `Tes revenus ont diminué de ${Math.abs(comparison.incomeChange)}% par rapport au mois précédent.`,
        severity: 'high',
      });
    }

    const topCat = cashFlow.byCategory[0];
    if (topCat && topCat.percent > 40) {
      insights.push({
        type: 'spending',
        title: `${topCat.categoryName} : poste de dépense dominant`,
        description: `La catégorie ${topCat.categoryName} représente ${topCat.percent}% de tes dépenses (${topCat.total} F). Vérifie si ce montant te semble normal.`,
        severity: 'medium',
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const insight of insights) {
      const existing = await this.prisma.coachInsight.findFirst({
        where: { userId, title: insight.title, createdAt: { gte: today } },
      });
      if (!existing) {
        await this.prisma.coachInsight.create({
          data: { userId, ...insight },
        });
      }
    }

    return this.getActiveInsights(userId);
  }

  async dismissInsight(userId: string, insightId: string) {
    return this.prisma.coachInsight.updateMany({
      where: { id: insightId, userId },
      data: { status: 'dismissed' },
    });
  }

  async getConversations(userId: string) {
    return this.prisma.coachConversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
  }

  async getConversation(userId: string, id: string) {
    return this.prisma.coachConversation.findFirstOrThrow({
      where: { id, userId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
  }

  async createConversation(userId: string, context?: string) {
    return this.prisma.coachConversation.create({
      data: { userId, context },
      include: { messages: true },
    });
  }

  async sendMessage(userId: string, conversationId: string, content: string) {
    const convo = await this.prisma.coachConversation.findFirstOrThrow({
      where: { id: conversationId, userId },
    });

    await this.prisma.coachMessage.create({
      data: { conversationId: convo.id, role: 'user', content },
    });

    const summary = await this.engine.summary(userId);
    const cashFlow = await this.engine.cashFlow(userId);
    const response = this.generateCoachResponse(content, summary, cashFlow);

    const assistantMsg = await this.prisma.coachMessage.create({
      data: {
        conversationId: convo.id,
        role: 'assistant',
        content: response,
      },
    });

    await this.prisma.coachConversation.update({
      where: { id: convo.id },
      data: { updatedAt: new Date(), title: content.slice(0, 60) },
    });

    return assistantMsg;
  }

  async deleteConversation(userId: string, id: string) {
    await this.prisma.coachConversation.findFirstOrThrow({ where: { id, userId } });
    return this.prisma.coachConversation.delete({ where: { id } });
  }

  private generateAdvice(summary: any, cashFlow: any, comparison: any): string {
    if (summary.totalIncome === 0 && summary.totalExpenses === 0) {
      return 'Commence par enregistrer tes premières opérations. Le Coach analysera tes finances dès que tu auras des données.';
    }

    if (summary.netBalance < 0) {
      return `Attention : tes dépenses dépassent tes revenus de ${Math.abs(summary.netBalance)} F ce mois. Identifie les dépenses réductibles pour rétablir l'équilibre.`;
    }

    if (summary.dailyBudget > 0) {
      return `Tu peux dépenser environ ${summary.dailyBudget} F par jour pour rester dans ton budget. ${summary.savingsRate > 15 ? 'Bonne gestion, continue !' : 'Reste vigilant sur les dépenses non essentielles.'}`;
    }

    if (comparison.expensesChange > 15) {
      return `Tes dépenses ont augmenté de ${comparison.expensesChange}% ce mois. Vérifie les catégories qui ont le plus progressé.`;
    }

    if (summary.savingsRate >= 20) {
      return `Excellente gestion ! Tu épargnes ${summary.savingsRate}% de tes revenus. Pense à affecter cet excédent à un objectif.`;
    }

    return `Ce mois : ${summary.totalIncome} F de revenus, ${summary.totalExpenses} F de dépenses. Solde net : ${summary.netBalance} F.`;
  }

  private generateCoachResponse(question: string, summary: any, cashFlow: any): string {
    const q = question.toLowerCase();
    const money = (v: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v);

    if (q.includes('dépens') || q.includes('depens')) {
      if (cashFlow.byCategory.length === 0) {
        return 'Tu n\'as pas encore de dépenses enregistrées ce mois. Ajoute tes premières opérations pour que je puisse analyser.';
      }
      const top3 = cashFlow.byCategory.slice(0, 3);
      const details = top3.map((c: any) => `• ${c.categoryName} : ${money(c.total)} F (${c.percent}%)`).join('\n');
      return `Ce mois, tu as dépensé ${money(cashFlow.expenses)} F au total.\n\nVoici tes 3 principaux postes :\n${details}\n\n${cashFlow.expenses > cashFlow.income ? 'Attention, tes dépenses dépassent tes revenus.' : 'Tes dépenses restent sous tes revenus, bonne gestion.'}`;
    }

    if (q.includes('économi') || q.includes('economi') || q.includes('épargn') || q.includes('epargn')) {
      if (summary.totalIncome === 0) return 'Je n\'ai pas assez de données sur tes revenus pour estimer ta capacité d\'épargne.';
      const potential = Math.max(0, summary.netBalance);
      return `Ton solde net ce mois est de ${money(summary.netBalance)} F. ${potential > 0 ? `Tu pourrais épargner jusqu'à ${money(potential)} F, soit ${summary.savingsRate}% de tes revenus.` : 'Tes dépenses égalent ou dépassent tes revenus. Réduis les dépenses non essentielles pour dégager de l\'épargne.'}`;
    }

    if (q.includes('budget')) {
      if (summary.dailyBudget > 0) {
        return `Ton budget quotidien disponible est de ${money(summary.dailyBudget)} F pour le reste du mois. Tu as dépensé ${money(summary.totalExpenses)} F jusqu'ici.`;
      }
      return `Tu as dépensé ${money(summary.totalExpenses)} F ce mois sur ${money(summary.totalIncome)} F de revenus. Crée un budget mensuel pour suivre tes limites par catégorie.`;
    }

    if (q.includes('revenu') || q.includes('salaire') || q.includes('gagn')) {
      return `Ce mois, tu as enregistré ${money(summary.totalIncome)} F de revenus. ${summary.totalIncome > 0 ? `Après dépenses, il te reste ${money(summary.netBalance)} F.` : 'Enregistre tes revenus pour que je puisse analyser ta situation.'}`;
    }

    if (q.includes('conseil') || q.includes('améliorer') || q.includes('ameliorer') || q.includes('recommand')) {
      const tips: string[] = [];
      if (summary.savingsRate < 10) tips.push('Augmente ton taux d\'épargne en réduisant les dépenses non essentielles.');
      if (cashFlow.byCategory.length > 0 && cashFlow.byCategory[0].percent > 35) {
        tips.push(`Surveille la catégorie ${cashFlow.byCategory[0].categoryName} qui représente ${cashFlow.byCategory[0].percent}% de tes dépenses.`);
      }
      tips.push('Définis un budget mensuel par catégorie pour mieux contrôler tes dépenses.');
      tips.push('Enregistre tes opérations régulièrement pour des analyses plus précises.');
      return `Voici mes recommandations :\n\n${tips.map((t, i) => `${i + 1}. ${t}`).join('\n')}`;
    }

    if (q.includes('solde') || q.includes('combien') || q.includes('situation')) {
      return `Ta situation ce mois :\n• Revenus : ${money(summary.totalIncome)} F\n• Dépenses : ${money(summary.totalExpenses)} F\n• Solde net : ${money(summary.netBalance)} F\n• Solde global déclaré : ${money(summary.accountsBalance)} F sur ${summary.accountsCount} comptes\n• Taux d'épargne : ${summary.savingsRate}%`;
    }

    return `Voici ta situation résumée :\n• Revenus du mois : ${money(summary.totalIncome)} F\n• Dépenses du mois : ${money(summary.totalExpenses)} F\n• Solde net : ${money(summary.netBalance)} F\n\nPose-moi une question plus précise sur tes dépenses, ton budget, ton épargne ou tes objectifs.`;
  }
}
