// Tipos del contrato de la API (docs/architecture/api-contracts.md).

export type Money = string;
export type Currency = 'COP' | 'USD' | 'EUR';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'delivered' | 'cancelled';
export type TimeFormat = '24h' | '12h';
export type CalendarView = 'month' | 'week' | 'day';

export const TASK_STATUSES: TaskStatus[] = [
  'pending',
  'in_progress',
  'completed',
  'delivered',
  'cancelled',
];
export const CURRENCIES: Currency[] = ['COP', 'USD', 'EUR'];

export interface Preferences {
  time_format: TimeFormat;
  week_starts_on: 'monday' | 'sunday';
  calendar_view: CalendarView;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  document_id: string | null;
  default_hourly_rate: Money;
  currency: Currency;
  timezone: string;
  preferences: Preferences;
  created_at: string;
}

export interface CompanyRef {
  id: string;
  name: string;
  color: string;
  currency: Currency;
  status: 'active' | 'archived';
}

export interface Company extends CompanyRef {
  tax_id: string | null;
  email: string | null;
  description: string | null;
  default_hourly_rate: Money;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  stats: { tasks_count: number; open_tasks_count: number; month_seconds: number; month_amount: Money };
}

export interface TaskRef {
  id: string;
  title: string;
  status: TaskStatus;
}

export interface Task extends TaskRef {
  company: CompanyRef;
  description: string | null;
  hourly_rate: Money | null;
  effective_hourly_rate: Money;
  due_date: string | null;
  completed_at: string | null;
  delivered_at: string | null;
  tracked_seconds: number;
  amount: Money;
  entries_count: number;
  is_running: boolean;
  first_started_at: string | null;
  last_ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimeEntry {
  id: string;
  task: TaskRef;
  company: CompanyRef;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  amount: Money | null;
  hourly_rate: Money;
  billable: boolean;
  notes: string | null;
  source: 'manual' | 'timer' | 'planned';
  created_at: string;
  updated_at: string;
}

export interface PlannedEvent {
  id: string;
  title: string;
  notes: string | null;
  starts_at: string;
  ends_at: string;
  company: CompanyRef | null;
  task: TaskRef | null;
  converted_entry_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Quote {
  duration_seconds: number;
  hourly_rate: Money;
  amount: Money;
  currency: Currency;
}

export interface TimerState {
  entry: TimeEntry | null;
  server_time: string;
}

export interface Dashboard {
  period: { from: string; to: string };
  kpis: { today_seconds: number; week_seconds: number; month_seconds: number };
  totals: { duration_seconds: number; entries_count: number; amounts: { currency: Currency; amount: Money }[] };
  tasks_by_status: Record<TaskStatus, number>;
  daily: { date: string; duration_seconds: number }[];
  by_company: { company: CompanyRef; duration_seconds: number; amount: Money }[];
  upcoming: PlannedEvent[];
  running: TimeEntry | null;
}

export interface CalendarData {
  planned: PlannedEvent[];
  entries: TimeEntry[];
}

export interface Report {
  company: Company;
  professional: { full_name: string; email: string; document_id: string | null };
  period: { from: string; to: string };
  generated_at: string;
  currency: Currency;
  timezone: string;
  entries: {
    id: string;
    task_id: string;
    task_title: string;
    task_description: string | null;
    date: string;
    started_at: string;
    ended_at: string;
    duration_seconds: number;
    hourly_rate: Money;
    amount: Money;
  }[];
  tasks: {
    task_id: string;
    title: string;
    status: TaskStatus;
    entries_count: number;
    duration_seconds: number;
    rates: Money[];
    amount: Money;
  }[];
  totals: { tasks_count: number; entries_count: number; duration_seconds: number; amount: Money };
}
