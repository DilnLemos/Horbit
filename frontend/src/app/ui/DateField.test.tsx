// controls.spec.md — AC-CTRL-02: calendario propio.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentProps } from 'react';

import { DateField } from './DateField';
import { Field } from './Field';

const h = vi.hoisted(() => ({ prefs: { tz: 'America/Bogota', weekStart: 'monday', timeFormat: '24h' } }));
vi.mock('../session', () => ({ usePrefs: () => h.prefs }));

const onChange = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  h.prefs = { tz: 'America/Bogota', weekStart: 'monday', timeFormat: '24h' };
  // 2 dic 20:00 en Bogotá; en Madrid ya es 3 dic.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-03T01:00:00Z') });
});
afterEach(() => vi.useRealTimers());

function Harness({ value: initial = '', ...props }: Partial<ComponentProps<typeof DateField>>) {
  const [value, setValue] = useState(initial);
  return (
    <Field label="Fecha">
      {(a) => (
        <DateField
          {...props}
          {...a}
          value={value}
          onChange={(next: string) => {
            onChange(next);
            setValue(next);
          }}
        />
      )}
    </Field>
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'Fecha' });
const open = () => userEvent.click(trigger());
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const day = (date: string) => button(new RegExp(`(^|\\s)${date}`, 'i'));
const click = (name: string | RegExp) => userEvent.click(button(name));
const closed = () => waitFor(() => expect(trigger()).toHaveAttribute('aria-expanded', 'false'));
/** Fila (semana) del calendario que contiene ese día. */
const week = (date: string) => within(day(date).closest('tr, [role="row"]') as HTMLElement);

describe('DateField', () => {
  it('muestra la fecha elegida y abre su mes', async () => {
    render(<Harness value="2026-11-20" />);
    expect(trigger()).toHaveTextContent(/20\s+nov\.?\s+2026/i);
    await open();
    expect(day('20 de noviembre de 2026')).toHaveAttribute('aria-pressed', 'true');
  });

  it.each([
    ['monday', 'L', '1 de diciembre de 2026'],
    ['sunday', 'D', '12 de diciembre de 2026'],
  ])('con la semana empezando en %s, la primera columna es «%s»', async (weekStart, first, sameWeekAs6) => {
    h.prefs.weekStart = weekStart;
    render(<Harness value="2026-12-15" />);
    await open();
    expect(screen.getAllByRole('columnheader')[0]).toHaveTextContent(first);
    // El 6 de diciembre de 2026 es domingo.
    expect(week('6 de diciembre de 2026').getByRole('button', { name: new RegExp(sameWeekAs6, 'i') })).toBeVisible();
  });

  it.each([
    ['America/Bogota', '2', '3'],
    ['Europe/Madrid', '3', '2'],
  ])('«hoy» es el de la zona del usuario (%s)', async (tz, today, other) => {
    h.prefs.tz = tz;
    render(<Harness />);
    await open();
    expect(day(`${today} de diciembre de 2026`)).toHaveAttribute('aria-current', 'date');
    expect(day(`${other} de diciembre de 2026`)).not.toHaveAttribute('aria-current');
  });

  it('elegir un día emite AAAA-MM-DD, cierra y devuelve el foco', async () => {
    render(<Harness value="2026-12-02" />);
    await open();
    await userEvent.click(day('9 de diciembre de 2026'));
    expect(onChange.mock.calls).toEqual([['2026-12-09']]);
    await closed();
    expect(trigger()).toHaveFocus();
  });

  it('cambia de mes y de año', async () => {
    render(<Harness value="2026-12-02" />);
    await open();
    await click('Mes siguiente');
    expect(day('15 de enero de 2027')).toBeVisible();
    // Anclada: el nombre de cada día también termina en «enero de 2027».
    await click(/^enero (de )?2027/i);
    await click('Año siguiente');
    await click(/^mar(zo)?\b/i);
    await userEvent.click(day('15 de marzo de 2028'));
    expect(onChange.mock.calls).toEqual([['2028-03-15']]);
  });

  it('no deja elegir fuera del rango', async () => {
    render(<Harness value="2026-12-10" min="2026-12-08" max="2026-12-12" />);
    await open();
    for (const date of ['7 de diciembre de 2026', '13 de diciembre de 2026']) await userEvent.click(day(date));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(day('12 de diciembre de 2026'));
    expect(onChange.mock.calls).toEqual([['2026-12-12']]);
  });

  it('una fecha opcional se puede quitar', async () => {
    render(<Harness value="2026-12-12" clearable />);
    await open();
    await click('Quitar fecha');
    expect(onChange.mock.calls).toEqual([['']]);
    await closed();
  });

  it('una fecha obligatoria no ofrece quitarla', async () => {
    render(<Harness value="2026-12-12" />);
    await open();
    expect(day('12 de diciembre de 2026')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Quitar fecha' })).not.toBeInTheDocument();
  });

  it('se recorre y se elige solo con el teclado', async () => {
    render(<Harness value="2026-12-02" />);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(day('2 de diciembre de 2026')).toHaveFocus());
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    expect(day('10 de diciembre de 2026')).toHaveFocus();
    await userEvent.keyboard('{PageDown}');
    expect(day('10 de enero de 2027')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onChange.mock.calls).toEqual([['2027-01-10']]);
    await closed();
    expect(trigger()).toHaveFocus();
  });

  it('Esc cierra sin cambiar la fecha', async () => {
    render(<Harness value="2026-12-02" />);
    await open();
    await userEvent.keyboard('{Escape}');
    await closed();
    expect(trigger()).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });
});
