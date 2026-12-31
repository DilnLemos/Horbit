import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentType } from 'react';
import { BrowserRouter } from 'react-router';

// AC-FEED-01, 03, 05 y 06 (feedback.spec.md): el formulario «Reportar o sugerir».
const h = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../../ui/Toast', () => ({ useToast: () => h.toast }));
vi.mock('../../session', () => ({ useUser: () => ({ email: 'ana@example.com' }) }));

type Props = { open: boolean; onClose: () => void };
let FeedbackDialog: ComponentType<Props>;

// Ruta en una variable: si el módulo falta, falla cada prueba por separado y no la recolección.
beforeEach(async () => {
  const path = './FeedbackDialog';
  ({ FeedbackDialog } = await import(/* @vite-ignore */ path));
});

// jsdom no implementa el diálogo modal nativo.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

const fetchMock = vi.fn<typeof fetch>();
const onClose = vi.fn();

beforeEach(() => {
  h.toast.mockReset();
  onClose.mockReset();
  fetchMock.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function open(url = '/app/calendar') {
  window.history.pushState({}, '', url);
  function Harness() {
    const [isOpen, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Abrir</button>
        <FeedbackDialog
          open={isOpen}
          onClose={() => {
            onClose();
            setOpen(false);
          }}
        />
      </>
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BrowserRouter>
        <Harness />
      </BrowserRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
}

const dialog = () => screen.getByRole('dialog', { name: 'Reportar o sugerir' });
const button = (name: string | RegExp) => within(dialog()).getByRole('button', { name });
const bugBox = () => within(dialog()).getByRole<HTMLTextAreaElement>('textbox', { name: 'Cuéntanos qué pasó' });
const ideaBox = () => within(dialog()).getByRole<HTMLTextAreaElement>('textbox', { name: 'Cuéntanos tu idea' });
const write = (value: string) => fireEvent.change(bugBox(), { target: { value } });
const send = () => userEvent.click(button('Enviar'));
const sentBody = (call = 0) => JSON.parse(fetchMock.mock.calls[call]![1]!.body as string) as unknown;
const reply = (status: number, code: string, message: string, details: object[] = []) =>
  new Response(JSON.stringify({ error: { code, message, details } }), { status });

describe('FeedbackDialog', () => {
  it('abre en «Un error», con el foco en el mensaje y los datos que se agregan solos (AC-FEED-03)', () => {
    open();
    expect(button('Un error')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Una sugerencia')).toHaveAttribute('aria-pressed', 'false');
    expect(bugBox()).toHaveFocus();
    for (const data of [/nombre/i, /correo/i, /sección/i, /navegador/i, /fecha y hora/i]) {
      expect(dialog()).toHaveTextContent(data);
    }
    expect(dialog()).toHaveTextContent('la sección (Calendario)');
    expect(bugBox()).toHaveAccessibleDescription(/datos de clientes, importes ni contraseñas/i);
  });

  it('cambiar el tipo cambia la etiqueta y conserva lo escrito', async () => {
    open();
    write('No se mueve el bloque');
    await userEvent.click(button('Una sugerencia'));
    expect(button('Una sugerencia')).toHaveAttribute('aria-pressed', 'true');
    expect(ideaBox()).toHaveValue('No se mueve el bloque');
    await userEvent.click(button('Un error'));
    expect(bugBox()).toHaveValue('No se mueve el bloque');
  });

  it.each([
    ['/app/calendar?view=week&date=2026-11-18', 'calendar'],
    ['/app/companies?id=4f0c2d1e-0000-4000-8000-000000000001', 'companies'],
    ['/app/reports?company=abc&from=2026-11-01&to=2026-11-30', 'reports'],
    ['/app/admin/users?q=ana', 'admin'],
  ])('desde %s envía solo tipo, mensaje y la sección «%s» (AC-FEED-01, 03)', async (url, section) => {
    open(url);
    write('El bloque no se mueve');
    await send();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/feedback');
    expect(fetchMock.mock.calls[0]![1]!.method).toBe('POST');
    expect(sentBody()).toEqual({ kind: 'bug', message: 'El bloque no se mueve', section });
    expect(h.toast.mock.calls[0]![0]).toBe('Reporte enviado. Gracias.');
    expect(h.toast.mock.calls[0]![2]).toBe('Si necesitamos más datos, te escribimos a ana@example.com.');
    expect(window.location.pathname + window.location.search).toBe(url);
  });

  it('una sugerencia viaja como «suggestion» y confirma con su aviso', async () => {
    open();
    await userEvent.click(button('Una sugerencia'));
    fireEvent.change(ideaBox(), { target: { value: 'Exportar a Excel' } });
    await send();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(sentBody()).toEqual({ kind: 'suggestion', message: 'Exportar a Excel', section: 'calendar' });
    expect(h.toast.mock.calls[0]![0]).toBe('Sugerencia enviada. Gracias.');
  });

  it.each(['', '   \n  '])('con el mensaje %j no envía y devuelve el foco al campo', async (value) => {
    open();
    write(value);
    await send();
    expect(await within(dialog()).findByText('Escribe qué pasó.')).toBeInTheDocument();
    expect(bugBox()).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
    // Al cambiar de tipo tras el intento, el error habla del tipo nuevo.
    await userEvent.click(button('Una sugerencia'));
    expect(await within(dialog()).findByText('Escribe tu idea.')).toBeInTheDocument();
    expect(within(dialog()).queryByText('Escribe qué pasó.')).not.toBeInTheDocument();
  });

  it('admite 2000 emojis: cada uno cuenta como un carácter', async () => {
    open();
    write('🚀'.repeat(2000));
    await send();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()).toMatchObject({ message: '🚀'.repeat(2000) });
  });

  it('al pegar 2001 caracteres no recorta, dice por cuánto se pasó y no envía', async () => {
    open();
    await userEvent.click(bugBox());
    await userEvent.paste('a'.repeat(2001));
    expect(bugBox().value).toHaveLength(2001);
    await send();
    expect(await within(dialog()).findByText('Te pasaste por 1 carácter. Acorta el mensaje.')).toBeInTheDocument();
    expect(bugBox().value).toHaveLength(2001);
    expect(bugBox()).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('anuncia el largo solo al llegar a 1800 y al pasar de 2000 (AC-FEED-06)', () => {
    open();
    const said = () => within(dialog()).getByRole('status').textContent;
    write('a'.repeat(1799));
    expect(said()).toBe('');
    write('a'.repeat(1800));
    const near = said();
    expect(near).not.toBe('');
    write('a'.repeat(1801));
    expect(said()).toBe(near);
    write('a'.repeat(2001));
    expect(said()).not.toBe(near);
    expect(said()).not.toBe('');
  });

  it.each([
    [503, 'feedback_not_sent', 'No pudimos enviar tu mensaje.', []],
    [429, 'rate_limited', 'Llegaste al límite de envíos de hoy.', []],
    [404, 'not_found', 'Ruta no encontrada.', []],
    [422, 'validation_error', 'Revisa los campos marcados.', [{ field: 'section', message: 'Sección no válida.' }]],
  ])('%i %s: muestra el error, conserva tipo y texto y deja reintentar (AC-FEED-05)', async (...args) => {
    const [status, code, message, details] = args;
    fetchMock.mockImplementationOnce(async () => reply(status, code, message, details));
    open();
    await expectKeptAndRetried(message);
  });

  it('sin conexión muestra el error, conserva tipo y texto y deja reintentar (AC-FEED-05)', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    open();
    await expectKeptAndRetried('No pudimos conectar con el servidor. Revisa tu conexión.');
  });

  async function expectKeptAndRetried(message: string) {
    await userEvent.click(button('Una sugerencia'));
    fireEvent.change(ideaBox(), { target: { value: 'Exportar a Excel 🚀' } });
    await send();
    await waitFor(() => expect(within(dialog()).getByRole('alert')).toHaveTextContent(message));
    expect(ideaBox()).toHaveValue('Exportar a Excel 🚀');
    expect(button('Una sugerencia')).toHaveAttribute('aria-pressed', 'true');
    expect(onClose).not.toHaveBeenCalled();
    expect(h.toast).not.toHaveBeenCalled();

    await send();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentBody(1)).toEqual(sentBody(0));
    expect(h.toast.mock.calls[0]![0]).toBe('Sugerencia enviada. Gracias.');
  }

  it('un 422 en message se muestra junto al campo y le devuelve el foco', async () => {
    fetchMock.mockImplementationOnce(async () =>
      reply(422, 'validation_error', 'Revisa los campos marcados.', [
        { field: 'message', message: 'Texto no válido.' },
      ]),
    );
    open();
    write('Hola');
    await send();
    await waitFor(() => expect(bugBox()).toHaveAccessibleDescription(/Texto no válido\./));
    expect(bugBox()).toHaveFocus();
    expect(bugBox()).toHaveValue('Hola');
  });

  it('mientras envía bloquea los controles y no se puede cerrar', async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (resolve = r)));
    open();
    write('Hola');
    await send();
    await waitFor(() => expect(button(/^Enviando/)).toBeDisabled());
    expect(bugBox()).toHaveAttribute('readonly');
    expect(button('Un error')).toBeDisabled();
    expect(button('Una sugerencia')).toBeDisabled();
    expect(button('Cerrar')).toBeDisabled();
    await userEvent.click(button('Cerrar'));
    await userEvent.click(button('Cancelar'));
    fireEvent(dialog(), new Event('cancel', { cancelable: true })); // Esc
    expect(onClose).not.toHaveBeenCalled();
    resolve(new Response(null, { status: 204 }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('al volver a abrirlo empieza vacío, en «Un error» y sin el error anterior', async () => {
    fetchMock.mockImplementationOnce(async () => reply(503, 'feedback_not_sent', 'No pudimos enviar tu mensaje.'));
    open();
    await userEvent.click(button('Una sugerencia'));
    fireEvent.change(ideaBox(), { target: { value: 'Exportar a Excel' } });
    await send();
    await waitFor(() => expect(within(dialog()).getByRole('alert')).toBeInTheDocument());
    await userEvent.click(button('Cancelar'));
    fireEvent.animationEnd(document.querySelector('dialog')!);
    // Ni un instante: un lector de pantalla anunciaría el error viejo.
    const observer = new MutationObserver(() => {});
    observer.observe(document.body, { childList: true, subtree: true });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const touched = observer.takeRecords().flatMap((record) => [...record.addedNodes, ...record.removedNodes]);
    observer.disconnect();
    expect(touched.length).toBeGreaterThan(0);
    expect(touched.map((node) => node.textContent).join()).not.toContain('No pudimos enviar');
    expect(button('Un error')).toHaveAttribute('aria-pressed', 'true');
    expect(bugBox()).toHaveValue('');
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
  });
});
