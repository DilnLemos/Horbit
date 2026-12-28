import { z } from 'zod';

import type { Preferences } from '../../api/types';
import { isTime } from '../../lib/clock';

const MIN_MINUTES = 30;
const MAX_MINUTES = 23 * 60;

/** Horas y minutos escritos → total (0 h 90 min = 90); `NaN` si no son enteros positivos. */
function totalMinutes(hours: string, minutes: string): number {
  const valid = [hours, minutes].every((v) => /^\d*$/.test(v));
  return valid ? Number(hours) * 60 + Number(minutes) : NaN;
}

const onOff = z.enum(['on', 'off']);

/** Lo que está oculto (aviso o correo desactivado) no se valida. */
export const remindersSchema = z
  .object({ timer: onOff, hours: z.string(), minutes: z.string(), chime: onOff, blocks: onOff, time: z.string() })
  .superRefine((v, ctx) => {
    const total = totalMinutes(v.hours, v.minutes);
    if (v.timer === 'on' && !(total >= MIN_MINUTES && total <= MAX_MINUTES))
      ctx.addIssue({ code: 'custom', path: ['hours'], message: 'Elige un tiempo entre 30 min y 23 h.' });
    if (v.blocks === 'on' && !isTime(v.time))
      ctx.addIssue({
        code: 'custom',
        path: ['time'],
        message: v.time ? 'Esa hora no existe.' : 'Elige la hora del correo.',
      });
  });
export type ReminderValues = z.infer<typeof remindersSchema>;

export function toReminderValues(p: Preferences): ReminderValues {
  const total = p.timer_reminder_minutes ?? 120;
  return {
    timer: p.timer_reminder_enabled === false ? 'off' : 'on',
    hours: String(Math.floor(total / 60)),
    minutes: String(total % 60),
    chime: p.timer_chime_enabled === false ? 'off' : 'on',
    blocks: p.blocks_reminder_enabled ? 'on' : 'off',
    time: p.blocks_reminder_time ?? '18:00',
  };
}

/** Solo viaja lo visible: el resto conserva su valor en el servidor. */
export function toReminderPreferences(v: ReminderValues): Partial<Preferences> {
  return {
    timer_reminder_enabled: v.timer === 'on',
    ...(v.timer === 'on' && {
      timer_reminder_minutes: totalMinutes(v.hours, v.minutes),
      timer_chime_enabled: v.chime === 'on',
    }),
    blocks_reminder_enabled: v.blocks === 'on',
    ...(v.blocks === 'on' && { blocks_reminder_time: v.time }),
  };
}
