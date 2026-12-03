import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, errorMessage } from '../../api/client';
import { invalidateWork } from '../../api/hooks';
import { TASK_STATUSES, type Task, type TaskStatus } from '../../api/types';
import { STATUS_LABELS } from '../../lib/format';
import { CHEVRON } from '../../ui/Field';
import { PhaseGlyph } from '../../ui/misc';
import { useToast } from '../../ui/Toast';

const tone: Record<TaskStatus, string> = {
  pending: 'border-line bg-surface text-ink',
  in_progress: 'border-line bg-surface text-ink',
  completed: 'border-line bg-surface text-ink',
  delivered: 'border-success/50 bg-success-soft text-success',
  cancelled: 'border-line bg-surface text-ink-3 line-through',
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
    <span className="relative inline-flex">
      <PhaseGlyph
        status={task.status}
        className={`pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 transition-transform duration-160 ${
          task.status === 'delivered' ? '' : 'text-ink'
        }`}
      />
      <select
        aria-label={`Estado de ${task.title}`}
        value={task.status}
        disabled={mutation.isPending}
        onChange={(e) => mutation.mutate(e.target.value as TaskStatus)}
        className={`touch-target h-9 cursor-pointer appearance-none rounded-full border-[1.5px] bg-[length:14px] bg-[right_0.7rem_center] bg-no-repeat pr-8 pl-8 text-[0.8125rem] font-medium transition-colors duration-120 hover:border-ink disabled:opacity-60 ${tone[task.status]}`}
        style={{ backgroundImage: CHEVRON }}
      >
        {TASK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </select>
    </span>
  );
}
