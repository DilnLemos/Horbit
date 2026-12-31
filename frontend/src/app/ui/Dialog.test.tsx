import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';

import { ConfirmDialog, Dialog } from './Dialog';

// jsdom no implementa el diálogo modal nativo.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

afterEach(() => vi.useRealTimers());

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Abrir</button>
      <Dialog
        open={open}
        onClose={() => {
          onClose();
          setOpen(false);
        }}
        title="Ficha"
      >
        <p>Contenido</p>
      </Dialog>
    </>
  );
}

function dialog() {
  return document.querySelector('dialog') as HTMLDialogElement;
}

function openIt() {
  const opener = screen.getByRole('button', { name: 'Abrir' });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

describe('Dialog', () => {
  it('abre en modal y renderiza el contenido', () => {
    render(<Harness />);
    expect(dialog().open).toBe(false);
    openIt();
    expect(dialog().open).toBe(true);
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });

  it('al cerrar mantiene el diálogo en salida y lo cierra al terminar la animación', () => {
    render(<Harness />);
    const opener = openIt();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    // Durante la salida sigue abierto, marcado, inerte y con su contenido.
    expect(dialog().open).toBe(true);
    expect(dialog()).toHaveAttribute('data-closing');
    expect(dialog()).toHaveAttribute('inert');
    expect(screen.getByText('Contenido')).toBeInTheDocument();
    // La animación de un hijo no cierra el diálogo.
    fireEvent.animationEnd(screen.getByText('Contenido'));
    expect(dialog().open).toBe(true);
    fireEvent.animationEnd(dialog());
    expect(dialog().open).toBe(false);
    expect(dialog()).not.toHaveAttribute('data-closing');
    expect(screen.queryByText('Contenido')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('si animationend no llega, cierra con el temporizador de reserva', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const opener = openIt();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(dialog().open).toBe(true);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(dialog().open).toBe(false);
    expect(screen.queryByText('Contenido')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('Esc y clic en el fondo siguen el mismo camino, sin llamar dos veces a onClose', () => {
    const onClose = vi.fn();
    const { unmount } = render(<Harness onClose={onClose} />);
    openIt();
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog(), cancel);
    expect(cancel.defaultPrevented).toBe(true); // el cierre nativo inmediato queda anulado
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog()).toHaveAttribute('data-closing');
    // Un segundo Esc o un clic en el fondo durante la salida no repiten onClose.
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    fireEvent.pointerDown(dialog());
    fireEvent.click(dialog());
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.animationEnd(dialog());
    expect(dialog().open).toBe(false);
    unmount();

    const again = vi.fn();
    render(<Harness onClose={again} />);
    openIt();
    fireEvent.pointerDown(dialog());
    fireEvent.click(dialog());
    expect(again).toHaveBeenCalledTimes(1);
    expect(dialog()).toHaveAttribute('data-closing');
  });

  it('reabrir durante la salida la cancela sin cerrar el diálogo', () => {
    vi.useFakeTimers();
    render(<Harness />);
    openIt();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(dialog()).toHaveAttribute('data-closing');
    // El botón de abrir queda tras el modal; el padre reabre igualmente (p. ej. por un atajo).
    fireEvent.click(screen.getByRole('button', { name: 'Abrir', hidden: true }));
    expect(dialog()).not.toHaveAttribute('data-closing');
    expect(dialog()).not.toHaveAttribute('inert');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(dialog().open).toBe(true);
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });

  it('al reabrir durante la salida devuelve el foco al diálogo', () => {
    // En el navegador el `inert` de la salida saca el foco del diálogo (queda en <body>); al
    // reabrir, el diálogo ya está abierto y no pasa por showModal(), así que hay que reenfocarlo.
    function WithField() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Abrir</button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Ficha">
            <form>
              <label>
                Nombre
                <input />
              </label>
            </form>
          </Dialog>
        </>
      );
    }
    render(<WithField />);
    openIt();
    expect(screen.getByLabelText('Nombre')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    (document.activeElement as HTMLElement).blur(); // lo que hace `inert` en el navegador
    expect(document.body).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir', hidden: true }));
    expect(dialog()).not.toHaveAttribute('data-closing');
    expect(screen.getByLabelText('Nombre')).toHaveFocus();
  });

  it('conserva el último contenido durante la salida aunque el padre lo vacíe', () => {
    function Emptying() {
      const [item, setItem] = useState<string | null>('Hola');
      return (
        <Dialog open={item !== null} onClose={() => setItem(null)} title="Ficha">
          <p>{item}</p>
        </Dialog>
      );
    }
    render(<Emptying />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.getByText('Hola')).toBeInTheDocument();
    fireEvent.animationEnd(dialog());
    expect(screen.queryByText('Hola')).not.toBeInTheDocument();
  });

  it('ConfirmDialog usa la misma salida', () => {
    function C() {
      const [open, setOpen] = useState(true);
      return (
        <ConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          onConfirm={() => {}}
          title="Eliminar"
          message="¿Seguro?"
          confirmLabel="Eliminar"
        />
      );
    }
    render(<C />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(dialog()).toHaveAttribute('data-closing');
    expect(screen.getByText('¿Seguro?')).toBeInTheDocument();
    fireEvent.animationEnd(dialog());
    expect(dialog().open).toBe(false);
  });

  // AC-FEED-06
  it('returnFocus recibe el foco solo si quien abrió ya no existe', () => {
    function WithFallback({ openerStays }: { openerStays: boolean }) {
      const [open, setOpen] = useState(false);
      const fallback = useRef<HTMLButtonElement>(null);
      return (
        <>
          <button ref={fallback}>Más</button>
          {(openerStays || !open) && <button onClick={() => setOpen(true)}>Abrir</button>}
          <Dialog open={open} onClose={() => setOpen(false)} title="Ficha" returnFocus={fallback}>
            <p>Contenido</p>
          </Dialog>
        </>
      );
    }
    const closeIt = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
      fireEvent.animationEnd(dialog());
    };

    const { unmount } = render(<WithFallback openerStays />);
    const opener = openIt();
    closeIt();
    expect(opener).toHaveFocus();
    unmount();

    render(<WithFallback openerStays={false} />);
    openIt();
    closeIt();
    expect(screen.getByRole('button', { name: 'Más' })).toHaveFocus();
  });
});
