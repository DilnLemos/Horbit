import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, errorMessage } from '../../api/client';
import { invalidateWork } from '../../api/hooks';
import { isClosed, TASK_STATUSES, type Task, type TaskStatus } from '../../api/types';
import { STATUS_LABELS } from '../../lib/format';
import { CHEVRON } from '../../ui/Field';
import { PhaseGlyph, STATUS_TONE } from '../../ui/misc';
import { useToast } from '../../ui/Toast';

/**
 * Cambia el estado desde la propia fila, que se reestiliza en su sitio. Solo al cerrar o reabrir
 * cambia de lugar (las entregadas y canceladas van al final) y la lista se vuelve a pedir.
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
      if (isClosed(updated.status) !== isClosed(task.status)) {
        void invalidateWork(qc, ['task']);
      } else {
        void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'none' });
        void invalidateWork(qc, ['tasks', 'task']);
      }
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  return (
    <span className="relative inline-flex">
      <PhaseGlyph
        status={task.status}
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2"
      />
      <select
        aria-label={`Estado de ${task.title}`}
        value={task.status}
        disabled={mutation.isPending}
        onChange={(e) => mutation.mutate(e.target.value as TaskStatus)}
        className={`touch-target h-9 cursor-pointer appearance-none rounded-full border-[1.5px] bg-[length:14px] bg-[right_0.7rem_center] bg-no-repeat pr-8 pl-8 text-[0.8125rem] font-medium transition-colors duration-120 hover:border-ink disabled:opacity-60 ${STATUS_TONE[task.status].pill}`}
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
