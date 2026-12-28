import { TASK_PRIORITIES, TASK_STATUSES } from '../../api/types';
import { PRIORITY_LABELS, STATUS_LABELS } from '../../lib/format';
import { PhaseGlyph, PriorityIcon, STATUS_TONE } from '../../ui/misc';
import type { Option } from '../../ui/Select';

/** Estados con su color, icono y texto (AC-TASK-15). */
export const STATUS_OPTIONS: Option[] = TASK_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
  icon: <PhaseGlyph status={status} />,
  tone: { text: STATUS_TONE[status].text, selected: STATUS_TONE[status].pill },
}));

export const PRIORITY_OPTIONS: Option[] = TASK_PRIORITIES.map((priority) => ({
  value: priority,
  label: PRIORITY_LABELS[priority],
  icon: <PriorityIcon priority={priority} />,
}));
