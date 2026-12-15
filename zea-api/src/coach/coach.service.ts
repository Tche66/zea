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
      this.getActiveInsights(userId).catch(() => []),
      this.getOrCreateProfile(userId),
    ]);

    let advice: string;
    try {
      if (this.gemini.isAvailable && (summary.totalIncome > 0 || summary.totalExpenses > 0)) {
        advice = await this.getGeminiAdvice(userId, summary, cashFlow, comparison);
      } else {
        advice = this.generateLocalAdvice(summary, cashFlow, comparison);
      }
    } catch (err) {
      this.logger.warn('Dashboard advice failed, using local', err);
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
    try { return await this._generateInsights(userId); } catch (err) {
      this.logger.warn('generateInsights failed', err);
      return [];
    }
  }

  private async _generateInsights(userId: string) {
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

    let fullContext = '';
    try { fullContext = await this.buildFullContext(userId); } catch (err) {
      this.logger.warn('buildFullContext failed', err);
    }

    let responseText = '';

    if (this.gemini.isAvailable) {
      try {
        responseText = await this.getGeminiChat(content, convo.messages, fullContext);
      } catch (err) {
        this.logger.error('Gemini call failed', err);
      }
    }

    if (!responseText) {
      this.logger.warn(`Gemini returned empty for: "${content.slice(0, 50)}". Using smart local.`);
      responseText = this.smartLocalReply(content, fullContext);
    }

    try { await this.learnFromInteraction(userId, content); } catch { /* non-blocking */ }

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

    const safe = <T>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);

    const [summary, cashFlow, comparison, goals, debts, accounts, recentOps, memories, recurringRules] = await Promise.all([
      this.engine.summary(userId),
      this.engine.cashFlow(userId),
      this.engine.monthComparison(userId),
      safe(this.prisma.goal.findMany({ where: { userId } }), []),
      safe(this.prisma.debt.findMany({ where: { userId, remainingAmount: { gt: 0 } } }), []),
      safe(this.prisma.account.findMany({ where: { userId } }), []),
      safe(this.prisma.operation.findMany({ where: { userId }, orderBy: { date: 'desc' }, take: 15, include: { category: true, account: true } }), []),
      safe((this.prisma as any).coachMemory.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 20 }), []),
      safe((this.prisma as any).recurringRule.findMany({ where: { userId, active: true } }), []),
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
    const contextBlock = fullContext || '[Aucune donnée financière disponible. L\'utilisateur vient de commencer.]';

    const messages = [
      ...history.slice(-12).map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user' as const, content: `${contextBlock}\n\n[QUESTION DE L'UTILISATEUR]\n${question}` },
    ];

    this.logger.log(`Gemini call: question="${question.slice(0, 50)}", history=${history.length} msgs, context=${contextBlock.length} chars`);

    const response = await this.gemini.generateResponse({
      systemPrompt: SYSTEM_PROMPT,
      messages,
    });

    this.logger.log(`Gemini response: ${response.content ? response.content.length + ' chars' : 'EMPTY'}, usage=${JSON.stringify(response.usage || {})}`);

    return response.content || '';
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

  private smartLocalReply(question: string, context: string): string {
    const q = question.toLowerCase().trim();
    const hasData = context.includes('Revenus :') && !context.includes('Revenus : 0 F\nDépenses : 0 F');

    if (/^(salut|bonjour|hello|hey|coucou|yo|slt|bjr|bonsoir|hi)/.test(q)) {
      const h = new Date().getHours();
      const g = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
      return `${g} ! 😊 Ravi de te parler. Je suis ton Coach ZEA — demande-moi n'importe quoi sur tes finances, je suis là pour t'aider à y voir plus clair.`;
    }
    if (/merci|thanks|ok merci/.test(q)) return 'Avec plaisir ! Je suis là quand tu as besoin. 💪';
    if (/comment.*(va|ça|ca)|ça va|ca va|quoi de neuf/.test(q)) {
      return hasData
        ? 'Je vais bien ! Parlons de toi — tu veux qu\'on regarde ensemble tes dépenses du mois, ton épargne, ou tes objectifs ?'
        : 'Je vais bien ! Pour te donner des conseils pertinents, commence par enregistrer quelques opérations (dépenses et revenus). Après, on pourra analyser ta situation ensemble.';
    }
    if (/économi|economi|épargn|epargn|mettre.*côté|economiser/.test(q)) {
      return hasData
        ? 'Pour économiser, je te recommande 3 étapes : 1) Identifie tes dépenses non essentielles dans l\'onglet Insights, 2) Fixe un budget mensuel par catégorie, 3) Crée un objectif d\'épargne avec un montant cible. Tu veux commencer par laquelle ?'
        : 'Pour bien économiser, la première étape est de suivre tes dépenses. Enregistre tes opérations pendant 2-3 semaines, et je pourrai te montrer exactement où tu peux gagner de l\'argent.';
    }
    if (/budget|combien.*reste|dépens|depens|où.*argent/.test(q)) {
      return hasData
        ? 'Regarde l\'onglet Insights pour voir la répartition de tes dépenses par catégorie. Si tu n\'as pas encore de budget, crée-en un — c\'est l\'outil le plus puissant pour contrôler ses dépenses. Tu veux que je t\'explique comment ?'
        : 'Pour bien gérer ton budget, commence par enregistrer tes dépenses quotidiennes. Même les petites (garba, transport...). En 2 semaines, tu auras une image claire de où va ton argent.';
    }
    if (/objectif|goal|projet|investir/.test(q)) {
      return 'Les objectifs sont la clé de la motivation ! Va dans "Objectifs" et crée ton premier objectif (fonds d\'urgence, achat, voyage...). Le Coach calculera combien mettre de côté chaque mois pour l\'atteindre.';
    }
    if (/dette|prêt|pret|rembours/.test(q)) {
      return 'Pour bien gérer tes dettes : 1) Enregistre chaque dette dans l\'appli, 2) Priorise celles avec des échéances proches, 3) Rembourse le maximum sur la plus petite dette d\'abord (méthode boule de neige). Tu veux plus de détails ?';
    }
    if (/conseil|aide|améliorer|ameliorer|recommand|quoi faire|astuce/.test(q)) {
      return 'Mes 5 conseils essentiels : 1) Enregistre chaque dépense (même 500 F), 2) Fixe un budget mensuel réaliste, 3) Épargne au moins 10% de tes revenus, 4) Constitue un fonds d\'urgence de 3 mois de dépenses, 5) Revois tes abonnements et charges fixes chaque mois. Par quoi tu veux commencer ?';
    }
    if (/protection|securit|urgence|imprévu/.test(q)) {
      return 'Un fonds d\'urgence, c\'est ta protection financière. L\'objectif : mettre de côté 3 mois de tes dépenses mensuelles. Commence petit — même 10 000 F/mois c\'est un début. Crée un objectif "Fonds d\'urgence" dans l\'appli pour suivre ta progression.';
    }
    if (/revenus|salaire|gagn|entré/.test(q)) {
      return hasData
        ? 'Vérifie tes revenus dans l\'onglet Activité (filtre "Revenus"). Si tes revenus sont irréguliers, enregistre chaque entrée pour que je puisse t\'aider à budgéter sur la moyenne.'
        : 'Enregistre tes revenus (salaire, extras, remboursements...) pour que je puisse analyser ta capacité d\'épargne et te proposer un budget adapté.';
    }
    return `Bonne question ! Pour te répondre au mieux, dis-moi ce qui t'intéresse :\n\n• "Mon budget" — analyser tes dépenses\n• "Épargne" — comment mettre de côté\n• "Objectifs" — planifier un projet\n• "Conseils" — améliorer ta gestion\n\nOu pose-moi ta question autrement, je m'adapte ! 😊`;
  }

  private async generateLocalResponse(question: string, fullContext: string): Promise<string> {
    const q = question.toLowerCase().trim();

    const numbers = fullContext.match(/Revenus : ([\d\s]+) F/)?.[1]?.replace(/\s/g, '') ?? '0';
    const expenses = fullContext.match(/Dépenses : ([\d\s]+) F/)?.[1]?.replace(/\s/g, '') ?? '0';
    const balance = fullContext.match(/Solde net : (-?[\d\s]+) F/)?.[1]?.replace(/\s/g, '') ?? '0';
    const savings = fullContext.match(/Taux d'épargne : (\d+)%/)?.[1] ?? '0';
    const m = (v: string) => new Intl.NumberFormat('fr-FR').format(parseInt(v) || 0);

    if (/^(salut|bonjour|hello|hey|coucou|yo|slt|bjr|bonsoir)/.test(q)) {
      const h = new Date().getHours();
      const greeting = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
      if (parseInt(expenses) > 0 || parseInt(numbers) > 0) {
        return `${greeting} ! 😊 Content de te voir. Ce mois tu as ${m(numbers)} F de revenus et ${m(expenses)} F de dépenses. Comment je peux t'aider ? Tu veux qu'on regarde ton budget, tes dépenses, ou ton épargne ?`;
      }
      return `${greeting} ! 😊 Je suis ton Coach ZEA. Pose-moi une question sur tes finances — dépenses, budget, épargne, objectifs... Je suis là pour t'aider !`;
    }

    if (/merci|thanks/.test(q)) {
      return `De rien ! N'hésite pas à revenir quand tu veux. Je suis là pour t'accompagner. 💪`;
    }

    if (/comment.*(va|ça|ca)|ça va|ca va/.test(q)) {
      const net = parseInt(balance);
      if (net > 0) return `Financièrement, ça va plutôt bien ! Tu as un solde positif de ${m(balance)} F ce mois avec ${savings}% d'épargne. Continue comme ça ! Tu veux des conseils pour aller plus loin ?`;
      if (net < 0) return `Financièrement, c'est un peu serré ce mois — tes dépenses dépassent tes revenus de ${m(String(Math.abs(net)))} F. Mais pas de panique, on peut trouver des solutions ensemble. Qu'est-ce qui te préoccupe le plus ?`;
      return `Je n'ai pas encore assez de données pour évaluer ta situation. Enregistre quelques opérations et je pourrai te faire un vrai bilan !`;
    }

    if (/dépens|depens|où.*argent|ou.*argent/.test(q)) {
      return `Ce mois, tu as dépensé ${m(expenses)} F au total. Regarde l'onglet Insights pour voir la répartition par catégorie. Quel poste de dépense te préoccupe le plus ?`;
    }

    if (/épargn|epargn|économi|economi|mettre.*côté/.test(q)) {
      const net = parseInt(balance);
      if (net > 0) return `Tu as une capacité d'épargne de ${m(balance)} F ce mois (${savings}% de tes revenus). C'est ${parseInt(savings) >= 20 ? 'excellent' : parseInt(savings) >= 10 ? 'correct' : 'un début'}. L'objectif recommandé est 20%. Tu veux créer un objectif d'épargne ?`;
      return `Ce mois, tes dépenses (${m(expenses)} F) couvrent tout tes revenus (${m(numbers)} F). Pour dégager de l'épargne, identifie 1 ou 2 catégories où réduire. Vérifie tes Insights.`;
    }

    if (/budget|combien.*reste/.test(q)) {
      const dailyMatch = fullContext.match(/Budget quotidien restant : ([\d\s]+) F/)?.[1]?.replace(/\s/g, '') ?? '0';
      if (parseInt(dailyMatch) > 0) return `Il te reste environ ${m(dailyMatch)} F par jour pour le reste du mois. Tu as dépensé ${m(expenses)} F jusqu'ici. Continue à suivre tes dépenses quotidiennement !`;
      return `Tu as dépensé ${m(expenses)} F ce mois sur ${m(numbers)} F de revenus. Crée un budget dans l'appli pour que je puisse suivre tes limites en temps réel !`;
    }

    if (/objectif|goal|projet/.test(q)) {
      const goalsMatch = fullContext.match(/\[OBJECTIFS\]\n([\s\S]*?)\n\n/)?.[1] ?? '';
      if (goalsMatch.includes('Aucun')) return `Tu n'as pas encore d'objectif. C'est le moment d'en créer un ! Que veux-tu atteindre ? Un fonds d'urgence, un achat, un voyage ?`;
      return `Voici tes objectifs en cours :\n${goalsMatch}\n\nTu veux que je t'aide à accélérer l'un d'entre eux ?`;
    }

    if (/dette|prêt|pret|rembours/.test(q)) {
      const debtsMatch = fullContext.match(/\[DETTES & PRÊTS\]\n([\s\S]*?)\n\n/)?.[1] ?? '';
      if (debtsMatch.includes('Aucune')) return `Pas de dette enregistrée, bonne nouvelle ! Si tu as des prêts en cours, enregistre-les pour que je puisse suivre les échéances.`;
      return `Tes engagements en cours :\n${debtsMatch}\n\nTu veux qu'on regarde comment prioriser les remboursements ?`;
    }

    if (/conseil|aide|améliorer|ameliorer|recommand|quoi faire/.test(q)) {
      const tips: string[] = [];
      if (parseInt(savings) < 10) tips.push('Vise 20% d\'épargne en réduisant les dépenses non essentielles');
      if (parseInt(expenses) > parseInt(numbers)) tips.push('Rééquilibre tes comptes — tes dépenses dépassent tes revenus');
      tips.push('Enregistre chaque dépense pour garder le contrôle');
      tips.push('Crée un budget mensuel par catégorie');
      return `Voici mes conseils pour toi :\n\n${tips.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nQuel point tu veux approfondir ?`;
    }

    return `Je suis ton Coach ZEA. Ce mois : ${m(numbers)} F de revenus, ${m(expenses)} F de dépenses, solde ${m(balance)} F.\n\nDemande-moi ce que tu veux savoir : dépenses, épargne, budget, objectifs, dettes, conseils... Je m'adapte à toi !`;
  }
}
