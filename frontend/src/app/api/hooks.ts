import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { saveBlob } from '../lib/download';
import { notifyTabs } from '../lib/tabs';
import { useToast } from '../ui/Toast';
import { api, ApiError, apiFile, endSession, errorMessage } from './client';
import type {
  CalendarData,
  Company,
  CreatedShare,
  Currency,
  Dashboard,
  Money,
  PlannedEvent,
  Preferences,
  Quote,
  Report,
  ShareItem,
  Task,
  TaskPriority,
  TaskStatus,
  TimeEntry,
  TimerState,
  User,
  CompanyRef,
  TaskRef,
} from './types';
import { isClosed } from './types';

export const keys = {
  me: ['me'] as const,
  companies: (status: string) => ['companies', status] as const,
  company: (id: string) => ['company', id] as const,
  tasks: (filters: object) => ['tasks', filters] as const,
  task: (id: string) => ['task', id] as const,
  entries: (filters: object) => ['entries', filters] as const,
  timer: ['timer'] as const,
  calendar: (from: string, to: string) => ['calendar', from, to] as const,
  dashboard: (from?: string, to?: string) => ['dashboard', from ?? '', to ?? ''] as const,
  report: (companyId: string, from: string, to: string) => ['report', companyId, from, to] as const,
  shares: (companyId: string) => ['shares', companyId] as const,
};

/** Todo lo que deriva del tiempo registrado se vuelve a pedir tras cualquier cambio de trabajo. */
export function invalidateWork(qc: QueryClient, except: string[] = []): Promise<void> {
  const roots = [
    'tasks',
    'task',
    'entries',
    'timer',
    'calendar',
    'dashboard',
    'report',
    'companies',
    'company',
    'quote',
  ];
  return Promise.all(
    roots.filter((root) => !except.includes(root)).map((root) => qc.invalidateQueries({ queryKey: [root] })),
  ).then(() => undefined);
}

// ---------- Sesión y perfil ----------
export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api<User>('/auth/me', { quietUnauthorized: true }),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export interface ProfileUpdate {
  full_name?: string;
  document_id?: string | null;
  default_hourly_rate?: Money;
  currency?: Currency;
  timezone?: string;
  preferences?: Partial<Preferences>;
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfileUpdate) => api<User>('/me', { method: 'PATCH', body }),
    onSuccess: (user) => {
      qc.setQueryData(keys.me, user);
      notifyTabs();
      void invalidateWork(qc); // la zona horaria cambia los días y los totales
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      api<void>('/auth/password/change', { method: 'POST', body }),
  });
}

/** Clave compartida: el aviso y Configuración leen el estado del reenvío con `useMutationState`. */
export const RESEND_VERIFICATION_KEY = ['auth', 'resend-verification'] as const;

export function useResendVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: RESEND_VERIFICATION_KEY,
    mutationFn: () => api<{ message: string }>('/auth/email/resend', { method: 'POST' }),
    onError: (error) => {
      // 409: ya estaba verificada (p. ej. en otra pestaña); se refresca para quitar el aviso.
      if (error instanceof ApiError && error.status === 409) void qc.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const toast = useToast();
  const leave = () => {
    qc.clear();
    window.location.assign('/login');
  };
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST', quietUnauthorized: true }),
    onSuccess: leave,
    // Con un 401 ya no había sesión; con cualquier otro fallo sigue abierta y no se puede aparentar que se cerró.
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) leave();
      else toast('No pudimos cerrar tu sesión.', 'error', errorMessage(error));
    },
  });
}

/** Reporte o sugerencia (F1-10): el servidor agrega quién y cuándo. */
export function useSendFeedback() {
  return useMutation({
    mutationFn: (body: { kind: 'bug' | 'suggestion'; message: string; section: string }) =>
      api<void>('/feedback', { method: 'POST', body }),
  });
}

/** Descarga el ZIP con todos los datos del usuario (L-09). */
export function useExportData() {
  return useMutation({
    mutationFn: () => apiFile('/me/export'),
    onSuccess: ({ blob, filename }) => saveBlob(blob, filename ?? 'horbit-datos.zip'),
  });
}

/**
 * Elimina la cuenta (L-09). Al confirmarse, la sesión ya no existe: se vacía la caché y se
 * navega con recarga completa a la portada, sin pasar por el login.
 */
export function useDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => api<void>('/me', { method: 'DELETE', body: { password } }),
    onSuccess: () => {
      endSession();
      qc.clear();
      window.location.replace('/');
    },
  });
}

// ---------- Empresas ----------
export type CompanyStatusFilter = 'active' | 'archived' | 'all';

export function useCompanies(status: CompanyStatusFilter = 'active') {
  return useQuery({
    queryKey: keys.companies(status),
    queryFn: () => api<{ items: Company[] }>('/companies', { query: { status } }).then((r) => r.items),
  });
}

export function useCompany(id: string | null) {
  return useQuery({
    queryKey: keys.company(id ?? ''),
    queryFn: () => api<Company>(`/companies/${id}`),
    enabled: !!id,
  });
}

export interface CompanyInput {
  name?: string;
  tax_id?: string | null;
  email?: string | null;
  description?: string | null;
  default_hourly_rate?: Money;
  currency?: Currency;
  color?: string;
}

export function useSaveCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: CompanyInput }) =>
      id
        ? api<Company>(`/companies/${id}`, { method: 'PATCH', body })
        : api<Company>('/companies', { method: 'POST', body }),
    onSuccess: () => invalidateWork(qc),
  });
}

export function useArchiveCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api<Company>(`/companies/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST' }),
    onSuccess: () => invalidateWork(qc),
  });
}

export function useDeleteCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, confirm }: { id: string; confirm: string }) =>
      api<void>(`/companies/${id}`, { method: 'DELETE', query: { confirm } }),
    // La ficha abierta no se vuelve a pedir: ya no existe y se cierra enseguida.
    onSuccess: () => invalidateWork(qc, ['company']),
  });
}

// ---------- Actividades ----------
export interface TaskFilters {
  company_id?: string;
  status?: TaskStatus[];
  q?: string;
  limit?: number;
  offset?: number;
}

export function useTasks(filters: TaskFilters = {}, enabled = true) {
  return useQuery({
    queryKey: keys.tasks(filters),
    queryFn: () =>
      api<{ items: Task[]; total: number }>('/tasks', {
        query: { ...filters, status: filters.status, limit: filters.limit ?? 100 },
      }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useTask(id: string | null) {
  return useQuery({
    queryKey: keys.task(id ?? ''),
    queryFn: () => api<Task>(`/tasks/${id}`),
    enabled: !!id,
  });
}

export interface TaskInput {
  company_id?: string;
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  hourly_rate?: Money | null;
  due_date?: string | null;
  apply_rate_to_entries?: boolean;
  initial_entry?: { started_at: string; ended_at: string; notes?: string | null; billable?: boolean };
}

export function useSaveTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: TaskInput }) =>
      id ? api<Task>(`/tasks/${id}`, { method: 'PATCH', body }) : api<Task>('/tasks', { method: 'POST', body }),
    onSuccess: () => invalidateWork(qc),
  });
}

/** Junto a qué actividad queda: una visible (`target_id`) o la del puesto `at` de la lista filtrada. */
export type MoveInput = { id: string; side: 'before' | 'after'; filters: TaskFilters } & (
  { target_id: string } | { at: number }
);

export function useMoveTask() {
  const qc = useQueryClient();
  const reload = () => qc.invalidateQueries({ queryKey: ['tasks'] });
  return useMutation({
    /** `false` si no había junto a quién moverla («Bajar» no cruza a las cerradas). */
    mutationFn: async (input: MoveInput) => {
      let targetId = 'target_id' in input ? input.target_id : undefined;
      if ('at' in input) {
        const query = { ...input.filters, limit: 1, offset: input.at };
        const other = (await api<{ items: Task[] }>('/tasks', { query })).items[0];
        if (!other || (input.side === 'after' && isClosed(other.status))) return false;
        targetId = other.id;
      }
      await api<void>(`/tasks/${input.id}/move`, { method: 'POST', body: { target_id: targetId, side: input.side } });
      return true;
    },
    // La promesa mantiene `isPending` hasta que llega el orden nuevo.
    onSuccess: reload,
    // Con un 4xx la lista que se ve ya no es la real; sin respuesta no hay nada que volver a pedir.
    onError: (error) => (error instanceof ApiError && error.status >= 400 && error.status < 500 ? reload() : undefined),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateWork(qc, ['task']),
  });
}

// ---------- Registros de tiempo ----------
export interface EntryFilters {
  from?: string;
  to?: string;
  company_id?: string;
  task_id?: string;
  limit?: number;
}

export function useEntries(filters: EntryFilters, enabled = true) {
  return useQuery({
    queryKey: keys.entries(filters),
    queryFn: () => api<{ items: TimeEntry[] }>('/time-entries', { query: { ...filters } }).then((r) => r.items),
    enabled,
  });
}

export interface EntryInput {
  task_id?: string;
  started_at?: string;
  ended_at?: string;
  notes?: string | null;
  billable?: boolean;
  hourly_rate?: Money;
}

export function useSaveEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: EntryInput }) =>
      id
        ? api<TimeEntry>(`/time-entries/${id}`, { method: 'PATCH', body })
        : api<TimeEntry>('/time-entries', { method: 'POST', body }),
    onSuccess: () => invalidateWork(qc),
  });
}

export function useDeleteEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/time-entries/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateWork(qc),
  });
}

/** Vista previa calculada por el backend (duración, tarifa e importe). */
export function useQuote(body: { task_id: string; started_at: string; ended_at: string; hourly_rate?: Money } | null) {
  return useQuery({
    queryKey: ['quote', body],
    queryFn: ({ signal }) => api<Quote>('/time-entries/quote', { method: 'POST', body, signal }),
    enabled: !!body,
    retry: false,
    staleTime: 60_000,
  });
}

// ---------- Cronómetro ----------
/** Estado del cronómetro con el desfase del reloj local respecto al servidor (solo para mostrar). */
export interface TimerSnapshot extends TimerState {
  skew_ms: number;
}

export function useTimer() {
  return useQuery({
    queryKey: keys.timer,
    queryFn: async (): Promise<TimerSnapshot> => {
      const state = await api<TimerState>('/timer');
      return { ...state, skew_ms: Date.parse(state.server_time) - Date.now() };
    },
    refetchOnWindowFocus: true,
    refetchInterval: 60_000, // detecta un cronómetro iniciado o detenido en otro dispositivo
  });
}

export type TimerStartInput =
  { task_id: string; notes?: string } | { company_id: string; title: string; notes?: string };

export function useStartTimer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TimerStartInput) => api<TimeEntry>('/timer/start', { method: 'POST', body }),
    onSuccess: (entry) => {
      qc.setQueryData<TimerSnapshot>(keys.timer, (old) => ({
        entry,
        server_time: new Date().toISOString(),
        skew_ms: old?.skew_ms ?? 0,
      }));
      notifyTabs();
      return invalidateWork(qc);
    },
  });
}

export function useStopTimer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { ended_at?: string } = {}) => api<TimeEntry>('/timer/stop', { method: 'POST', body }),
    onSuccess: () => {
      qc.setQueryData<TimerSnapshot>(keys.timer, (old) => old && { ...old, entry: null });
      notifyTabs();
      return invalidateWork(qc);
    },
  });
}

export function useDiscardTimer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/timer/discard', { method: 'POST' }),
    onSuccess: () => {
      qc.setQueryData<TimerSnapshot>(keys.timer, (old) => old && { ...old, entry: null });
      notifyTabs();
      return invalidateWork(qc);
    },
  });
}

/** «Sigo trabajando»: reinicia la cuenta del aviso sin tocar el registro. */
export function useContinueTimer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<TimerState>('/timer/continue', { method: 'POST' }),
    onSuccess: (state) => {
      qc.setQueryData<TimerSnapshot>(keys.timer, { ...state, skew_ms: Date.parse(state.server_time) - Date.now() });
      notifyTabs();
    },
  });
}

// ---------- Planificación y calendario ----------
export function useCalendar(from: string, to: string) {
  return useQuery({
    queryKey: keys.calendar(from, to),
    queryFn: () => api<CalendarData>('/calendar', { query: { from, to } }),
    placeholderData: keepPreviousData,
  });
}

export interface PlannedInput {
  title?: string;
  starts_at?: string;
  ends_at?: string;
  notes?: string | null;
  company_id?: string | null;
  task_id?: string | null;
}

export function useSavePlanned() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: PlannedInput }) =>
      id
        ? api<PlannedEvent>(`/planned-events/${id}`, { method: 'PATCH', body })
        : api<PlannedEvent>('/planned-events', { method: 'POST', body }),
    onSuccess: () => invalidateWork(qc),
  });
}

export function useDeletePlanned() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/planned-events/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateWork(qc),
  });
}

export function useConvertPlanned() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: { mode: 'log' | 'start_timer'; task_id?: string; company_id?: string };
    }) => api<{ event: PlannedEvent; entry: TimeEntry }>(`/planned-events/${id}/convert`, { method: 'POST', body }),
    onSuccess: () => invalidateWork(qc),
  });
}

// ---------- Dashboard y reportes ----------
export function useDashboard(from?: string, to?: string) {
  return useQuery({
    queryKey: keys.dashboard(from, to),
    queryFn: () => api<Dashboard>('/dashboard', { query: { from, to } }),
    placeholderData: keepPreviousData,
  });
}

export function useReport(companyId: string | null, from: string, to: string) {
  return useQuery({
    queryKey: keys.report(companyId ?? '', from, to),
    queryFn: () => api<Report>('/reports', { query: { company_id: companyId, from, to } }),
    enabled: !!companyId && !!from && !!to,
    placeholderData: keepPreviousData,
  });
}

// ---------- Enlaces temporales ----------
export function useShares(companyId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.shares(companyId),
    queryFn: () => api<{ items: ShareItem[] }>('/reports/shares', { query: { company_id: companyId } }),
    select: (data) => data.items,
    enabled,
  });
}

export function useCreateShare(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { from: string; to: string; expires_in_minutes: number }) =>
      api<CreatedShare>('/reports/shares', { method: 'POST', body: { company_id: companyId, ...input } }),
    // También si falla: la respuesta puede perderse con el enlace ya guardado.
    onSettled: () => qc.invalidateQueries({ queryKey: keys.shares(companyId) }),
  });
}

/** `onRevoked` va en las opciones: la fila se desmonta al salir de la lista y aun así debe correr. */
export function useRevokeShare(companyId: string, onRevoked: (id: string) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/reports/shares/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      qc.setQueryData<{ items: ShareItem[] }>(keys.shares(companyId), (data) =>
        data ? { items: data.items.filter((s) => s.id !== id) } : data,
      );
      onRevoked(id);
    },
    // También si falla: un 404 es un enlace que ya no está y la fila debe irse.
    onSettled: () => qc.invalidateQueries({ queryKey: keys.shares(companyId) }),
  });
}

/**
 * Las 3 últimas actividades distintas con horas registradas que la pantalla ofrece. Sale de los
 * registros (inicio descendente); si en los 100 últimos no hay tres, se mira hasta el tope de la API.
 */
export function useRecentTasks(statuses: TaskStatus[]): { task: TaskRef; company: CompanyRef }[] {
  const pick = (entries: TimeEntry[] = []) => {
    const found = new Map<string, { task: TaskRef; company: CompanyRef }>();
    for (const { task, company, ended_at } of entries) {
      if (found.size === 3) break;
      if (ended_at && company.status === 'active' && statuses.includes(task.status) && !found.has(task.id))
        found.set(task.id, { task, company });
    }
    return [...found.values()];
  };
  const fetchLast = (limit: number) => () =>
    api<{ items: TimeEntry[] }>('/time-entries', { query: { limit } }).then((r) => r.items);
  const short = useQuery({ queryKey: ['entries', 'recent', 100], queryFn: fetchLast(100) });
  const few = short.data?.length === 100 && pick(short.data).length < 3;
  const long = useQuery({ queryKey: ['entries', 'recent', 2000], queryFn: fetchLast(2000), enabled: few });
  // Sin escasez, la búsqueda larga que quede en caché es vieja.
  return pick(few ? (long.data ?? short.data) : short.data);
}
