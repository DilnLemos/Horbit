// controls.spec.md — AC-CTRL-03: hora escrita o elegida en una rejilla.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { INVALID_TIME } from '../lib/clock';
import { Field } from './Field';
import { TimeField } from './TimeField';

const h = vi.hoisted(() => ({ prefs: { tz: 'America/Bogota', weekStart: 'monday', timeFormat: '24h' } }));
vi.mock('../session', () => ({ usePrefs: () => h.prefs }));

const onChange = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  h.prefs.timeFormat = '24h';
});

function Harness({ value: initial = '' }: { value?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Field label="Inicio">
        {(a) => (
          <TimeField
            {...a}
            value={value}
            onChange={(next: string) => {
              onChange(next);
              setValue(next);
            }}
          />
        )}
      </Field>
      <button type="button" onClick={() => setValue('16:45')}>
        fuera
      </button>
    </>
  );
}

const input = () => screen.getByRole('textbox', { name: 'Inicio' });
const last = () => onChange.mock.calls.at(-1)?.[0];
const type = async (text: string) => {
  await userEvent.clear(input());
  await userEvent.type(input(), text);
  await userEvent.tab();
};
const button = (name: string) => screen.getByRole('button', { name });
const clock = () => screen.getByRole('button', { name: /hora/i });
const pad = (n: number) => String(n).padStart(2, '0');
const cells = (group: string) =>
  Array.from(screen.getByRole('group', { name: group }).querySelectorAll('button'), (b) => b.textContent);

describe('TimeField: escribir', () => {
  it.each([
    ['24h', '907', '09:07', /^09:07$/],
    ['24h', '09:07', '09:07', /^09:07$/],
    ['12h', '9:07 p. m.', '21:07', /^9:07\sp\.\sm\.$/],
    ['12h', '9:07 pm', '21:07', /^9:07\sp\.\sm\.$/],
  ])('en %s, «%s» emite %s', async (timeFormat, text, value, shown) => {
    h.prefs.timeFormat = timeFormat;
    render(<Harness />);
    await type(text);
    expect(last()).toBe(value);
    expect((input() as HTMLInputElement).value).toMatch(shown);
  });

  it.each([
    ['24h', '25:99'],
    ['24h', '9:'],
    ['12h', '9:07'],
  ])('en %s, «%s» emite hora inválida y conserva lo escrito', async (timeFormat, text) => {
    h.prefs.timeFormat = timeFormat;
    render(<Harness value="10:00" />);
    await type(text);
    expect(last()).toBe(INVALID_TIME);
    expect(input()).toHaveValue(text);
  });

  it('vaciar el campo emite vacío', async () => {
    render(<Harness value="10:00" />);
    await userEvent.clear(input());
    await userEvent.tab();
    expect(last()).toBe('');
  });

  it('muestra en 12 h un valor de 24 h y sigue los cambios de fuera', async () => {
    h.prefs.timeFormat = '12h';
    render(<Harness value="21:07" />);
    expect((input() as HTMLInputElement).value).toMatch(/^9:07\sp\.\sm\.$/);
    await userEvent.click(screen.getByRole('button', { name: 'fuera' }));
    expect((input() as HTMLInputElement).value).toMatch(/^4:45\sp\.\sm\.$/);
  });
});

describe('TimeField: rejilla', () => {
  it('ofrece las horas y los minutos de cinco en cinco, sin lista vertical', async () => {
    render(<Harness />);
    await userEvent.click(input());
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(cells('Hora')).toEqual(Array.from({ length: 24 }, (_, i) => pad(i)));
    expect(cells('Minutos')).toEqual(Array.from({ length: 12 }, (_, i) => pad(i * 5)));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('elegir no cierra ni borra lo ya elegido: cierra «Listo», que devuelve el foco', async () => {
    render(<Harness />);
    await userEvent.click(clock());
    await userEvent.click(button('14'));
    expect(last()).toBe('14:00');
    // «05» existe también en Hora.
    await userEvent.click(within(screen.getByRole('group', { name: 'Minutos' })).getByRole('button', { name: '05' }));
    expect(last()).toBe('14:05');
    expect(screen.getByRole('group', { name: 'Minutos' })).toBeVisible();
    await userEvent.click(within(screen.getByRole('group', { name: 'Hora' })).getByRole('button', { name: '09' }));
    expect(last()).toBe('09:05');
    expect(screen.getByRole('group', { name: 'Minutos' })).toBeVisible();
    await userEvent.click(button('Listo'));
    expect(input()).toHaveValue('09:05');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Minutos' })).not.toBeInTheDocument());
    expect([input(), clock()]).toContain(document.activeElement);
  });

  it('en 12 h se elige hora, minuto y «p. m.»', async () => {
    h.prefs.timeFormat = '12h';
    render(<Harness value="09:00" />);
    await userEvent.click(clock());
    expect(cells('Hora')).toEqual(['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
    await userEvent.click(screen.getByRole('button', { name: 'p. m.' }));
    expect(last()).toBe('21:00');
    await userEvent.click(button('6'));
    expect(last()).toBe('18:00');
    await userEvent.click(button('30'));
    expect(last()).toBe('18:30');
  });

  it('Esc cierra la rejilla sin cambiar la hora', async () => {
    render(<Harness value="14:30" />);
    await userEvent.click(input());
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(screen.getByRole('group', { name: 'Hora' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Hora' })).not.toBeInTheDocument());
    expect(input()).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });
});
