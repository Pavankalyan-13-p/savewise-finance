import React, { useState } from 'react';
import { Plus, Repeat, Sliders, Trash2, Wallet } from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../types';
import type {
  AppState,
  BudgetAllocation,
  Currency,
  ExpenseCategory,
  IncomeEntry,
  RecurringBill,
} from '../types';
import {
  convertCurrency,
  formatMoney,
  getCurrentMonthPrefix,
  getTodayISO,
} from '../utils/finance';

interface SalaryBudgetTabProps {
  state: AppState;
  onUpdateSalary: (amount: number, currency: Currency) => void;
  onAddIncome: (income: Omit<IncomeEntry, 'id'>) => void;
  onDeleteIncome: (id: string) => void;
  onUpsertBudget: (budget: BudgetAllocation) => void;
  onAddRecurring: (bill: Omit<RecurringBill, 'id'>) => void;
  onLogRecurring: (bill: RecurringBill) => void;
  onDeleteRecurring: (id: string) => void;
}

export const SalaryBudgetTab: React.FC<SalaryBudgetTabProps> = ({
  state,
  onUpdateSalary,
  onAddIncome,
  onDeleteIncome,
  onUpsertBudget,
  onAddRecurring,
  onLogRecurring,
  onDeleteRecurring,
}) => {
  const { displayCurrency, eurToInrRate } = state;
  const currentMonth = getCurrentMonthPrefix();

  const [salaryAmt, setSalaryAmt] = useState(String(state.monthlySalaryAmount));
  const [salaryCur, setSalaryCur] = useState<Currency>(state.monthlySalaryCurrency);

  const [incTitle, setIncTitle] = useState('');
  const [incAmt, setIncAmt] = useState('');
  const [incCur, setIncCur] = useState<Currency>(displayCurrency);
  const [incDate, setIncDate] = useState(getTodayISO());

  const [budgetCat, setBudgetCat] = useState<ExpenseCategory>('Food & Dining');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [budgetCur, setBudgetCur] = useState<Currency>(displayCurrency);

  const [recTitle, setRecTitle] = useState('');
  const [recAmt, setRecAmt] = useState('');
  const [recCur, setRecCur] = useState<Currency>(displayCurrency);
  const [recCat, setRecCat] = useState<ExpenseCategory>('Bills & Utilities');
  const [recDay, setRecDay] = useState('1');

  const toDisplay = (amt: number, cur: Currency) =>
    convertCurrency(amt, cur, displayCurrency, eurToInrRate);

  const handleSaveSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(salaryAmt);
    if (Number.isFinite(num) && num >= 0) {
      onUpdateSalary(num, salaryCur);
    }
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(incAmt);
    if (!incTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    onAddIncome({
      title: incTitle.trim(),
      amount: num,
      currency: incCur,
      date: incDate,
    });
    setIncTitle('');
    setIncAmt('');
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(budgetLimit);
    if (!Number.isFinite(num) || num < 0) return;
    onUpsertBudget({
      category: budgetCat,
      monthlyLimit: num,
      currency: budgetCur,
    });
    setBudgetLimit('');
  };

  const handleAddRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(recAmt);
    const day = Math.min(28, Math.max(1, parseInt(recDay, 10) || 1));
    if (!recTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    onAddRecurring({
      title: recTitle.trim(),
      amount: num,
      currency: recCur,
      category: recCat,
      dayOfMonth: day,
      active: true,
    });
    setRecTitle('');
    setRecAmt('');
  };

  const totalBudgetDisplay = state.budgets.reduce(
    (s, b) => s + toDisplay(b.monthlyLimit, b.currency),
    0
  );
  const salaryDisplay = toDisplay(state.monthlySalaryAmount, state.monthlySalaryCurrency);

  return (
    <div className="space-y-6">
      {/* Monthly Salary & Extra Income */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
          <div className="mb-4 flex items-center gap-2">
            <Wallet className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-semibold text-white">Base Monthly Salary Control</h2>
          </div>
          <form onSubmit={handleSaveSalary} className="flex flex-wrap items-end gap-3">
            <div className="flex-1">
              <label className="mb-1 block text-xs text-zinc-400">Monthly Salary Amount</label>
              <input
                type="number"
                step="any"
                min="0"
                value={salaryAmt}
                onChange={(e) => setSalaryAmt(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B0B0C] px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Currency</label>
              <select
                value={salaryCur}
                onChange={(e) => setSalaryCur(e.target.value as Currency)}
                className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="EUR">EUR (€)</option>
                <option value="INR">INR (₹)</option>
              </select>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110"
            >
              Update Salary
            </button>
          </form>

          <div className="mt-4 rounded-xl border border-white/10 bg-[#0B0B0C]/75 p-3 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Allocated to Category Budgets:</span>
              <span className="font-semibold text-white">
                {formatMoney(totalBudgetDisplay, displayCurrency)}
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Unallocated Salary (Available for Savings):</span>
              <span
                className={`font-semibold ${
                  salaryDisplay - totalBudgetDisplay >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatMoney(salaryDisplay - totalBudgetDisplay, displayCurrency)}
              </span>
            </div>
          </div>
        </div>

        {/* Income Log */}
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
          <h2 className="mb-3 text-lg font-semibold text-white">Log Salary / Extra Income</h2>
          <form onSubmit={handleAddIncome} className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <input
              type="text"
              placeholder="Source (e.g., Bonus)"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              required
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-white placeholder-slate-500 sm:col-span-2"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                step="any"
                min="1"
                placeholder="Amount"
                value={incAmt}
                onChange={(e) => setIncAmt(e.target.value)}
                required
                className="w-full rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-white placeholder-slate-500"
              />
              <select
                value={incCur}
                onChange={(e) => setIncCur(e.target.value as Currency)}
                className="rounded-xl border border-white/15 bg-[#0B0B0C] px-2 py-2 text-xs text-white"
              >
                <option value="EUR">EUR</option>
                <option value="INR">INR</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
            <input
              type="date"
              value={incDate}
              onChange={(e) => setIncDate(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-zinc-300 sm:col-span-2"
            />
          </form>

          <div className="mt-4 max-h-44 space-y-2 overflow-y-auto">
            {state.incomes.map((inc) => (
              <div
                key={inc.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0B0C]/65 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium text-white">{inc.title}</span>
                  <span className="ml-2 text-zinc-500">{inc.date}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-emerald-400">
                    +{formatMoney(inc.amount, inc.currency)}
                  </span>
                  <button
                    onClick={() => onDeleteIncome(inc.id)}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category Budgets + Recurring Bills */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Adjust Category Budgets */}
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
          <div className="mb-4 flex items-center gap-2">
            <Sliders className="h-5 w-5 text-sky-400" />
            <h2 className="text-lg font-semibold text-white">Adjust Category Limits</h2>
          </div>

          <form onSubmit={handleSaveBudget} className="mb-4 flex flex-wrap gap-2">
            <select
              value={budgetCat}
              onChange={(e) => setBudgetCat(e.target.value as ExpenseCategory)}
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-white"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="Monthly limit"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              required
              className="w-32 rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-white"
            />
            <select
              value={budgetCur}
              onChange={(e) => setBudgetCur(e.target.value as Currency)}
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-2.5 py-2 text-xs text-white"
            >
              <option value="EUR">EUR</option>
              <option value="INR">INR</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Set Limit
            </button>
          </form>

          <div className="space-y-2.5">
            {state.budgets.map((b) => {
              const spent = state.expenses
                .filter((e) => e.date.startsWith(currentMonth) && e.category === b.category)
                .reduce((s, e) => s + convertCurrency(e.amount, e.currency, b.currency, eurToInrRate), 0);
              const pct = b.monthlyLimit > 0 ? Math.min(100, Math.round((spent / b.monthlyLimit) * 100)) : 0;
              return (
                <div key={b.category} className="rounded-xl border border-white/10 bg-[#0B0B0C]/65 p-3">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-white">{b.category}</span>
                    <span className="text-zinc-300">
                      {formatMoney(spent, b.currency)} / {formatMoney(b.monthlyLimit, b.currency)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full ${
                        spent > b.monthlyLimit ? 'bg-rose-500' : 'bg-sky-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recurring Monthly Bills */}
        <div className="rounded-2xl border border-white/10 bg-[#131316] animate-reveal p-5">
          <div className="mb-4 flex items-center gap-2">
            <Repeat className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-white">Recurring Monthly Bills</h2>
          </div>

          <form onSubmit={handleAddRecurring} className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <input
              type="text"
              placeholder="Bill name"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              required
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-white sm:col-span-2"
            />
            <input
              type="number"
              step="any"
              min="1"
              placeholder="Amount"
              value={recAmt}
              onChange={(e) => setRecAmt(e.target.value)}
              required
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-white"
            />
            <select
              value={recCur}
              onChange={(e) => setRecCur(e.target.value as Currency)}
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-2 py-2 text-xs text-white"
            >
              <option value="EUR">EUR</option>
              <option value="INR">INR</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              Add Bill
            </button>
            <select
              value={recCat}
              onChange={(e) => setRecCat(e.target.value as ExpenseCategory)}
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-zinc-300 sm:col-span-3"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              max="28"
              placeholder="Day (1-28)"
              value={recDay}
              onChange={(e) => setRecDay(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-zinc-300 sm:col-span-2"
            />
          </form>

          <div className="space-y-2">
            {state.recurringBills.map((bill) => (
              <div
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B0B0C]/65 px-3 py-2.5 text-xs"
              >
                <div>
                  <div className="font-medium text-white">{bill.title}</div>
                  <div className="text-zinc-400">
                    {formatMoney(bill.amount, bill.currency)} • Day {bill.dayOfMonth} • {bill.category}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onLogRecurring(bill)}
                    className="rounded-lg bg-emerald-600/20 px-2.5 py-1 font-semibold text-emerald-300 hover:bg-emerald-600/30"
                  >
                    Log This Month
                  </button>
                  <button
                    onClick={() => onDeleteRecurring(bill.id)}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
