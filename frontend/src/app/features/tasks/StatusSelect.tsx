import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, errorMessage } from '../../api/client';
import { invalidateWork } from '../../api/hooks';
import { isClosed, type Task, type TaskStatus } from '../../api/types';
import { STATUS_TONE } from '../../ui/misc';
import { Select } from '../../ui/Select';
import { useToast } from '../../ui/Toast';
import { STATUS_OPTIONS } from './options';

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
    <Select
      bare
      aria-label={`Estado de ${task.title}`}
      value={task.status}
      options={STATUS_OPTIONS}
      disabled={mutation.isPending}
      onChange={(status) => mutation.mutate(status as TaskStatus)}
      width={208}
      className={`touch-target inline-flex h-9 w-36 gap-1.5 rounded-full border-[1.5px] px-3 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-120 hover:border-ink aria-disabled:opacity-60 ${STATUS_TONE[task.status].pill}`}
    />
  );
}
