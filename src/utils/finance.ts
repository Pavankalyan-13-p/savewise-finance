import type { Currency, EmiLoan, SavingsGoal } from '../types';

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  eurToInrRate: number
): number {
  if (from === to) return amount;
  if (from === 'EUR' && to === 'INR') return amount * eurToInrRate;
  return amount / eurToInrRate;
}

export function formatMoney(amount: number, currency: Currency): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(safe);
  }
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export interface EmiScheduleRow {
  month: number;
  label?: string;
  dateLabel?: string;
  isPreEmiRow?: boolean;
  emi: number;
  principalComponent: number;
  interestComponent: number;
  closingBalance: number;
  isPaid: boolean;
}

export interface EmiSummary {
  monthlyEmi: number;
  monthlyPreEmi: number;
  currentMonthlyInterest: number;
  unpaidPreEmiInterest: number;
  currentMonthlyOutflow: number;
  totalPayable: number;
  totalInterest: number;
  remainingPrincipal: number;
  remainingTotalPayable: number;
  paidPrincipal: number;
  paidInterest: number;
  remainingMonths: number;
  totalEffectiveMonths: number;
  monthsSaved: number;
  interestSaved: number;
  totalExtraPrepaid: number;
  nextInterest: number;
  nextPrincipal: number;
  schedule: EmiScheduleRow[];
}

/**
 * Returns true if the loan is currently in Pre-EMI phase (either toggled manually or today is before Pre-EMI end / Main EMI start).
 */
export function isLoanCurrentlyInPreEmi(loan: EmiLoan): boolean {
  if (loan.isPreEmi) return true;
  const today = getTodayISO();
  if (loan.preEmiEndDate && today <= loan.preEmiEndDate) return true;
  if (loan.emiStartDate && today < loan.emiStartDate) return true;
  return false;
}

function addMonthsLabel(startIso: string | undefined, offsetMonths: number): string {
  const base = startIso ? new Date(`${startIso}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  const d = new Date(base.getFullYear(), base.getMonth() + offsetMonths, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/**
 * Count inclusive months between two YYYY-MM-DD dates (or up to emiStartDate).
 */
function countPreEmiMonths(loan: EmiLoan): number {
  const startStr = loan.preEmiStartDate || loan.startDate;
  const endStr = loan.preEmiEndDate;
  const emiStartStr = loan.emiStartDate;

  if (startStr && endStr) {
    const [sy, sm] = startStr.split('-').map(Number);
    const [ey, em] = endStr.split('-').map(Number);
    if (sy && sm && ey && em) {
      return Math.max(0, (ey - sy) * 12 + (em - sm) + 1);
    }
  }
  if (startStr && emiStartStr) {
    const [sy, sm] = startStr.split('-').map(Number);
    const [ey, em] = emiStartStr.split('-').map(Number);
    if (sy && sm && ey && em) {
      return Math.max(0, (ey - sy) * 12 + (em - sm));
    }
  }
  if (loan.isPreEmi) {
    return Math.max(0, loan.preEmiPaidMonths || 0);
  }
  return 0;
}

/**
 * Calculate how many Pre-EMI and Main EMI months have elapsed up to today's date.
 */
export function getElapsedMonthsBreakdown(loan: EmiLoan): {
  elapsedPreEmiMonths: number;
  elapsedMainMonths: number;
} {
  const today = getTodayISO();
  const [ty, tm] = today.split('-').map(Number);
  const preCount = countPreEmiMonths(loan);

  let elapsedPreEmiMonths = 0;
  if (preCount > 0) {
    const preStart = loan.preEmiStartDate || loan.startDate;
    if (preStart) {
      const [sy, sm] = preStart.split('-').map(Number);
      if (sy && sm && ty && tm) {
        const diff = (ty - sy) * 12 + (tm - sm) + 1;
        elapsedPreEmiMonths = Math.min(preCount, Math.max(0, diff));
      }
    }
  }

  let elapsedMainMonths = 0;
  const mainStart = loan.emiStartDate || (preCount === 0 ? loan.startDate : undefined);
  if (mainStart) {
    const [my, mm] = mainStart.split('-').map(Number);
    if (my && mm && ty && tm) {
      const diff = (ty - my) * 12 + (tm - mm) + 1;
      elapsedMainMonths = Math.min(loan.tenureMonths, Math.max(0, diff));
    }
  } else if (preCount > 0 && loan.startDate) {
    const [sy, sm] = loan.startDate.split('-').map(Number);
    if (sy && sm && ty && tm) {
      const totalElapsed = (ty - sy) * 12 + (tm - sm) + 1;
      elapsedMainMonths = Math.min(loan.tenureMonths, Math.max(0, totalElapsed - preCount));
    }
  }

  return { elapsedPreEmiMonths, elapsedMainMonths };
}

/**
 * Standard reducing-balance EMI calculator with Pre-EMI moratorium, prepayment & paid-months tracking.
 */
export function calculateEmiSummary(loan: EmiLoan): EmiSummary {
  const P = Math.max(0, loan.principal);
  const n = Math.max(1, Math.round(loan.tenureMonths));
  const r = Math.max(0, loan.annualRate) / 12 / 100;

  const monthlyPreEmi =
    loan.preEmiAmount && loan.preEmiAmount > 0 ? loan.preEmiAmount : P * r;

  const totalExtraPrepaid =
    loan.extraPayments && loan.extraPayments.length > 0
      ? loan.extraPayments.reduce((s, p) => s + p.amount, 0)
      : Math.max(0, loan.extraPrepaid || 0);

  const preEmiMonthsCount = countPreEmiMonths(loan);
  const schedule: EmiScheduleRow[] = [];
  let accruedInterest = 0;
  let paidInterest = 0;
  let totalInterest = 0;
  let totalPayable = 0;

  // 1. Pre-EMI Moratorium Rows
  const prePaidCount = loan.preEmiPaidMonths || 0;
  const preStartBase = loan.preEmiStartDate || loan.startDate;
  for (let p = 1; p <= preEmiMonthsCount; p++) {
    const interest = P * r;
    const unpaid = Math.max(0, interest - monthlyPreEmi);
    accruedInterest += unpaid;
    const isPaid = p <= prePaidCount;
    if (isPaid) {
      paidInterest += Math.min(interest, monthlyPreEmi);
    }
    totalInterest += interest;
    totalPayable += monthlyPreEmi;

    schedule.push({
      month: p,
      label: `Pre-EMI #${p}`,
      dateLabel: addMonthsLabel(preStartBase, p - 1),
      isPreEmiRow: true,
      emi: monthlyPreEmi,
      principalComponent: 0,
      interestComponent: interest,
      closingBalance: P + accruedInterest,
      isPaid,
    });
  }

  // Principal when Main EMI starts = Original Principal + Unpaid Pre-EMI Interest
  const mainStartingPrincipal = P + accruedInterest;

  let monthlyEmi = 0;
  if (loan.mainEmiAmount && loan.mainEmiAmount > 0) {
    monthlyEmi = loan.mainEmiAmount;
  } else if (r === 0) {
    monthlyEmi = mainStartingPrincipal / n;
  } else {
    const factor = Math.pow(1 + r, n);
    monthlyEmi = (mainStartingPrincipal * r * factor) / (factor - 1);
  }

  // Baseline interest without extra prepayments (for interestSaved)
  let baselineMainInterest = 0;
  let baseBal = mainStartingPrincipal;
  for (let m = 1; m <= n; m++) {
    if (baseBal <= 0.01) break;
    const int = baseBal * r;
    const prin = Math.min(baseBal, monthlyEmi - int);
    baselineMainInterest += int;
    baseBal = Math.max(0, baseBal - prin);
  }

  // 2. Main EMI Reducing-Balance Rows
  let balance = mainStartingPrincipal;
  let paidPrincipal = 0;
  let mainRowsCount = 0;

  if (loan.paidMonths === 0 && totalExtraPrepaid > 0) {
    const prepay = Math.min(balance, totalExtraPrepaid);
    balance = Math.max(0, balance - prepay);
    paidPrincipal += prepay;
  }

  for (let m = 1; m <= n; m++) {
    if (balance <= 0.01) break;
    mainRowsCount++;
    const interest = balance * r;
    let principalComp = monthlyEmi - interest;
    let actualEmi = monthlyEmi;

    if (principalComp >= balance) {
      principalComp = balance;
      actualEmi = principalComp + interest;
    }

    balance = Math.max(0, balance - principalComp);

    if (m === loan.paidMonths && totalExtraPrepaid > 0) {
      const prepay = Math.min(balance, totalExtraPrepaid);
      balance = Math.max(0, balance - prepay);
      paidPrincipal += prepay;
    }

    const isPaid = m <= loan.paidMonths;
    if (isPaid) {
      paidPrincipal += principalComp;
      paidInterest += interest;
    }

    totalInterest += interest;
    totalPayable += actualEmi;

    schedule.push({
      month: m,
      label: `#${m}`,
      dateLabel: addMonthsLabel(
        loan.emiStartDate || preStartBase,
        loan.emiStartDate ? m - 1 : preEmiMonthsCount + m - 1
      ),
      isPreEmiRow: false,
      emi: actualEmi,
      principalComponent: principalComp,
      interestComponent: interest,
      closingBalance: balance,
      isPaid,
    });
  }

  const mainRows = schedule.filter((row) => !row.isPreEmiRow);
  const unpaidMainRows = mainRows.filter((row) => !row.isPaid);
  const unpaidAllRows = schedule.filter((row) => !row.isPaid);

  const remainingPrincipal =
    loan.paidMonths === 0
      ? Math.max(0, mainStartingPrincipal - totalExtraPrepaid)
      : mainRows[loan.paidMonths - 1]?.closingBalance ?? 0;

  const remainingTotalPayable = unpaidAllRows.reduce((sum, row) => sum + row.emi, 0);
  const nextRow = unpaidMainRows[0];
  const totalEffectiveMonths = mainRowsCount;
  const monthsSaved = Math.max(0, n - totalEffectiveMonths);
  const interestSaved = Math.max(0, (totalInterest - (totalInterest - baselineMainInterest)) > 0 ? baselineMainInterest - (totalInterest - preEmiMonthsCount * (P * r)) : 0);

  const isPaidOff = remainingPrincipal <= 0.01;
  const activePreEmi = isLoanCurrentlyInPreEmi(loan);
  const currentMonthlyInterest = (activePreEmi ? P : remainingPrincipal) * r;
  const unpaidPreEmiInterest = Math.max(0, currentMonthlyInterest - monthlyPreEmi);
  const currentMonthlyOutflow = isPaidOff
    ? 0
    : activePreEmi
    ? monthlyPreEmi
    : monthlyEmi;

  return {
    monthlyEmi,
    monthlyPreEmi,
    currentMonthlyInterest,
    unpaidPreEmiInterest,
    currentMonthlyOutflow,
    totalPayable,
    totalInterest,
    remainingPrincipal,
    remainingTotalPayable,
    paidPrincipal,
    paidInterest,
    remainingMonths: unpaidMainRows.length,
    totalEffectiveMonths,
    monthsSaved,
    interestSaved,
    totalExtraPrepaid,
    nextInterest: nextRow?.interestComponent ?? 0,
    nextPrincipal: nextRow?.principalComponent ?? 0,
    schedule,
  };
}

export function getGoalSavedInTargetCurrency(
  goal: SavingsGoal,
  eurToInrRate: number
): number {
  if (goal.targetCurrency === 'EUR') {
    return goal.savedEur + convertCurrency(goal.savedInr, 'INR', 'EUR', eurToInrRate);
  }
  return goal.savedInr + convertCurrency(goal.savedEur, 'EUR', 'INR', eurToInrRate);
}

export function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getCurrentMonthPrefix(): string {
  return new Date().toISOString().slice(0, 7);
}
