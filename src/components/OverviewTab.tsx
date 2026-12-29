import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Filter,
  Lightbulb,
  Pencil,
  PiggyBank,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../types';
import type {
  AppState,
  Currency,
  Expense,
  ExpenseCategory,
} from '../types';
import {
  calculateEmiSummary,
  convertCurrency,
  formatMoney,
  getCurrentMonthPrefix,
  getGoalSavedInTargetCurrency,
  getTodayISO,
  isLoanCurrentlyInPreEmi,
} from '../utils/finance';
import { CountUpMoney } from './CountUpMoney';

interface OverviewTabProps {
  state: AppState;
  onAddExpense: (exp: Omit<Expense, 'id'>) => void;
  onEditExpense: (exp: Expense) => void;
  onDeleteExpense: (id: string) => void;
  onPayEmi: (emiId: string) => void;
  onPayPreEmi: (emiId: string) => void;
  onNavigate: (tab: 'overview' | 'emi' | 'savings' | 'salary') => void;
}

type TimeRange = 'month' | '30days' | 'all' | 'custom';

const DONUT_COLORS = [
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#38bdf8',
  '#f43f5e',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
  '#94a3b8',
];

function shiftMonth(monthPrefix: string, delta: number): string {
  const [y, m] = monthPrefix.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthPrefix: string): string {
  const [y, m] = monthPrefix.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  state,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onPayEmi,
  onPayPreEmi,
  onNavigate,
}) => {
  const { displayCurrency, eurToInrRate } = state;
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthPrefix());
  const currentMonth = selectedMonth;

  // Time filter for the Overview Expenses List
  const [timeRange, setTimeRange] = useState<TimeRange>('month');
  const [customFrom, setCustomFrom] = useState<string>(`${currentMonth}-01`);
  const [customTo, setCustomTo] = useState<string>(getTodayISO());
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Quick-add & edit expense state
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(displayCurrency);
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');

  const toDisplay = (amt: number, cur: Currency) =>
    convertCurrency(amt, cur, displayCurrency, eurToInrRate);

  // Monthly Income & Expense KPIs (current month)
  const monthlyIncome = useMemo(() => {
    const logged = state.incomes
      .filter((i) => i.date.startsWith(currentMonth))
      .reduce((sum, i) => sum + toDisplay(i.amount, i.currency), 0);
    if (logged > 0) return logged;
    return toDisplay(state.monthlySalaryAmount, state.monthlySalaryCurrency);
  }, [state.incomes, state.monthlySalaryAmount, state.monthlySalaryCurrency, currentMonth, displayCurrency, eurToInrRate]);

  const monthlyExpensesTotal = useMemo(() => {
    return state.expenses
      .filter((e) => e.date.startsWith(currentMonth))
      .reduce((sum, e) => sum + toDisplay(e.amount, e.currency), 0);
  }, [state.expenses, currentMonth, displayCurrency, eurToInrRate]);

  const remainingThisMonth = monthlyIncome - monthlyExpensesTotal;

  // Days left in current month for Safe-to-Spend
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const dailySafeToSpend = Math.max(0, remainingThisMonth / daysLeft);

  // Total Saved across all goals
  const totalSavedDisplay = useMemo(() => {
    return state.savingsGoals.reduce((sum, g) => {
      const savedInTarget = getGoalSavedInTargetCurrency(g, eurToInrRate);
      return sum + toDisplay(savedInTarget, g.targetCurrency);
    }, 0);
  }, [state.savingsGoals, eurToInrRate, displayCurrency]);

  const totalSavedEur = useMemo(
    () => state.savingsGoals.reduce((s, g) => s + g.savedEur, 0),
    [state.savingsGoals]
  );
  const totalSavedInr = useMemo(
    () => state.savingsGoals.reduce((s, g) => s + g.savedInr, 0),
    [state.savingsGoals]
  );

  // Required Money Monthly (based on active Normal EMIs, Pre-EMIs, and Recurring Bills)
  const requiredMonthly = useMemo(() => {
    let normalEmi = 0;
    let preEmi = 0;
    for (const loan of state.emis) {
      const s = calculateEmiSummary(loan);
      if (s.remainingPrincipal <= 0.01) continue;
      if (isLoanCurrentlyInPreEmi(loan)) {
        preEmi += toDisplay(s.monthlyPreEmi, loan.currency);
      } else {
        normalEmi += toDisplay(s.monthlyEmi, loan.currency);
      }
    }
    const recurring = state.recurringBills
      .filter((b) => b.active)
      .reduce((sum, b) => sum + toDisplay(b.amount, b.currency), 0);

    const total = normalEmi + preEmi + recurring;
    return { normalEmi, preEmi, recurring, total };
  }, [state.emis, state.recurringBills, displayCurrency, eurToInrRate]);

  // Smart Suggestions based on live remaining money & unpaid monthly commitments (read-only)
  const smartSuggestionsData = useMemo(() => {
    const monthExpenses = state.expenses.filter((e) => e.date.startsWith(currentMonth));

    // Estimate how much of this month's EMIs/Pre-EMIs & recurring bills are already paid this month
    const emiPaidThisMonth = monthExpenses
      .filter((e) => e.category === 'EMI & Loan' || Boolean(e.emiId))
      .reduce((sum, e) => sum + toDisplay(e.amount, e.currency), 0);

    const expectedLoanOutflow = requiredMonthly.normalEmi + requiredMonthly.preEmi;
    const unpaidLoansThisMonth = Math.max(0, expectedLoanOutflow - emiPaidThisMonth);

    const unpaidBillsThisMonth = state.recurringBills
      .filter((b) => b.active)
      .reduce((sum, bill) => {
        const alreadyLogged = monthExpenses.some(
          (e) => e.title.toLowerCase() === bill.title.toLowerCase()
        );
        return alreadyLogged ? sum : sum + toDisplay(bill.amount, bill.currency);
      }, 0);

    const unpaidCommitments = unpaidLoansThisMonth + unpaidBillsThisMonth;
    const freeSurplus = remainingThisMonth - unpaidCommitments;

    const suggestions: {
      id: string;
      title: string;
      detail: string;
      badge: string;
      tone: 'emerald' | 'amber' | 'violet' | 'rose' | 'sky';
      actionLabel?: string;
      actionTab?: 'overview' | 'emi' | 'savings' | 'salary';
    }[] = [];

    if (remainingThisMonth <= 0) {
      const deficit = Math.abs(remainingThisMonth);
      suggestions.push({
        id: 'deficit',
        title: `Pause non-essential spending for ${daysLeft} days`,
        detail: `You are ${formatMoney(deficit, displayCurrency)} over this month's logged income. Hold off on discretionary spending until next salary.`,
        badge: 'Over Budget',
        tone: 'rose',
        actionLabel: 'Review Budgets',
        actionTab: 'salary',
      });
      if (unpaidCommitments > 0) {
        suggestions.push({
          id: 'unpaid-warn',
          title: `${formatMoney(unpaidCommitments, displayCurrency)} still due in EMIs/bills`,
          detail: `Make sure you have funds set aside for your remaining monthly loans (${formatMoney(unpaidLoansThisMonth, displayCurrency)}) and bills (${formatMoney(unpaidBillsThisMonth, displayCurrency)}).`,
          badge: 'Upcoming Due',
          tone: 'amber',
          actionLabel: 'View EMIs',
          actionTab: 'emi',
        });
      }
      if (state.incomes.length === 0 && state.monthlySalaryAmount === 0) {
        suggestions.push({
          id: 'add-income',
          title: 'Set your monthly salary or log income',
          detail: 'Your monthly income is currently 0. Add your salary in Salary & Budgets so live suggestions reflect your real balance.',
          badge: 'Setup',
          tone: 'sky',
          actionLabel: 'Set Salary',
          actionTab: 'salary',
        });
      }
      return { unpaidCommitments, freeSurplus, suggestions };
    }

    // Remaining > 0, but unpaid commitments eat up all remaining money
    if (freeSurplus <= 0) {
      suggestions.push({
        id: 'reserve-commitments',
        title: `Reserve all ${formatMoney(remainingThisMonth, displayCurrency)} for upcoming bills & EMIs`,
        detail: `You still have ~${formatMoney(unpaidCommitments, displayCurrency)} in unpaid EMIs/recurring bills this month (${formatMoney(unpaidLoansThisMonth, displayCurrency)} loans + ${formatMoney(unpaidBillsThisMonth, displayCurrency)} bills). Avoid extra spending or prepayments right now.`,
        badge: 'Hold Cash',
        tone: 'amber',
        actionLabel: 'Check Recurring & EMIs',
        actionTab: 'emi',
      });
      suggestions.push({
        id: 'daily-strict',
        title: `Tighten daily spending for the next ${daysLeft} days`,
        detail: `Your live balance covers most of your commitments, leaving ${formatMoney(0, displayCurrency)} true surplus. Keep discretionary expenses near zero until next income.`,
        badge: `${daysLeft}d Left`,
        tone: 'rose',
        actionLabel: 'Adjust Budgets',
        actionTab: 'salary',
      });
      return { unpaidCommitments, freeSurplus, suggestions };
    }

    // Active loans sorted by highest interest rate
    const activeLoans = state.emis
      .map((loan) => ({
        loan,
        summary: calculateEmiSummary(loan),
        inPreEmi: isLoanCurrentlyInPreEmi(loan),
      }))
      .filter((x) => x.summary.remainingPrincipal > 0.01)
      .sort((a, b) => b.loan.annualRate - a.loan.annualRate);

    // Incomplete savings goals sorted by highest % progress
    const activeGoals = state.savingsGoals
      .filter((g) => !g.completed)
      .map((g) => {
        const saved = getGoalSavedInTargetCurrency(g, eurToInrRate);
        const pct = (saved / Math.max(1, g.targetAmount)) * 100;
        const remaining = Math.max(0, g.targetAmount - saved);
        return { goal: g, saved, pct, remaining };
      })
      .filter((x) => x.remaining > 0)
      .sort((a, b) => b.pct - a.pct);

    const hasLoans = activeLoans.length > 0;
    const hasGoals = activeGoals.length > 0;
    const smallThreshold = displayCurrency === 'EUR' ? 80 : 7000;

    if (freeSurplus < smallThreshold) {
      suggestions.push({
        id: 'small-buffer',
        title: `Keep your ${formatMoney(freeSurplus, displayCurrency)} free surplus as a safe buffer`,
        detail: `After reserving ${formatMoney(unpaidCommitments, displayCurrency)} for unpaid EMIs/bills, you have ${formatMoney(freeSurplus / daysLeft, displayCurrency)}/day for the remaining ${daysLeft} days.`,
        badge: 'Safe Buffer',
        tone: 'sky',
      });
      if (hasGoals) {
        const topGoal = activeGoals[0];
        const inGoalCur = convertCurrency(freeSurplus, displayCurrency, topGoal.goal.targetCurrency, eurToInrRate);
        suggestions.push({
          id: 'small-save',
          title: `Or save ${formatMoney(freeSurplus, displayCurrency)} into "${topGoal.goal.name}"`,
          detail: `Any leftover at month-end adds ${formatMoney(inGoalCur, topGoal.goal.targetCurrency)} toward your ${formatMoney(topGoal.goal.targetAmount, topGoal.goal.targetCurrency)} target.`,
          badge: `${Math.round(topGoal.pct)}% Done`,
          tone: 'emerald',
          actionLabel: 'Go to Savings',
          actionTab: 'savings',
        });
      }
      return { unpaidCommitments, freeSurplus, suggestions };
    }

    // Healthy free surplus: split into Daily Buffer (25%) + Loan/Savings (75%)
    const bufferAmt = freeSurplus * 0.25;
    const deployableAmt = freeSurplus - bufferAmt;

    if (hasLoans) {
      const top = activeLoans[0];
      const loanShare = hasGoals ? deployableAmt * 0.55 : deployableAmt;
      const extraInLoanCur = convertCurrency(
        loanShare,
        displayCurrency,
        top.loan.currency,
        eurToInrRate
      );
      const whatIfSummary = calculateEmiSummary({
        ...top.loan,
        extraPrepaid: (top.loan.extraPrepaid || 0) + extraInLoanCur,
        extraPayments: [
          ...(top.loan.extraPayments || []),
          { id: 'sim', amount: extraInLoanCur, date: getTodayISO() },
        ],
      });
      const extraMonthsSaved = Math.max(0, whatIfSummary.monthsSaved - top.summary.monthsSaved);
      const extraInterestSaved = Math.max(0, whatIfSummary.interestSaved - top.summary.interestSaved);

      suggestions.push({
        id: 'loan-prepay',
        title: top.inPreEmi && top.summary.unpaidPreEmiInterest > 0
          ? `Pay ${formatMoney(extraInLoanCur, top.loan.currency)} extra on ${top.loan.name} (cuts accruing Pre-EMI interest)`
          : `Pay ${formatMoney(extraInLoanCur, top.loan.currency)} extra toward ${top.loan.name}`,
        detail:
          top.inPreEmi && top.summary.unpaidPreEmiInterest > 0
            ? `Currently ${formatMoney(top.summary.unpaidPreEmiInterest, top.loan.currency)}/mo of unpaid interest is adding onto your loan at ${top.loan.annualRate}% p.a. Putting ${formatMoney(loanShare, displayCurrency)} now lowers the balance before Main EMI starts.`
            : extraMonthsSaved > 0 || extraInterestSaved > 0
            ? `Highest-interest loan (${top.loan.annualRate}% p.a.). Putting ${formatMoney(loanShare, displayCurrency)} extra now cuts ${extraMonthsSaved} month${extraMonthsSaved === 1 ? '' : 's'} and saves ~${formatMoney(extraInterestSaved, top.loan.currency)} in interest.`
            : `Highest-interest loan (${top.loan.annualRate}% p.a.). Paying extra principal reduces your balance faster.`,
        badge: top.inPreEmi ? `Pre-EMI • ${top.loan.annualRate}%` : `${top.loan.annualRate}% Interest`,
        tone: 'violet',
        actionLabel: 'Go to EMI & Loans',
        actionTab: 'emi',
      });
    }

    if (hasGoals) {
      const topGoal = activeGoals[0];
      const goalShare = hasLoans ? deployableAmt * 0.45 : deployableAmt;
      const depositInGoalCur = convertCurrency(
        goalShare,
        displayCurrency,
        topGoal.goal.targetCurrency,
        eurToInrRate
      );
      const newPct = Math.min(
        100,
        Math.round(((topGoal.saved + depositInGoalCur) / Math.max(1, topGoal.goal.targetAmount)) * 100)
      );
      const canFinish = depositInGoalCur >= topGoal.remaining;

      suggestions.push({
        id: 'savings-boost',
        title: canFinish
          ? `Complete "${topGoal.goal.name}" today!`
          : `Move ${formatMoney(goalShare, displayCurrency)} into "${topGoal.goal.name}"`,
        detail: canFinish
          ? `You only need ${formatMoney(topGoal.remaining, topGoal.goal.targetCurrency)} to finish this target—your free surplus covers it completely.`
          : `Currently at ${Math.round(topGoal.pct)}%. Adding ${formatMoney(depositInGoalCur, topGoal.goal.targetCurrency)} pushes it to ${newPct}% of your ${formatMoney(topGoal.goal.targetAmount, topGoal.goal.targetCurrency)} goal.`,
        badge: canFinish ? 'Ready to Complete' : `${Math.round(topGoal.pct)}% Done`,
        tone: 'emerald',
        actionLabel: 'Go to Savings',
        actionTab: 'savings',
      });
    }

    suggestions.push({
      id: 'buffer',
      title: `Keep ${formatMoney(bufferAmt, displayCurrency)} as your ${daysLeft}-day spending buffer`,
      detail: `After setting aside ${formatMoney(unpaidCommitments, displayCurrency)} for unpaid EMIs/bills, keeping ${formatMoney(bufferAmt, displayCurrency)} gives you ${formatMoney(bufferAmt / daysLeft, displayCurrency)}/day for the rest of the month.`,
      badge: 'Safe Buffer',
      tone: 'sky',
    });

    return { unpaidCommitments, freeSurplus, suggestions };
  }, [
    state.expenses,
    state.recurringBills,
    state.emis,
    state.savingsGoals,
    state.incomes.length,
    state.monthlySalaryAmount,
    currentMonth,
    remainingThisMonth,
    daysLeft,
    displayCurrency,
    eurToInrRate,
    requiredMonthly.normalEmi,
    requiredMonthly.preEmi,
  ]);

  // Filtered Expenses List for Overview
  const filteredExpenses = useMemo(() => {
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    const thirtyDaysIso = thirtyDaysAgo.toISOString().slice(0, 10);

    return state.expenses
      .filter((e) => {
        if (timeRange === 'month' && !e.date.startsWith(currentMonth)) return false;
        if (timeRange === '30days' && e.date < thirtyDaysIso) return false;
        if (timeRange === 'custom') {
          if (customFrom && e.date < customFrom) return false;
          if (customTo && e.date > customTo) return false;
        }
        if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
        if (
          searchQuery.trim() &&
          !e.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
          !(e.notes || '').toLowerCase().includes(searchQuery.toLowerCase())
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.expenses, timeRange, customFrom, customTo, categoryFilter, searchQuery, currentMonth]);

  const filteredTotalDisplay = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + toDisplay(e.amount, e.currency), 0),
    [filteredExpenses, displayCurrency, eurToInrRate]
  );

  const filteredEurRaw = useMemo(
    () => filteredExpenses.filter((e) => e.currency === 'EUR').reduce((s, e) => s + e.amount, 0),
    [filteredExpenses]
  );
  const filteredInrRaw = useMemo(
    () => filteredExpenses.filter((e) => e.currency === 'INR').reduce((s, e) => s + e.amount, 0),
    [filteredExpenses]
  );

  // Category breakdown for current month
  const categoryBreakdown = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const e of state.expenses) {
      if (!e.date.startsWith(currentMonth)) continue;
      const prev = map.get(e.category) || 0;
      map.set(e.category, prev + toDisplay(e.amount, e.currency));
    }
    return Array.from(map.entries())
      .map(([cat, spent]) => {
        const budget = state.budgets.find((b) => b.category === cat);
        const limit = budget ? toDisplay(budget.monthlyLimit, budget.currency) : 0;
        return { category: cat, spent, limit };
      })
      .sort((a, b) => b.spent - a.spent);
  }, [state.expenses, state.budgets, currentMonth, displayCurrency, eurToInrRate]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    if (editingId) {
      onEditExpense({
        id: editingId,
        title: title.trim(),
        amount: num,
        currency,
        category,
        date,
        notes: notes.trim() || undefined,
      });
      setEditingId(null);
    } else {
      onAddExpense({
        title: title.trim(),
        amount: num,
        currency,
        category,
        date,
        notes: notes.trim() || undefined,
      });
    }
    setTitle('');
    setAmount('');
    setNotes('');
    setShowQuickAdd(false);
  };

  const startEditExpense = (exp: Expense) => {
    setEditingId(exp.id);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCurrency(exp.currency);
    setCategory(exp.category);
    setDate(exp.date);
    setNotes(exp.notes || '');
    setShowQuickAdd(true);
  };

  return (
    <div className="space-y-6">
      {/* Month Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
            className="rounded-lg border border-white/10 bg-[#131316] p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            title="Previous Month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[96px] text-center text-sm font-semibold text-white">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
            className="rounded-lg border border-white/10 bg-[#131316] p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            title="Next Month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {selectedMonth !== getCurrentMonthPrefix() && (
            <button
              type="button"
              onClick={() => setSelectedMonth(getCurrentMonthPrefix())}
              className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:brightness-110/25"
            >
              Today
            </button>
          )}
        </div>
        <span className="text-xs text-zinc-400">
          Viewing monthly overview for <strong className="text-zinc-200">{formatMonthLabel(selectedMonth)}</strong>
        </span>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5 shadow-sm">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium uppercase tracking-wider">This Month Income</span>
            <span className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            <CountUpMoney value={monthlyIncome} currency={displayCurrency} />
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Base salary: {formatMoney(state.monthlySalaryAmount, state.monthlySalaryCurrency)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5 shadow-sm">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium uppercase tracking-wider">This Month Spent</span>
            <span className="rounded-lg bg-rose-500/10 p-2 text-rose-400">
              <ArrowDownRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            <CountUpMoney value={monthlyExpensesTotal} currency={displayCurrency} />
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            {monthlyIncome > 0
              ? `${Math.round((monthlyExpensesTotal / monthlyIncome) * 100)}% of monthly income`
              : 'No income set yet'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5 shadow-sm">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium uppercase tracking-wider">Remaining & Safe/Day</span>
            <span className="rounded-lg bg-sky-500/10 p-2 text-sky-400">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div
            className={`mt-3 text-2xl font-bold ${
              remainingThisMonth >= 0 ? 'text-[#C6F432]' : 'text-rose-400'
            }`}
          >
            <CountUpMoney value={remainingThisMonth} currency={displayCurrency} />
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Safe to spend: <span className="font-semibold text-zinc-200">{formatMoney(dailySafeToSpend, displayCurrency)}/day</span> ({daysLeft}d left)
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5 shadow-sm">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium uppercase tracking-wider">Total Saved (EUR + INR)</span>
            <span className="rounded-lg bg-amber-500/10 p-2 text-amber-400">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-white">
            <CountUpMoney value={totalSavedDisplay} currency={displayCurrency} />
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            {formatMoney(totalSavedEur, 'EUR')} + {formatMoney(totalSavedInr, 'INR')}
          </p>
        </div>
      </div>

      {/* Required Money Monthly */}
      <div className="rounded-2xl border border-[#C6F432]/25 bg-gradient-to-r from-[#131316] via-[#131316] to-[#C6F432]/10 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#C6F432]">
              Required Money Monthly
            </span>
            <div className="mt-1 text-2xl font-bold text-white">
              <CountUpMoney value={requiredMonthly.total} currency={displayCurrency} />
              <span className="ml-2 text-xs font-normal text-zinc-400">
                / month needed for commitments
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs">
            <div>
              <span className="block text-zinc-400">Normal EMIs</span>
              <span className="font-semibold text-white">
                {formatMoney(requiredMonthly.normalEmi, displayCurrency)}
              </span>
            </div>
            <div>
              <span className="block text-zinc-400">Pre-EMIs</span>
              <span className="font-semibold text-amber-300">
                {formatMoney(requiredMonthly.preEmi, displayCurrency)}
              </span>
            </div>
            <div>
              <span className="block text-zinc-400">Recurring Bills</span>
              <span className="font-semibold text-sky-300">
                {formatMoney(requiredMonthly.recurring, displayCurrency)}
              </span>
            </div>
            <div>
              <span className="block text-zinc-400">After Commitments</span>
              <span
                className={`font-semibold ${
                  monthlyIncome - requiredMonthly.total >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatMoney(monthlyIncome - requiredMonthly.total, displayCurrency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Smart Suggestions Based on Remaining Money */}
      <div className="rounded-2xl border border-[#C6F432]/25 bg-[#131316] animate-reveal p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
              <Lightbulb className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">
                Smart Suggestions for Your Live Remaining Money
              </h2>
              <p className="text-xs text-zinc-400">
                Live balance: <strong className="text-white">{formatMoney(remainingThisMonth, displayCurrency)}</strong>
                {' '}• Unpaid EMIs/Bills due: <strong className="text-amber-300">{formatMoney(smartSuggestionsData.unpaidCommitments, displayCurrency)}</strong>
                {' '}• True free surplus:{' '}
                <strong className={smartSuggestionsData.freeSurplus >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {formatMoney(smartSuggestionsData.freeSurplus, displayCurrency)}
                </strong>
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {smartSuggestionsData.suggestions.map((s) => {
            const toneStyles = {
              emerald: 'border-emerald-500/25 bg-emerald-950/15',
              violet: 'border-violet-500/25 bg-violet-950/15',
              sky: 'border-sky-500/25 bg-sky-950/15',
              amber: 'border-amber-500/25 bg-amber-950/15',
              rose: 'border-rose-500/25 bg-rose-950/15',
            }[s.tone];
            const badgeStyles = {
              emerald: 'bg-emerald-500/20 text-emerald-300',
              violet: 'bg-violet-500/20 text-violet-300',
              sky: 'bg-sky-500/20 text-sky-300',
              amber: 'bg-amber-500/20 text-amber-300',
              rose: 'bg-rose-500/20 text-rose-300',
            }[s.tone];

            return (
              <div
                key={s.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${toneStyles}`}
              >
                <div>
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${badgeStyles}`}>
                    {s.badge}
                  </span>
                  <h3 className="mt-2 text-sm font-semibold text-white">{s.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">{s.detail}</p>
                </div>
                {s.actionTab && s.actionLabel && (
                  <button
                    onClick={() => onNavigate(s.actionTab!)}
                    className="mt-3 self-start text-xs font-semibold text-white underline decoration-slate-600 underline-offset-4 hover:decoration-white"
                  >
                    {s.actionLabel} →
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Active EMI Loans Snapshot (Right in Overview) */}
      {state.emis.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-violet-400" />
                <h2 className="text-base font-semibold text-white">Active EMIs & Reducing Balance</h2>
              </div>
              <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-medium text-violet-300">
                Monthly Outflow:{' '}
                {formatMoney(
                  state.emis.reduce((sum, l) => {
                    const s = calculateEmiSummary(l);
                    return sum + toDisplay(s.currentMonthlyOutflow, l.currency);
                  }, 0),
                  displayCurrency
                )}
              </span>
            </div>
            <button
              onClick={() => onNavigate('emi')}
              className="text-xs font-medium text-violet-400 hover:text-violet-300"
            >
              Manage EMIs, Pre-EMI & Extra Pay →
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.emis.map((loan) => {
              const summary = calculateEmiSummary(loan);
              const progressPct = Math.min(
                100,
                Math.round(((loan.principal - summary.remainingPrincipal) / Math.max(1, loan.principal)) * 100)
              );
              const isDone = summary.remainingPrincipal <= 0.01;
              const inPreEmi = isLoanCurrentlyInPreEmi(loan);
              return (
                <div
                  key={loan.id}
                  className="rounded-xl border border-white/10 bg-[#0B0B0C]/75 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-white">{loan.name}</h3>
                        {inPreEmi && !isDone && (
                          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            Pre-EMI
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400">
                        Principal: {formatMoney(loan.principal, loan.currency)} • {loan.annualRate}% p.a. •{' '}
                        {loan.paidMonths}/{summary.totalEffectiveMonths} EMIs paid
                      </p>
                    </div>
                    {inPreEmi && !isDone ? (
                      <button
                        onClick={() => onPayPreEmi(loan.id)}
                        className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
                      >
                        Pay Pre-EMI
                      </button>
                    ) : (
                      <button
                        onClick={() => onPayEmi(loan.id)}
                        disabled={isDone}
                        className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isDone ? 'Paid Off' : 'Pay Monthly EMI'}
                      </button>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#131316]/90 p-2.5 text-xs">
                    <div>
                      <span className="block text-zinc-400">
                        {inPreEmi ? 'Monthly Pre-EMI' : 'Monthly EMI'}
                      </span>
                      <span className="font-semibold text-white">
                        {formatMoney(
                          inPreEmi ? summary.monthlyPreEmi : summary.monthlyEmi,
                          loan.currency
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="block text-zinc-400">Total Payable</span>
                      <span className="font-semibold text-zinc-200">
                        {formatMoney(summary.totalPayable, loan.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-zinc-400">Remaining Bal.</span>
                      <span className="font-semibold text-amber-400">
                        {formatMoney(summary.remainingPrincipal, loan.currency)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>Principal Paid Off</span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Grid: Expenses List (left 2 cols) + Category & Goals (right 1 col) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Expenses List in Overview */}
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Expenses List</h2>
              <p className="text-xs text-zinc-400">
                Filter by monthly or any needed time range
              </p>
            </div>
            <button
              onClick={() => setShowQuickAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C6F432] px-3.5 py-2 text-xs font-bold text-[#0B0B0C] transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          </div>

          {/* Quick Add Expense Form */}
          {showQuickAdd && (
            <form
              onSubmit={handleQuickAdd}
              className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-emerald-500/30 bg-[#0B0B0C]/80 p-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <input
                type="text"
                placeholder="What did you spend on?"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="rounded-lg border border-white/15 bg-[#131316] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="w-full rounded-lg border border-white/15 bg-[#131316] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="rounded-lg border border-white/15 bg-[#131316] px-2.5 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="EUR">EUR (€)</option>
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="rounded-lg border border-white/15 bg-[#131316] px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#131316] px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#131316] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickAdd(false)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#C6F432] px-4 py-2 text-xs font-bold text-[#0B0B0C] hover:brightness-110"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Time & Category Filters */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(
              [
                ['month', 'This Month'],
                ['30days', 'Last 30 Days'],
                ['all', 'All Time'],
                ['custom', 'Needed Time'],
              ] as [TimeRange, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTimeRange(key)}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  timeRange === key
                    ? 'bg-[#C6F432]/15 text-[#C6F432] ring-1 ring-[#C6F432]/40'
                    : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {key === 'custom' && <Calendar className="h-3.5 w-3.5" />}
                {label}
              </button>
            ))}

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-36 rounded-lg border border-white/15 bg-[#0B0B0C] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="relative flex items-center">
                <Filter className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#0B0B0C] py-1.5 pl-8 pr-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="ALL">All Categories</option>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {timeRange === 'custom' && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0B0B0C]/65 p-3 text-xs">
              <span className="font-medium text-zinc-300">Needed Time Range:</span>
              <label className="flex items-center gap-1.5 text-zinc-400">
                From
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="rounded border border-white/15 bg-[#131316] px-2 py-1 text-white"
                />
              </label>
              <label className="flex items-center gap-1.5 text-zinc-400">
                To
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="rounded border border-white/15 bg-[#131316] px-2 py-1 text-white"
                />
              </label>
            </div>
          )}

          {/* Expenses Cards (Mobile) + Table (Desktop) */}
          <div className="mt-4">
            {filteredExpenses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 py-10 text-center text-sm text-zinc-500">
                No expenses found for this period. Click "Add Expense" to record one.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="space-y-2.5 sm:hidden">
                  {filteredExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0B0C]/75 p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{exp.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                          <span>{exp.date}</span>
                          <span>•</span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">
                            {exp.category}
                          </span>
                        </div>
                        {exp.notes && (
                          <div className="mt-1 truncate text-xs text-zinc-500">{exp.notes}</div>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold text-white">
                          {formatMoney(exp.amount, exp.currency)}
                        </div>
                        {exp.currency !== displayCurrency && (
                          <div className="text-[11px] text-zinc-500">
                            ≈ {formatMoney(toDisplay(exp.amount, exp.currency), displayCurrency)}
                          </div>
                        )}
                        <div className="mt-1.5 flex justify-end gap-1">
                          <button
                            onClick={() => startEditExpense(exp)}
                            title="Edit expense"
                            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteExpense(exp.id)}
                            title="Delete expense"
                            className="rounded-lg p-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-xs uppercase text-zinc-400">
                        <th className="pb-2.5 font-medium">Date</th>
                        <th className="pb-2.5 font-medium">Expense</th>
                        <th className="pb-2.5 font-medium">Category</th>
                        <th className="pb-2.5 text-right font-medium">Amount</th>
                        <th className="pb-2.5 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredExpenses.map((exp) => (
                        <tr key={exp.id} className="group hover:bg-white/[0.03]">
                          <td className="py-3 text-xs text-zinc-400">{exp.date}</td>
                          <td className="py-3">
                            <div className="font-medium text-slate-100">{exp.title}</div>
                            {exp.notes && (
                              <div className="text-xs text-zinc-500">{exp.notes}</div>
                            )}
                          </td>
                          <td className="py-3">
                            <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-zinc-300">
                              {exp.category}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <div className="font-semibold text-white">
                              {formatMoney(exp.amount, exp.currency)}
                            </div>
                            {exp.currency !== displayCurrency && (
                              <div className="text-[11px] text-zinc-500">
                                ≈ {formatMoney(toDisplay(exp.amount, exp.currency), displayCurrency)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => startEditExpense(exp)}
                                title="Edit expense"
                                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => onDeleteExpense(exp.id)}
                                title="Delete expense"
                                className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Filtered Total Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B0B0C]/80 px-4 py-3">
            <div className="text-xs text-zinc-400">
              Showing <span className="font-semibold text-white">{filteredExpenses.length}</span>{' '}
              expenses
              {(filteredEurRaw > 0 || filteredInrRaw > 0) && (
                <span className="ml-2 text-zinc-500">
                  ({filteredEurRaw > 0 ? formatMoney(filteredEurRaw, 'EUR') : ''}
                  {filteredEurRaw > 0 && filteredInrRaw > 0 ? ' + ' : ''}
                  {filteredInrRaw > 0 ? formatMoney(filteredInrRaw, 'INR') : ''})
                </span>
              )}
            </div>
            <div className="text-sm font-bold text-white">
              Total: <span className="text-rose-400">{formatMoney(filteredTotalDisplay, displayCurrency)}</span>
            </div>
          </div>
        </div>

        {/* Right Column: Category Spending + Savings Destinations Preview */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Monthly Category Limits</h2>
              </div>
              <button
                onClick={() => onNavigate('salary')}
                className="text-xs text-emerald-400 hover:text-emerald-300"
              >
                Adjust
              </button>
            </div>
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-zinc-500">No spending recorded this month yet.</p>
            ) : (
              <div className="space-y-4">
                {/* Category Donut Chart */}
                {(() => {
                  const totalCat = categoryBreakdown.reduce((s, c) => s + c.spent, 0);
                  if (totalCat <= 0) return null;
                  const radius = 36;
                  const circumference = 2 * Math.PI * radius;
                  let offset = 0;
                  return (
                    <div className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#0B0B0C]/65 p-3">
                      <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 -rotate-90">
                        {categoryBreakdown.map((item, i) => {
                          const frac = item.spent / totalCat;
                          const dash = frac * circumference;
                          const seg = (
                            <circle
                              key={item.category}
                              cx="50"
                              cy="50"
                              r={radius}
                              fill="transparent"
                              stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                              strokeWidth="14"
                              strokeDasharray={`${dash} ${circumference - dash}`}
                              strokeDashoffset={-offset}
                            />
                          );
                          offset += dash;
                          return seg;
                        })}
                      </svg>
                      <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                        {categoryBreakdown.slice(0, 4).map((item, i) => (
                          <div key={item.category} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 truncate text-zinc-300">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                              />
                              {item.category}
                            </span>
                            <span className="shrink-0 font-semibold text-white">
                              {Math.round((item.spent / totalCat) * 100)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-3">
                  {categoryBreakdown.map(({ category: cat, spent, limit }) => {
                    const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
                    const over = limit > 0 && spent > limit;
                    return (
                      <div key={cat}>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-zinc-300">{cat}</span>
                          <span className={over ? 'font-semibold text-rose-400' : 'text-zinc-400'}>
                            {formatMoney(spent, displayCurrency)}
                            {limit > 0 ? ` / ${formatMoney(limit, displayCurrency)}` : ''}
                          </span>
                        </div>
                        {limit > 0 && (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full rounded-full ${
                                over
                                  ? 'bg-rose-500'
                                  : pct > 80
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PiggyBank className="h-4 w-4 text-amber-400" />
                <h2 className="text-base font-semibold text-white">Savings Destinations</h2>
              </div>
              <button
                onClick={() => onNavigate('savings')}
                className="text-xs text-amber-400 hover:text-amber-300"
              >
                Manage →
              </button>
            </div>
            <div className="space-y-3">
              {state.savingsGoals.slice(0, 3).map((goal) => {
                const saved = getGoalSavedInTargetCurrency(goal, eurToInrRate);
                const pct = Math.min(100, Math.round((saved / Math.max(1, goal.targetAmount)) * 100));
                return (
                  <div key={goal.id} className="rounded-xl border border-white/10 bg-[#0B0B0C]/65 p-3">
                    <div className="flex justify-between text-xs font-medium text-white">
                      <span>{goal.name}</span>
                      <span className="text-emerald-400">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] text-zinc-400">
                      <span>{formatMoney(saved, goal.targetCurrency)}</span>
                      <span>Goal: {formatMoney(goal.targetAmount, goal.targetCurrency)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
