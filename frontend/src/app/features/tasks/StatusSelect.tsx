import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, errorMessage } from '../../api/client';
import { invalidateWork } from '../../api/hooks';
import { TASK_STATUSES, type Task, type TaskStatus } from '../../api/types';
import { STATUS_LABELS } from '../../lib/format';
import { CHEVRON } from '../../ui/Field';
import { useToast } from '../../ui/Toast';

const tone: Record<TaskStatus, string> = {
  pending: 'text-ink-2 bg-ink-3/15',
  in_progress: 'text-brass-light bg-brass/15',
  completed: 'text-info bg-info/15',
  delivered: 'text-success bg-success/15',
  cancelled: 'text-danger bg-danger/15',
};

/**
 * Cambia el estado desde la propia fila. La fila se reestiliza en su sitio: la lista no se
 * reordena hasta la siguiente carga (el backend ordena por última modificación).
 */
export function StatusSelect({ task }: { task: Task }) {
  const qc = useQueryClient();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: (status: TaskStatus) => api<Task>(`/tasks/${task.id}`, { method: 'PATCH', body: { status } }),
    onSuccess: (updated) => {
      qc.setQueriesData<{ items: Task[]; total: number }>({ queryKey: ['tasks'] }, (old) =>
        old ? { ...old, items: old.items.map((t) => (t.id === updated.id ? updated : t)) } : old,
      );
      qc.setQueryData(['task', updated.id], updated);
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'none' });
      void invalidateWork(qc, ['tasks', 'task']);
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  return (
    <select
      aria-label={`Estado de ${task.title}`}
      value={task.status}
      disabled={mutation.isPending}
      onChange={(e) => mutation.mutate(e.target.value as TaskStatus)}
      className={`touch-target h-7 cursor-pointer appearance-none rounded-full border-0 bg-[length:14px] bg-[right_0.5rem_center] bg-no-repeat pr-7 pl-3 text-[0.8125rem] font-medium transition-colors duration-120 hover:brightness-125 ${tone[task.status]}`}
      style={{ backgroundImage: CHEVRON }}
    >
      {TASK_STATUSES.map((s) => (
        <option key={s} value={s} className="bg-raised text-ink">
          {STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  );
}
