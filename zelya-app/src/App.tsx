import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import { useStore } from "./lib/store";
import {
  accountsApi, operationsApi, goalsApi, debtsApi, notificationsApi, financialApi, categoriesApi, recurringApi, exportApi, coachApi,
  type Account, type Operation, type Goal, type Debt, type BudgetDetail, type Notification, type Category, type RecurringRule,
  type FinancialSummary, type CashFlow, type MonthComparison, type CoachDashboard, type CoachInsightData, type CoachMessageData,
} from "./lib/api";

type Screen =
  | "login"
  | "register"
  | "dashboard"
  | "ai-entry"
  | "activity"
  | "accounts"
  | "transfer"
  | "notifications"
  | "profile"
  | "offline"
  | "goals"
  | "goal-detail"
  | "goal-form"
  | "debts"
  | "debt-form"
  | "debt-detail"
  | "coach"
  | "budget"
  | "operation-form"
  | "operation-detail"
  | "account-detail"
  | "account-form"
  | "statistics"
  | "settings"
  | "recurring"
  | "recurring-form"
  | "quick-entry"
  | "coach-chat";

const money = (value: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 })
    .format(value)
    .replace(/ /g, " ");

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

function accountColor(name: string): string {
  const map: Record<string, string> = {
    Wave: "violet", "Orange Money": "coral-bg", Cash: "lime-bg",
    "Moov Money": "aqua-bg", "MTN MoMo": "aqua-bg",
  };
  return map[name] ?? "violet";
}

function budgetBarColor(percent: number): "aqua" | "coral" | "lime" {
  if (percent >= 85) return "coral";
  if (percent >= 60) return "coral";
  return "aqua";
}

// ── Shared UI Components (unchanged) ──

function Icon({
  name,
  size = 24,
}: {
  name: "home" | "activity" | "insights" | "coach" | "plus" | "arrow" | "bell" | "eye" | "mic" | "send" | "back";
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "home")
    return (
      <svg {...common}>
        <path d="m3 11 9-8 9 8" />
        <path d="M5 10v10h14V10" />
      </svg>
    );
  if (name === "activity")
    return (
      <svg {...common}>
        <path d="M8 7h11M8 12h11M8 17h11" />
        <circle cx="4" cy="7" r=".8" fill="currentColor" stroke="none" />
        <circle cx="4" cy="12" r=".8" fill="currentColor" stroke="none" />
        <circle cx="4" cy="17" r=".8" fill="currentColor" stroke="none" />
      </svg>
    );
  if (name === "insights")
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a9 9 0 0 1 0 18" fill="currentColor" opacity=".75" />
      </svg>
    );
  if (name === "coach")
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="6.5" />
      </svg>
    );
  if (name === "plus")
    return (
      <svg {...common}>
        <path d="M12 5v14M5 12h14" />
      </svg>
    );
  if (name === "bell")
    return (
      <svg {...common}>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </svg>
    );
  if (name === "eye")
    return (
      <svg {...common}>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    );
  if (name === "mic")
    return (
      <svg {...common}>
        <rect x="9" y="2" width="6" height="12" rx="3" />
        <path d="M5 10a7 7 0 0 0 14 0" />
        <path d="M12 18v4M8 22h8" />
      </svg>
    );
  if (name === "send")
    return (
      <svg {...common}>
        <path d="M22 2 11 13" />
        <path d="M22 2 15 22l-4-9-9-4Z" />
      </svg>
    );
  if (name === "back")
    return (
      <svg {...common}>
        <path d="M19 12H5M12 5l-7 7 7 7" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M5 12h14M14 7l5 5-5 5" />
    </svg>
  );
}

const profileMenuItems: { id: Screen; label: string; icon: string }[] = [
  { id: "profile", label: "Mon profil", icon: "◉" },
  { id: "accounts", label: "Mes comptes", icon: "◎" },
  { id: "goals", label: "Objectifs", icon: "↗" },
  { id: "debts", label: "Dettes & prêts", icon: "↔" },
  { id: "budget", label: "Budget", icon: "▦" },
  { id: "offline", label: "Mode hors ligne", icon: "↻" },
];

function Header({
  menuOpen,
  setMenuOpen,
  navigate,
  userInitial,
  userName,
  onLogout,
}: {
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  navigate: (screen: Screen) => void;
  userInitial: string;
  userName: string;
  onLogout: () => void;
}) {
  return (
    <header className="topbar">
      <button className="brand" onClick={() => navigate("dashboard")} aria-label="Accueil ZEA">
        <strong>ZEA</strong>
        <span>Your Money. Your Power.</span>
      </button>
      <div className="header-actions">
        <button className="notification-button" onClick={() => navigate("notifications")} aria-label="Notifications">
          <Icon name="bell" size={21} />
          <span />
        </button>
        <button
          className="avatar"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Ouvrir le menu"
          aria-expanded={menuOpen}
        >
          {userInitial}
        </button>
      </div>
      {menuOpen && (
        <div className="screen-menu">
          <div className="menu-header">
            <span className="menu-avatar">{userInitial}</span>
            <strong>{userName}</strong>
          </div>
          <div className="menu-nav">
            {profileMenuItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  navigate(item.id);
                  setMenuOpen(false);
                }}
              >
                <span className="menu-icon">{item.icon}</span>
                {item.label}
              </button>
            ))}
            <div className="menu-divider" />
            <button
              className="menu-logout"
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              <span className="menu-icon">✕</span>
              Déconnexion
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

function BottomNav({
  active,
  navigate,
  onQuickAdd,
}: {
  active?: "home" | "activity" | "insights" | "coach";
  navigate: (screen: Screen) => void;
  onQuickAdd: () => void;
}) {
  const left = [
    { id: "home", label: "Accueil", icon: "home", screen: "dashboard" },
    { id: "activity", label: "Activité", icon: "activity", screen: "activity" },
  ] as const;
  const right = [
    { id: "insights", label: "Insights", icon: "insights", screen: "statistics" },
    { id: "coach", label: "Coach", icon: "coach", screen: "coach" },
  ] as const;
  return (
    <nav className="bottom-nav bottom-nav-5" aria-label="Navigation principale">
      {left.map((item) => (
        <button key={item.id} className={active === item.id ? "active" : ""} onClick={() => navigate(item.screen)}>
          <span className="nav-marker" /><Icon name={item.icon} /><span>{item.label}</span>
        </button>
      ))}
      <button className="nav-fab" onClick={onQuickAdd} aria-label="Saisie rapide">
        <Icon name="plus" size={28} />
      </button>
      {right.map((item) => (
        <button key={item.id} className={active === item.id ? "active" : ""} onClick={() => navigate(item.screen)}>
          <span className="nav-marker" /><Icon name={item.icon} /><span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function Layout({
  children,
  active = "home",
  navigate,
  menuOpen,
  setMenuOpen,
  userInitial,
  userName,
  onLogout,
  onQuickAdd,
}: {
  children: ReactNode;
  active?: "home" | "activity" | "insights" | "coach";
  navigate: (screen: Screen) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  userInitial: string;
  userName: string;
  onLogout: () => void;
  onQuickAdd: () => void;
}) {
  return (
    <div className="phone-shell">
      <Header menuOpen={menuOpen} setMenuOpen={setMenuOpen} navigate={navigate} userInitial={userInitial} userName={userName} onLogout={onLogout} />
      <main>{children}</main>
      <BottomNav active={active} navigate={navigate} onQuickAdd={onQuickAdd} />
    </div>
  );
}

function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="page-title">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
  );
}

function Button({
  children,
  onClick,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button className="primary-button" type={type} onClick={onClick}>
      {children}
    </button>
  );
}

function Banner({ children }: { children: ReactNode }) {
  return <div className="info-banner">{children}</div>;
}

function Progress({ value, color = "lime" }: { value: number; color?: "lime" | "aqua" | "blue" | "coral" }) {
  return (
    <div className="progress">
      <span className={color} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

function Field({ label, defaultValue, inputRef }: { label: string; defaultValue?: string; inputRef?: React.RefObject<HTMLInputElement | null> }) {
  return <label className="field"><span>{label}</span><input ref={inputRef} type="text" defaultValue={defaultValue ?? ""} /></label>;
}

function Selector({ label, items, selected, setSelected }: { label: string; items: string[]; selected: string; setSelected: (item: string) => void }) {
  return <div className="field selector"><span>{label}</span><div className="selector-grid">{items.map((item) => <button type="button" key={item} className={selected === item ? "selected" : ""} onClick={() => setSelected(item)}>{item}</button>)}</div></div>;
}

// ── Auth Screens ──

function LoginScreen({ onLogin, goRegister }: { onLogin: (email: string, password: string) => Promise<void>; goRegister: () => void }) {
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onLogin(emailRef.current!.value, passRef.current!.value);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur de connexion");
    }
    setBusy(false);
  };

  return (
    <div className="phone-shell">
      <div style={{ padding: "60px 48px 36px" }}>
        <PageTitle title="Ravi de te revoir" subtitle="Connecte-toi à ton espace ZEA." />
        <form className="form-stack" onSubmit={submit}>
          <label className="field"><span>EMAIL</span><input ref={emailRef} type="email" placeholder="ton@email.com" required /></label>
          <label className="field"><span>MOT DE PASSE</span><input ref={passRef} type="password" placeholder="••••••••" required /></label>
          {error && <p style={{ color: "var(--coral)", fontSize: 14, fontWeight: 700 }}>{error}</p>}
          <Button type="submit">{busy ? "Connexion..." : "Se connecter"} <Icon name="arrow" /></Button>
        </form>
        <button className="secondary-link" onClick={goRegister}>Pas encore de compte ? Créer un espace</button>
      </div>
    </div>
  );
}

function RegisterScreen({ onRegister, goLogin }: { onRegister: (email: string, password: string, name: string) => Promise<void>; goLogin: () => void }) {
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onRegister(emailRef.current!.value, passRef.current!.value, nameRef.current!.value);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'inscription");
    }
    setBusy(false);
  };

  return (
    <div className="phone-shell">
      <div style={{ padding: "60px 48px 36px" }}>
        <PageTitle title="Créer ton espace ZEA" subtitle="Ton argent, en toute clarté." />
        <form className="form-stack" onSubmit={submit}>
          <label className="field"><span>NOM</span><input ref={nameRef} type="text" placeholder="Ton prénom" required /></label>
          <label className="field"><span>EMAIL</span><input ref={emailRef} type="email" placeholder="ton@email.com" required /></label>
          <label className="field"><span>MOT DE PASSE</span><input ref={passRef} type="password" placeholder="8 caractères minimum" required minLength={8} /></label>
          {error && <p style={{ color: "var(--coral)", fontSize: 14, fontWeight: 700 }}>{error}</p>}
          <Button type="submit">{busy ? "Création..." : "Créer mon espace"} <Icon name="arrow" /></Button>
        </form>
        <button className="secondary-link" onClick={goLogin}>Déjà un compte ? Se connecter</button>
      </div>
    </div>
  );
}

// ── Dashboard ──

function Dashboard({
  navigate,
  selectOperation,
  accounts,
  operations,
  budget,
  totalBalance,
  monthExpenses,
  userName,
}: {
  navigate: (screen: Screen) => void;
  selectOperation: (id: string) => void;
  accounts: Account[];
  operations: Operation[];
  budget: BudgetDetail | null;
  totalBalance: number;
  monthExpenses: number;
  userName: string;
}) {
  const [hidden, setHidden] = useState(false);
  const budgetPercent = budget ? budget.percent : (monthExpenses > 0 ? 75 : 0);
  const budgetTotal = budget ? budget.total : 250000;
  const budgetRemaining = budget ? budget.remaining : budgetTotal - monthExpenses;
  const dailyBudget = (() => {
    const now = new Date();
    const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
    return daysLeft > 0 ? Math.round(budgetRemaining / daysLeft) : 0;
  })();

  return (
    <>
      <div className="dashboard-greeting">
        <div><span>{getGreeting()}, {userName}</span><h1>Ton argent, en clair.</h1></div>
        <span className="sync-pill">À jour</span>
      </div>
      <div className="balance-hero">
        <div className="balance-top"><span>Solde global déclaré</span><button onClick={() => setHidden(!hidden)} aria-label="Masquer ou afficher les montants"><Icon name="eye" size={20} /></button></div>
        <strong>{hidden ? "••••••" : `${money(totalBalance)} F`}</strong>
        <div className="balance-foot"><span>{accounts.length} comptes suivis</span></div>
      </div>
      <div className="quick-actions">
        <button className="ai-quick-action" onClick={() => navigate("ai-entry")}><span>✦</span><strong>Coach ZEA</strong><small>Saisie intelligente</small></button>
        <button onClick={() => navigate("operation-form")}><span>＋</span><strong>Ajouter</strong><small>Une opération</small></button>
        <button onClick={() => navigate("transfer")}><span>↗</span><strong>Transférer</strong><small>Entre comptes</small></button>
        <button onClick={() => navigate("accounts")}><span>◎</span><strong>Comptes</strong><small>Voir les soldes</small></button>
      </div>
      {dailyBudget > 0 && (
        <button className="smart-insight" onClick={() => navigate("budget")}>
          <span className="insight-icon">✦</span>
          <span><small>À retenir aujourd'hui</small><strong>Tu peux dépenser {money(dailyBudget)} F / jour</strong><em>pour rester dans ton budget ce mois-ci.</em></span>
          <b>→</b>
        </button>
      )}
      <div className="section-row"><h2>Budget du mois</h2><button onClick={() => navigate("budget")}>Voir le détail</button></div>
      <button className="dashboard-budget" onClick={() => navigate("budget")}>
        <div><span>{money(monthExpenses)} F dépensés</span><strong>{money(budgetRemaining)} F restants</strong></div>
        <Progress value={budgetPercent} color={budgetPercent >= 75 ? "coral" : "lime"} />
        <small>{budgetPercent} % de {money(budgetTotal)} F</small>
      </button>
      <div className="section-row"><h2>Dernières opérations</h2><button onClick={() => navigate("activity")}>Tout voir</button></div>
      <div className="compact-list">
        {operations.length === 0 && <div style={{ padding: "20px", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Aucune opération encore</div>}
        {operations.slice(0, 3).map((op) => (
          <button key={op.id} onClick={() => { selectOperation(op.id); navigate("operation-detail"); }}>
            <span className="operation-mark">{op.description.slice(0, 2).toUpperCase()}</span>
            <span><strong>{op.description}</strong><small>{formatDate(op.date)} · {op.category?.name ?? op.type}</small></span>
            <b className={op.type === "income" ? "positive" : ""}>{op.type === "income" ? "+" : "−"}{money(op.amount)} F</b>
          </button>
        ))}
      </div>
      <Banner><strong>ZEA ne détient aucun fonds.</strong><span>Tes chiffres viennent uniquement de tes déclarations.</span></Banner>
    </>
  );
}

// ── Quick Entry (full screen, voice real-time, zero AI) ──

function QuickEntryScreen({ navigate, accounts, onSaved }: { navigate: (screen: Screen) => void; accounts: Account[]; onSaved: () => void }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const parsed = text.trim() ? analyseExpense(text) : null;

  const toggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) { alert("Reconnaissance vocale non supportée sur ce navigateur."); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = "fr-FR";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
    setListening(true);
    let finalText = text;
    recognition.onresult = (event: any) => {
      let interim = "";
      let final = finalText;
      for (let i = 0; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) { final = (final ? final + " " : "") + t; finalText = final; }
        else { interim = t; }
      }
      setText(final + (interim ? " " + interim : ""));
    };
    recognition.onerror = () => { setListening(false); recognitionRef.current = null; };
    recognition.onend = () => { setListening(false); recognitionRef.current = null; };
    recognition.start();
  };

  const save = async () => {
    if (!parsed || saving) return;
    const acc = accounts.find((a) => a.name === parsed.account);
    if (!acc) { alert(`Compte "${parsed.account}" introuvable. Crée-le d'abord.`); return; }
    setSaving(true);
    try {
      await operationsApi.create({
        accountId: acc.id,
        type: parsed.type === "Revenu" ? "income" : "expense",
        amount: parsed.amount,
        description: parsed.description,
      });
      onSaved();
      setDone(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
    setSaving(false);
  };

  if (done && parsed) {
    return (
      <>
        <div className="qe-success">
          <span className="qe-success-icon">✓</span>
          <small>{parsed.type.toUpperCase()} · {parsed.category.toUpperCase()}</small>
          <strong>{parsed.type === "Revenu" ? "+" : "−"}{money(parsed.amount)} F</strong>
          <p>{parsed.description}</p>
        </div>
        <Button onClick={() => navigate("activity")}>Voir dans mon activité</Button>
        <button className="secondary-link" onClick={() => { setDone(false); setText(""); }}>Nouvelle saisie</button>
      </>
    );
  }

  return (
    <>
      <div className="qe-top">
        <button className="qe-back" onClick={() => navigate("dashboard")}><Icon name="back" size={22} /></button>
        <h1>Saisie rapide</h1>
        <div />
      </div>

      <div className="qe-voice-zone">
        <button className={`qe-mic-btn${listening ? " active" : ""}`} onClick={toggleVoice} aria-label={listening ? "Arrêter" : "Dicter"}>
          <Icon name="mic" size={32} />
          {listening && <span className="qe-mic-ring" />}
          {listening && <span className="qe-mic-ring ring2" />}
        </button>
        <p className="qe-mic-label">{listening ? "Je t'écoute..." : "Appuie pour dicter"}</p>
      </div>

      <div className="qe-or"><span>ou écris directement</span></div>

      <textarea
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ex: garba 3500 wave&#10;taxi 4800 cash&#10;salaire 320000 orange"
        className="qe-textarea"
        rows={3}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && parsed && parsed.amount > 0) { e.preventDefault(); save(); } }}
      />

      {text.trim() && !parsed?.amount && (
        <p className="quick-hint">Ajoute un montant. Ex: "garba 3500 wave"</p>
      )}

      {parsed && parsed.amount > 0 && (
        <div className="qe-result">
          <div className="quick-tags">
            <span className={parsed.type === "Revenu" ? "tag-income" : "tag-expense"}>{parsed.type}</span>
            <span className="tag-cat">{parsed.category}</span>
            <span className="tag-account">{parsed.account}</span>
          </div>
          <div className="qe-amount-row">
            <strong>{parsed.type === "Revenu" ? "+" : "−"}{money(parsed.amount)} F</strong>
            <small>{parsed.description}</small>
          </div>
          <button className="quick-save" onClick={save} disabled={saving}>
            {saving ? "Enregistrement..." : "Enregistrer"} <Icon name="arrow" size={18} />
          </button>
        </div>
      )}

      {!text.trim() && (
        <>
          <h3 className="eyebrow">EXEMPLES</h3>
          <div className="qe-examples">
            {[
              { text: "garba 3500 wave", icon: "🍲" },
              { text: "taxi yango 4800 cash", icon: "🚕" },
              { text: "salaire 320000 orange", icon: "💰" },
              { text: "forfait 5000 moov", icon: "📱" },
              { text: "loyer 85000 bank", icon: "🏠" },
            ].map((ex) => (
              <button key={ex.text} onClick={() => setText(ex.text)}>
                <span>{ex.icon}</span>{ex.text}
              </button>
            ))}
          </div>
        </>
      )}

      <Banner><strong>Tu gardes le contrôle.</strong><span>Le Coach détecte automatiquement. Rien n'est enregistré sans ta validation.</span></Banner>
    </>
  );
}

// ── Saisie Coach ZEA ──

type CoachAnalysis = {
  type: "Dépense" | "Revenu";
  amount: number;
  category: string;
  account: string;
  description: string;
  confidence: number;
  note: string;
};

function analyseExpense(text: string): CoachAnalysis {
  const normalized = text.toLowerCase().replace(/\s/g, "");
  const amountMatches = normalized.match(/\d+/g) ?? [];
  const amount = Number(amountMatches.join("")) || 0;
  const isIncome = /reçu|recu|salaire|gagné|gagne|revenu|payé par/.test(text.toLowerCase());
  const categoryRules = [
    { words: /garba|manger|repas|restaurant|déjeuner|dejeuner|nourriture|courses/, value: "Alimentation" },
    { words: /taxi|yango|uber|gbaka|wôrô|woro|transport|essence/, value: "Transport" },
    { words: /forfait|data|internet|crédit|credit|appel/, value: "Data & téléphone" },
    { words: /loyer|maison|électricité|electricite|eau/, value: "Maison" },
    { words: /salaire|prime|revenu/, value: "Revenus" },
  ];
  const accountRules = [
    { words: /wave/, value: "Wave" },
    { words: /orange/, value: "Orange Money" },
    { words: /moov/, value: "Moov Money" },
    { words: /mtn/, value: "MTN MoMo" },
    { words: /cash|espèces|especes/, value: "Cash" },
  ];
  const category = categoryRules.find((rule) => rule.words.test(text.toLowerCase()))?.value ?? (isIncome ? "Revenus" : "Autres");
  const account = accountRules.find((rule) => rule.words.test(text.toLowerCase()))?.value ?? "Wave";
  const confidence = Math.min(98, 58 + (amount > 0 ? 16 : 0) + (category !== "Autres" ? 12 : 0) + (account !== "Wave" || /wave/.test(text.toLowerCase()) ? 8 : 0));
  return {
    type: isIncome ? "Revenu" : "Dépense",
    amount,
    category,
    account,
    description: text.trim() || "Nouvelle opération",
    confidence,
    note: category === "Autres" ? "Le Coach n'a pas reconnu la catégorie avec certitude. Tu peux la modifier avant de valider." : "Le Coach a reconnu les informations principales. Vérifie-les avant l'enregistrement.",
  };
}

function SmartEntry({ navigate, accounts, onSaved }: { navigate: (screen: Screen) => void; accounts: Account[]; onSaved: () => void }) {
  const [text, setText] = useState("");
  const [analysis, setAnalysis] = useState<CoachAnalysis | null>(null);
  const [saved, setSaved] = useState(false);
  const examples = [
    "J'ai payé 3 500 F de garba avec Wave",
    "Taxi Yango 4 800 F payé en cash",
    "J'ai reçu mon salaire de 320 000 F sur Orange",
  ];
  const runAnalysis = (value = text) => {
    if (!value.trim()) return;
    setText(value);
    setAnalysis(analyseExpense(value));
    setSaved(false);
  };
  const doSave = async () => {
    if (!analysis) return;
    const matchedAccount = accounts.find((a) => a.name === analysis.account);
    if (!matchedAccount) {
      alert("Compte introuvable. Crée d'abord le compte " + analysis.account);
      return;
    }
    try {
      await operationsApi.create({
        accountId: matchedAccount.id,
        type: analysis.type === "Revenu" ? "income" : "expense",
        amount: analysis.amount,
        description: analysis.description,
      });
      onSaved();
      setSaved(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  if (saved && analysis) {
    return (
      <>
        <PageTitle title="C'est enregistré" subtitle="Le Coach a préparé l'opération, tu as gardé le dernier mot." />
        <div className="ai-success">
          <span>✓</span>
          <small>{analysis.type.toUpperCase()} · {analysis.category.toUpperCase()}</small>
          <strong>{analysis.type === "Dépense" ? "−" : "+"}{money(analysis.amount)} F</strong>
          <p>{analysis.description}</p>
        </div>
        <Button onClick={() => navigate("activity")}>Voir dans mon activité</Button>
        <button className="secondary-link" onClick={() => { setSaved(false); setAnalysis(null); }}>Saisir une autre opération</button>
      </>
    );
  }
  return (
    <>
      <PageTitle title="Dis-le, ZEA le range" subtitle="Décris une dépense ou un revenu comme tu parlerais à un proche." />
      <div className="ai-intro">
        <span>✦</span>
        <div><strong>Saisie par le Coach</strong><p>Le Coach détecte le montant, la catégorie et le compte. Rien n'est enregistré sans ta validation.</p></div>
        <small>COACH ZEA · SAISIE INTELLIGENTE</small>
      </div>
      <form className="ai-composer" onSubmit={(e) => { e.preventDefault(); runAnalysis(); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. J'ai payé 5 000 F de transport avec Wave" aria-label="Décrire une opération" />
        <div><button type="button" className="voice-button" onClick={() => setText("J'ai payé 12 000 F de forfait internet avec Moov Money")}>◉ Dicter</button><button type="submit">Analyser <Icon name="arrow" size={18} /></button></div>
      </form>
      {!analysis && <>
        <h3 className="eyebrow">ESSAIE UN EXEMPLE</h3>
        <div className="ai-examples">{examples.map((example) => <button key={example} onClick={() => runAnalysis(example)}>{example}<span>→</span></button>)}</div>
      </>}
      {analysis && (
        <div className="ai-analysis">
          <div className="ai-analysis-head"><span>✦ Analyse du Coach</span><b>{analysis.confidence} % de confiance</b></div>
          <div className="ai-fields">
            <label><span>TYPE</span><input value={analysis.type} onChange={(e) => setAnalysis({ ...analysis, type: e.target.value === "Revenu" ? "Revenu" : "Dépense" })} /></label>
            <label><span>MONTANT</span><input value={`${money(analysis.amount)} F`} onChange={() => {}} /></label>
            <label><span>CATÉGORIE</span><input value={analysis.category} onChange={(e) => setAnalysis({ ...analysis, category: e.target.value })} /></label>
            <label><span>COMPTE</span><input value={analysis.account} onChange={(e) => setAnalysis({ ...analysis, account: e.target.value })} /></label>
          </div>
          <div className="ai-observation"><strong>Ce que le Coach a remarqué</strong><p>{analysis.note}</p>{analysis.amount > 10000 && analysis.type === "Dépense" && <span>Cette dépense est supérieure à ta moyenne habituelle.</span>}</div>
          <Button onClick={doSave}>Valider et enregistrer <Icon name="arrow" /></Button>
          <button className="secondary-link" onClick={() => setAnalysis(null)}>Modifier ma phrase</button>
        </div>
      )}
      <Banner><strong>Tu gardes toujours le contrôle.</strong><span>Le Coach propose et organise. Il ne peut ni payer, ni transférer, ni enregistrer sans ta validation.</span></Banner>
    </>
  );
}

// ── Activity ──

function Activity({
  navigate,
  selectOperation,
  operations,
  monthExpenses,
}: {
  navigate: (screen: Screen) => void;
  selectOperation: (id: string) => void;
  operations: Operation[];
  monthExpenses: number;
}) {
  const [filter, setFilter] = useState("Tout");
  const [query, setQuery] = useState("");
  const visible = operations.filter((op) => {
    const matchesQuery = op.description.toLowerCase().includes(query.toLowerCase());
    const matchesFilter =
      filter === "Tout" ||
      (filter === "Revenus" ? op.type === "income" : op.type === "expense");
    return matchesQuery && matchesFilter;
  });
  const now = new Date();
  const monthLabel = now.toLocaleString("fr-FR", { month: "long", year: "numeric" });

  return (
    <>
      <PageTitle title="Activité" subtitle="Tout ce qui bouge dans ton argent." />
      <label className="search-box">
        <span>⌕</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une opération" />
      </label>
      <div className="filter-row">{["Tout", "Dépenses", "Revenus"].map((item) => <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div>
      <div className="activity-summary"><span>Dépensé ce mois</span><strong>{money(monthExpenses)} F</strong></div>
      <div className="section-row"><h2>{monthLabel}</h2><span>{visible.length} opérations</span></div>
      <div className="compact-list activity-list">
        {visible.map((op) => (
          <button key={op.id} onClick={() => { selectOperation(op.id); navigate("operation-detail"); }}>
            <span className="operation-mark">{op.description.slice(0, 2).toUpperCase()}</span>
            <span><strong>{op.description}</strong><small>{formatDate(op.date)} · {op.category?.name ?? op.type}</small></span>
            <b className={op.type === "income" ? "positive" : ""}>{op.type === "income" ? "+" : "−"}{money(op.amount)} F</b>
          </button>
        ))}
      </div>
      {!visible.length && <div className="empty-state"><strong>Aucun résultat</strong><span>Essaie un autre mot ou retire un filtre.</span></div>}
    </>
  );
}

// ── Accounts ──

function AccountsScreen({
  navigate,
  selectAccount,
  accounts,
  totalBalance,
}: {
  navigate: (screen: Screen) => void;
  selectAccount: (id: string) => void;
  accounts: Account[];
  totalBalance: number;
}) {
  return (
    <>
      <PageTitle title="Mes comptes" subtitle="Une vue simple de toutes tes poches." />
      <div className="accounts-total"><span>Total déclaré</span><strong>{money(totalBalance)} F</strong><small>Mis à jour aujourd'hui</small></div>
      <div className="inline-actions"><button onClick={() => navigate("transfer")}>↗ Transférer</button><button onClick={() => navigate("account-form")}>＋ Ajouter un compte</button></div>
      <h2 className="section-heading">Tes poches</h2>
      <div className="account-list">
        {accounts.map((acc) => (
          <button key={acc.id} onClick={() => { selectAccount(acc.id); navigate("account-detail"); }}>
            <span className={`account-logo ${accountColor(acc.operator ?? acc.name)}`}>{acc.name.charAt(0).toUpperCase()}</span>
            <span><strong>{acc.name}</strong><small>{acc.type === "mobile_money" ? "Mobile Money" : acc.type === "bank" ? "Banque" : "Espèces"}</small></span>
            <b>{money(acc.balance)} F</b>
          </button>
        ))}
        {accounts.length === 0 && <div style={{ padding: "20px", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Aucun compte. Ajoute ton premier compte !</div>}
      </div>
      <Banner><strong>Tu gardes le contrôle.</strong><span>ZEA ne se connecte pas à tes comptes et ne déplace jamais ton argent.</span></Banner>
    </>
  );
}

// ── Transfer ──

function Transfer({ navigate, accounts, onDone }: { navigate: (screen: Screen) => void; accounts: Account[]; onDone: () => void }) {
  const names = accounts.map((a) => a.name);
  const [from, setFrom] = useState(names[0] ?? "");
  const [to, setTo] = useState(names[1] ?? "");
  const [done, setDone] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fromAcc = accounts.find((a) => a.name === from);
    const toAcc = accounts.find((a) => a.name === to);
    if (!fromAcc || !toAcc) { alert("Sélectionne deux comptes valides"); return; }
    const raw = amountRef.current?.value.replace(/\D/g, "") ?? "0";
    const amount = parseInt(raw) || 0;
    if (amount <= 0) { alert("Montant invalide"); return; }
    try {
      await operationsApi.create({
        accountId: fromAcc.id,
        transferToAccountId: toAcc.id,
        type: "transfer",
        amount,
        description: `Transfert ${from} → ${to}`,
      });
      onDone();
      setDone(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title="Nouveau transfert" subtitle="Déclare un mouvement entre deux de tes comptes." />
      {done ? (
        <div className="confirmation-state">
          <span>✓</span><h2>Transfert enregistré</h2><p>Les soldes {from} et {to} ont été mis à jour. Ton solde global reste inchangé.</p>
          <Button onClick={() => navigate("dashboard")}>Retour à l'accueil</Button>
        </div>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <label className="amount-field"><span>MONTANT À TRANSFÉRER</span><input ref={amountRef} defaultValue="25 000" /></label>
          {names.length > 0 && <Selector label="DEPUIS" items={names} selected={from} setSelected={setFrom} />}
          <div className="transfer-line"><span>↓</span></div>
          {names.length > 0 && <Selector label="VERS" items={names} selected={to} setSelected={setTo} />}
          <Banner><strong>Impact total : 0 F</strong><span>Un transfert déplace un montant entre deux comptes sans modifier ton solde global.</span></Banner>
          <Button type="submit">Enregistrer le transfert <Icon name="arrow" /></Button>
        </form>
      )}
    </>
  );
}

// ── Notifications ──

function NotificationsScreen({ navigate, notifications, onRefresh }: { navigate: (screen: Screen) => void; notifications: Notification[]; onRefresh: () => void }) {
  const markAll = async () => {
    try { await notificationsApi.markAllRead(); onRefresh(); } catch { /* ignore */ }
  };
  const markOne = async (id: string) => {
    try { await notificationsApi.markRead(id); onRefresh(); } catch { /* ignore */ }
  };

  return (
    <>
      <PageTitle title="Notifications" subtitle="Les signaux utiles, sans le bruit." />
      <div className="section-row"><h2>Récentes</h2><button onClick={markAll}>Tout marquer comme lu</button></div>
      <div className="notification-list">
        {notifications.map((note) => (
          <button key={note.id} className={note.read ? "read" : ""} onClick={() => { markOne(note.id); navigate("dashboard"); }}>
            <span className="note-dot" />
            <span><strong>{note.title}</strong><p>{note.body}</p><small>{formatDate(note.date)}</small></span>
            <b>→</b>
          </button>
        ))}
        {notifications.length === 0 && <div style={{ padding: "20px", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Aucune notification</div>}
      </div>
      <Banner><span>Tu peux ajuster la fréquence des rappels depuis ton profil.</span></Banner>
    </>
  );
}

// ── Profile ──

function Profile({ navigate, userName, userEmail, onLogout }: { navigate: (screen: Screen) => void; userName: string; userEmail: string; onLogout: () => void }) {
  const [privateMode, setPrivateMode] = useState(false);
  const [biometric, setBiometric] = useState(true);
  return (
    <>
      <PageTitle title="Ton espace" subtitle="Personnalise ZEA à ta manière." />
      <div className="profile-card"><span>{userName.charAt(0).toUpperCase()}</span><div><strong>{userName}</strong><small>{userEmail} · Côte d'Ivoire · XOF</small></div><button onClick={onLogout}>Déconnexion</button></div>
      <h3 className="eyebrow">CONFIDENTIALITÉ & SÉCURITÉ</h3>
      <div className="settings-card">
        <label><span><strong>Masquer les montants</strong><small>Protège tes chiffres en public</small></span><input type="checkbox" checked={privateMode} onChange={() => setPrivateMode(!privateMode)} /></label>
        <label><span><strong>Accès biométrique</strong><small>Empreinte ou reconnaissance faciale</small></span><input type="checkbox" checked={biometric} onChange={() => setBiometric(!biometric)} /></label>
        <button onClick={() => navigate("offline")}><span><strong>Mode hors connexion</strong><small>Voir les opérations en attente</small></span><b>→</b></button>
      </div>
      <h3 className="eyebrow">GESTION</h3>
      <div className="settings-card">
        <button onClick={() => navigate("settings")}><span><strong>Catégories</strong><small>Ajouter, modifier ou supprimer des catégories</small></span><b>→</b></button>
        <button onClick={() => navigate("accounts")}><span><strong>Mes comptes</strong><small>Gérer tes poches d'argent</small></span><b>→</b></button>
        <button onClick={() => navigate("goals")}><span><strong>Objectifs</strong><small>Suivre ta progression d'épargne</small></span><b>→</b></button>
        <button onClick={() => navigate("recurring")}><span><strong>Récurrences</strong><small>Opérations automatiques (loyer, forfait...)</small></span><b>→</b></button>
      </div>
      <h3 className="eyebrow">MES DONNÉES</h3>
      <div className="settings-card">
        <button onClick={async () => {
          try {
            const data = await exportApi.json();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `zea-export-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
          } catch { alert("Erreur lors de l'export"); }
        }}><span><strong>Exporter en JSON</strong><small>Toutes tes données</small></span><b>↓</b></button>
        <button onClick={async () => {
          try {
            const token = localStorage.getItem("zea-token");
            const base = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
            const res = await fetch(`${base}/export/csv`, { headers: { Authorization: `Bearer ${token}` } });
            const text = await res.text();
            const blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `zea-export-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          } catch { alert("Erreur lors de l'export"); }
        }}><span><strong>Exporter en CSV</strong><small>Opérations pour tableur</small></span><b>↓</b></button>
        <button className="settings-danger"><span><strong>Supprimer mon compte</strong><small>Toutes tes données seront effacées</small></span><b>→</b></button>
      </div>
      <Banner><strong>ZEA ne détient aucun fonds.</strong><span>Tu peux exporter ou supprimer tes données à tout moment.</span></Banner>
    </>
  );
}

// ── Offline (kept as demo) ──

function Offline({ navigate }: { navigate: (screen: Screen) => void }) {
  const [synced, setSynced] = useState(false);
  return (
    <>
      <PageTitle title="Mode hors connexion" subtitle="Continue d'avancer, même sans réseau." />
      <div className="offline-hero"><span>{synced ? "✓" : "↻"}</span><h2>{synced ? "Tout est synchronisé" : "2 opérations en attente"}</h2><p>{synced ? "Tes dernières données sont maintenant à jour." : "Elles seront envoyées automatiquement dès que la connexion reviendra."}</p></div>
      {!synced && <div className="compact-list"><div><span className="operation-mark">GA</span><span><strong>Garba + wôrô</strong><small>Aujourd'hui · 12:42</small></span><b>−3 500 F</b></div><div><span className="operation-mark">TR</span><span><strong>Transfert Wave</strong><small>Aujourd'hui · 13:05</small></span><b>25 000 F</b></div></div>}
      <Button onClick={() => setSynced(true)}>{synced ? "Actualiser" : "Réessayer la synchronisation"}</Button>
      <button className="secondary-link" onClick={() => navigate("dashboard")}>Retour à l'accueil</button>
    </>
  );
}

// ── Goals ──

function GoalsScreen({ navigate, selectGoal, goals }: { navigate: (screen: Screen) => void; selectGoal: (id: string) => void; goals: Goal[] }) {
  const colors = ["lime", "aqua", "blue"] as const;
  return (
    <>
      <PageTitle title="Mes objectifs" subtitle="Donne une direction concrète à ton argent." />
      <Button onClick={() => navigate("goal-form")}>
        <Icon name="plus" /> Créer un objectif
      </Button>
      <h2 className="section-heading">En cours</h2>
      <div className="stack">
        {goals.map((goal, i) => {
          const percent = goal.targetAmount > 0 ? Math.round((goal.currentAmount / goal.targetAmount) * 100) : 0;
          return (
            <button className="goal-card" key={goal.id} onClick={() => { selectGoal(goal.id); navigate("goal-detail"); }}>
              <h3>{goal.title}</h3>
              <p>{goal.group}</p>
              <div className="amount-row">
                <strong>{money(goal.currentAmount)} F</strong>
                <span>sur {money(goal.targetAmount)} F</span>
              </div>
              <Progress value={percent} color={colors[i % colors.length]} />
              <div className="amount-row foot">
                <span>{money(goal.targetAmount - goal.currentAmount)} F restants</span>
                <strong>{percent} %</strong>
              </div>
            </button>
          );
        })}
        {goals.length === 0 && <div style={{ padding: "20px", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Aucun objectif. Crée ton premier !</div>}
      </div>
      <Banner>
        <strong>Tes objectifs restent sous ton contrôle.</strong>
        <span>ZEA suit ta progression, sans garder ton argent.</span>
      </Banner>
    </>
  );
}

// ── Goal Detail ──

function GoalDetailScreen({ navigate, goal, onRefresh }: { navigate: (screen: Screen) => void; goal: Goal | undefined; onRefresh: () => void }) {
  const [contributionDone, setContributionDone] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  if (!goal) return <><PageTitle title="Objectif" subtitle="Non trouvé" /><Button onClick={() => navigate("goals")}>Retour</Button></>;

  const percent = goal.targetAmount > 0 ? Math.round((goal.currentAmount / goal.targetAmount) * 100) : 0;

  const addContribution = async () => {
    const raw = amountRef.current?.value.replace(/\D/g, "") ?? "0";
    const amount = parseInt(raw) || 20000;
    try {
      await goalsApi.contribute(goal.id, amount);
      onRefresh();
      setContributionDone(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title={goal.title} subtitle="Une progression mesurée à partir de tes saisies." />
      <div className="hero-card goal-hero"><small>PROGRESSION</small><strong>{money(goal.currentAmount)} F</strong><span>sur {money(goal.targetAmount)} F</span><Progress value={percent} /></div>
      <h3 className="eyebrow">DÉTAILS DE L'OBJECTIF</h3>
      <div className="content-card detail-grid"><span>Reste à atteindre</span><strong>{money(goal.targetAmount - goal.currentAmount)} FCFA</strong><span>Date cible</span><strong>{goal.targetDate ? formatDate(goal.targetDate) : "—"}</strong></div>
      <h3 className="eyebrow">HISTORIQUE DES AJOUTS DÉCLARÉS</h3>
      {goal.contributions.map((c) => (
        <div className="transaction-card" key={c.id}><span><strong>Contribution enregistrée</strong><small>{formatDate(c.date)} · Ajout manuel</small></span><b className="positive">+{money(c.amount)} F</b></div>
      ))}
      {goal.contributions.length === 0 && <div style={{ padding: "16px", color: "var(--muted)", fontSize: 14 }}>Aucune contribution encore</div>}
      <label className="amount-field" style={{ marginTop: 20 }}><span>MONTANT</span><input ref={amountRef} defaultValue="20 000" /></label>
      <Button onClick={addContribution}>Ajouter une contribution</Button>
      {contributionDone && <p className="success-note">Contribution ajoutée !</p>}
    </>
  );
}

// ── Goal Form ──

function GoalForm({ navigate, onRefresh }: { navigate: (screen: Screen) => void; onRefresh: () => void }) {
  const [rhythm, setRhythm] = useState("weekly");
  const titleRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  const currentRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = titleRef.current?.value ?? "";
    const targetAmount = parseInt((targetRef.current?.value ?? "0").replace(/\D/g, "")) || 0;
    const currentAmount = parseInt((currentRef.current?.value ?? "0").replace(/\D/g, "")) || 0;
    if (!title || targetAmount <= 0) { alert("Nom et montant requis"); return; }
    try {
      await goalsApi.create({ title, targetAmount, currentAmount, rhythm, targetDate: dateRef.current?.value });
      onRefresh();
      navigate("goals");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title="Créer un objectif" subtitle="Définis une cible et suis ta progression." />
      <form onSubmit={submit} className="form-stack">
        <Field label="NOM DE L'OBJECTIF" defaultValue="" inputRef={titleRef} />
        <Field label="MONTANT À ATTEINDRE" defaultValue="" inputRef={targetRef} />
        <Field label="MONTANT DÉJÀ MIS DE CÔTÉ" defaultValue="0" inputRef={currentRef} />
        <Field label="DATE CIBLE" defaultValue="" inputRef={dateRef} />
        <div className="field"><span>RYTHME DE PROGRESSION</span><div className="choice-row"><button type="button" className={rhythm === "weekly" ? "selected" : ""} onClick={() => setRhythm("weekly")}>Chaque semaine</button><button type="button" className={rhythm === "monthly" ? "selected" : ""} onClick={() => setRhythm("monthly")}>Chaque mois</button></div></div>
        <Banner><span>ZEA calcule le reste à atteindre à partir des montants que tu déclares.</span></Banner>
        <Button type="submit">Créer mon objectif</Button>
      </form>
    </>
  );
}

// ── Debts ──

function DebtsScreen({ navigate, selectDebt, debts }: { navigate: (screen: Screen) => void; selectDebt: (id: string) => void; debts: Debt[] }) {
  const receivable = debts.filter((d) => d.direction === "receivable");
  const payable = debts.filter((d) => d.direction === "payable");
  const totalReceivable = receivable.reduce((s, d) => s + d.remainingAmount, 0);
  const totalPayable = payable.reduce((s, d) => s + d.remainingAmount, 0);
  const all = [...receivable, ...payable];

  return (
    <>
      <PageTitle title="Dettes & prêts" subtitle="Garde une trace claire de ce qui est dû." />
      <div className="summary-grid">
        <div><span>À récupérer</span><strong className="green">{money(totalReceivable)} F</strong><small>{receivable.length} personnes</small></div>
        <div><span>À rembourser</span><strong className="coral-text">{money(totalPayable)} F</strong><small>{payable.length} personnes</small></div>
      </div>
      <Button onClick={() => navigate("debt-form")}><Icon name="plus" /> Ajouter un prêt ou une dette</Button>
      {receivable.length > 0 && <h2 className="section-heading">À récupérer</h2>}
      <div className="stack">
        {all.map((debt) => (
          <button className="list-card" key={debt.id} onClick={() => { selectDebt(debt.id); navigate("debt-detail"); }}>
            <span className="initial">{debt.personName.charAt(0).toUpperCase()}</span>
            <span className="list-copy"><strong>{debt.personName}</strong><small>{debt.reason ?? ""}</small></span>
            <span className="list-value"><strong className={debt.direction === "receivable" ? "green" : "coral"}>{money(debt.remainingAmount)} F</strong><small>{debt.dueDate ? `Échéance · ${formatDate(debt.dueDate)}` : ""}</small></span>
          </button>
        ))}
        {all.length === 0 && <div style={{ padding: "20px", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Aucune dette enregistrée</div>}
      </div>
      <Banner><strong>Un remboursement n'est pas un revenu.</strong><span>Il réduit simplement le montant à récupérer.</span></Banner>
    </>
  );
}

// ── Debt Detail ──

function DebtDetailScreen({ navigate, debt, onRefresh }: { navigate: (screen: Screen) => void; debt: Debt | undefined; onRefresh: () => void }) {
  const [repayDone, setRepayDone] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  if (!debt) return <><PageTitle title="Dette" subtitle="Non trouvée" /><Button onClick={() => navigate("debts")}>Retour</Button></>;

  const doRepay = async () => {
    const raw = amountRef.current?.value.replace(/\D/g, "") ?? "0";
    const amount = parseInt(raw) || 0;
    if (amount <= 0) { alert("Montant invalide"); return; }
    try {
      await debtsApi.repay(debt.id, amount);
      onRefresh();
      setRepayDone(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title={debt.personName} subtitle={debt.direction === "receivable" ? "À récupérer" : "À rembourser"} />
      <div className="hero-card"><small>{debt.direction === "receivable" ? "À RÉCUPÉRER" : "À REMBOURSER"}</small><strong>{money(debt.remainingAmount)} F</strong><span>sur {money(debt.initialAmount)} F initiaux</span></div>
      <h3 className="eyebrow">HISTORIQUE DES REMBOURSEMENTS</h3>
      {debt.repayments.map((r) => (
        <div className="transaction-card" key={r.id}><span><strong>Remboursement</strong><small>{formatDate(r.date)}{r.note ? ` · ${r.note}` : ""}</small></span><b className="positive">−{money(r.amount)} F</b></div>
      ))}
      {debt.repayments.length === 0 && <div style={{ padding: "16px", color: "var(--muted)", fontSize: 14 }}>Aucun remboursement</div>}
      <label className="amount-field" style={{ marginTop: 20 }}><span>MONTANT</span><input ref={amountRef} defaultValue="" /></label>
      <Button onClick={doRepay}>Enregistrer un remboursement</Button>
      {repayDone && <p className="success-note">Remboursement enregistré !</p>}
    </>
  );
}

// ── Debt Form ──

function DebtForm({ navigate, onRefresh }: { navigate: (screen: Screen) => void; onRefresh: () => void }) {
  const [kind, setKind] = useState("receivable");
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const personName = nameRef.current?.value ?? "";
    const initialAmount = parseInt((amountRef.current?.value ?? "0").replace(/\D/g, "")) || 0;
    if (!personName || initialAmount <= 0) { alert("Nom et montant requis"); return; }
    try {
      await debtsApi.create({ personName, direction: kind, initialAmount, dueDate: dateRef.current?.value, reason: reasonRef.current?.value });
      onRefresh();
      navigate("debts");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title="Nouvelle dette / prêt" subtitle="Enregistre un montant à recevoir ou à rembourser." />
      <form onSubmit={submit} className="form-stack">
        <div className="field"><span>TYPE D'ENGAGEMENT</span><div className="choice-row"><button type="button" className={kind === "receivable" ? "selected" : ""} onClick={() => setKind("receivable")}>À récupérer</button><button type="button" className={kind === "payable" ? "selected" : ""} onClick={() => setKind("payable")}>À rembourser</button></div></div>
        <Field label="PERSONNE / ORGANISATION" inputRef={nameRef} />
        <Field label="MONTANT" inputRef={amountRef} />
        <Field label="ÉCHÉANCE (FACULTATIVE)" inputRef={dateRef} />
        <Field label="MOTIF" inputRef={reasonRef} />
        <Banner><span>Un remboursement réduit la dette suivie ; ce n'est pas un revenu.</span></Banner>
        <Button type="submit">Enregistrer l'engagement</Button>
      </form>
    </>
  );
}

// ── Coach (kept as demo) ──

function CoachScreen({ navigate }: { navigate: (screen: Screen) => void }) {
  const [dashboard, setDashboard] = useState<CoachDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [dash] = await Promise.all([
        coachApi.dashboard(),
        coachApi.generateInsights(),
      ]);
      setDashboard(dash);
    } catch { /* empty */ }
    setLoading(false);
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const severityIcon = (s: string) => s === "critical" ? "🔴" : s === "high" ? "🟠" : s === "positive" ? "🟢" : "🔵";

  if (loading) {
    return <><PageTitle title="Coach ZEA" subtitle="Ton coach financier personnel." /><div style={{ padding: "60px 0", textAlign: "center", color: "var(--muted)" }}>Analyse en cours...</div></>;
  }

  return (
    <>
      <PageTitle title="Coach ZEA" subtitle="Ton coach financier personnel." />

      {dashboard && (
        <div className="coach-hero">
          <span className="spark">✦</span>
          <div><h2>Conseil du moment</h2><p>{dashboard.advice}</p></div>
          <small>COACH ZEA · ANALYSE EN TEMPS RÉEL</small>
        </div>
      )}

      {dashboard && dashboard.insights.length > 0 && (
        <>
          <h3 className="eyebrow">ANALYSES DU COACH</h3>
          <div className="stack" style={{ gap: 12 }}>
            {dashboard.insights.map((insight) => (
              <div className="coach-insight-card" key={insight.id}>
                <span>{severityIcon(insight.severity)}</span>
                <div><strong>{insight.title}</strong><p>{insight.description}</p></div>
              </div>
            ))}
          </div>
        </>
      )}

      {dashboard && dashboard.topCategories.length > 0 && (
        <>
          <h3 className="eyebrow">OÙ VA TON ARGENT</h3>
          <div className="coach-top-cats">
            {dashboard.topCategories.map((cat) => (
              <div key={cat.categoryId}>
                <span>{cat.categoryIcon}</span>
                <strong>{cat.categoryName}</strong>
                <b>{money(cat.total)} F</b>
                <small>{cat.percent} %</small>
              </div>
            ))}
          </div>
        </>
      )}

      <button className="coach-chat-cta" onClick={() => navigate("coach-chat")}>
        <span className="coach-chat-cta-icon">✦</span>
        <div><strong>Discuter avec le Coach</strong><p>Pose tes questions sur tes finances, ton budget, ton épargne...</p></div>
        <Icon name="arrow" size={20} />
      </button>

      <div className="coach-quick-links">
        <button onClick={() => navigate("statistics")}>📊 Insights</button>
        <button onClick={() => navigate("budget")}>💰 Budget</button>
        <button onClick={() => navigate("quick-entry")}>＋ Saisie</button>
        <button onClick={() => navigate("goals")}>🎯 Objectifs</button>
      </div>

      <Banner><strong>Le Coach ZEA analyse tes données déclarées.</strong><span>Il ne détient aucun fonds et ne déclenche aucune transaction.</span></Banner>
    </>
  );
}

// ── Coach Chat (dedicated full screen) ──

function CoachChatScreen({ navigate }: { navigate: (screen: Screen) => void }) {
  const [convoId, setConvoId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CoachMessageData[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const send = async (text?: string) => {
    const msg = text ?? input;
    if (!msg.trim() || sending) return;
    setInput("");
    setSending(true);
    try {
      let cId = convoId;
      if (!cId) {
        const convo = await coachApi.createConversation("coach-chat");
        cId = convo.id;
        setConvoId(cId);
      }
      const userMsg: CoachMessageData = { id: `u-${Date.now()}`, conversationId: cId!, role: "user", content: msg, createdAt: new Date().toISOString() };
      setMessages((prev) => [...prev, userMsg]);
      const reply = await coachApi.sendMessage(cId!, msg);
      setMessages((prev) => [...prev, reply]);
    } catch {
      setMessages((prev) => [...prev, { id: `err-${Date.now()}`, conversationId: "", role: "assistant", content: "Erreur de connexion. Réessaie.", createdAt: new Date().toISOString() }]);
    }
    setSending(false);
    inputRef.current?.focus();
  };

  const suggestions = [
    "Quelle est ma situation ?",
    "Où part mon argent ?",
    "Combien puis-je épargner ?",
    "Que dois-je améliorer ?",
    "Mon budget est-il respecté ?",
    "Compare avec le mois dernier",
  ];

  return (
    <div className="chat-screen">
      <div className="chat-topbar">
        <button className="qe-back" onClick={() => navigate("coach")}><Icon name="back" size={22} /></button>
        <div className="chat-topbar-title">
          <span className="chat-avatar-sm">✦</span>
          <div><strong>Coach ZEA</strong><small>{sending ? "Réflexion..." : "En ligne"}</small></div>
        </div>
        <div />
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-welcome">
            <span className="chat-welcome-icon">✦</span>
            <h2>Salut ! Je suis ton Coach.</h2>
            <p>Pose-moi une question sur tes finances. J'analyse tes données réelles pour te répondre.</p>
            <div className="chat-suggestions">
              {suggestions.map((s) => (
                <button key={s} onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`chat-bubble ${msg.role}`}>
            {msg.role === "assistant" && <span className="chat-bubble-avatar">✦</span>}
            <div className="chat-bubble-content"><p>{msg.content}</p></div>
          </div>
        ))}
        {sending && (
          <div className="chat-bubble assistant">
            <span className="chat-bubble-avatar">✦</span>
            <div className="chat-bubble-content chat-typing"><span /><span /><span /></div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form className="chat-input-bar" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pose ta question..."
          disabled={sending}
        />
        <button type="submit" disabled={sending || !input.trim()} aria-label="Envoyer">
          <Icon name="send" size={20} />
        </button>
      </form>
    </div>
  );
}

// ── Account Detail ──

function AccountDetailScreen({ navigate, selectOperation, account, operations }: { navigate: (screen: Screen) => void; selectOperation: (id: string) => void; account: Account | undefined; operations: Operation[] }) {
  if (!account) return <><PageTitle title="Compte" subtitle="Non trouvé" /><Button onClick={() => navigate("accounts")}>Retour</Button></>;

  const accountOps = operations.filter((o) => o.accountId === account.id).slice(0, 5);
  const typeLabel = account.type === "mobile_money" ? "MOBILE MONEY" : account.type === "bank" ? "BANQUE" : "ESPÈCES";

  return (
    <>
      <PageTitle title="Détail du compte" subtitle="Historique et montant déclaré de ton compte." />
      <div className="hero-card"><small>{account.name.toUpperCase()} · {typeLabel}</small><strong>{money(account.balance)} F</strong><span>Montant déclaré</span></div>
      <h3 className="eyebrow">INFORMATIONS DU COMPTE</h3>
      <div className="content-card details"><span>Numéro associé</span><strong>{account.phoneNumber ?? "—"}</strong><span>Nom du compte</span><strong>{account.name}</strong></div>
      <h3 className="eyebrow">DERNIÈRES OPÉRATIONS</h3>
      {accountOps.map((op) => (
        <button className="transaction-card" key={op.id} onClick={() => { selectOperation(op.id); navigate("operation-detail"); }}><span><strong>{op.description}</strong><small>{formatDate(op.date)} · {op.type === "income" ? "Revenu" : "Dépense"}</small></span><b className={op.type === "income" ? "positive" : ""}>{ op.type === "income" ? "+" : "−"}{money(op.amount)} F</b></button>
      ))}
      {accountOps.length === 0 && <div style={{ padding: "16px", color: "var(--muted)", fontSize: 14 }}>Aucune opération</div>}
      <div className="spacer" />
      <p className="center-note">Aucune connexion automatique.</p>
    </>
  );
}

// ── Account Form ──

function AccountFormScreen({ navigate, onDone }: { navigate: (screen: Screen) => void; onDone: () => void }) {
  const [type, setType] = useState("mobile_money");
  const nameRef = useRef<HTMLInputElement>(null);
  const operatorRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const balanceRef = useRef<HTMLInputElement>(null);

  const operators = ["Wave", "Orange Money", "Moov Money", "MTN MoMo"];
  const [operator, setOperator] = useState(operators[0]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = type === "mobile_money" ? operator : (nameRef.current?.value ?? "");
    const rawBalance = balanceRef.current?.value.replace(/\D/g, "") ?? "0";
    const balance = parseInt(rawBalance) || 0;
    if (!name) { alert("Nom du compte requis"); return; }
    try {
      await accountsApi.create({
        name,
        type,
        operator: type === "mobile_money" ? operator : undefined,
        phoneNumber: phoneRef.current?.value || undefined,
        balance,
      });
      onDone();
      navigate("accounts");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur lors de la création");
    }
  };

  return (
    <>
      <PageTitle title="Ajouter un compte" subtitle="Déclare une nouvelle poche pour suivre ton argent." />
      <form onSubmit={submit} className="form-stack">
        <div className="field"><span>TYPE DE COMPTE</span>
          <div className="choice-row">
            <button type="button" className={type === "mobile_money" ? "selected" : ""} onClick={() => setType("mobile_money")}>Mobile Money</button>
            <button type="button" className={type === "bank" ? "selected" : ""} onClick={() => setType("bank")}>Banque</button>
            <button type="button" className={type === "cash" ? "selected" : ""} onClick={() => setType("cash")}>Espèces</button>
          </div>
        </div>
        {type === "mobile_money" && (
          <Selector label="OPÉRATEUR" items={operators} selected={operator} setSelected={setOperator} />
        )}
        {type !== "mobile_money" && (
          <Field label="NOM DU COMPTE" defaultValue="" inputRef={nameRef} />
        )}
        <Field label="NUMÉRO ASSOCIÉ (FACULTATIF)" defaultValue="" inputRef={phoneRef} />
        <label className="amount-field"><span>SOLDE ACTUEL DÉCLARÉ</span><input ref={balanceRef} defaultValue="0" placeholder="0" /></label>
        <Banner><span>ZEA ne se connecte pas à tes comptes. Tu déclares ton solde toi-même.</span></Banner>
        <Button type="submit">Créer le compte <Icon name="arrow" /></Button>
      </form>
    </>
  );
}

// ── Operation Detail ──

function OperationDetailScreen({ navigate, operation }: { navigate: (screen: Screen) => void; operation: Operation | undefined }) {
  if (!operation) return <><PageTitle title="Opération" subtitle="Non trouvée" /><Button onClick={() => navigate("activity")}>Retour</Button></>;

  const typeLabel = operation.type === "income" ? "REVENU" : operation.type === "transfer" ? "TRANSFERT" : "DÉPENSE";
  const catLabel = operation.category?.name?.toUpperCase() ?? "";

  return (
    <>
      <PageTitle title="Détail de l'opération" subtitle="Consulte ou corrige une opération enregistrée." />
      <div className="hero-card"><small>{typeLabel}{catLabel ? ` · ${catLabel}` : ""}</small><strong>{operation.type === "income" ? "+" : "−"}{money(operation.amount)} F</strong><span>{formatDate(operation.date)}</span></div>
      <h3 className="eyebrow">DÉTAILS</h3>
      <div className="content-card detail-grid">
        <span>Libellé</span><strong>{operation.description}</strong>
        <span>Compte suivi</span><strong>{operation.account?.name ?? "—"}</strong>
        <span>Catégorie</span><strong>{operation.category?.name ?? "—"}</strong>
        <span>Nature</span><strong>{operation.nature === "personal" ? "Dépense personnelle" : "Pour quelqu'un"}</strong>
      </div>
      <Banner><span>Cette opération est une saisie manuelle. Elle ne déclenche aucun paiement.</span></Banner>
      <Button onClick={() => navigate("operation-form")}>Modifier l'opération</Button>
    </>
  );
}

// ── Budget ──

function BudgetScreen({ budget, monthExpenses }: { budget: BudgetDetail | null; monthExpenses: number }) {
  const now = new Date();
  const monthLabel = now.toLocaleString("fr-FR", { month: "long" }).toUpperCase();
  const total = budget?.total ?? 250000;
  const spent = budget?.totalSpent ?? monthExpenses;
  const percent = budget?.percent ?? (total > 0 ? Math.round((spent / total) * 100) : 0);

  return (
    <>
      <PageTitle title="Budget du mois" subtitle="Compare tes dépenses à la limite que tu as fixée." />
      <div className="hero-card"><small>BUDGET TOTAL · {monthLabel}</small><strong>{money(spent)} F</strong><span>sur {money(total)} F · {percent} % utilisé</span></div>
      <h3 className="eyebrow">SUIVI PAR CATÉGORIE</h3>
      <div className="stack">
        {budget?.lines.map((line) => (
          <div className="budget-card" key={line.categoryId}>
            <div><strong>{line.categoryName}</strong><span>{money(line.spent)} F / {money(line.limit)} F</span></div>
            <Progress value={line.percent} color={budgetBarColor(line.percent)} />
          </div>
        ))}
        {!budget && <div style={{ padding: "20px", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Aucun budget configuré pour ce mois</div>}
      </div>
      <Banner><span>Tu peux modifier tes limites. Les calculs reposent sur tes opérations saisies.</span></Banner>
    </>
  );
}

// ── Operation Form ──

function OperationFormScreen({ navigate, accounts, onDone }: { navigate: (screen: Screen) => void; accounts: Account[]; onDone: () => void }) {
  const [type, setType] = useState("expense");
  const [category, setCategory] = useState("Alimentation");
  const [accountName, setAccountName] = useState(accounts[0]?.name ?? "Cash");
  const [nature, setNature] = useState("personal");
  const amountRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const categories = ["Alimentation", "Transport", "Data", "Maison", "Santé", "Loisirs", "Autres"];
  const accountNames = accounts.map((a) => a.name);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = amountRef.current?.value.replace(/\D/g, "") ?? "0";
    const amount = parseInt(raw) || 0;
    const description = descRef.current?.value ?? "";
    if (amount <= 0) { alert("Montant requis"); return; }
    const acc = accounts.find((a) => a.name === accountName);
    if (!acc) { alert("Sélectionne un compte"); return; }
    try {
      await operationsApi.create({
        accountId: acc.id,
        type,
        amount,
        description: description || `${type === "income" ? "Revenu" : "Dépense"} ${category}`,
        nature,
      });
      onDone();
      navigate("activity");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title="Nouvelle opération" subtitle="Enregistre un mouvement en quelques secondes." />
      <form onSubmit={submit} className="form-stack operation-form">
        <div className="choice-row pill"><button type="button" className={type === "expense" ? "selected" : ""} onClick={() => setType("expense")}>Dépense</button><button type="button" className={type === "income" ? "selected" : ""} onClick={() => setType("income")}>Revenu</button></div>
        <label className="amount-field"><span>MONTANT</span><input ref={amountRef} defaultValue="" placeholder="0" /></label>
        <label className="description"><textarea ref={descRef} defaultValue="" placeholder="Description de l'opération" aria-label="Description de l'opération" /></label>
        <Selector label="CATÉGORIE" items={categories} selected={category} setSelected={setCategory} />
        {accountNames.length > 0 && <Selector label="POCHE UTILISÉE" items={accountNames} selected={accountName} setSelected={setAccountName} />}
        <Selector label="NATURE" items={["personal", "for_someone"]} selected={nature} setSelected={setNature} />
        <Button type="submit">Enregistrer {type === "income" ? "le revenu" : "la dépense"} <Icon name="arrow" /></Button>
      </form>
    </>
  );
}

// ── Recurring Rules ──

const freqLabels: Record<string, string> = { daily: "Quotidien", weekly: "Hebdomadaire", monthly: "Mensuel" };
const dayNames = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

function RecurringScreen({ navigate }: { navigate: (screen: Screen) => void }) {
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRules(await recurringApi.list()); } catch { /* empty */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleToggle = async (id: string) => {
    try { await recurringApi.toggle(id); await load(); } catch (err: unknown) { alert(err instanceof Error ? err.message : "Erreur"); }
  };

  const handleDelete = async (id: string, desc: string) => {
    if (!confirm(`Supprimer la règle "${desc}" ?`)) return;
    try { await recurringApi.delete(id); await load(); } catch (err: unknown) { alert(err instanceof Error ? err.message : "Erreur"); }
  };

  return (
    <>
      <PageTitle title="Récurrences" subtitle="Automatise tes opérations régulières." />
      <Button onClick={() => navigate("recurring-form")}><Icon name="plus" /> Nouvelle récurrence</Button>
      {loading ? (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted)" }}>Chargement...</div>
      ) : rules.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 40 }}><strong>Aucune récurrence</strong><span>Ajoute un loyer, un forfait ou un salaire récurrent.</span></div>
      ) : (
        <div className="recurring-list">
          {rules.map((rule) => (
            <div className={`recurring-item${rule.active ? "" : " inactive"}`} key={rule.id}>
              <span className="recurring-mark">{rule.type === "income" ? "↑" : "↓"}</span>
              <div className="recurring-info">
                <strong>{rule.description}</strong>
                <small>{freqLabels[rule.frequency] ?? rule.frequency} · {rule.account.name} · {money(rule.amount)} F</small>
                {rule.frequency === "monthly" && rule.dayOfMonth && <small>Le {rule.dayOfMonth} du mois</small>}
                {rule.frequency === "weekly" && rule.dayOfWeek != null && <small>Chaque {dayNames[rule.dayOfWeek]}</small>}
              </div>
              <div className="recurring-actions">
                <button className={rule.active ? "toggle-on" : "toggle-off"} onClick={() => handleToggle(rule.id)}>{rule.active ? "ON" : "OFF"}</button>
                <button className="recurring-del" onClick={() => handleDelete(rule.id, rule.description)}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Banner><span>Les récurrences créent automatiquement une opération à chaque échéance. Tu peux les activer ou désactiver à tout moment.</span></Banner>
    </>
  );
}

function RecurringFormScreen({ navigate, accounts }: { navigate: (screen: Screen) => void; accounts: Account[] }) {
  const [type, setType] = useState("expense");
  const [frequency, setFrequency] = useState("monthly");
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const amountRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLInputElement>(null);
  const [accountName, setAccountName] = useState(accounts[0]?.name ?? "");
  const accountNames = accounts.map((a) => a.name);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = amountRef.current?.value.replace(/\D/g, "") ?? "0";
    const amount = parseInt(raw) || 0;
    const description = descRef.current?.value ?? "";
    if (amount <= 0 || !description.trim()) { alert("Montant et description requis"); return; }
    const acc = accounts.find((a) => a.name === accountName);
    if (!acc) { alert("Sélectionne un compte"); return; }
    try {
      await recurringApi.create({
        accountId: acc.id,
        type,
        amount,
        description: description.trim(),
        frequency,
        dayOfMonth: frequency === "monthly" ? dayOfMonth : undefined,
        dayOfWeek: frequency === "weekly" ? dayOfWeek : undefined,
      });
      navigate("recurring");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  return (
    <>
      <PageTitle title="Nouvelle récurrence" subtitle="Définis une opération qui se répète." />
      <form onSubmit={submit} className="form-stack">
        <div className="choice-row pill">
          <button type="button" className={type === "expense" ? "selected" : ""} onClick={() => setType("expense")}>Dépense</button>
          <button type="button" className={type === "income" ? "selected" : ""} onClick={() => setType("income")}>Revenu</button>
        </div>
        <Field label="DESCRIPTION" defaultValue="" inputRef={descRef} />
        <label className="amount-field"><span>MONTANT</span><input ref={amountRef} defaultValue="" placeholder="0" /></label>
        {accountNames.length > 0 && <Selector label="COMPTE" items={accountNames} selected={accountName} setSelected={setAccountName} />}
        <div className="field"><span>FRÉQUENCE</span>
          <div className="choice-row">
            <button type="button" className={frequency === "daily" ? "selected" : ""} onClick={() => setFrequency("daily")}>Quotidien</button>
            <button type="button" className={frequency === "weekly" ? "selected" : ""} onClick={() => setFrequency("weekly")}>Hebdo</button>
            <button type="button" className={frequency === "monthly" ? "selected" : ""} onClick={() => setFrequency("monthly")}>Mensuel</button>
          </div>
        </div>
        {frequency === "monthly" && (
          <Selector label="JOUR DU MOIS" items={["1", "5", "10", "15", "20", "25", "28"]} selected={String(dayOfMonth)} setSelected={(v) => setDayOfMonth(parseInt(v))} />
        )}
        {frequency === "weekly" && (
          <Selector label="JOUR DE LA SEMAINE" items={dayNames} selected={dayNames[dayOfWeek]} setSelected={(v) => setDayOfWeek(dayNames.indexOf(v))} />
        )}
        <Button type="submit">Créer la récurrence <Icon name="arrow" /></Button>
      </form>
    </>
  );
}

// ── Settings (Categories CRUD) ──

function SettingsScreen({ navigate }: { navigate: (screen: Screen) => void }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("📦");
  const [newType, setNewType] = useState("expense");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try { setCategories(await categoriesApi.list()); } catch { /* empty */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      await categoriesApi.create({ name: newName.trim(), icon: newIcon, type: newType });
      setNewName("");
      setNewIcon("📦");
      setAdding(false);
      await load();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  const handleUpdate = async (id: string) => {
    if (!editName.trim()) return;
    try {
      await categoriesApi.update(id, { name: editName.trim(), icon: editIcon });
      setEditId(null);
      await load();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Supprimer la catégorie "${name}" ?`)) return;
    try {
      await categoriesApi.delete(id);
      await load();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    }
  };

  const icons = ["🍲", "🚕", "📱", "🏠", "💊", "🎉", "👕", "📚", "💰", "📈", "🎁", "⚡", "📦"];
  const expenseCats = categories.filter((c) => c.type === "expense");
  const incomeCats = categories.filter((c) => c.type === "income");

  return (
    <>
      <PageTitle title="Catégories" subtitle="Organise tes opérations comme tu veux." />

      {loading ? (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--muted)" }}>Chargement...</div>
      ) : (
        <>
          <div className="settings-add-row">
            {!adding ? (
              <Button onClick={() => setAdding(true)}><Icon name="plus" /> Ajouter une catégorie</Button>
            ) : (
              <div className="cat-form">
                <div className="cat-form-icons">
                  {icons.map((ic) => (
                    <button key={ic} type="button" className={newIcon === ic ? "selected" : ""} onClick={() => setNewIcon(ic)}>{ic}</button>
                  ))}
                </div>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nom de la catégorie" className="cat-form-input" />
                <div className="choice-row pill" style={{ marginTop: 12 }}>
                  <button type="button" className={newType === "expense" ? "selected" : ""} onClick={() => setNewType("expense")}>Dépense</button>
                  <button type="button" className={newType === "income" ? "selected" : ""} onClick={() => setNewType("income")}>Revenu</button>
                </div>
                <div className="cat-form-actions">
                  <button className="cat-btn-cancel" onClick={() => setAdding(false)}>Annuler</button>
                  <button className="cat-btn-save" onClick={handleCreate}>Créer</button>
                </div>
              </div>
            )}
          </div>

          {expenseCats.length > 0 && (
            <>
              <h3 className="eyebrow">DÉPENSES</h3>
              <div className="cat-list">
                {expenseCats.map((cat) => (
                  <div className="cat-item" key={cat.id}>
                    {editId === cat.id ? (
                      <div className="cat-edit-row">
                        <input value={editIcon} onChange={(e) => setEditIcon(e.target.value)} className="cat-edit-icon" />
                        <input value={editName} onChange={(e) => setEditName(e.target.value)} className="cat-edit-name" />
                        <button className="cat-btn-save" onClick={() => handleUpdate(cat.id)}>✓</button>
                        <button className="cat-btn-cancel" onClick={() => setEditId(null)}>✕</button>
                      </div>
                    ) : (
                      <>
                        <span className="cat-icon">{cat.icon}</span>
                        <strong>{cat.name}</strong>
                        <div className="cat-actions">
                          <button onClick={() => { setEditId(cat.id); setEditName(cat.name); setEditIcon(cat.icon); }}>✎</button>
                          <button onClick={() => handleDelete(cat.id, cat.name)}>✕</button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          {incomeCats.length > 0 && (
            <>
              <h3 className="eyebrow">REVENUS</h3>
              <div className="cat-list">
                {incomeCats.map((cat) => (
                  <div className="cat-item" key={cat.id}>
                    {editId === cat.id ? (
                      <div className="cat-edit-row">
                        <input value={editIcon} onChange={(e) => setEditIcon(e.target.value)} className="cat-edit-icon" />
                        <input value={editName} onChange={(e) => setEditName(e.target.value)} className="cat-edit-name" />
                        <button className="cat-btn-save" onClick={() => handleUpdate(cat.id)}>✓</button>
                        <button className="cat-btn-cancel" onClick={() => setEditId(null)}>✕</button>
                      </div>
                    ) : (
                      <>
                        <span className="cat-icon">{cat.icon}</span>
                        <strong>{cat.name}</strong>
                        <div className="cat-actions">
                          <button onClick={() => { setEditId(cat.id); setEditName(cat.name); setEditIcon(cat.icon); }}>✎</button>
                          <button onClick={() => handleDelete(cat.id, cat.name)}>✕</button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <Banner><span>Les catégories organisent tes opérations. Tu peux les personnaliser à tout moment.</span></Banner>
    </>
  );
}

// ── Statistics ──

function StatisticsScreen({ navigate }: { navigate: (screen: Screen) => void }) {
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [cashFlow, setCashFlow] = useState<CashFlow | null>(null);
  const [comparison, setComparison] = useState<MonthComparison | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [s, cf, cmp] = await Promise.all([
      financialApi.summary().catch(() => null),
      financialApi.cashFlow().catch(() => null),
      financialApi.comparison().catch(() => null),
    ]);
    setSummary(s);
    setCashFlow(cf);
    setComparison(cmp);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <>
        <PageTitle title="Insights" subtitle="Analyse complète de tes finances." />
        <div style={{ padding: "60px 0", textAlign: "center", color: "var(--muted)" }}>Chargement...</div>
      </>
    );
  }

  const monthLabel = summary
    ? new Date(summary.period.year, summary.period.month - 1).toLocaleString("fr-FR", { month: "long", year: "numeric" })
    : "";

  const signedChange = (val: number) => (val > 0 ? `+${val}` : `${val}`);
  const changeColor = (val: number, invert = false) => {
    const positive = invert ? val < 0 : val > 0;
    return positive ? "var(--green)" : val === 0 ? "var(--muted)" : "var(--coral)";
  };

  const maxCat = cashFlow?.byCategory[0]?.total ?? 1;

  return (
    <>
      <PageTitle title="Insights" subtitle="Analyse complète de tes finances." />

      {summary && (
        <div className="stats-hero">
          <small>{monthLabel.toUpperCase()}</small>
          <div className="stats-hero-row">
            <div><span>Revenus</span><strong className="green">+{money(summary.totalIncome)} F</strong></div>
            <div><span>Dépenses</span><strong className="coral-text">−{money(summary.totalExpenses)} F</strong></div>
          </div>
          <div className="stats-net">
            <span>Solde net</span>
            <strong style={{ color: summary.netBalance >= 0 ? "var(--lime)" : "var(--coral)" }}>
              {summary.netBalance >= 0 ? "+" : ""}{money(summary.netBalance)} F
            </strong>
          </div>
          {summary.savingsRate > 0 && (
            <div className="stats-badge">✦ {summary.savingsRate} % d'épargne ce mois</div>
          )}
        </div>
      )}

      {summary && summary.dailyBudget > 0 && (
        <button className="smart-insight" onClick={() => navigate("budget")}>
          <span className="insight-icon">✦</span>
          <span><small>BUDGET QUOTIDIEN</small><strong>{money(summary.dailyBudget)} F / jour</strong><em>pour rester dans ton budget</em></span>
          <b>→</b>
        </button>
      )}

      {comparison && (
        <>
          <h3 className="eyebrow">COMPARAISON MOIS PRÉCÉDENT</h3>
          <div className="stats-comparison">
            <div>
              <span>Revenus</span>
              <strong style={{ color: changeColor(comparison.incomeChange) }}>{signedChange(comparison.incomeChange)} %</strong>
              <small>{money(comparison.previous.income)} F → {money(comparison.current.income)} F</small>
            </div>
            <div>
              <span>Dépenses</span>
              <strong style={{ color: changeColor(comparison.expensesChange, true) }}>{signedChange(comparison.expensesChange)} %</strong>
              <small>{money(comparison.previous.expenses)} F → {money(comparison.current.expenses)} F</small>
            </div>
            <div>
              <span>Solde net</span>
              <strong style={{ color: changeColor(comparison.netChange) }}>{signedChange(comparison.netChange)} %</strong>
              <small>{money(comparison.previous.net)} F → {money(comparison.current.net)} F</small>
            </div>
          </div>
        </>
      )}

      {cashFlow && cashFlow.byCategory.length > 0 && (
        <>
          <h3 className="eyebrow">DÉPENSES PAR CATÉGORIE</h3>
          <div className="stats-categories">
            {cashFlow.byCategory.map((cat) => (
              <div className="stats-cat-row" key={cat.categoryId ?? "none"}>
                <span className="stats-cat-icon">{cat.categoryIcon}</span>
                <div className="stats-cat-info">
                  <div><strong>{cat.categoryName}</strong><span>{cat.percent} %</span></div>
                  <div className="stats-cat-bar"><span style={{ width: `${Math.round((cat.total / maxCat) * 100)}%` }} /></div>
                </div>
                <b>{money(cat.total)} F</b>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="stats-links">
        <button onClick={() => navigate("budget")}>📊 Budget du mois</button>
        <button onClick={() => navigate("activity")}>📋 Toutes les opérations</button>
        <button onClick={() => navigate("goals")}>🎯 Mes objectifs</button>
        <button onClick={() => navigate("debts")}>📝 Dettes & prêts</button>
      </div>

      <Banner><strong>Tous les chiffres sont calculés à partir de tes saisies.</strong><span>ZEA ne se connecte à aucun service bancaire.</span></Banner>
    </>
  );
}

// ── Main App ──

export default function App() {
  const store = useStore();
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedOperationId, setSelectedOperationId] = useState<string | null>(null);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [selectedDebtId, setSelectedDebtId] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);

  const navigate = (next: Screen) => {
    setScreen(next);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (store.loading) {
    return <div className="phone-shell" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}><strong style={{ fontSize: 28, letterSpacing: "-0.04em" }}>ZEA</strong></div>;
  }

  if (!store.authenticated) {
    if (screen === "register") {
      return <RegisterScreen onRegister={async (e, p, n) => { await store.register(e, p, n); navigate("dashboard"); }} goLogin={() => setScreen("login")} />;
    }
    return <LoginScreen onLogin={async (e, p) => { await store.login(e, p); navigate("dashboard"); }} goRegister={() => setScreen("register")} />;
  }

  const userInitial = store.user?.displayName?.charAt(0).toUpperCase() ?? "?";
  const userName = store.user?.displayName ?? "Utilisateur";
  const userEmail = store.user?.email ?? "";
  const active = screen === "coach" ? "coach" : screen === "budget" || screen === "statistics" ? "insights" : screen === "activity" || screen === "operation-detail" || screen === "operation-form" ? "activity" : "home";

  const selectedAccount = store.accounts.find((a) => a.id === selectedAccountId);
  const selectedOperation = store.operations.find((o) => o.id === selectedOperationId);
  const selectedGoal = store.goals.find((g) => g.id === selectedGoalId);
  const selectedDebt = store.debts.find((d) => d.id === selectedDebtId);

  const refreshOpsAndAccounts = async () => { await store.refreshOperations(); await store.refreshAccounts(); };

  const handleLogout = () => { store.logout(); setScreen("login"); };

  return (
    <Layout active={active} navigate={navigate} menuOpen={menuOpen} setMenuOpen={setMenuOpen} userInitial={userInitial} userName={userName} onLogout={handleLogout} onQuickAdd={() => navigate("quick-entry")}>
      {screen === "dashboard" && <Dashboard navigate={navigate} selectOperation={(id) => setSelectedOperationId(id)} accounts={store.accounts} operations={store.operations} budget={store.budget} totalBalance={store.totalBalance} monthExpenses={store.monthExpenses} userName={userName} />}
      {screen === "ai-entry" && <SmartEntry navigate={navigate} accounts={store.accounts} onSaved={refreshOpsAndAccounts} />}
      {screen === "activity" && <Activity navigate={navigate} selectOperation={(id) => setSelectedOperationId(id)} operations={store.operations} monthExpenses={store.monthExpenses} />}
      {screen === "accounts" && <AccountsScreen navigate={navigate} selectAccount={(id) => setSelectedAccountId(id)} accounts={store.accounts} totalBalance={store.totalBalance} />}
      {screen === "transfer" && <Transfer navigate={navigate} accounts={store.accounts} onDone={refreshOpsAndAccounts} />}
      {screen === "notifications" && <NotificationsScreen navigate={navigate} notifications={store.notifications} onRefresh={store.refreshNotifications} />}
      {screen === "profile" && <Profile navigate={navigate} userName={userName} userEmail={userEmail} onLogout={handleLogout} />}
      {screen === "offline" && <Offline navigate={navigate} />}
      {screen === "goals" && <GoalsScreen navigate={navigate} selectGoal={(id) => setSelectedGoalId(id)} goals={store.goals} />}
      {screen === "goal-detail" && <GoalDetailScreen navigate={navigate} goal={selectedGoal} onRefresh={store.refreshGoals} />}
      {screen === "goal-form" && <GoalForm navigate={navigate} onRefresh={store.refreshGoals} />}
      {screen === "debts" && <DebtsScreen navigate={navigate} selectDebt={(id) => setSelectedDebtId(id)} debts={store.debts} />}
      {screen === "debt-form" && <DebtForm navigate={navigate} onRefresh={store.refreshDebts} />}
      {screen === "debt-detail" && <DebtDetailScreen navigate={navigate} debt={selectedDebt} onRefresh={store.refreshDebts} />}
      {screen === "coach" && <CoachScreen navigate={navigate} />}
      {screen === "budget" && <BudgetScreen budget={store.budget} monthExpenses={store.monthExpenses} />}
      {screen === "operation-form" && <OperationFormScreen navigate={navigate} accounts={store.accounts} onDone={refreshOpsAndAccounts} />}
      {screen === "operation-detail" && <OperationDetailScreen navigate={navigate} operation={selectedOperation} />}
      {screen === "account-detail" && <AccountDetailScreen navigate={navigate} selectOperation={(id) => setSelectedOperationId(id)} account={selectedAccount} operations={store.operations} />}
      {screen === "account-form" && <AccountFormScreen navigate={navigate} onDone={store.refreshAccounts} />}
      {screen === "quick-entry" && <QuickEntryScreen navigate={navigate} accounts={store.accounts} onSaved={refreshOpsAndAccounts} />}
      {screen === "coach-chat" && <CoachChatScreen navigate={navigate} />}
      {screen === "statistics" && <StatisticsScreen navigate={navigate} />}
      {screen === "settings" && <SettingsScreen navigate={navigate} />}
      {screen === "recurring" && <RecurringScreen navigate={navigate} />}
      {screen === "recurring-form" && <RecurringFormScreen navigate={navigate} accounts={store.accounts} />}
    </Layout>
  );
}
