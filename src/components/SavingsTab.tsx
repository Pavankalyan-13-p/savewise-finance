import React, { useState } from 'react';
import { CheckCircle2, Pencil, PiggyBank, Plus, Target, Trash2 } from 'lucide-react';
import type { Currency, SavingsGoal } from '../types';
import {
  convertCurrency,
  formatMoney,
  getGoalSavedInTargetCurrency,
} from '../utils/finance';

interface SavingsTabProps {
  goals: SavingsGoal[];
  displayCurrency: Currency;
  eurToInrRate: number;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onEditGoal: (
    goalId: string,
    updates: Partial<Pick<SavingsGoal, 'name' | 'targetAmount' | 'targetCurrency' | 'deadline' | 'notes'>>
  ) => void;
  onDepositGoal: (goalId: string, amount: number, currency: Currency) => void;
  onToggleComplete: (goalId: string) => void;
  onDeleteGoal: (goalId: string) => void;
}

export const SavingsTab: React.FC<SavingsTabProps> = ({
  goals,
  displayCurrency,
  eurToInrRate,
  onAddGoal,
  onEditGoal,
  onDepositGoal,
  onToggleComplete,
  onDeleteGoal,
}) => {
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetCurrency, setTargetCurrency] = useState<Currency>('EUR');
  const [initialEur, setInitialEur] = useState('');
  const [initialInr, setInitialInr] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notes, setNotes] = useState('');

  // Per-goal deposit inputs
  const [depositAmount, setDepositAmount] = useState<Record<string, string>>({});
  const [depositCurrency, setDepositCurrency] = useState<Record<string, Currency>>({});

  // Inline edit goal state
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [editCurrency, setEditCurrency] = useState<Currency>('EUR');
  const [editDeadline, setEditDeadline] = useState('');

  const totalEur = goals.reduce((s, g) => s + g.savedEur, 0);
  const totalInr = goals.reduce((s, g) => s + g.savedInr, 0);
  const combinedTotalDisplay =
    convertCurrency(totalEur, 'EUR', displayCurrency, eurToInrRate) +
    convertCurrency(totalInr, 'INR', displayCurrency, eurToInrRate);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    if (!name.trim() || !Number.isFinite(target) || target <= 0) return;

    onAddGoal({
      name: name.trim(),
      targetAmount: target,
      targetCurrency,
      savedEur: parseFloat(initialEur) || 0,
      savedInr: parseFloat(initialInr) || 0,
      deadline: deadline || undefined,
      notes: notes.trim() || undefined,
      completed: false,
    });
    setName('');
    setTargetAmount('');
    setInitialEur('');
    setInitialInr('');
    setDeadline('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Combined Savings Summary Banner */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/20 p-5 sm:grid-cols-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-amber-300">
            Combined Savings Total
          </span>
          <div className="mt-1 text-2xl font-bold text-white">
            {formatMoney(combinedTotalDisplay, displayCurrency)}
          </div>
          <p className="text-xs text-slate-400">Rate: 1 EUR = ₹{eurToInrRate}</p>
        </div>
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Saved in Euros (€)
          </span>
          <div className="mt-1 text-xl font-bold text-sky-400">
            {formatMoney(totalEur, 'EUR')}
          </div>
        </div>
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Saved in Indian Rupees (₹)
          </span>
          <div className="mt-1 text-xl font-bold text-emerald-400">
            {formatMoney(totalInr, 'INR')}
          </div>
        </div>
      </div>

      {/* Create New Savings Destination */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
      >
        <div className="mb-4 flex items-center gap-2">
          <Target className="h-5 w-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">New Savings Destination / Target</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs text-slate-400">Destination Name</label>
            <input
              type="text"
              placeholder="e.g., Emergency Fund, Trip to India, New Laptop"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Target Amount</label>
            <div className="flex gap-2">
              <input
                type="number"
                step="any"
                min="1"
                placeholder="5000"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <select
                value={targetCurrency}
                onChange={(e) => setTargetCurrency(e.target.value as Currency)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
              >
                <option value="EUR">EUR</option>
                <option value="INR">INR</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Target Date (Optional)</label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Starting EUR (€)</label>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0"
              value={initialEur}
              onChange={(e) => setInitialEur(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Starting INR (₹)</label>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0"
              value={initialInr}
              onChange={(e) => setInitialInr(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs text-slate-400">Notes (Optional)</label>
            <input
              type="text"
              placeholder="e.g., Combining EU savings + Indian bank FD"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          Create Savings Destination
        </button>
      </form>

      {/* Goals Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {goals.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-800 py-12 text-center text-sm text-slate-500">
            No savings destinations yet. Create one above!
          </div>
        ) : (
          goals.map((goal) => {
            const savedTarget = getGoalSavedInTargetCurrency(goal, eurToInrRate);
            const pct = Math.min(100, Math.round((savedTarget / Math.max(1, goal.targetAmount)) * 100));
            const remaining = Math.max(0, goal.targetAmount - savedTarget);
            const isComplete = goal.completed || pct >= 100;
            const depCur = depositCurrency[goal.id] ?? goal.targetCurrency;

            return (
              <div
                key={goal.id}
                className={`rounded-2xl border p-5 transition ${
                  isComplete
                    ? 'border-emerald-500/40 bg-emerald-950/15'
                    : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <PiggyBank className="h-5 w-5 text-amber-400" />
                      <h3 className="text-lg font-bold text-white">{goal.name}</h3>
                    </div>
                    {goal.notes && <p className="mt-0.5 text-xs text-slate-400">{goal.notes}</p>}
                    {goal.deadline && (
                      <p className="mt-0.5 text-[11px] text-slate-500">Target date: {goal.deadline}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setEditingGoalId(editingGoalId === goal.id ? null : goal.id);
                        setEditName(goal.name);
                        setEditTarget(String(goal.targetAmount));
                        setEditCurrency(goal.targetCurrency);
                        setEditDeadline(goal.deadline || '');
                      }}
                      title="Edit target"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onToggleComplete(goal.id)}
                      title={isComplete ? 'Completed' : 'Mark destination complete'}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        isComplete
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isComplete ? 'Completed' : 'Complete'}
                    </button>
                    <button
                      onClick={() => onDeleteGoal(goal.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {editingGoalId === goal.id && (
                  <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-amber-500/30 bg-slate-950/80 p-3 text-xs sm:grid-cols-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Target name"
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="any"
                        min="1"
                        value={editTarget}
                        onChange={(e) => setEditTarget(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                      />
                      <select
                        value={editCurrency}
                        onChange={(e) => setEditCurrency(e.target.value as Currency)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                      >
                        <option value="EUR">EUR</option>
                        <option value="INR">INR</option>
                      </select>
                    </div>
                    <input
                      type="date"
                      value={editDeadline}
                      onChange={(e) => setEditDeadline(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingGoalId(null)}
                        className="rounded-lg border border-slate-700 px-3 py-1 text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const t = parseFloat(editTarget);
                          if (editName.trim() && Number.isFinite(t) && t > 0) {
                            onEditGoal(goal.id, {
                              name: editName.trim(),
                              targetAmount: t,
                              targetCurrency: editCurrency,
                              deadline: editDeadline || undefined,
                            });
                            setEditingGoalId(null);
                          }
                        }}
                        className="rounded-lg bg-amber-500 px-3 py-1 font-semibold text-slate-950"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="text-xl font-bold text-white">
                      {formatMoney(savedTarget, goal.targetCurrency)}
                    </span>
                    <span className="text-xs text-slate-400">
                      of {formatMoney(goal.targetAmount, goal.targetCurrency)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isComplete
                          ? 'bg-emerald-400'
                          : 'bg-gradient-to-r from-amber-500 to-emerald-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
                    <span>
                      Breakdown: <strong className="text-sky-300">{formatMoney(goal.savedEur, 'EUR')}</strong> +{' '}
                      <strong className="text-emerald-300">{formatMoney(goal.savedInr, 'INR')}</strong>
                    </span>
                    {!isComplete && (
                      <span>Remaining: {formatMoney(remaining, goal.targetCurrency)}</span>
                    )}
                  </div>
                </div>

                {/* Add Money to Goal */}
                <div className="mt-4 flex gap-2 border-t border-slate-800 pt-4">
                  <input
                    type="number"
                    step="any"
                    min="1"
                    placeholder="Add amount..."
                    value={depositAmount[goal.id] || ''}
                    onChange={(e) =>
                      setDepositAmount((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <select
                    value={depCur}
                    onChange={(e) =>
                      setDepositCurrency((prev) => ({
                        ...prev,
                        [goal.id]: e.target.value as Currency,
                      }))
                    }
                    className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const amt = parseFloat(depositAmount[goal.id] || '0');
                      if (amt > 0) {
                        onDepositGoal(goal.id, amt, depCur);
                        setDepositAmount((prev) => ({ ...prev, [goal.id]: '' }));
                      }
                    }}
                    className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    + Deposit
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
