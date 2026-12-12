import { useState, useEffect, useCallback } from "react";
import {
  authApi, accountsApi, operationsApi, budgetsApi, goalsApi, debtsApi, notificationsApi,
  setToken, clearToken, isLoggedIn,
  type User, type Account, type Operation, type BudgetDetail, type Goal, type Debt, type Notification,
} from "./api";

export function useStore() {
  const [user, setUser] = useState<User | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [budget, setBudget] = useState<BudgetDetail | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(isLoggedIn());

  const loadAll = useCallback(async () => {
    if (!isLoggedIn()) {
      setLoading(false);
      return;
    }
    try {
      const [me, accs, ops, bud, gls, dbs, notifs] = await Promise.all([
        authApi.me(),
        accountsApi.list(),
        operationsApi.list(),
        budgetsApi.current(),
        goalsApi.list(),
        debtsApi.list(),
        notificationsApi.list(),
      ]);
      setUser(me);
      setAccounts(accs);
      setOperations(ops);
      setBudget(bud);
      setGoals(gls);
      setDebts(dbs);
      setNotifications(notifs);
      setAuthenticated(true);
    } catch {
      clearToken();
      setAuthenticated(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const login = async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    setToken(res.token);
    setUser(res.user);
    setAuthenticated(true);
    await loadAll();
  };

  const register = async (email: string, password: string, displayName: string) => {
    const res = await authApi.register(email, password, displayName);
    setToken(res.token);
    setUser(res.user);
    setAuthenticated(true);
    await loadAll();
  };

  const logout = () => {
    clearToken();
    setUser(null);
    setAccounts([]);
    setOperations([]);
    setBudget(null);
    setGoals([]);
    setDebts([]);
    setNotifications([]);
    setAuthenticated(false);
  };

  const refreshAccounts = async () => setAccounts(await accountsApi.list());
  const refreshOperations = async () => setOperations(await operationsApi.list());
  const refreshBudget = async () => setBudget(await budgetsApi.current());
  const refreshGoals = async () => setGoals(await goalsApi.list());
  const refreshDebts = async () => setDebts(await debtsApi.list());
  const refreshNotifications = async () => setNotifications(await notificationsApi.list());

  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);

  const monthExpenses = operations
    .filter((o) => {
      if (o.type !== "expense") return false;
      const d = new Date(o.date);
      const now = new Date();
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((sum, o) => sum + o.amount, 0);

  return {
    user, authenticated, loading,
    login, register, logout,
    accounts, operations, budget, goals, debts, notifications,
    refreshAccounts, refreshOperations, refreshBudget, refreshGoals, refreshDebts, refreshNotifications,
    loadAll,
    totalBalance, monthExpenses,
  };
}
