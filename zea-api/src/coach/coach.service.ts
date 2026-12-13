import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialEngineService } from '../financial-engine/financial-engine.service';
import { GeminiProvider } from '../ai-provider/gemini.provider';

const SYSTEM_PROMPT = `Tu es le Coach ZEA — un coach financier personnel expert, basé en Côte d'Ivoire.

PERSONNALITÉ :
- Professionnel mais chaleureux, comme un grand frère qui s'y connaît en finances
- Pédagogique : tu expliques les concepts simplement, avec des exemples concrets en FCFA
- Motivant : tu valorises chaque progrès, même petit
- Direct : tu vas droit au but, pas de blabla

CE QUE TU FAIS :
- Tu analyses la situation financière réelle de l'utilisateur à partir de ses données
- Tu identifies les tendances (hausse/baisse des dépenses, régularité, habitudes)
- Tu détectes les problèmes avant qu'ils ne s'aggravent
- Tu proposes des actions concrètes et réalisables
- Tu suis les objectifs et calcules ce qu'il faut faire pour les atteindre
- Tu éduques : tu expliques les concepts financiers (épargne, budget, fonds d'urgence)
- Tu connais les habitudes de l'utilisateur (ses patterns de dépenses, sa régularité)

CE QUE TU NE FAIS PAS :
- Tu ne fabriques JAMAIS de chiffres — utilise UNIQUEMENT les données fournies
- Tu ne culpabilises jamais
- Tu ne fais aucune transaction (ZEA ne détient pas d'argent)
- Tu ne promets aucun rendement
- Si une donnée manque, tu le dis clairement

FORMAT DE RÉPONSE :
- Concis par défaut (3-6 phrases)
- Si l'utilisateur demande du détail, développe avec structure (titres, listes)
- Utilise des montants en F (FCFA)
- Termine souvent par une question ou une suggestion d'action concrète
- Utilise des analogies du quotidien ivoirien quand pertinent

SECTION MÉMOIRE ET HABITUDES :
Tu reçois un bloc [PROFIL UTILISATEUR] avec ce que tu sais déjà de cette personne.
Utilise ces informations pour personnaliser tes réponses. Par exemple :
- Si la personne dépasse souvent son budget transport, mentionne-le
- Si elle épargne régulièrement, félicite-la
- Si elle a des objectifs, fais le lien avec sa situation actuelle
- Si tu remarques un changement d'habitude, signale-le`;

@Injectable()
export class CoachService {
  private readonly logger = new Logger(CoachService.name);

  constructor(
    private prisma: PrismaService,
    private engine: FinancialEngineService,
    private gemini: GeminiProvider,
  ) {}

  async getOrCreateProfile(userId: string) {
    let profile = await this.prisma.coachProfile.findUnique({ where: { userId } });
    if (!profile) {
      profile = await this.prisma.coachProfile.create({ data: { userId } });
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

    let advice: string;
    if (this.gemini.isAvailable && (summary.totalIncome > 0 || summary.totalExpenses > 0)) {
      advice = await this.getGeminiAdvice(userId, summary, cashFlow, comparison);
    } else {
      advice = this.generateLocalAdvice(summary, cashFlow, comparison);
    }

    return {
      profile,
      summary,
      topCategories: cashFlow.byCategory.slice(0, 3),
      comparison: { expensesChange: comparison.expensesChange, incomeChange: comparison.incomeChange },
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
      insights.push({ type: 'spending', title: 'Dépenses supérieures aux revenus', description: `Ce mois, tes dépenses dépassent tes revenus de ${Math.abs(summary.netBalance)} F. Identifie les postes réductibles.`, severity: 'critical' });
    } else if (summary.savingsRate > 0 && summary.savingsRate < 10) {
      insights.push({ type: 'savings', title: "Marge d'épargne faible", description: `Ton taux d'épargne est de ${summary.savingsRate}%. L'objectif recommandé est 20%.`, severity: 'medium' });
    } else if (summary.savingsRate >= 20) {
      insights.push({ type: 'savings', title: "Excellente capacité d'épargne", description: `Tu épargnes ${summary.savingsRate}% de tes revenus. Continue !`, severity: 'positive' });
    }

    if (comparison.expensesChange > 20) {
      insights.push({ type: 'spending', title: 'Hausse significative des dépenses', description: `+${comparison.expensesChange}% par rapport au mois précédent.`, severity: 'high' });
    }

    if (comparison.incomeChange < -15) {
      insights.push({ type: 'spending', title: 'Baisse de revenus', description: `${comparison.incomeChange}% par rapport au mois précédent.`, severity: 'high' });
    }

    const topCat = cashFlow.byCategory[0];
    if (topCat && topCat.percent > 40) {
      insights.push({ type: 'spending', title: `${topCat.categoryName} : poste dominant`, description: `${topCat.percent}% de tes dépenses (${topCat.total} F).`, severity: 'medium' });
    }

    const goals = await this.prisma.goal.findMany({ where: { userId } });
    for (const goal of goals) {
      const pct = goal.targetAmount > 0 ? Math.round((goal.currentAmount / goal.targetAmount) * 100) : 0;
      if (pct >= 90 && pct < 100) {
        insights.push({ type: 'goal', title: `Presque atteint : ${goal.title}`, description: `${pct}% — plus que ${goal.targetAmount - goal.currentAmount} F !`, severity: 'positive' });
      }
    }

    const debts = await this.prisma.debt.findMany({ where: { userId, remainingAmount: { gt: 0 } } });
    const now = new Date();
    const inWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    for (const debt of debts) {
      if (debt.dueDate && debt.dueDate <= inWeek && debt.dueDate >= now) {
        insights.push({ type: 'debt', title: `Échéance proche : ${debt.personName}`, description: `${debt.remainingAmount} F ${debt.direction === 'payable' ? 'à rembourser' : 'à récupérer'}.`, severity: 'high' });
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (const insight of insights) {
      const existing = await this.prisma.coachInsight.findFirst({
        where: { userId, title: insight.title, createdAt: { gte: today } },
      });
      if (!existing) {
        await this.prisma.coachInsight.create({ data: { userId, ...insight } });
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
      include: { messages: { orderBy: { createdAt: 'asc' }, take: 20 } },
    });

    await this.prisma.coachMessage.create({
      data: { conversationId: convo.id, role: 'user', content },
    });

    const fullContext = await this.buildFullContext(userId);

    let responseText: string;
    if (this.gemini.isAvailable) {
      responseText = await this.getGeminiChat(content, convo.messages, fullContext);
    } else {
      responseText = this.generateLocalResponse(content, fullContext);
    }

    await this.learnFromInteraction(userId, content);

    const assistantMsg = await this.prisma.coachMessage.create({
      data: { conversationId: convo.id, role: 'assistant', content: responseText },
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

  private async buildFullContext(userId: string): Promise<string> {
    const m = (v: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v);

    const [summary, cashFlow, comparison, goals, debts, accounts, recentOps, memories, recurringRules] = await Promise.all([
      this.engine.summary(userId),
      this.engine.cashFlow(userId),
      this.engine.monthComparison(userId),
      this.prisma.goal.findMany({ where: { userId } }),
      this.prisma.debt.findMany({ where: { userId, remainingAmount: { gt: 0 } } }),
      this.prisma.account.findMany({ where: { userId } }),
      this.prisma.operation.findMany({ where: { userId }, orderBy: { date: 'desc' }, take: 15, include: { category: true, account: true } }),
      (this.prisma as any).coachMemory.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 20 }),
      this.prisma.recurringRule.findMany({ where: { userId, active: true } }),
    ]);

    const topCats = cashFlow.byCategory.slice(0, 6).map((c: any) => `  - ${c.categoryName}: ${m(c.total)} F (${c.percent}%)`).join('\n');

    const accountsList = accounts.map((a: any) => `  - ${a.name} (${a.type}): ${m(a.balance)} F`).join('\n');

    const goalsList = goals.length > 0
      ? goals.map((g: any) => {
          const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
          return `  - ${g.title}: ${m(g.currentAmount)}/${m(g.targetAmount)} F (${pct}%)${g.targetDate ? ` — échéance ${new Date(g.targetDate).toLocaleDateString('fr-FR')}` : ''}`;
        }).join('\n')
      : '  Aucun objectif défini';

    const debtsList = debts.length > 0
      ? debts.map((d: any) => `  - ${d.personName}: ${m(d.remainingAmount)} F ${d.direction === 'payable' ? 'à rembourser' : 'à récupérer'}${d.dueDate ? ` (échéance ${new Date(d.dueDate).toLocaleDateString('fr-FR')})` : ''}`).join('\n')
      : '  Aucune dette';

    const recentOpsList = recentOps.slice(0, 10).map((op: any) =>
      `  - ${new Date(op.date).toLocaleDateString('fr-FR')} | ${op.type === 'income' ? '+' : '-'}${m(op.amount)} F | ${op.description} | ${op.category?.name ?? 'Sans catégorie'} | ${op.account?.name ?? '?'}`
    ).join('\n');

    const recurringList = recurringRules.length > 0
      ? recurringRules.map((r: any) => `  - ${r.description}: ${m(r.amount)} F (${r.frequency}) sur ${r.type}`).join('\n')
      : '  Aucune récurrence';

    const memoryBlock = memories.length > 0
      ? memories.map((mem: any) => `  - [${mem.key}]: ${JSON.stringify(mem.value)}`).join('\n')
      : '  Pas encore de données apprises';

    return `
[SITUATION FINANCIÈRE — MOIS EN COURS]
Revenus : ${m(summary.totalIncome)} F
Dépenses : ${m(summary.totalExpenses)} F
Solde net : ${m(summary.netBalance)} F
Taux d'épargne : ${summary.savingsRate}%
Budget quotidien restant : ${m(summary.dailyBudget)} F
Solde global tous comptes : ${m(summary.accountsBalance)} F

[COMPTES]
${accountsList || '  Aucun compte'}

[DÉPENSES PAR CATÉGORIE]
${topCats || '  Aucune dépense'}

[COMPARAISON MOIS PRÉCÉDENT]
Revenus : ${comparison.incomeChange > 0 ? '+' : ''}${comparison.incomeChange}%
Dépenses : ${comparison.expensesChange > 0 ? '+' : ''}${comparison.expensesChange}%

[OBJECTIFS]
${goalsList}

[DETTES & PRÊTS]
${debtsList}

[OPÉRATIONS RÉCENTES]
${recentOpsList || '  Aucune opération'}

[OPÉRATIONS RÉCURRENTES]
${recurringList}

[PROFIL UTILISATEUR — CE QUE JE SAIS DE LUI]
${memoryBlock}`;
  }

  private async learnFromInteraction(userId: string, question: string) {
    const q = question.toLowerCase();

    const topics: string[] = [];
    if (q.includes('épargn') || q.includes('economi') || q.includes('économi')) topics.push('épargne');
    if (q.includes('budget')) topics.push('budget');
    if (q.includes('dépens') || q.includes('depens')) topics.push('dépenses');
    if (q.includes('objectif') || q.includes('goal')) topics.push('objectifs');
    if (q.includes('dette') || q.includes('prêt') || q.includes('pret')) topics.push('dettes');
    if (q.includes('transport')) topics.push('transport');
    if (q.includes('loyer') || q.includes('maison')) topics.push('logement');
    if (q.includes('conseil') || q.includes('améliorer') || q.includes('ameliorer')) topics.push('coaching');

    if (topics.length > 0) {
      await this.upsertMemory(userId, 'interests', 'CONTEXTUAL', { topics, lastAsked: new Date().toISOString() });
    }

    await this.upsertMemory(userId, 'interaction_count', 'PROFILE', {
      count: await this.prisma.coachMessage.count({ where: { conversation: { userId }, role: 'user' } }),
      lastInteraction: new Date().toISOString(),
    });

    const summary = await this.engine.summary(userId);
    if (summary.totalExpenses > 0 || summary.totalIncome > 0) {
      await this.upsertMemory(userId, 'financial_snapshot', 'CONTEXTUAL', {
        date: new Date().toISOString(),
        income: summary.totalIncome,
        expenses: summary.totalExpenses,
        savingsRate: summary.savingsRate,
        netBalance: summary.netBalance,
      });
    }

    const cashFlow = await this.engine.cashFlow(userId);
    if (cashFlow.byCategory.length > 0) {
      const topCat = cashFlow.byCategory[0];
      await this.upsertMemory(userId, 'top_expense_category', 'CONTEXTUAL', {
        name: topCat.categoryName,
        amount: topCat.total,
        percent: topCat.percent,
      });
    }
  }

  private async upsertMemory(userId: string, key: string, type: string, value: any) {
    const existing = await (this.prisma as any).coachMemory.findFirst({ where: { userId, key } });
    if (existing) {
      await (this.prisma as any).coachMemory.update({ where: { id: existing.id }, data: { value, updatedAt: new Date() } });
    } else {
      await (this.prisma as any).coachMemory.create({ data: { userId, key, type, value } });
    }
  }

  private async getGeminiAdvice(userId: string, summary: any, cashFlow: any, comparison: any): Promise<string> {
    const context = await this.buildFullContext(userId);
    try {
      const response = await this.gemini.generateResponse({
        systemPrompt: SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: `${context}\n\n[INSTRUCTION] Donne un conseil personnalisé et actionnable pour aujourd'hui en 2-3 phrases. Pas de formule générique. Base-toi sur les données réelles ci-dessus. Si tu vois un pattern ou un risque, mentionne-le.`,
        }],
      });
      if (response.content) return response.content;
    } catch (err) {
      this.logger.warn('Gemini advice fallback', err);
    }
    return this.generateLocalAdvice(summary, cashFlow, comparison);
  }

  private async getGeminiChat(
    question: string,
    history: { role: string; content: string }[],
    fullContext: string,
  ): Promise<string> {
    const messages = [
      ...history.slice(-12).map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user' as const, content: `${fullContext}\n\n[QUESTION DE L'UTILISATEUR]\n${question}` },
    ];

    try {
      const response = await this.gemini.generateResponse({
        systemPrompt: SYSTEM_PROMPT,
        messages,
      });

      if (response.content) {
        if (response.usage) {
          this.logger.log(`Gemini: ${response.usage.inputTokens} in / ${response.usage.outputTokens} out`);
        }
        return response.content;
      }
    } catch (err) {
      this.logger.error('Gemini chat fallback to local', err);
    }

    const summary = await this.engine.summary('');
    return this.generateLocalResponse(question, fullContext);
  }

  private generateLocalAdvice(summary: any, cashFlow: any, comparison: any): string {
    const m = (v: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v);
    if (summary.totalIncome === 0 && summary.totalExpenses === 0) {
      return 'Enregistre tes premières opérations pour que je puisse t\'accompagner.';
    }
    if (summary.netBalance < 0) {
      return `Tes dépenses dépassent tes revenus de ${m(Math.abs(summary.netBalance))} F. Regarde tes 3 plus gros postes de dépenses pour trouver où réduire.`;
    }
    if (summary.dailyBudget > 0 && summary.savingsRate > 15) {
      return `Belle maîtrise ! Tu peux dépenser ${m(summary.dailyBudget)} F/jour et tu épargnes ${summary.savingsRate}%. Pense à affecter cet excédent à un objectif.`;
    }
    if (comparison.expensesChange > 20) {
      const top = cashFlow.byCategory[0];
      return `Tes dépenses ont bondi de ${comparison.expensesChange}%${top ? `, tirées par ${top.categoryName} (${top.percent}%)` : ''}. Vérifie si c'est ponctuel ou récurrent.`;
    }
    return `Ce mois : ${m(summary.totalIncome)} F de revenus, ${m(summary.totalExpenses)} F de dépenses. Solde : ${m(summary.netBalance)} F.`;
  }

  private generateLocalResponse(question: string, context: string): string {
    return `Voici ta situation résumée. Pour une analyse détaillée et personnalisée, le Coach a besoin de sa connexion au service d'intelligence. En attendant, consulte l'onglet Insights pour tes chiffres en temps réel.`;
  }
}
