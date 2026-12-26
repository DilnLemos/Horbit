import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';

import { Dialog } from './Dialog';
import { FormError } from './Field';

// La notificación se prueba a través de `FormError`. jsdom no aplica Tailwind ni implementa
// popover: el corte de 640 px y la capa superior se cubren en e2e/notifications.spec.ts.

const MESSAGE = 'Ese horario se cruza con otro registro.';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const mount = (ui: ReactNode) => render(ui, { wrapper: StrictMode });
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const closeButtons = () => screen.queryAllByRole('button', { name: 'Cerrar aviso', hidden: true });

/** La notificación sigue en pantalla y no está saliendo (la salida la deja `inert`). */
function expectStaying() {
  expect(closeButtons()).toHaveLength(1);
  expect(closeButtons()[0].closest('[inert]')).toBeNull();
}

/** Tras 7000 ms de cuenta limpia: sigue a los 6999 y se ha ido 300 ms después de los 7000. */
function expectLeavesAfterSevenSeconds() {
  advance(6999);
  expectStaying();
  advance(1);
  advance(300);
  expect(closeButtons()).toHaveLength(0);
}

describe('notificación de error de formulario', () => {
  // AC-NOTI-02
  it('se va sola a los 7 s y el panel de error permanece', () => {
    mount(<FormError message={MESSAGE} />);
    expect(screen.getAllByText(MESSAGE)).toHaveLength(2); // panel y notificación
    expectLeavesAfterSevenSeconds();
    expect(screen.getAllByText(MESSAGE)).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGE);
  });

  // AC-NOTI-02
  it.each([
    ['el puntero encima', (b: HTMLElement) => fireEvent.pointerEnter(b), (b: HTMLElement) => fireEvent.pointerLeave(b)],
    ['el foco', (b: HTMLElement) => act(() => b.focus()), (b: HTMLElement) => act(() => b.blur())],
  ])('con %s no se va, y al soltarla cuenta otros 7 s', (_, hold, release) => {
    mount(<FormError message={MESSAGE} />);
    advance(5000);
    expectStaying();
    const button = closeButtons()[0];
    hold(button);
    advance(20_000);
    expectStaying();
    release(button);
    expectLeavesAfterSevenSeconds();
  });

  // AC-NOTI-02
  it('«Cerrar aviso» la quita sin cerrar el diálogo ni borrar lo escrito', () => {
    const onClose = vi.fn();
    mount(
      <Dialog open onClose={onClose} title="Registrar horas">
        <input aria-label="Nota" defaultValue="Reunión" />
        <FormError message={MESSAGE} />
      </Dialog>,
    );
    expectStaying();
    fireEvent.click(closeButtons()[0]);
    advance(300);
    expect(closeButtons()).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nota')).toHaveValue('Reunión');
    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGE);
  });

  // AC-NOTI-02 (doble toque)
  it.each([
    ['«Cerrar aviso»', () => fireEvent.click(closeButtons()[0])],
    ['un reintento', (retry: () => void) => retry()],
  ])('tras %s sigue 300 ms inerte, reteniendo un segundo toque', (_, leave) => {
    const { rerender } = mount(<FormError message={MESSAGE} />);
    leave(() => rerender(<FormError message={null} />));
    advance(299);
    expect(closeButtons()).toHaveLength(1);
    expect(closeButtons()[0].closest('[inert]')).not.toBeNull();
    advance(1);
    expect(closeButtons()).toHaveLength(0);
  });

  // AC-NOTI-03
  it('al reintentar se quita, y el mismo error vuelve a avisar con sus 7 s completos', () => {
    const { rerender } = mount(<FormError message={MESSAGE} />);
    advance(5000);
    rerender(<FormError message={null} />);
    advance(300);
    expect(closeButtons()).toHaveLength(0);
    rerender(<FormError message={MESSAGE} />);
    expectLeavesAfterSevenSeconds();
  });

  // AC-NOTI-03
  it('nunca hay más de una: la última sustituye a la anterior, y al cerrar el formulario se quita', () => {
    const forms = (first: string | null, second: string | null) => (
      <>
        <FormError message={first} />
        <FormError message={second} />
      </>
    );
    const { rerender } = mount(forms('Error del perfil.', null));
    rerender(forms('Error del perfil.', 'Error de la contraseña.'));
    advance(300);
    expect(closeButtons()).toHaveLength(1);
    expect(screen.getAllByText('Error del perfil.')).toHaveLength(1); // solo su panel
    expect(screen.getAllByText('Error de la contraseña.')).toHaveLength(2);
    rerender(<p>Sin formulario</p>);
    expect(closeButtons()).toHaveLength(0);
  });

  // AC-NOTI-05
  it('hay una sola alerta, no mueve el foco y al cerrarla el foco vuelve a donde estaba', () => {
    const form = (message: string | null) => (
      <>
        <button type="button">Guardar</button>
        <FormError message={message} />
      </>
    );
    const { rerender } = mount(form(null));
    const save = screen.getByRole('button', { name: 'Guardar' });
    act(() => save.focus());
    rerender(form(MESSAGE));
    expect(screen.getAllByText(MESSAGE)).toHaveLength(2);
    expect(screen.getAllByRole('alert', { hidden: true })).toHaveLength(1);
    expect(save).toHaveFocus();
    const close = closeButtons()[0];
    act(() => close.focus());
    fireEvent.click(close);
    expect(save).toHaveFocus();
  });
});
