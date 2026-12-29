export type Currency = 'EUR' | 'INR';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Rent & Housing'
  | 'Bills & Utilities'
  | 'Transport'
  | 'Shopping'
  | 'Health'
  | 'Entertainment'
  | 'EMI & Loan'
  | 'Other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Rent & Housing',
  'Bills & Utilities',
  'Transport',
  'Shopping',
  'Health',
  'Entertainment',
  'EMI & Loan',
  'Other',
];

export interface Expense {
  id: string;
  title: string;
  amount: number;
  currency: Currency;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
  notes?: string;
  emiId?: string;
}

export interface IncomeEntry {
  id: string;
  title: string;
  amount: number;
  currency: Currency;
  date: string; // YYYY-MM-DD
  isSalary?: boolean;
  notes?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetCurrency: Currency;
  savedEur: number;
  savedInr: number;
  deadline?: string;
  notes?: string;
  completed?: boolean;
}

export interface EmiExtraPayment {
  id: string;
  amount: number;
  date: string;
  notes?: string;
}

export interface EmiLoan {
  id: string;
  name: string;
  principal: number;
  annualRate: number; // percentage e.g. 12 for 12%
  tenureMonths: number;
  currency: Currency;
  startDate: string; // YYYY-MM-DD
  paidMonths: number;
  extraPrepaid: number;
  extraPayments?: EmiExtraPayment[];
  isPreEmi?: boolean;
  preEmiAmount?: number; // optional custom Pre-EMI; defaults to monthly interest if omitted
  preEmiPaidMonths?: number;
  preEmiStartDate?: string; // start date of Pre-EMI phase
  preEmiEndDate?: string; // end date of Pre-EMI phase
  emiStartDate?: string; // date when main EMI starts after Pre-EMI phase
  mainEmiAmount?: number; // optional custom Main EMI; auto-calculated if omitted
}

export interface BudgetAllocation {
  category: ExpenseCategory;
  monthlyLimit: number;
  currency: Currency;
}

export interface RecurringBill {
  id: string;
  title: string;
  amount: number;
  currency: Currency;
  category: ExpenseCategory;
  dayOfMonth: number;
  active: boolean;
}

export interface AppState {
  displayCurrency: Currency;
  eurToInrRate: number;
  monthlySalaryAmount: number;
  monthlySalaryCurrency: Currency;
  incomes: IncomeEntry[];
  expenses: Expense[];
  savingsGoals: SavingsGoal[];
  emis: EmiLoan[];
  budgets: BudgetAllocation[];
  recurringBills: RecurringBill[];
}
