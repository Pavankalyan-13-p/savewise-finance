import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Download,
  LayoutDashboard,
  PiggyBank,
  RotateCcw,
  Settings,
  Sliders,
  Trash,
  Upload,
} from 'lucide-react';
import type {
  AppState,
  BudgetAllocation,
  Currency,
  EmiLoan,
  Expense,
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

type Tab = 'overview' | 'emi' | 'savings' | 'salary';

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const handleAddExpense = (exp: Omit<Expense, 'id'>) => {
    setState((prev) => ({
      ...prev,
      expenses: [{ ...exp, id: uid('exp') }, ...prev.expenses],
    }));
  };

  const handleDeleteExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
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
  };

  const handlePayEmi = (emiId: string) => {
    setState((prev) => {
      const loan = prev.emis.find((l) => l.id === emiId);
      if (!loan) return prev;
      const summary = calculateEmiSummary(loan);
      if (summary.remainingPrincipal <= 0.01 || loan.paidMonths >= loan.tenureMonths) {
        return prev;
      }
      const nextMonthNum = loan.paidMonths + 1;
      const nextRow = summary.schedule.find((r) => r.month === nextMonthNum);
      const emiAmount = nextRow ? nextRow.emi : summary.monthlyEmi;

      const emiExpense: Expense = {
        id: uid('exp'),
        title: `EMI: ${loan.name} (#${nextMonthNum})`,
        amount: Number(emiAmount.toFixed(2)),
        currency: loan.currency,
        category: 'EMI & Loan',
        date: getTodayISO(),
        notes: `Principal & Interest reducing-balance payment`,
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
  };

  const handleTogglePreEmi = (emiId: string) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.map((l) =>
        l.id === emiId ? { ...l, isPreEmi: !l.isPreEmi } : l
      ),
    }));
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
  };

  const handleDeleteEmi = (emiId: string) => {
    setState((prev) => ({
      ...prev,
      emis: prev.emis.filter((l) => l.id !== emiId),
    }));
  };

  const handleAddGoal = (goal: Omit<SavingsGoal, 'id'>) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: [{ ...goal, id: uid('goal') }, ...prev.savingsGoals],
    }));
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
  };

  const handleUpdateSalary = (amount: number, currency: Currency) => {
    setState((prev) => ({
      ...prev,
      monthlySalaryAmount: amount,
      monthlySalaryCurrency: currency,
    }));
  };

  const handleAddIncome = (income: Omit<IncomeEntry, 'id'>) => {
    setState((prev) => ({
      ...prev,
      incomes: [{ ...income, id: uid('inc') }, ...prev.incomes],
    }));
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
  };

  const handleAddRecurring = (bill: Omit<RecurringBill, 'id'>) => {
    setState((prev) => ({
      ...prev,
      recurringBills: [...prev.recurringBills, { ...bill, id: uid('rec') }],
    }));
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
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `savewise-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
        }
      } catch {
        // Invalid file ignored
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 font-bold text-slate-950 shadow-lg shadow-emerald-500/20">
              S
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">SaveWise</h1>
              <p className="text-[11px] text-slate-400">EUR (€) & INR (₹) Finance & EMI Tracker</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1">
            {(
              [
                ['overview', 'Overview', LayoutDashboard],
                ['emi', 'EMI & Loans', CreditCard],
                ['savings', 'Savings Targets', PiggyBank],
                ['salary', 'Salary & Budgets', Sliders],
              ] as [Tab, string, React.ComponentType<{ className?: string }>][]
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === id
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </nav>

          {/* Currency & Settings */}
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-xs">
              {(['EUR', 'INR'] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  onClick={() => setState((p) => ({ ...p, displayCurrency: cur }))}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    state.displayCurrency === cur
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cur === 'EUR' ? '€ EUR' : '₹ INR'}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowSettings((v) => !v)}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Exchange Rate & Backup Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Settings Bar */}
        {showSettings && (
          <div className="border-t border-slate-800 bg-slate-900/95 px-4 py-3 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Exchange Rate: 1 EUR =</span>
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
                  className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                />
                <span className="text-slate-400">INR</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
                <button
                  onClick={exportJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" /> Backup JSON
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" /> Restore JSON
                  <input type="file" accept=".json" onChange={importJson} className="hidden" />
                </label>
                <button
                  onClick={() => {
                    setState(createDemoState());
                    setShowSettings(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-amber-300 hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Load Demo
                </button>
                <button
                  onClick={() => {
                    setState(createEmptyState());
                    setShowSettings(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-1.5 text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash className="h-3.5 w-3.5" /> Clear All
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'overview' && (
          <OverviewTab
            state={state}
            onAddExpense={handleAddExpense}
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
    </div>
  );
}

export default App;
