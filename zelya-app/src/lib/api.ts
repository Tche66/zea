const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

function getToken(): string | null {
  return localStorage.getItem("zea-token");
}

export function setToken(token: string) {
  localStorage.setItem("zea-token", token);
}

export function clearToken() {
  localStorage.removeItem("zea-token");
}

export function isLoggedIn(): boolean {
  return !!getToken();
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string>) },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Erreur ${res.status}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return null as T;
  return JSON.parse(text);
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "POST", body: data ? JSON.stringify(data) : undefined }),
  patch: <T>(path: string, data: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(data) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

// ── Auth ──
export const authApi = {
  register: (email: string, password: string, displayName: string) =>
    api.post<{ token: string; user: User }>("/auth/register", { email, password, displayName }),
  login: (email: string, password: string) =>
    api.post<{ token: string; user: User }>("/auth/login", { email, password }),
  me: () => api.get<User>("/auth/me"),
};

// ── Accounts ──
export const accountsApi = {
  list: () => api.get<Account[]>("/accounts"),
  get: (id: string) => api.get<Account>(`/accounts/${id}`),
  create: (data: CreateAccount) => api.post<Account>("/accounts", data),
  update: (id: string, data: Partial<CreateAccount>) => api.patch<Account>(`/accounts/${id}`, data),
  delete: (id: string) => api.delete(`/accounts/${id}`),
  total: () => api.get<number>("/accounts/total"),
};

// ── Operations ──
export const operationsApi = {
  list: (filters?: { type?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.type && filters.type !== "all") params.set("type", filters.type);
    if (filters?.search) params.set("search", filters.search);
    const qs = params.toString();
    return api.get<Operation[]>(`/operations${qs ? `?${qs}` : ""}`);
  },
  get: (id: string) => api.get<Operation>(`/operations/${id}`),
  create: (data: CreateOperation) => api.post<Operation>("/operations", data),
  update: (id: string, data: { amount?: number; description?: string; categoryId?: string; nature?: string; date?: string }) =>
    api.patch<Operation>(`/operations/${id}`, data),
  delete: (id: string) => api.delete(`/operations/${id}`),
  summary: (month?: number, year?: number) => {
    const params = new URLSearchParams();
    if (month) params.set("month", String(month));
    if (year) params.set("year", String(year));
    const qs = params.toString();
    return api.get<{ totalExpenses: number; totalIncome: number }>(`/operations/summary${qs ? `?${qs}` : ""}`);
  },
};

// ── Budgets ──
export const budgetsApi = {
  current: () => api.get<BudgetDetail | null>("/budgets/current"),
  create: (data: { total: number; lines: { categoryId: string; limit: number }[] }) =>
    api.post("/budgets", data),
};

// ── Goals ──
export const goalsApi = {
  list: () => api.get<Goal[]>("/goals"),
  get: (id: string) => api.get<Goal>(`/goals/${id}`),
  create: (data: CreateGoal) => api.post<Goal>("/goals", data),
  contribute: (id: string, amount: number) => api.post(`/goals/${id}/contribute`, { amount }),
  delete: (id: string) => api.delete(`/goals/${id}`),
};

// ── Debts ──
export const debtsApi = {
  list: () => api.get<Debt[]>("/debts"),
  get: (id: string) => api.get<Debt>(`/debts/${id}`),
  create: (data: CreateDebt) => api.post<Debt>("/debts", data),
  repay: (id: string, amount: number, note?: string) => api.post(`/debts/${id}/repay`, { amount, note }),
  summary: () => api.get<DebtSummary>("/debts/summary"),
  delete: (id: string) => api.delete(`/debts/${id}`),
};

// ── Notifications ──
export const notificationsApi = {
  list: () => api.get<Notification[]>("/notifications"),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`, {}),
  markAllRead: () => api.post("/notifications/read-all"),
  unreadCount: () => api.get<number>("/notifications/unread-count"),
};

// ── Coach ZEA ──
export const coachApi = {
  profile: () => api.get<CoachProfileData>("/coach/profile"),
  updateProfile: (data: { enabled?: boolean; tone?: string; onboardingDone?: boolean }) =>
    api.patch<CoachProfileData>("/coach/profile", data),
  dashboard: () => api.get<CoachDashboard>("/coach/dashboard"),
  insights: () => api.get<CoachInsightData[]>("/coach/insights"),
  generateInsights: () => api.post<CoachInsightData[]>("/coach/insights/generate"),
  dismissInsight: (id: string) => api.patch(`/coach/insights/${id}/dismiss`, {}),
  conversations: () => api.get<CoachConversationData[]>("/coach/conversations"),
  createConversation: (context?: string) => api.post<CoachConversationData>("/coach/conversations", { context }),
  getConversation: (id: string) => api.get<CoachConversationDetail>(`/coach/conversations/${id}`),
  sendMessage: (id: string, message: string) => api.post<CoachMessageData>(`/coach/conversations/${id}/messages`, { message }),
  deleteConversation: (id: string) => api.delete(`/coach/conversations/${id}`),
};

// ── Export ──
export const exportApi = {
  json: () => api.get<unknown>("/export/json"),
  csvUrl: () => {
    const token = getToken();
    const base = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
    return `${base}/export/csv?token=${token}`;
  },
};

// ── Recurring Rules ──
export const recurringApi = {
  list: () => api.get<RecurringRule[]>("/recurring-rules"),
  create: (data: CreateRecurringRule) => api.post<RecurringRule>("/recurring-rules", data),
  toggle: (id: string) => api.patch<RecurringRule>(`/recurring-rules/${id}/toggle`, {}),
  delete: (id: string) => api.delete(`/recurring-rules/${id}`),
};

// ── Categories ──
export const categoriesApi = {
  list: () => api.get<Category[]>("/categories"),
  create: (data: { name: string; icon?: string; type: string }) => api.post<Category>("/categories", data),
  update: (id: string, data: { name?: string; icon?: string }) => api.patch<Category>(`/categories/${id}`, data),
  delete: (id: string) => api.delete(`/categories/${id}`),
};

// ── Financial Engine ──
export const financialApi = {
  summary: (month?: number, year?: number) => {
    const params = new URLSearchParams();
    if (month) params.set("month", String(month));
    if (year) params.set("year", String(year));
    const qs = params.toString();
    return api.get<FinancialSummary>(`/financial/summary${qs ? `?${qs}` : ""}`);
  },
  cashFlow: (month?: number, year?: number) => {
    const params = new URLSearchParams();
    if (month) params.set("month", String(month));
    if (year) params.set("year", String(year));
    const qs = params.toString();
    return api.get<CashFlow>(`/financial/cash-flow${qs ? `?${qs}` : ""}`);
  },
  accountsBalances: (month?: number, year?: number) => {
    const params = new URLSearchParams();
    if (month) params.set("month", String(month));
    if (year) params.set("year", String(year));
    const qs = params.toString();
    return api.get<AccountBalanceDetail[]>(`/financial/accounts-balances${qs ? `?${qs}` : ""}`);
  },
  comparison: (month?: number, year?: number) => {
    const params = new URLSearchParams();
    if (month) params.set("month", String(month));
    if (year) params.set("year", String(year));
    const qs = params.toString();
    return api.get<MonthComparison>(`/financial/comparison${qs ? `?${qs}` : ""}`);
  },
};

// ── Types ──
export type User = {
  id: string;
  email: string;
  displayName: string;
  country: string;
  currency: string;
};

export type Account = {
  id: string;
  name: string;
  type: string;
  operator?: string;
  phoneNumber?: string;
  balance: number;
  createdAt: string;
};

export type CreateAccount = {
  name: string;
  type: string;
  operator?: string;
  phoneNumber?: string;
  balance?: number;
};

export type Category = {
  id: string;
  name: string;
  icon: string;
  type: string;
};

export type Operation = {
  id: string;
  accountId: string;
  categoryId?: string;
  type: string;
  amount: number;
  description: string;
  nature: string;
  date: string;
  account: Account;
  category?: Category;
};

export type CreateOperation = {
  accountId: string;
  categoryId?: string;
  type: string;
  amount: number;
  description: string;
  nature?: string;
  date?: string;
  transferToAccountId?: string;
};

export type BudgetDetail = {
  id: string;
  total: number;
  totalSpent: number;
  percent: number;
  remaining: number;
  lines: {
    categoryId: string;
    categoryName: string;
    categoryIcon: string;
    limit: number;
    spent: number;
    percent: number;
  }[];
};

export type Goal = {
  id: string;
  title: string;
  group?: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  rhythm: string;
  contributions: { id: string; amount: number; date: string }[];
};

export type CreateGoal = {
  title: string;
  group?: string;
  targetAmount: number;
  currentAmount?: number;
  targetDate?: string;
  rhythm?: string;
};

export type Debt = {
  id: string;
  personName: string;
  direction: string;
  initialAmount: number;
  remainingAmount: number;
  reason?: string;
  dueDate?: string;
  repayments: { id: string; amount: number; note?: string; date: string }[];
};

export type CreateDebt = {
  personName: string;
  direction: string;
  initialAmount: number;
  reason?: string;
  dueDate?: string;
};

export type DebtSummary = {
  receivable: { total: number; count: number };
  payable: { total: number; count: number };
};

export type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  date: string;
};

export type FinancialSummary = {
  period: { month: number; year: number };
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  savingsRate: number;
  accountsBalance: number;
  accountsCount: number;
  dailyBudget: number;
};

export type CategoryBreakdown = {
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string;
  total: number;
  percent: number;
  count: number;
};

export type CashFlow = {
  period: { month: number; year: number };
  income: number;
  expenses: number;
  transfers: number;
  net: number;
  byCategory: CategoryBreakdown[];
};

export type AccountBalanceDetail = {
  id: string;
  name: string;
  type: string;
  operator: string | null;
  balance: number;
  monthIncome: number;
  monthExpenses: number;
  monthNet: number;
};

export type MonthComparison = {
  current: { income: number; expenses: number; net: number };
  previous: { income: number; expenses: number; net: number };
  incomeChange: number;
  expensesChange: number;
  netChange: number;
};

export type RecurringRule = {
  id: string;
  accountId: string;
  categoryId?: string;
  type: string;
  amount: number;
  description: string;
  nature: string;
  frequency: string;
  dayOfMonth?: number;
  dayOfWeek?: number;
  active: boolean;
  nextRunAt: string;
  lastRunAt?: string;
  account: Account;
  category?: Category;
};

export type CreateRecurringRule = {
  accountId: string;
  categoryId?: string;
  type: string;
  amount: number;
  description: string;
  nature?: string;
  frequency: string;
  dayOfMonth?: number;
  dayOfWeek?: number;
};

export type CoachProfileData = {
  id: string;
  userId: string;
  enabled: boolean;
  tone: string;
  autonomy: string;
  onboardingDone: boolean;
};

export type CoachInsightData = {
  id: string;
  type: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  createdAt: string;
};

export type CoachDashboard = {
  profile: CoachProfileData;
  summary: FinancialSummary;
  topCategories: CategoryBreakdown[];
  comparison: { expensesChange: number; incomeChange: number };
  advice: string;
  insights: CoachInsightData[];
};

export type CoachConversationData = {
  id: string;
  title?: string;
  context?: string;
  createdAt: string;
  updatedAt: string;
  messages: CoachMessageData[];
};

export type CoachConversationDetail = CoachConversationData;

export type CoachMessageData = {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  createdAt: string;
};
