import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Flame,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Currency, EmiLoan } from '../types';
import {
  calculateEmiSummary,
  convertCurrency,
  formatMoney,
  getTodayISO,
  isLoanCurrentlyInPreEmi,
} from '../utils/finance';

interface EmiTabProps {
  emis: EmiLoan[];
  displayCurrency: Currency;
  eurToInrRate: number;
  onAddEmi: (loan: Omit<EmiLoan, 'id'>) => void;
  onPayEmi: (emiId: string) => void;
  onPayPreEmi: (emiId: string) => void;
  onTogglePreEmi: (emiId: string) => void;
  onUpdatePreEmiSettings: (
    emiId: string,
    updates: {
      preEmiAmount?: number;
      mainEmiAmount?: number;
      preEmiStartDate?: string;
      preEmiEndDate?: string;
      emiStartDate?: string;
    }
  ) => void;
  onSetEmiRowPaid: (
    emiId: string,
    isPreEmiRow: boolean,
    monthNum: number,
    currentlyPaid: boolean
  ) => void;
  onSyncEmiPastMonths: (emiId: string) => void;
  onPrepayEmi: (emiId: string, amount: number, notes?: string) => void;
  onDeleteExtraPayment: (emiId: string, paymentId: string) => void;
  onDeleteEmi: (emiId: string) => void;
}

export const EmiTab: React.FC<EmiTabProps> = ({
  emis,
  displayCurrency,
  eurToInrRate,
  onAddEmi,
  onPayEmi,
  onPayPreEmi,
  onTogglePreEmi,
  onUpdatePreEmiSettings,
  onSetEmiRowPaid,
  onSyncEmiPastMonths,
  onPrepayEmi,
  onDeleteExtraPayment,
  onDeleteEmi,
}) => {
  const [name, setName] = useState('');
  const [principal, setPrincipal] = useState('400000');
  const [annualRate, setAnnualRate] = useState('12');
  const [tenureMonths, setTenureMonths] = useState('24');
  const [currency, setCurrency] = useState<Currency>('INR');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [isPreEmi, setIsPreEmi] = useState(false);
  const [preEmiAmount, setPreEmiAmount] = useState('');
  const [mainEmiAmount, setMainEmiAmount] = useState('');
  const [preEmiStartDate, setPreEmiStartDate] = useState('');
  const [preEmiEndDate, setPreEmiEndDate] = useState('');
  const [emiStartDate, setEmiStartDate] = useState('');

  const [expandedId, setExpandedId] = useState<string | null>(emis[0]?.id ?? null);
  const [prepayInputs, setPrepayInputs] = useState<Record<string, string>>({});
  const [prepayNotes, setPrepayNotes] = useState<Record<string, string>>({});

  // Monthly outflow summary across all loans (Normal EMIs vs Pre-EMIs)
  const monthlySummary = useMemo(() => {
    let normalDisplay = 0;
    let preEmiDisplay = 0;
    let normalInr = 0;
    let normalEur = 0;
    let preInr = 0;
    let preEur = 0;

    for (const loan of emis) {
      const s = calculateEmiSummary(loan);
      if (s.remainingPrincipal <= 0.01) continue;
      if (isLoanCurrentlyInPreEmi(loan)) {
        preEmiDisplay += convertCurrency(s.monthlyPreEmi, loan.currency, displayCurrency, eurToInrRate);
        if (loan.currency === 'INR') preInr += s.monthlyPreEmi;
        else preEur += s.monthlyPreEmi;
      } else {
        normalDisplay += convertCurrency(s.monthlyEmi, loan.currency, displayCurrency, eurToInrRate);
        if (loan.currency === 'INR') normalInr += s.monthlyEmi;
        else normalEur += s.monthlyEmi;
      }
    }

    return {
      normalDisplay,
      preEmiDisplay,
      totalDisplay: normalDisplay + preEmiDisplay,
      normalInr,
      normalEur,
      preInr,
      preEur,
    };
  }, [emis, displayCurrency, eurToInrRate]);

  // Live preview of the loan being configured
  const preview = useMemo(() => {
    const p = parseFloat(principal) || 0;
    const r = parseFloat(annualRate) || 0;
    const t = parseInt(tenureMonths, 10) || 1;
    const preAmt = parseFloat(preEmiAmount) || 0;
    const mainAmt = parseFloat(mainEmiAmount) || 0;
    return calculateEmiSummary({
      id: 'preview',
      name: name || 'Preview',
      principal: p,
      annualRate: r,
      tenureMonths: t,
      currency,
      startDate,
      paidMonths: 0,
      extraPrepaid: 0,
      isPreEmi,
      preEmiAmount: preAmt > 0 ? preAmt : undefined,
      mainEmiAmount: mainAmt > 0 ? mainAmt : undefined,
      preEmiStartDate: preEmiStartDate || undefined,
      preEmiEndDate: preEmiEndDate || undefined,
      emiStartDate: emiStartDate || undefined,
    });
  }, [name, principal, annualRate, tenureMonths, currency, startDate, isPreEmi, preEmiAmount, mainEmiAmount, preEmiStartDate, preEmiEndDate, emiStartDate]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseFloat(principal);
    const r = parseFloat(annualRate);
    const t = parseInt(tenureMonths, 10);
    const preAmt = parseFloat(preEmiAmount);
    const mainAmt = parseFloat(mainEmiAmount);
    if (!name.trim() || !Number.isFinite(p) || p <= 0 || !Number.isFinite(t) || t <= 0) return;

    onAddEmi({
      name: name.trim(),
      principal: p,
      annualRate: Number.isFinite(r) && r >= 0 ? r : 0,
      tenureMonths: t,
      currency,
      startDate,
      paidMonths: 0,
      extraPrepaid: 0,
      extraPayments: [],
      isPreEmi,
      preEmiAmount: Number.isFinite(preAmt) && preAmt > 0 ? preAmt : undefined,
      mainEmiAmount: Number.isFinite(mainAmt) && mainAmt > 0 ? mainAmt : undefined,
      preEmiPaidMonths: 0,
      preEmiStartDate: preEmiStartDate || undefined,
      preEmiEndDate: preEmiEndDate || undefined,
      emiStartDate: emiStartDate || undefined,
    });
    setName('');
    setPreEmiAmount('');
    setMainEmiAmount('');
    setPreEmiStartDate('');
    setPreEmiEndDate('');
    setEmiStartDate('');
    setIsPreEmi(false);
    setExpandedId(null);
  };

  return (
    <div className="space-y-6">
      {/* Monthly Normal EMI vs Pre-EMI Outflow Box */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-violet-500/25 bg-gradient-to-r from-slate-900 via-slate-900 to-violet-950/25 p-5 sm:grid-cols-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Normal EMIs / Month
          </span>
          <div className="mt-1 text-2xl font-bold text-white">
            {formatMoney(monthlySummary.normalDisplay, displayCurrency)}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {monthlySummary.normalInr > 0 ? formatMoney(monthlySummary.normalInr, 'INR') : ''}
            {monthlySummary.normalInr > 0 && monthlySummary.normalEur > 0 ? ' + ' : ''}
            {monthlySummary.normalEur > 0 ? formatMoney(monthlySummary.normalEur, 'EUR') : ''}
            {monthlySummary.normalInr === 0 && monthlySummary.normalEur === 0 ? 'None active' : ''}
          </p>
        </div>

        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-amber-300">
            Pre-EMIs / Month
          </span>
          <div className="mt-1 text-2xl font-bold text-amber-400">
            {formatMoney(monthlySummary.preEmiDisplay, displayCurrency)}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {monthlySummary.preInr > 0 ? formatMoney(monthlySummary.preInr, 'INR') : ''}
            {monthlySummary.preInr > 0 && monthlySummary.preEur > 0 ? ' + ' : ''}
            {monthlySummary.preEur > 0 ? formatMoney(monthlySummary.preEur, 'EUR') : ''}
            {monthlySummary.preInr === 0 && monthlySummary.preEur === 0 ? 'No active Pre-EMIs' : ''}
          </p>
        </div>

        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-violet-300">
            Total Monthly Loan Outflow
          </span>
          <div className="mt-1 text-2xl font-bold text-emerald-400">
            {formatMoney(monthlySummary.totalDisplay, displayCurrency)}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Combined Pre-EMI + Normal EMI per month
          </p>
        </div>
      </div>

      {/* Add New EMI Form + Live Calculator Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-2"
        >
          <div className="mb-4 flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-violet-400" />
            <h2 className="text-lg font-semibold text-white">Add Loan / EMI (Reducing Balance)</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-400">Loan Name</label>
              <input
                type="text"
                placeholder="e.g., 4 Lakhs Personal Loan, Home Loan, Car EMI"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Loan Principal Amount</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Annual Interest Rate (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={annualRate}
                onChange={(e) => setAnnualRate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Tenure (Months)</label>
              <input
                type="number"
                min="1"
                max="480"
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            {/* Pre-EMI Option Box */}
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-amber-200">
                  <input
                    type="checkbox"
                    checked={isPreEmi}
                    onChange={(e) => setIsPreEmi(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-amber-500"
                  />
                  Currently paying Pre-EMI (interest-only before main EMI starts)
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder={`Pre-EMI (e.g. 5000)`}
                    value={preEmiAmount}
                    onChange={(e) => setPreEmiAmount(e.target.value)}
                    className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder={`Main EMI (auto if blank)`}
                    value={mainEmiAmount}
                    onChange={(e) => setMainEmiAmount(e.target.value)}
                    className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                  <label className="flex items-center gap-1 text-[11px] text-slate-400">
                    Pre-EMI Start
                    <input
                      type="date"
                      value={preEmiStartDate}
                      onChange={(e) => setPreEmiStartDate(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-400">
                    Pre-EMI End
                    <input
                      type="date"
                      value={preEmiEndDate}
                      onChange={(e) => setPreEmiEndDate(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-400">
                    Main EMI Start
                    <input
                      type="date"
                      value={emiStartDate}
                      onChange={(e) => setEmiStartDate(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            Add EMI to Tracker
          </button>
        </form>

        {/* Live Calculation Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-violet-500/30 bg-gradient-to-br from-slate-900 to-violet-950/30 p-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              Live EMI Preview
            </span>
            <div className="mt-3 text-3xl font-bold text-white">
              {formatMoney(preview.monthlyEmi, currency)}
              <span className="text-sm font-normal text-slate-400"> / month</span>
            </div>
            <div className="mt-1 text-xs text-amber-300">
              Pre-EMI (interest-only): {formatMoney(preview.monthlyPreEmi, currency)} / month
            </div>
          </div>

          <div className="mt-6 space-y-2.5 border-t border-slate-800 pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Principal</span>
              <span className="font-medium text-white">
                {formatMoney(parseFloat(principal) || 0, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Total Interest</span>
              <span className="font-medium text-amber-400">
                {formatMoney(preview.totalInterest, currency)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2 text-base font-bold">
              <span className="text-slate-200">Total Payable</span>
              <span className="text-emerald-400">
                {formatMoney(preview.totalPayable, currency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Loans List */}
      <div className="space-y-5">
        {emis.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 py-12 text-center text-sm text-slate-500">
            No active loans or EMIs yet. Add one above to track your monthly reducing balance!
          </div>
        ) : (
          emis.map((loan) => {
            const summary = calculateEmiSummary(loan);
            const isExpanded = expandedId === loan.id;
            const isDone = summary.remainingPrincipal <= 0.01;
            const inPreEmi = isLoanCurrentlyInPreEmi(loan);
            const progressPct = Math.min(
              100,
              Math.round(((loan.principal - summary.remainingPrincipal) / Math.max(1, loan.principal)) * 100)
            );
            const extraList = loan.extraPayments || [];

            return (
              <div
                key={loan.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-white">{loan.name}</h3>
                      {inPreEmi && !isDone && (
                        <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                          Pre-EMI Phase
                        </span>
                      )}
                      {summary.monthsSaved > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          <Flame className="h-3.5 w-3.5" />
                          {summary.monthsSaved} mo faster • Saved {formatMoney(summary.interestSaved, loan.currency)}
                        </span>
                      )}
                      {isDone && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Paid Off
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Original Loan: {formatMoney(loan.principal, loan.currency)} • Rate:{' '}
                      {loan.annualRate}% p.a. • Effective Tenure: {summary.totalEffectiveMonths} mo (of {loan.tenureMonths}) • Paid:{' '}
                      <span className="font-semibold text-white">
                        {loan.paidMonths} / {summary.totalEffectiveMonths} EMIs
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isDone && (
                      inPreEmi ? (
                        <button
                          onClick={() => onPayPreEmi(loan.id)}
                          className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
                        >
                          Pay Pre-EMI ({formatMoney(summary.monthlyPreEmi, loan.currency)})
                        </button>
                      ) : (
                        <button
                          onClick={() => onPayEmi(loan.id)}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                        >
                          Pay Monthly EMI ({formatMoney(summary.monthlyEmi, loan.currency)})
                        </button>
                      )
                    )}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : loan.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                    >
                      {isExpanded ? (
                        <>
                          Hide Schedule <ChevronUp className="h-4 w-4" />
                        </>
                      ) : (
                        <>
                          Schedule <ChevronDown className="h-4 w-4" />
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => onDeleteEmi(loan.id)}
                      className="rounded-xl p-2 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                      title="Delete loan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Clear Summary Numbers under Total Amount */}
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:grid-cols-5">
                  <div>
                    <span className="text-[11px] uppercase text-slate-400">
                      {inPreEmi ? 'Active Pre-EMI' : 'Monthly EMI'}
                    </span>
                    <div className="mt-0.5 text-base font-bold text-white">
                      {formatMoney(
                        inPreEmi ? summary.monthlyPreEmi : summary.monthlyEmi,
                        loan.currency
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase text-slate-400">Total Payable</span>
                    <div className="mt-0.5 text-base font-bold text-slate-200">
                      {formatMoney(summary.totalPayable, loan.currency)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase text-slate-400">Remaining Principal</span>
                    <div className="mt-0.5 text-base font-bold text-amber-400">
                      {formatMoney(summary.remainingPrincipal, loan.currency)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase text-slate-400">Remaining Total</span>
                    <div className="mt-0.5 text-base font-bold text-violet-300">
                      {formatMoney(summary.remainingTotalPayable, loan.currency)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase text-slate-400">Extra Paid</span>
                    <div className="mt-0.5 text-base font-bold text-emerald-400">
                      {formatMoney(summary.totalExtraPrepaid, loan.currency)}
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>Loan Principal Paid Off</span>
                    <span className="font-semibold text-emerald-400">{progressPct}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Pre-EMI Box + Extra Amount Paid Box */}
                {!isDone && (
                  <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Pre-EMI Box */}
                    <div className="rounded-xl border border-amber-500/20 bg-slate-950/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                            Pre-EMI Box (Moratorium / Until EMI Start)
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-400">
                            Pre-EMIs paid: <strong className="text-white">{loan.preEmiPaidMonths || 0}</strong>
                            {loan.emiStartDate ? (
                              <> • Main EMI starts: <strong className="text-amber-200">{loan.emiStartDate}</strong></>
                            ) : null}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onTogglePreEmi(loan.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            loan.isPreEmi
                              ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                              : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {loan.isPreEmi ? 'Switch to Normal EMI' : 'Use Pre-EMI Mode'}
                        </button>
                      </div>

                      {/* Monthly Pre-EMI vs Monthly Interest Breakdown */}
                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-900/90 p-2.5 text-xs">
                        <div>
                          <span className="block text-[11px] text-slate-400">Paying Pre-EMI</span>
                          <span className="font-semibold text-amber-300">
                            {formatMoney(summary.monthlyPreEmi, loan.currency)}/mo
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-400">This Month Interest</span>
                          <span className="font-semibold text-white">
                            {formatMoney(summary.currentMonthlyInterest, loan.currency)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-400">Unpaid Int. Accruing</span>
                          <span
                            className={`font-semibold ${
                              summary.unpaidPreEmiInterest > 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {formatMoney(summary.unpaidPreEmiInterest, loan.currency)}/mo
                          </span>
                        </div>
                      </div>

                      {/* Edit Pre-EMI Amount, Pre-EMI Start/End & Main EMI Start Date */}
                      <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        <label className="flex items-center justify-between gap-2 text-slate-400">
                          <span>Pre-EMI (₹/€):</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="e.g. 5000"
                            value={loan.preEmiAmount ?? ''}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              onUpdatePreEmiSettings(loan.id, {
                                preEmiAmount: Number.isFinite(v) && v > 0 ? v : undefined,
                              });
                            }}
                            className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white focus:border-amber-500 focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-slate-400">
                          <span>Pre-EMI Start:</span>
                          <input
                            type="date"
                            value={loan.preEmiStartDate ?? ''}
                            onChange={(e) =>
                              onUpdatePreEmiSettings(loan.id, {
                                preEmiStartDate: e.target.value || undefined,
                              })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white focus:border-amber-500 focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-slate-400">
                          <span>Pre-EMI End:</span>
                          <input
                            type="date"
                            value={loan.preEmiEndDate ?? ''}
                            onChange={(e) =>
                              onUpdatePreEmiSettings(loan.id, {
                                preEmiEndDate: e.target.value || undefined,
                              })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white focus:border-amber-500 focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-slate-400">
                          <span>Main EMI Starts:</span>
                          <input
                            type="date"
                            value={loan.emiStartDate ?? ''}
                            onChange={(e) =>
                              onUpdatePreEmiSettings(loan.id, {
                                emiStartDate: e.target.value || undefined,
                              })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white focus:border-amber-500 focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-slate-400 sm:col-span-2">
                          <span>Main EMI Amount (auto if blank):</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder={`Auto (${formatMoney(summary.monthlyEmi, loan.currency)})`}
                            value={loan.mainEmiAmount ?? ''}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              onUpdatePreEmiSettings(loan.id, {
                                mainEmiAmount: Number.isFinite(v) && v > 0 ? v : undefined,
                              });
                            }}
                            className="w-36 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white focus:border-violet-500 focus:outline-none"
                          />
                        </label>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                          {loan.preEmiStartDate || loan.preEmiEndDate
                            ? `Pre-EMI window: ${loan.preEmiStartDate || '—'} → ${loan.preEmiEndDate || '—'}`
                            : 'Set Pre-EMI start & end dates above'}
                        </span>
                        <span>
                          After start: <strong className="text-slate-200">{formatMoney(summary.monthlyEmi, loan.currency)}/mo</strong>
                        </span>
                      </div>
                    </div>

                    {/* Extra Amount Paid Box */}
                    <div className="rounded-xl border border-emerald-500/20 bg-slate-950/60 p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          Add Extra Amount (Close Loan Faster)
                        </h4>
                        <span className="text-[11px] text-slate-400">
                          Reduces principal & recalculates EMI
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          placeholder={`Extra amount (${loan.currency})`}
                          value={prepayInputs[loan.id] || ''}
                          onChange={(e) =>
                            setPrepayInputs((prev) => ({ ...prev, [loan.id]: e.target.value }))
                          }
                          className="w-36 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Note (optional)"
                          value={prepayNotes[loan.id] || ''}
                          onChange={(e) =>
                            setPrepayNotes((prev) => ({ ...prev, [loan.id]: e.target.value }))
                          }
                          className="w-32 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = parseFloat(prepayInputs[loan.id] || '0');
                            if (val > 0) {
                              onPrepayEmi(loan.id, val, prepayNotes[loan.id]);
                              setPrepayInputs((prev) => ({ ...prev, [loan.id]: '' }));
                              setPrepayNotes((prev) => ({ ...prev, [loan.id]: '' }));
                            }
                          }}
                          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          + Add Extra
                        </button>
                      </div>

                      {extraList.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-2">
                          {extraList.map((ext) => (
                            <div
                              key={ext.id}
                              className="flex items-center justify-between text-xs text-slate-300"
                            >
                              <span>
                                {ext.date} — <strong className="text-emerald-400">{formatMoney(ext.amount, loan.currency)}</strong>
                                {ext.notes ? <span className="text-slate-500"> ({ext.notes})</span> : null}
                              </span>
                              <button
                                type="button"
                                onClick={() => onDeleteExtraPayment(loan.id, ext.id)}
                                className="text-slate-500 hover:text-rose-400"
                                title="Remove extra payment"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Amortization Schedule */}
                {isExpanded && (
                  <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/80">
                    <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3 py-2 text-xs">
                      <span className="text-slate-400">
                        Click any <strong className="text-white">PAID / NOT PAID</strong> button to update history
                      </span>
                      <button
                        type="button"
                        onClick={() => onSyncEmiPastMonths(loan.id)}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        Auto-Mark Past Months Paid
                      </button>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-900 text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Month</th>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2 text-right">EMI</th>
                          <th className="px-3 py-2 text-right">Principal</th>
                          <th className="px-3 py-2 text-right">Interest</th>
                          <th className="px-3 py-2 text-right">Remaining Bal.</th>
                          <th className="px-3 py-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {summary.schedule.map((row, idx) => (
                          <tr
                            key={`${row.isPreEmiRow ? 'pre' : 'main'}-${row.month}-${idx}`}
                            className={
                              row.isPaid
                                ? 'bg-emerald-500/5 text-slate-400'
                                : row.isPreEmiRow
                                ? 'bg-amber-500/5 text-amber-200'
                                : 'text-slate-200'
                            }
                          >
                            <td className="px-3 py-2 font-medium">
                              {row.label || `#${row.month}`}
                            </td>
                            <td className="px-3 py-2 text-slate-400">
                              {row.dateLabel || '—'}
                            </td>
                            <td className="px-3 py-2 text-right">{formatMoney(row.emi, loan.currency)}</td>
                            <td className="px-3 py-2 text-right text-emerald-400">
                              {formatMoney(row.principalComponent, loan.currency)}
                            </td>
                            <td className="px-3 py-2 text-right text-amber-400">
                              {formatMoney(row.interestComponent, loan.currency)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {formatMoney(row.closingBalance, loan.currency)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  onSetEmiRowPaid(
                                    loan.id,
                                    Boolean(row.isPreEmiRow),
                                    row.month,
                                    row.isPaid
                                  )
                                }
                                title={
                                  row.isPaid
                                    ? 'Click to mark Not Paid'
                                    : 'Click to mark Paid'
                                }
                                className={`rounded-md px-2.5 py-1 text-[10px] font-semibold transition ${
                                  row.isPaid
                                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30'
                                    : 'bg-slate-800 text-slate-300 ring-1 ring-slate-700 hover:bg-emerald-600/20 hover:text-emerald-300 hover:ring-emerald-500/40'
                                }`}
                              >
                                {row.isPaid ? 'PAID' : 'NOT PAID'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
