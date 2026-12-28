// Tipos del contrato de la API (docs/architecture/api-contracts.md).

export type Money = string;
export type Currency = 'COP' | 'USD' | 'EUR';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'delivered' | 'cancelled';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TimeFormat = '24h' | '12h';
export type CalendarView = 'month' | 'week' | 'day';

export const TASK_STATUSES: TaskStatus[] = ['pending', 'in_progress', 'completed', 'delivered', 'cancelled'];
export const TASK_PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];
/** Van al final de la lista y no se mueven a mano. */
export const isClosed = (status: TaskStatus) => status === 'delivered' || status === 'cancelled';
export const CURRENCIES: Currency[] = ['COP', 'USD', 'EUR'];

export interface Preferences {
  time_format: TimeFormat;
  week_starts_on: 'monday' | 'sunday';
  calendar_view: CalendarView;
  // Recordatorios: ausentes mientras el backend desplegado sea anterior a F1-05.
  timer_reminder_enabled?: boolean;
  timer_reminder_minutes?: number;
  timer_chime_enabled?: boolean;
  blocks_reminder_enabled?: boolean;
  blocks_reminder_time?: string;
}

export type Role = 'user' | 'admin';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  document_id: string | null;
  default_hourly_rate: Money;
  currency: Currency;
  timezone: string;
  preferences: Preferences;
  created_at: string;
  /** Instante de la verificación del correo; `null` = sin verificar. Ausente con un backend viejo. */
  email_verified_at?: string | null;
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
  /** Ausente mientras el backend desplegado sea anterior a F1-14. */
  priority?: TaskPriority;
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
  /** Cuándo toca avisar; `null` sin cronómetro o con el aviso desactivado. */
  reminder_at?: string | null;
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

// ---------- Panel de administración (docs/specifications/admin.spec.md) ----------
// Solo metadatos de las cuentas: estos tipos reflejan campo a campo backend/app/modules/admin/schemas.py.

export type AdminUserStatus = 'all' | 'active' | 'suspended';
export type AdminUserSort = 'created_at' | 'last_seen_at' | 'email';
export type SortOrder = 'asc' | 'desc';
export type AuditAction = 'suspend' | 'reactivate' | 'revoke_sessions' | 'password_reset' | 'role_change';

export const AUDIT_ACTIONS: AuditAction[] = [
  'suspend',
  'reactivate',
  'revoke_sessions',
  'password_reset',
  'role_change',
];

export interface AdminOverview {
  users_total: number;
  admins_total: number;
  suspended_total: number;
  active_7d: number;
  active_30d: number;
  signups_last_30d: { date: string; count: number }[];
  time_entries_total: number;
  hours_tracked_total: number;
  companies_total: number;
  tasks_total: number;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  created_at: string;
  last_seen_at: string | null;
  suspended_at: string | null;
  terms_version: string | null;
  terms_accepted_at: string | null;
  companies_count: number;
  tasks_count: number;
  time_entries_count: number;
  hours_tracked: number;
  active_sessions: number;
}

export interface AdminSession {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  user_agent: string | null;
}

export interface AuditEntry {
  id: string;
  created_at: string;
  /** Una de `AuditAction`; se tipa como texto por si el backend añade acciones nuevas. */
  action: string;
  actor_id: string | null;
  /** Correo del administrador que actuó, o `cli` si fue desde la línea de comandos. */
  actor_email: string;
  target_user_id: string | null;
  /** Correo ACTUAL de la cuenta afectada: null si se eliminó. */
  target_email: string | null;
  details: Record<string, unknown>;
}

export interface AdminUserDetail extends AdminUser {
  sessions: AdminSession[];
  audit: AuditEntry[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

// ---------- Enlace temporal ----------
export interface ShareItem {
  id: string;
  period: { from: string; to: string };
  created_at: string;
  expires_at: string;
}

/** La `url` lleva el token y solo llega al crear. */
export interface CreatedShare extends ShareItem {
  url: string;
}

/** Copia pública: solo lo que ve quien abre el enlace. */
export interface SharedReport {
  professional_name: string;
  company_name: string;
  period: { from: string; to: string };
  currency: Currency;
  timezone: string;
  time_format: TimeFormat;
  generated_at: string;
  expires_at: string;
  entries: Omit<Report['entries'][number], 'id' | 'task_id'>[];
  tasks: Omit<Report['tasks'][number], 'task_id' | 'status'>[];
  totals: Report['totals'];
}
