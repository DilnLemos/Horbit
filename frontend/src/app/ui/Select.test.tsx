// controls.spec.md — AC-CTRL-01 y AC-CTRL-04: desplegable propio.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentProps } from 'react';

import { Field } from './Field';
import { Select } from './Select';

const STATES = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'in_progress', label: 'En curso' },
  { value: 'completed', label: 'En aprobación' },
  { value: 'cancelled', label: 'Cancelada' },
];

const COMPANIES = [
  'Andes Legal',
  'Bruma Films',
  'Café Andino',
  'Casa Verde',
  'Estudio Norte',
  'Nube Cinco',
  'Pétalo Studio',
  'Río Claro',
  'Sol Naciente',
].map((label, i) => ({ value: `co-${i}`, label }));

type Extra = Partial<ComponentProps<typeof Select>> & { error?: string };

const onChange = vi.fn();
const onSubmit = vi.fn();
beforeEach(() => vi.clearAllMocks());

function Harness({ error, options = STATES, value: initial = '', ...props }: Extra) {
  const [value, setValue] = useState(initial);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Field label="Estado" error={error}>
        {(a) => (
          <Select
            placeholder="Elige un estado"
            {...props}
            {...a}
            options={options}
            value={value}
            onChange={(next: string) => {
              onChange(next);
              setValue(next);
            }}
          />
        )}
      </Field>
      <button type="submit">Guardar</button>
    </form>
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'Estado' });
const options = () => screen.queryAllByRole('option');
const names = () => options().map((o) => o.textContent);
const selected = () => options().filter((o) => o.getAttribute('aria-selected') === 'true');
/** La opción que recorre el teclado: la que señala `aria-activedescendant`. */
const active = () => {
  const id = document.activeElement?.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : undefined;
};
/** El buscador también es un combobox (patrón de APG): se distingue del control por su nombre. */
const SEARCH = { name: /^Buscar/ };
const closed = () => waitFor(() => expect(trigger()).toHaveAttribute('aria-expanded', 'false'));

describe('Select', () => {
  it('cerrado muestra el texto de ayuda y ninguna opción', () => {
    render(<Harness />);
    expect(trigger()).toHaveTextContent('Elige un estado');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(options()).toHaveLength(0);
  });

  it('marca solo la opción actual; elegir otra la emite, cierra y devuelve el foco', async () => {
    render(<Harness value="in_progress" />);
    expect(trigger()).toHaveTextContent('En curso');
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(names()).toEqual(['Pendiente', 'En curso', 'En aprobación', 'Cancelada']);
    expect(selected().map((o) => o.textContent)).toEqual(['En curso']);

    await userEvent.click(screen.getByRole('option', { name: 'En aprobación' }));
    expect(onChange.mock.calls).toEqual([['completed']]);
    await closed();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveTextContent('En aprobación');
  });

  it('se abre, se recorre y se elige solo con el teclado', async () => {
    render(<Harness value="in_progress" />);
    await userEvent.tab();
    expect(trigger()).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(active()).toBe('En curso');
    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe('En aprobación');
    // Recorrer no elige: la marcada sigue siendo la actual.
    expect(selected().map((o) => o.textContent)).toEqual(['En curso']);
    await userEvent.keyboard('{End}');
    expect(active()).toBe('Cancelada');
    await userEvent.keyboard('{Home}{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange.mock.calls).toEqual([['completed']]);
    await closed();
    expect(trigger()).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('escribir con la lista abierta lleva a la opción que empieza por ese texto', async () => {
    render(<Harness value="pending" />);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('can');
    expect(active()).toBe('Cancelada');
  });

  it('Esc cierra sin cambiar el valor y deja el foco en el control', async () => {
    render(<Harness value="pending" />);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}{ArrowDown}{Escape}');
    await closed();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveTextContent('Pendiente');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('tocar la capa de fuera cierra sin cambiar el valor', async () => {
    render(<Harness value="pending" />);
    await userEvent.click(trigger());
    fireEvent.click(document.querySelector('[popover]')!);
    await closed();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('entrega al control el error y su descripción', () => {
    render(<Harness error="Elige el estado." />);
    expect(trigger()).toHaveAttribute('aria-invalid', 'true');
    expect(trigger()).toHaveAccessibleDescription('Elige el estado.');
  });

  it('con `search` y más de 8 opciones filtra sin distinguir mayúsculas ni tildes', async () => {
    render(<Harness search options={COMPANIES} />);
    await userEvent.click(trigger());
    const box = screen.getByRole('combobox', SEARCH);
    await userEvent.type(box, 'cafe');
    expect(names()).toEqual(['Café Andino']);
    await userEvent.clear(box);
    await userEvent.type(box, 'PETALO');
    expect(names()).toEqual(['Pétalo Studio']);
    await userEvent.clear(box);
    await userEvent.type(box, 'zzz');
    expect(options()).toHaveLength(0);
    expect(screen.getByText(/coincid/i)).toBeInTheDocument();
  });

  it('en el campo de búsqueda, Enter elige y no envía el formulario', async () => {
    render(<Harness search options={COMPANIES} />);
    await userEvent.click(trigger());
    await userEvent.type(screen.getByRole('combobox', SEARCH), 'nube');
    await userEvent.keyboard('{Enter}');
    expect(onChange.mock.calls).toEqual([['co-5']]);
    expect(onSubmit).not.toHaveBeenCalled();
    await closed();
    expect(trigger()).toHaveFocus();
  });

  it.each([
    ['con 8 opciones', { search: true, options: COMPANIES.slice(0, 8) }],
    ['sin `search`', { options: COMPANIES }],
  ])('%s no hay campo de búsqueda', async (_case, props) => {
    render(<Harness {...props} />);
    await userEvent.click(trigger());
    expect(options()).toHaveLength(props.options.length);
    expect(screen.queryByRole('combobox', SEARCH)).not.toBeInTheDocument();
  });

  it.each([
    ['sin búsqueda', {}],
    ['con búsqueda', { search: true, options: COMPANIES }],
  ])('%s, el combobox con foco señala su lista y la opción activa', async (_case, props) => {
    render(<Harness {...props} />);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    const focused = () => document.activeElement as HTMLElement;
    const pointed = (attribute: string) => document.getElementById(focused().getAttribute(attribute) ?? '');
    await waitFor(() => expect(focused()).toHaveRole('combobox'));
    expect(focused()).toHaveAttribute('aria-expanded', 'true');
    const list = pointed('aria-controls');
    expect(list).toBe(screen.getByRole('listbox'));
    expect(pointed('aria-activedescendant')).toBe(options()[0]);
    await userEvent.keyboard('{ArrowDown}');
    expect(pointed('aria-activedescendant')).toBe(options()[1]);
    expect(list).toContainElement(options()[1]!);
  });

  it('cargando no ofrece opciones', async () => {
    render(<Harness loading />);
    await userEvent.click(trigger());
    expect(options()).toHaveLength(0);
    expect(screen.getByText(/cargando/i)).toBeInTheDocument();
  });

  it('sin opciones lo dice, y muestra la nota cuando la hay', async () => {
    const { rerender } = render(<Harness options={[]} emptyText="No hay nada aquí." />);
    await userEvent.click(trigger());
    expect(screen.getByText('No hay nada aquí.')).toBeInTheDocument();
    rerender(<Harness options={STATES} note="Lista recortada a 500" />);
    expect(screen.getByText('Lista recortada a 500')).toBeInTheDocument();
  });
});
