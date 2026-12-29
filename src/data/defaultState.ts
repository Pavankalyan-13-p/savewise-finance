import type { AppState } from '../types';

const STORAGE_KEY = 'savewise_finance_state_v1';

function monthDate(day: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(Math.min(day, 28)).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDemoState(): AppState {
  return {
    displayCurrency: 'EUR',
    eurToInrRate: 90.5,
    monthlySalaryAmount: 2800,
    monthlySalaryCurrency: 'EUR',
    incomes: [
      {
        id: 'inc-1',
        title: 'Monthly Salary',
        amount: 2800,
        currency: 'EUR',
        date: monthDate(1),
        isSalary: true,
        notes: 'Primary monthly salary',
      },
      {
        id: 'inc-2',
        title: 'Freelance / Side Project',
        amount: 15000,
        currency: 'INR',
        date: monthDate(10),
        isSalary: false,
        notes: 'Credited to Indian account',
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        title: 'Apartment Rent',
        amount: 850,
        currency: 'EUR',
        category: 'Rent & Housing',
        date: monthDate(2),
        notes: 'Monthly rent',
      },
      {
        id: 'exp-2',
        title: 'Groceries & Superstore',
        amount: 142.5,
        currency: 'EUR',
        category: 'Food & Dining',
        date: monthDate(6),
      },
      {
        id: 'exp-3',
        title: 'Family Support / India Transfer',
        amount: 18000,
        currency: 'INR',
        category: 'Bills & Utilities',
        date: monthDate(8),
      },
      {
        id: 'exp-4',
        title: 'Public Transit Pass',
        amount: 49,
        currency: 'EUR',
        category: 'Transport',
        date: monthDate(5),
      },
    ],
    savingsGoals: [
      {
        id: 'goal-1',
        name: 'Emergency Fund',
        targetAmount: 5000,
        targetCurrency: 'EUR',
        savedEur: 1850,
        savedInr: 45000,
        deadline: '2027-06-01',
        notes: 'Held across EU & Indian savings accounts',
        completed: false,
      },
      {
        id: 'goal-2',
        name: 'India Home & Family Target',
        targetAmount: 500000,
        targetCurrency: 'INR',
        savedEur: 900,
        savedInr: 125000,
        deadline: '2027-12-01',
        notes: 'Target: ₹5,00,000 combined',
        completed: false,
      },
    ],
    emis: [
      {
        id: 'emi-1',
        name: 'Personal / Home Loan (4 Lakhs)',
        principal: 400000,
        annualRate: 12,
        tenureMonths: 24,
        currency: 'INR',
        startDate: monthDate(1),
        paidMonths: 2,
        extraPrepaid: 0,
      },
    ],
    budgets: [
      { category: 'Food & Dining', monthlyLimit: 350, currency: 'EUR' },
      { category: 'Rent & Housing', monthlyLimit: 900, currency: 'EUR' },
      { category: 'Bills & Utilities', monthlyLimit: 250, currency: 'EUR' },
      { category: 'Transport', monthlyLimit: 100, currency: 'EUR' },
      { category: 'Shopping', monthlyLimit: 150, currency: 'EUR' },
      { category: 'EMI & Loan', monthlyLimit: 250, currency: 'EUR' },
    ],
    recurringBills: [
      {
        id: 'rec-1',
        title: 'Apartment Rent',
        amount: 850,
        currency: 'EUR',
        category: 'Rent & Housing',
        dayOfMonth: 2,
        active: true,
      },
      {
        id: 'rec-2',
        title: 'Mobile & Internet',
        amount: 45,
        currency: 'EUR',
        category: 'Bills & Utilities',
        dayOfMonth: 15,
        active: true,
      },
    ],
  };
}

export function createEmptyState(): AppState {
  return {
    displayCurrency: 'EUR',
    eurToInrRate: 90.5,
    monthlySalaryAmount: 0,
    monthlySalaryCurrency: 'EUR',
    incomes: [],
    expenses: [],
    savingsGoals: [],
    emis: [],
    budgets: [],
    recurringBills: [],
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDemoState();
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || typeof parsed !== 'object') return createDemoState();
    return parsed;
  } catch {
    return createDemoState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
