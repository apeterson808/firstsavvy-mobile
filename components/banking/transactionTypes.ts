export interface TransactionRecord {
  id: string;
  date: string;
  description: string;
  amount: number;
  notes: string | null;
  status: string | null;
  type: string | null;
  payment_method: string | null;
  category_account_id: string | null;
  bank_account_id: string | null;
  original_description: string | null;
  posted_at: string | null;
  created_at: string;
  is_split: boolean | null;
  source: string | null;
}

export interface AccountOption {
  id: string;
  display_name: string | null;
  institution_name: string | null;
  class: string | null;
  account_detail: string | null;
  current_balance: number | null;
}

export interface TransactionFilters {
  datePreset: 'all' | 'thisMonth' | 'last30' | 'last90';
  dateFrom: string;
  dateTo: string;
  accountId: string;
  categoryId: string;
  type: 'all' | 'income' | 'expense' | 'transfer';
  amountMin: string;
  amountMax: string;
  paymentMethod: string;
}

export interface TransactionFormValues {
  date: string;
  description: string;
  originalDescription: string;
  amount: string;
  type: 'income' | 'expense' | 'transfer';
  status: 'pending' | 'posted' | 'excluded';
  bankAccountId: string;
  categoryAccountId: string;
  paymentMethod: string;
  notes: string;
  postedDate: string;
}

export const DEFAULT_FILTERS: TransactionFilters = {
  datePreset: 'all',
  dateFrom: '',
  dateTo: '',
  accountId: 'all',
  categoryId: 'all',
  type: 'all',
  amountMin: '',
  amountMax: '',
  paymentMethod: 'all',
};

export function transactionStatus(transaction: TransactionRecord): 'pending' | 'posted' | 'excluded' {
  const status = transaction.status?.toLowerCase();
  if (status === 'pending') return 'pending';
  if (status === 'excluded') return 'excluded';
  return 'posted';
}

export function accountLabel(account: AccountOption | undefined): string {
  if (!account) return 'Select account';
  return account.display_name ?? account.institution_name ?? 'Unnamed account';
}

export function categoryLabel(account: AccountOption | undefined): string {
  if (!account) return 'Select category';
  return account.display_name ?? account.account_detail?.replace(/_/g, ' ') ?? 'Unnamed category';
}

export function formatCurrency(value: number): string {
  return `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTransactionDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
