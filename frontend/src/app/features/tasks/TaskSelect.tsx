import type { ComponentProps } from 'react';

import type { Task } from '../../api/types';
import { Select } from '../../ui/Field';

/** Máximo de actividades que se piden para un selector (el tope de la API). */
export const TASK_SELECT_LIMIT = 500;

/** Selector nativo de actividades agrupadas por empresa (accesible con teclado y lector). */
export function TaskSelect({
  tasks,
  placeholder = 'Elige una actividad',
  truncated = false,
  ...props
}: ComponentProps<'select'> & {
  tasks: Task[];
  placeholder?: string;
  /** La API devolvió solo una parte de las actividades: se avisa en vez de cortar en silencio. */
  truncated?: boolean;
}) {
  const groups = new Map<string, { id: string; name: string; tasks: Task[] }>();
  for (const task of tasks) {
    const group = groups.get(task.company.id) ?? { id: task.company.id, name: task.company.name, tasks: [] };
    group.tasks.push(task);
    groups.set(task.company.id, group);
  }
  const sorted = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return (
    <Select {...props}>
      <option value="">{placeholder}</option>
      {sorted.map((group) => (
        <optgroup key={group.id} label={group.name}>
          {group.tasks
            .slice()
            .sort((a, b) => a.title.localeCompare(b.title, 'es'))
            .map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
        </optgroup>
      ))}
      {truncated && (
        <option disabled value="__truncated">
          Lista recortada a {TASK_SELECT_LIMIT} actividades
        </option>
      )}
    </Select>
  );
}
