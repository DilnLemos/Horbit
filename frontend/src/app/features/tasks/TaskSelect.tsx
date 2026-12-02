import type { ComponentProps } from 'react';

import type { Task } from '../../api/types';
import { Select } from '../../ui/Field';

/** Selector nativo de actividades agrupadas por empresa (accesible con teclado y lector). */
export function TaskSelect({
  tasks,
  placeholder = 'Elige una actividad',
  ...props
}: ComponentProps<'select'> & { tasks: Task[]; placeholder?: string }) {
  const groups = new Map<string, { name: string; tasks: Task[] }>();
  for (const task of tasks) {
    const group = groups.get(task.company.id) ?? { name: task.company.name, tasks: [] };
    group.tasks.push(task);
    groups.set(task.company.id, group);
  }
  const sorted = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return (
    <Select {...props}>
      <option value="">{placeholder}</option>
      {sorted.map((group) => (
        <optgroup key={group.name} label={group.name}>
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
    </Select>
  );
}
