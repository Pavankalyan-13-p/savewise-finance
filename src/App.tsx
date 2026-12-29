import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Download,
  LayoutDashboard,
  PiggyBank,
  Plus,
  RotateCcw,
  Settings,
  Sliders,
  Trash,
  Upload,
  X,
} from 'lucide-react';
import { EXPENSE_CATEGORIES } from './types';
import type {
  AppState,
  BudgetAllocation,
  Currency,
  EmiLoan,
  Expense,
  ExpenseCategory,
  IncomeEntry,
  RecurringBill,
  SavingsGoal,
} from './types';
import {
  createDemoState,
  createEmptyState,
  loadState,
  saveState,
} from './data/defaultState';
import { calculateEmiSummary, getElapsedMonthsBreakdown, getTodayISO } from './utils/finance';
import { OverviewTab } from './components/OverviewTab';
import { EmiTab } from './components/EmiTab';
import { SavingsTab } from './components/SavingsTab';
import { SalaryBudgetTab } from './components/SalaryBudgetTab';
import { PondRippleLayer } from './components/PondRipple';

type Tab = 'overview' | 'emi' | 'savings' | 'salary';

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function encodeSyncCode(state: AppState): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function decodeSyncCode(code: string): AppState | null {
  try {
    const bin = atob(code.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as AppState;
    if (parsed && Array.isArray(parsed.expenses) && Array.isArray(parsed.emis)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [showSettings, setShowSettings] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const [syncInput, setSyncInput] = useState('');

  // Floating Quick-Add Expense Modal
  const [showFabModal, setShowFabModal] = useState(false);
  const [fabTitle, setFabTitle] = useState('');
  const [fabAmount, setFabAmount] = useState('');
  const [fabCurrency, setFabCurrency] = useState<Currency>(state.displayCurrency);
  const [fabCategory, setFabCategory] = useState<ExpenseCategory>('Food & Dining');
  const [fabDate, setFabDate] = useState(getTodayISO());
  const [fabNotes, setFabNotes] = useState('');

  const notify = (msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, msg }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  };

  useEffect(() => {
    saveState(state);
  }, [state]);

  const handleAddExpense = (exp: Omit<Expense, 'id'>) => {
    setState((prev) => ({
      ...prev,
      expenses: [{ ...exp, id: uid('exp') }, ...prev.expenses],
    }));
    notify(`Added expense: ${exp.title}`);
  };

  const handleEditExpense = (updated: Expense) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === updated.id ? updated : e)),
    }));
    notify(`Updated: ${updated.title}`);
  };

  const handleDeleteExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    notify('Expense removed');
  };

  const handleAddEmi = (loan: Omit<EmiLoan, 'id'>) => {
    const newId = uid('emi');
    const fullLoan: EmiLoan = { ...loan, id: newId };
    const { elapsedPreEmiMonths, elapsedMainMonths } = getElapsedMonthsBreakdown(fullLoan);
    setState((prev) => ({
      ...prev,
      emis: [
        {
          ...fullLoan,
          preEmiPaidMonths: loan.preEmiPaidMonths || elapsedPreEmiMonths,
          paidMonths: loan.paidMonths || elapsedMainMonths,
        },
        ...prev.emis,
      ],
    }));
    notify(`Added loan: ${loan.name}`);
  };

  const handleSyncEmiPastMonths = (emiId: string) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.map((l) => {
        if (l.id !== emiId) return l;
        const { elapsedPreEmiMonths, elapsedMainMonths } = getElapsedMonthsBreakdown(l);
        return {
          ...l,
          preEmiPaidMonths: elapsedPreEmiMonths,
          paidMonths: elapsedMainMonths,
        };
      }),
    }));
    notify('Synced past months to Paid');
  };

  const handlePayEmi = (emiId: string) => {
    setState((prev) => {
      const loan = prev.emis.find((l) => l.id === emiId);
      if (!loan) return prev;
      const summary = calculateEmiSummary(loan);
      if (summary.remainingPrincipal <= 0.01 || loan.paidMonths >= summary.totalEffectiveMonths) {
        return prev;
      }
      const nextMonthNum = loan.paidMonths + 1;
      const nextRow = summary.schedule.find((r) => !r.isPreEmiRow && r.month === nextMonthNum);
      const emiAmount = nextRow ? nextRow.emi : summary.monthlyEmi;

      const emiExpense: Expense = {
        id: uid('exp'),
        title: `EMI: ${loan.name} (#${nextMonthNum})`,
        amount: Number(emiAmount.toFixed(2)),
        currency: loan.currency,
        category: 'EMI & Loan',
        date: getTodayISO(),
        notes: 'Principal & Interest reducing-balance payment',
        emiId: loan.id,
      };

      return {
        ...prev,
        emis: prev.emis.map((l) =>
          l.id === emiId ? { ...l, paidMonths: l.paidMonths + 1 } : l
        ),
        expenses: [emiExpense, ...prev.expenses],
      };
    });
    notify('Monthly EMI recorded & logged');
  };

  const handlePrepayEmi = (emiId: string, amount: number, notes?: string) => {
    setState((prev) => {
      const loan = prev.emis.find((l) => l.id === emiId);
      if (!loan || amount <= 0) return prev;
      const prepayExpense: Expense = {
        id: uid('exp'),
        title: `EMI Extra Payment: ${loan.name}`,
        amount,
        currency: loan.currency,
        category: 'EMI & Loan',
        date: getTodayISO(),
        notes: notes?.trim() || 'Extra principal payment to close loan faster',
        emiId: loan.id,
      };
      const newExtra = {
        id: uid('ext'),
        amount,
        date: getTodayISO(),
        notes: notes?.trim() || undefined,
      };
      return {
        ...prev,
        emis: prev.emis.map((l) =>
          l.id === emiId
            ? {
                ...l,
                extraPrepaid: l.extraPrepaid + amount,
                extraPayments: [newExtra, ...(l.extraPayments || [])],
              }
            : l
        ),
        expenses: [prepayExpense, ...prev.expenses],
      };
    });
    notify('Extra principal payment added');
  };

  const handleDeleteExtraPayment = (emiId: string, paymentId: string) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.map((l) => {
        if (l.id !== emiId) return l;
        const remaining = (l.extraPayments || []).filter((p) => p.id !== paymentId);
        const newTotal = remaining.reduce((s, p) => s + p.amount, 0);
        return {
          ...l,
          extraPayments: remaining,
          extraPrepaid: newTotal,
        };
      }),
    }));
    notify('Extra payment removed');
  };

  const handlePayPreEmi = (emiId: string) => {
    setState((prev) => {
      const loan = prev.emis.find((l) => l.id === emiId);
      if (!loan) return prev;
      const summary = calculateEmiSummary(loan);
      const nextPreMonth = (loan.preEmiPaidMonths || 0) + 1;
      const preEmiExpense: Expense = {
        id: uid('exp'),
        title: `Pre-EMI: ${loan.name} (#${nextPreMonth})`,
        amount: Number(summary.monthlyPreEmi.toFixed(2)),
        currency: loan.currency,
        category: 'EMI & Loan',
        date: getTodayISO(),
        notes: 'Interest-only Pre-EMI payment',
        emiId: loan.id,
      };
      return {
        ...prev,
        emis: prev.emis.map((l) =>
          l.id === emiId
            ? { ...l, preEmiPaidMonths: (l.preEmiPaidMonths || 0) + 1 }
            : l
        ),
        expenses: [preEmiExpense, ...prev.expenses],
      };
    });
    notify('Pre-EMI payment recorded');
  };

  const handleTogglePreEmi = (emiId: string) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.map((l) =>
        l.id === emiId ? { ...l, isPreEmi: !l.isPreEmi } : l
      ),
    }));
    notify('Loan mode switched');
  };

  const handleUpdatePreEmiSettings = (
    emiId: string,
    updates: {
      preEmiAmount?: number;
      mainEmiAmount?: number;
      preEmiStartDate?: string;
      preEmiEndDate?: string;
      emiStartDate?: string;
    }
  ) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.map((l) =>
        l.id === emiId ? { ...l, ...updates } : l
      ),
    }));
  };

  const handleSetEmiRowPaid = (
    emiId: string,
    isPreEmiRow: boolean,
    monthNum: number,
    currentlyPaid: boolean
  ) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.map((l) => {
        if (l.id !== emiId) return l;
        const targetCount = currentlyPaid ? Math.max(0, monthNum - 1) : monthNum;
        return isPreEmiRow
          ? { ...l, preEmiPaidMonths: targetCount }
          : { ...l, paidMonths: targetCount };
      }),
    }));
    notify(currentlyPaid ? 'Marked Not Paid' : 'Marked Paid');
  };

  const handleDeleteEmi = (emiId: string) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.filter((l) => l.id !== emiId),
    }));
    notify('Loan removed');
  };

  const handleAddGoal = (goal: Omit<SavingsGoal, 'id'>) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: [{ ...goal, id: uid('goal') }, ...prev.savingsGoals],
    }));
    notify(`Created target: ${goal.name}`);
  };

  const handleEditGoal = (
    goalId: string,
    updates: Partial<Pick<SavingsGoal, 'name' | 'targetAmount' | 'targetCurrency' | 'deadline' | 'notes'>>
  ) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) =>
        g.id === goalId ? { ...g, ...updates } : g
      ),
    }));
    notify('Savings target updated');
  };

  const handleDepositGoal = (goalId: string, amount: number, currency: Currency) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) => {
        if (g.id !== goalId) return g;
        return {
          ...g,
          savedEur: currency === 'EUR' ? g.savedEur + amount : g.savedEur,
          savedInr: currency === 'INR' ? g.savedInr + amount : g.savedInr,
        };
      }),
    }));
    notify('Deposit added to savings');
  };

  const handleToggleGoalComplete = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) =>
        g.id === goalId ? { ...g, completed: !g.completed } : g
      ),
    }));
  };

  const handleDeleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== goalId),
    }));
    notify('Savings target removed');
  };

  const handleUpdateSalary = (amount: number, currency: Currency) => {
    setState((prev) => ({
      ...prev,
      monthlySalaryAmount: amount,
      monthlySalaryCurrency: currency,
    }));
    notify('Monthly salary updated');
  };

  const handleAddIncome = (income: Omit<IncomeEntry, 'id'>) => {
    setState((prev) => ({
      ...prev,
      incomes: [{ ...income, id: uid('inc') }, ...prev.incomes],
    }));
    notify(`Logged income: ${income.title}`);
  };

  const handleDeleteIncome = (id: string) => {
    setState((prev) => ({
      ...prev,
      incomes: prev.incomes.filter((i) => i.id !== id),
    }));
  };

  const handleUpsertBudget = (budget: BudgetAllocation) => {
    setState((prev) => {
      const exists = prev.budgets.some((b) => b.category === budget.category);
      return {
        ...prev,
        budgets: exists
          ? prev.budgets.map((b) => (b.category === budget.category ? budget : b))
          : [...prev.budgets, budget],
      };
    });
    notify(`Budget updated: ${budget.category}`);
  };

  const handleAddRecurring = (bill: Omit<RecurringBill, 'id'>) => {
    setState((prev) => ({
      ...prev,
      recurringBills: [...prev.recurringBills, { ...bill, id: uid('rec') }],
    }));
    notify(`Added recurring bill: ${bill.title}`);
  };

  const handleLogRecurring = (bill: RecurringBill) => {
    handleAddExpense({
      title: bill.title,
      amount: bill.amount,
      currency: bill.currency,
      category: bill.category,
      date: getTodayISO(),
      notes: 'Recurring monthly bill',
    });
  };

  const handleDeleteRecurring = (id: string) => {
    setState((prev) => ({
      ...prev,
      recurringBills: prev.recurringBills.filter((r) => r.id !== id),
    }));
  };

  const exportCsv = () => {
    const header = 'Date,Title,Category,Amount,Currency,Notes\n';
    const rows = state.expenses
      .map(
        (e) =>
          `${e.date},"${e.title.replace(/"/g, '""')}","${e.category}",${e.amount},${e.currency},"${(
            e.notes || ''
          ).replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `savewise-expenses-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported CSV');
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `savewise-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('JSON Backup downloaded');
  };

  const importJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (parsed && Array.isArray(parsed.expenses)) {
          setState(parsed);
          setShowSettings(false);
          notify('Data restored from JSON');
        }
      } catch {
        notify('Invalid JSON file');
      }
    };
    reader.readAsText(file);
  };

  const handleCopySyncCode = async () => {
    try {
      const code = encodeSyncCode(state);
      await navigator.clipboard.writeText(code);
      notify('Sync code copied! Paste it on your other device.');
    } catch {
      notify('Could not copy automatically');
    }
  };

  const handleApplySyncCode = () => {
    const decoded = decodeSyncCode(syncInput);
    if (!decoded) {
      notify('Invalid sync code');
      return;
    }
    setState(decoded);
    setSyncInput('');
    setShowSettings(false);
    notify('Synced data successfully!');
  };

  const handleFabSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(fabAmount);
    if (!fabTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    handleAddExpense({
      title: fabTitle.trim(),
      amount: num,
      currency: fabCurrency,
      category: fabCategory,
      date: fabDate,
      notes: fabNotes.trim() || undefined,
    });
    setFabTitle('');
    setFabAmount('');
    setFabNotes('');
    setShowFabModal(false);
  };

  const navItems: [Tab, string, string, React.ComponentType<{ className?: string }>][] = [
    ['overview', 'Overview', 'Overview', LayoutDashboard],
    ['emi', 'EMI & Loans', 'EMIs', CreditCard],
    ['savings', 'Savings Targets', 'Savings', PiggyBank],
    ['salary', 'Salary & Budgets', 'Salary', Sliders],
  ];

  const activeTabIndex = Math.max(0, navItems.findIndex(([id]) => id === activeTab));

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF]">
      <PondRippleLayer />

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0B0C]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C6F432] font-black text-[#0B0B0C] shadow-lg shadow-[#C6F432]/20">
              S
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#FFFFFF]">SaveWise</h1>
              <p className="hidden text-[11px] text-zinc-400 sm:block">
                EUR (€) & INR (₹) Finance & EMI Tracker
              </p>
            </div>
          </div>

          {/* Desktop Sliding Navigation Tabs */}
          <nav className="relative hidden grid-cols-4 items-center rounded-xl border border-white/10 bg-[#131316] p-1 md:grid">
            <span
              style={{
                width: 'calc(25% - 4px)',
                transform: `translateX(calc(${activeTabIndex * 100}% + ${activeTabIndex * 2.5}px))`,
              }}
              className="pointer-events-none absolute left-1 top-1 bottom-1 rounded-lg bg-[#C6F432] shadow-sm transition-transform duration-300 ease-out"
            />
            {navItems.map(([id, label, , Icon]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === id
                    ? 'text-[#0B0B0C]'
                    : 'text-zinc-400 hover:text-[#FFFFFF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </nav>

          {/* Currency & Settings */}
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-white/10 bg-[#131316] p-0.5 text-xs">
              {(['EUR', 'INR'] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  onClick={() => setState((p) => ({ ...p, displayCurrency: cur }))}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    state.displayCurrency === cur
                      ? 'bg-[#C6F432] text-[#0B0B0C]'
                      : 'text-zinc-400 hover:text-[#FFFFFF]'
                  }`}
                >
                  {cur === 'EUR' ? '€ EUR' : '₹ INR'}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowSettings((v) => !v)}
              className="rounded-xl border border-white/10 bg-[#131316] p-2 text-zinc-300 hover:border-[#C6F432]/40 hover:text-[#FFFFFF]"
              title="Settings, Sync & Backup"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Settings & Device Sync Bar */}
        {showSettings && (
          <div className="border-t border-white/10 bg-[#131316]/95 px-4 py-3.5 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-col gap-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400">Exchange Rate: 1 EUR =</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={state.eurToInrRate}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        setState((p) => ({ ...p, eurToInrRate: v }));
                      }
                    }}
                    className="w-20 rounded-lg border border-white/15 bg-[#0B0B0C] px-2 py-1 text-[#FFFFFF]"
                  />
                  <span className="text-zinc-400">INR</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCopySyncCode}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C6F432]/40 bg-[#C6F432]/15 px-3 py-1.5 font-semibold text-[#C6F432] hover:bg-[#C6F432]/25"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Sync Code
                  </button>
                  <button
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-zinc-200 hover:bg-white/5"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                  <button
                    onClick={exportJson}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-zinc-200 hover:bg-white/5"
                  >
                    <Download className="h-3.5 w-3.5" /> Backup JSON
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-zinc-200 hover:bg-white/5">
                    <Upload className="h-3.5 w-3.5" /> Restore JSON
                    <input type="file" accept=".json" onChange={importJson} className="hidden" />
                  </label>
                  <button
                    onClick={() => {
                      setState(createDemoState());
                      setShowSettings(false);
                      notify('Loaded demo data');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-[#C6F432] hover:bg-white/5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Load Demo
                  </button>
                  <button
                    onClick={() => {
                      setState(createEmptyState());
                      setShowSettings(false);
                      notify('Cleared all data');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-1.5 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash className="h-3.5 w-3.5" /> Clear All
                  </button>
                </div>
              </div>

              {/* Quick Paste Sync Code */}
              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                <span className="text-zinc-400">Sync from another device:</span>
                <input
                  type="text"
                  placeholder="Paste Sync Code here..."
                  value={syncInput}
                  onChange={(e) => setSyncInput(e.target.value)}
                  className="min-w-[200px] flex-1 rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-[#FFFFFF] placeholder-zinc-500 focus:border-[#C6F432] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplySyncCode}
                  disabled={!syncInput.trim()}
                  className="rounded-lg bg-[#C6F432] px-3 py-1.5 font-semibold text-[#0B0B0C] hover:brightness-110 disabled:opacity-40"
                >
                  Apply Sync
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pb-24 pt-5 sm:px-6 md:pb-8">
        {activeTab === 'overview' && (
          <OverviewTab
            state={state}
            onAddExpense={handleAddExpense}
            onEditExpense={handleEditExpense}
            onDeleteExpense={handleDeleteExpense}
            onPayEmi={handlePayEmi}
            onPayPreEmi={handlePayPreEmi}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'emi' && (
          <EmiTab
            emis={state.emis}
            displayCurrency={state.displayCurrency}
            eurToInrRate={state.eurToInrRate}
            onAddEmi={handleAddEmi}
            onPayEmi={handlePayEmi}
            onPayPreEmi={handlePayPreEmi}
            onTogglePreEmi={handleTogglePreEmi}
            onUpdatePreEmiSettings={handleUpdatePreEmiSettings}
            onSetEmiRowPaid={handleSetEmiRowPaid}
            onSyncEmiPastMonths={handleSyncEmiPastMonths}
            onPrepayEmi={handlePrepayEmi}
            onDeleteExtraPayment={handleDeleteExtraPayment}
            onDeleteEmi={handleDeleteEmi}
          />
        )}
        {activeTab === 'savings' && (
          <SavingsTab
            goals={state.savingsGoals}
            displayCurrency={state.displayCurrency}
            eurToInrRate={state.eurToInrRate}
            onAddGoal={handleAddGoal}
            onEditGoal={handleEditGoal}
            onDepositGoal={handleDepositGoal}
            onToggleComplete={handleToggleGoalComplete}
            onDeleteGoal={handleDeleteGoal}
          />
        )}
        {activeTab === 'salary' && (
          <SalaryBudgetTab
            state={state}
            onUpdateSalary={handleUpdateSalary}
            onAddIncome={handleAddIncome}
            onDeleteIncome={handleDeleteIncome}
            onUpsertBudget={handleUpsertBudget}
            onAddRecurring={handleAddRecurring}
            onLogRecurring={handleLogRecurring}
            onDeleteRecurring={handleDeleteRecurring}
          />
        )}
      </main>

      {/* Floating Quick-Add Expense Button */}
      <button
        type="button"
        onClick={() => {
          setFabCurrency(state.displayCurrency);
          setFabDate(getTodayISO());
          setShowFabModal(true);
        }}
        title="Quick Add Expense"
        className="fixed bottom-20 right-4 z-40 flex h-13 w-13 items-center justify-center rounded-full bg-[#C6F432] text-[#0B0B0C] shadow-xl shadow-[#C6F432]/25 transition hover:scale-105 hover:brightness-110 md:bottom-6 md:right-6"
      >
        <Plus className="h-6 w-6 stroke-[2.5]" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0B0B0C]/95 backdrop-blur-md md:hidden">
        <div className="grid grid-cols-4">
          {navItems.map(([id, , shortLabel, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition ${
                  active ? 'text-[#C6F432]' : 'text-zinc-400 hover:text-[#FFFFFF]'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-[#C6F432]' : ''}`} />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick-Add Expense Modal */}
      {showFabModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <form
            onSubmit={handleFabSubmit}
            className="w-full max-w-md rounded-t-2xl border border-white/15 bg-[#131316] p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#FFFFFF]">Quick Add Expense</h3>
              <button
                type="button"
                onClick={() => setShowFabModal(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="What did you spend on?"
                value={fabTitle}
                onChange={(e) => setFabTitle(e.target.value)}
                required
                autoFocus
                className="w-full rounded-xl border border-white/15 bg-[#0B0B0C] px-3.5 py-2.5 text-sm text-[#FFFFFF] placeholder-zinc-500 focus:border-[#C6F432] focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Amount"
                  value={fabAmount}
                  onChange={(e) => setFabAmount(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#0B0B0C] px-3.5 py-2.5 text-sm text-[#FFFFFF] placeholder-zinc-500 focus:border-[#C6F432] focus:outline-none"
                />
                <select
                  value={fabCurrency}
                  onChange={(e) => setFabCurrency(e.target.value as Currency)}
                  className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#FFFFFF] focus:border-[#C6F432] focus:outline-none"
                >
                  <option value="EUR">EUR (€)</option>
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={fabCategory}
                  onChange={(e) => setFabCategory(e.target.value as ExpenseCategory)}
                  className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2.5 text-xs text-[#FFFFFF] focus:border-[#C6F432] focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={fabDate}
                  onChange={(e) => setFabDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2.5 text-xs text-[#FFFFFF] focus:border-[#C6F432] focus:outline-none"
                />
              </div>
              <input
                type="text"
                placeholder="Notes (optional)"
                value={fabNotes}
                onChange={(e) => setFabNotes(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B0B0C] px-3.5 py-2.5 text-sm text-[#FFFFFF] placeholder-zinc-500 focus:border-[#C6F432] focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFabModal(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#C6F432] px-5 py-2 text-xs font-bold text-[#0B0B0C] hover:brightness-110"
              >
                Save Expense
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stacked Action Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-1.5 md:bottom-6">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="animate-reveal flex items-center gap-2 rounded-full border border-[#C6F432]/35 bg-[#131316] px-4 py-2 text-xs font-medium text-[#FFFFFF] shadow-xl"
            >
              <Check className="animate-check-draw h-3.5 w-3.5 text-[#C6F432]" />
              <span>{t.msg}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
