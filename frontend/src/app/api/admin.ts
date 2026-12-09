/**
 * Consultas y acciones del panel de administración (`/api/v1/admin`, admin.spec.md).
 *
 * Vive aparte de `hooks.ts` para que solo lo descargue quien abre el panel: lo importa el
 * fragmento perezoso de `features/admin`, nunca el paquete principal de la app.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { api } from './client';
import type {
  AdminOverview,
  AdminUser,
  AdminUserDetail,
  AdminUserSort,
  AdminUserStatus,
  AuditAction,
  AuditEntry,
  Page,
  Role,
  SortOrder,
} from './types';

export interface AdminUserFilters {
  q?: string;
  status?: AdminUserStatus;
  role?: Role;
  sort?: AdminUserSort;
  order?: SortOrder;
  page?: number;
  page_size?: number;
}

export interface AuditFilters {
  target_user_id?: string;
  actor_id?: string;
  action?: AuditAction;
  page?: number;
  page_size?: number;
}

export const adminKeys = {
  all: ['admin'] as const,
  overview: ['admin', 'overview'] as const,
  users: (filters: AdminUserFilters) => ['admin', 'users', filters] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  audit: (filters: AuditFilters) => ['admin', 'audit', filters] as const,
};

export function useAdminOverview() {
  return useQuery({
    queryKey: adminKeys.overview,
    queryFn: () => api<AdminOverview>('/admin/overview'),
  });
}

export function useAdminUsers(filters: AdminUserFilters, enabled = true) {
  return useQuery({
    queryKey: adminKeys.users(filters),
    queryFn: () => api<Page<AdminUser>>('/admin/users', { query: { ...filters } }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAdminUser(id: string | null) {
  return useQuery({
    queryKey: adminKeys.user(id ?? ''),
    queryFn: () => api<AdminUserDetail>(`/admin/users/${id}`),
    enabled: !!id,
  });
}

export function useAuditLog(filters: AuditFilters) {
  return useQuery({
    queryKey: adminKeys.audit(filters),
    queryFn: () => api<Page<AuditEntry>>('/admin/audit-log', { query: { ...filters } }),
    placeholderData: keepPreviousData,
  });
}

/**
 * Tras cualquier acción cambian la ficha, la lista, los contadores del resumen y la bitácora: se
 * vuelve a pedir todo lo del panel. Si el administrador actuó sobre su propia cuenta (enlace de
 * contraseña), `me` no cambia: las acciones que sí lo cambiarían están bloqueadas sobre uno mismo.
 */
function invalidateAdmin(qc: QueryClient): Promise<void> {
  return qc.invalidateQueries({ queryKey: adminKeys.all });
}

export function useSuspendUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api<AdminUser>(`/admin/users/${id}/suspend`, { method: 'POST', body: { reason } }),
    onSuccess: () => invalidateAdmin(qc),
  });
}

export function useReactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<AdminUser>(`/admin/users/${id}/reactivate`, { method: 'POST' }),
    onSuccess: () => invalidateAdmin(qc),
  });
}

export function useRevokeSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<AdminUser>(`/admin/users/${id}/sessions/revoke`, { method: 'POST' }),
    onSuccess: () => invalidateAdmin(qc),
  });
}

/** 202 con un mensaje: la respuesta nunca trae el enlace (solo viaja por correo). */
export function useSendPasswordReset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ message: string }>(`/admin/users/${id}/password-reset`, { method: 'POST' }),
    onSuccess: () => invalidateAdmin(qc),
  });
}

export function useSetRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) =>
      api<AdminUser>(`/admin/users/${id}/role`, { method: 'PUT', body: { role } }),
    onSuccess: () => invalidateAdmin(qc),
  });
}
