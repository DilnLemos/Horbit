import { ArrowDown, ArrowUp, ArrowUpToLine, GripVertical } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';

import { useMoveTask, type TaskFilters } from '../../api/hooks';
import { isClosed, type Task } from '../../api/types';
import { Spinner } from '../../ui/Button';
import { useToast } from '../../ui/Toast';
import { dropTarget } from './reorder';

const THRESHOLD = 5;

/** En la tabla se mueven las celdas: transformar un `<tr>` no funciona en todos los navegadores. */
const parts = (row: Element): HTMLElement[] =>
  row instanceof HTMLTableRowElement ? [...row.cells] : [row as HTMLElement];

function shift(row: Element, y: number, ms = 0) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const el of parts(row)) {
    el.style.transition = ms && !still ? `transform ${ms}ms var(--ease-out-expo)` : '';
    el.style.transform = y ? `translateY(${y}px)` : '';
  }
}

/** Safari en iPhone puede desplazar la página pese a `touch-action`; React registra `touchmove` como pasivo. */
function holdTouch(el: HTMLButtonElement | null) {
  const hold = (e: TouchEvent) => e.cancelable && e.preventDefault();
  el?.addEventListener('touchmove', hold, { passive: false });
  return () => el?.removeEventListener('touchmove', hold);
}

interface Drag {
  id: string;
  from: number;
  to: number;
  /** Última posición del puntero en la ventana. */
  y: number;
  startY: number;
  startDocY: number;
  /** Solo tras superar el umbral. */
  rows?: HTMLElement[];
  boxes: { top: number; bottom: number }[];
  frame: number;
}

/**
 * Orden manual de la lista: un control por actividad que se arrastra (Pointer Events) o se pulsa
 * para abrir el menú, el anuncio de la posición y el foco tras mover.
 */
export function useReorder({
  items,
  offset,
  total,
  pageSize,
  filters,
  stale,
}: {
  items: Task[];
  offset: number;
  total: number;
  pageSize: number;
  filters: TaskFilters;
  /** La lista que se ve todavía es la de los filtros anteriores. */
  stale: boolean;
}) {
  const move = useMoveTask();
  const toast = useToast();
  const menuId = useId();
  const list = useRef<HTMLDivElement>(null);
  const hole = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const invoker = useRef<{ el: HTMLElement; top: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const [menuTask, setMenuTask] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [done, setDone] = useState<{ id: string; position: number | null } | null>(null);

  const busy = move.isPending || stale;
  // Las cerradas van al final de la lista: el índice entre las abiertas es el de la página.
  const ids = items.filter((t) => !isClosed(t.status)).map((t) => t.id);
  const order = items.map((t) => t.id).join();

  const settle = (ms: number) => list.current?.querySelectorAll('[data-row]').forEach((row) => shift(row, 0, ms));

  function send(id: string, where: { target_id: string } | { at: number }, side: 'before' | 'after', position: number) {
    setAnnouncement('');
    move.mutate(
      { id, side, filters, ...where },
      {
        onSuccess: (moved) => {
          if (!moved) toast('Ya es la última de las actividades abiertas.');
          setDone({ id, position: moved ? position : null });
        },
        onError: () => {
          toast('No se pudo guardar el orden. La actividad volvió a su lugar.', 'error');
          setDone({ id, position: null });
        },
      },
    );
  }

  // ---------- Arrastre ----------

  function stop() {
    const d = drag.current;
    drag.current = null;
    if (!d?.rows) return null;
    cancelAnimationFrame(d.frame);
    d.rows[d.from]?.removeAttribute('data-lifted');
    if (hole.current) hole.current.hidden = true;
    if (line.current) line.current.hidden = true;
    return d as Drag & { rows: HTMLElement[] };
  }

  function cancel() {
    if (stop()) {
      dragged.current = true;
      settle(250);
    }
  }

  /** Coloca la fila bajo el puntero, el hueco del origen y la línea del destino. */
  function paint(d: Drag & { rows: HTMLElement[] }) {
    const origin = d.boxes[d.from]!;
    // La fila no sale de las movibles: si saliera, alargaría la página (o la recortaría la tabla).
    const min = d.boxes[0]!.top - origin.top;
    const max = d.boxes[d.boxes.length - 1]!.bottom - origin.bottom;
    const dy = Math.min(max, Math.max(min, d.y + window.scrollY - d.startDocY));
    shift(d.rows[d.from]!, dy);
    const center = (i: number) => (d.boxes[i]!.top + d.boxes[i]!.bottom) / 2;
    let to = d.from;
    while (to > 0 && origin.top + dy < center(to - 1)) to--;
    while (to < d.rows.length - 1 && origin.bottom + dy > center(to + 1)) to++;
    d.to = to;

    const base = list.current!.getBoundingClientRect().top + window.scrollY;
    if (hole.current) {
      hole.current.hidden = false;
      hole.current.style.top = `${origin.top - base}px`;
      hole.current.style.height = `${origin.bottom - origin.top}px`;
    }
    if (line.current) {
      line.current.hidden = to === d.from;
      const edge = to < d.from ? d.boxes[to]!.top - 5 : d.boxes[to]!.bottom + 3;
      line.current.style.top = `${edge - base}px`;
    }
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>, id: string) {
    dragged.current = false;
    if (busy || e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const from = ids.indexOf(id);
    const y = e.clientY;
    drag.current = { id, from, to: from, y, startY: y, startDocY: y + window.scrollY, boxes: [], frame: 0 };
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    d.y = e.clientY;
    if (!d.rows) {
      if (Math.abs(d.y - d.startY) < THRESHOLD) return;
      // Tabla y tarjetas están en el DOM; solo cuentan las visibles.
      d.rows = [...list.current!.querySelectorAll<HTMLElement>('[data-row]')].filter((r) => r.getClientRects().length);
      d.boxes = d.rows.map((r) => {
        const box = r.getBoundingClientRect();
        return { top: box.top + window.scrollY, bottom: box.bottom + window.scrollY };
      });
      d.rows[d.from]?.setAttribute('data-lifted', '');
      const scroll = () => {
        // Cerca de los bordes la página avanza sola (abajo está el dock en móvil).
        const speed = d.y < 80 ? -10 : d.y > window.innerHeight - 110 ? 10 : 0;
        if (speed) {
          window.scrollBy(0, speed);
          paint(d as Drag & { rows: HTMLElement[] });
        }
        d.frame = requestAnimationFrame(scroll);
      };
      d.frame = requestAnimationFrame(scroll);
    }
    paint(d as Drag & { rows: HTMLElement[] });
  }

  function onPointerUp() {
    const d = stop();
    if (!d) return;
    dragged.current = true;
    const { from, to, rows, boxes } = d;
    if (to === from) return settle(250);
    // La fila queda donde se soltó y las demás le abren sitio hasta que llega el orden nuevo.
    const gap = boxes.length > 1 ? boxes[1]!.top - boxes[0]!.bottom : 0;
    const size = boxes[from]!.bottom - boxes[from]!.top + gap;
    rows.forEach((row, i) => {
      if (i !== from) shift(row, i >= to && i < from ? size : i > from && i <= to ? -size : 0, 200);
    });
    shift(rows[from]!, to < from ? boxes[to]!.top - boxes[from]!.top : boxes[to]!.bottom - boxes[from]!.bottom, 200);
    const { target_id, side } = dropTarget(ids, from, to);
    send(d.id, { target_id }, side, offset + to);
  }

  // Al llegar el orden nuevo se quitan los desplazamientos; si la lista cambia a mitad, se cancela.
  useLayoutEffect(() => {
    // Si se canceló un arrastre, el clic de soltar no debe abrir el menú.
    if (stop()) dragged.current = true;
    settle(0);
  }, [order]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancel();
    const onScroll = () => {
      const from = invoker.current;
      // El menú es fijo: si su control se desplaza, se cierra.
      if (from && Math.abs(from.el.getBoundingClientRect().top - from.top) > 2) {
        invoker.current = null;
        menu.current?.hidePopover();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
      stop();
    };
  }, []);

  // Tras guardar (o fallar): foco en la actividad o, si salió de la página, en la lista.
  useEffect(() => {
    if (!done) return;
    setDone(null);
    settle(done.position === null ? 250 : 0); // solo «vuelve» si no se movió
    const control = [...(list.current?.querySelectorAll<HTMLElement>(`[data-move="${done.id}"]`) ?? [])].find(
      (el) => el.getClientRects().length,
    );
    const active = document.activeElement;
    // Si la persona ya se fue a otra parte, no se le quita el foco.
    if (!active || active === document.body || list.current?.contains(active) || menu.current?.contains(active)) {
      (control ?? list.current)?.focus();
    }
    if (done.position === null) return;
    const place = done.position + 1;
    setAnnouncement(`Puesto ${place} de ${total}`);
    if (!control) toast(`La actividad quedó en el puesto ${place}, en la página ${Math.ceil(place / pageSize)}.`);
  }, [done]);

  // ---------- Menú ----------

  function openMenu(e: MouseEvent<HTMLButtonElement>, id: string) {
    // `detail` es 0 con el teclado: ahí nunca hubo arrastre.
    if (busy || (dragged.current && e.detail !== 0)) return e.preventDefault();
    setMenuTask(id);
    const box = e.currentTarget.getBoundingClientRect();
    invoker.current = { el: e.currentTarget, top: box.top };
    const up = box.bottom + 170 > window.innerHeight;
    Object.assign(menu.current!.style, {
      left: `${box.left}px`,
      top: up ? 'auto' : `${box.bottom + 4}px`,
      bottom: up ? `${window.innerHeight - box.top + 4}px` : 'auto',
      transformOrigin: up ? '22px bottom' : '22px top',
    });
  }

  const index = menuTask ? ids.indexOf(menuTask) : -1;
  const at = offset + index;
  // La actividad del menú salió de la lista: se cierra, para no mover a ciegas.
  useEffect(() => {
    const el = menu.current;
    if (!menuTask || index >= 0 || !el?.matches(':popover-open')) return;
    const inside = el.contains(document.activeElement);
    el.hidePopover();
    if (inside) list.current?.focus();
  }, [menuTask, index]);
  const next = items[index + 1];
  const actions = [
    {
      label: 'Subir un puesto',
      Icon: ArrowUp,
      disabled: at === 0,
      run: (id: string) => send(id, index > 0 ? { target_id: ids[index - 1]! } : { at: at - 1 }, 'before', at - 1),
    },
    {
      label: 'Bajar un puesto',
      Icon: ArrowDown,
      disabled: next ? isClosed(next.status) : at + 1 >= total,
      run: (id: string) => send(id, next ? { target_id: next.id } : { at: at + 1 }, 'after', at + 1),
    },
    {
      label: 'Mover al principio',
      Icon: ArrowUpToLine,
      disabled: at === 0,
      run: (id: string) => send(id, offset === 0 ? { target_id: ids[0]! } : { at: 0 }, 'before', 0),
    },
  ];

  const control = (task: Task) => (
    <button
      ref={holdTouch}
      type="button"
      data-move={task.id}
      popoverTarget={menuId}
      aria-label={`Mover «${task.title}»`}
      aria-disabled={busy || undefined}
      onClick={(e) => openMenu(e, task.id)}
      onPointerDown={(e) => onPointerDown(e, task.id)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      className="relative grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-full text-ink-2 transition-colors duration-120 select-none hover:bg-sunken active:cursor-grabbing"
    >
      <GripVertical className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
      {move.isPending && move.variables.id === task.id && <Spinner className="absolute inset-1 size-9" />}
    </button>
  );

  /** Hueco del origen y línea del destino, dentro de `listRef`. */
  const marks = (
    <>
      <div
        ref={hole}
        hidden
        className="pointer-events-none absolute inset-x-0 rounded-[16px] border-[1.5px] border-dashed border-line-strong"
        aria-hidden="true"
      />
      <div
        ref={line}
        hidden
        className="pointer-events-none absolute inset-x-0 z-[11] h-0.5 bg-ink before:absolute before:-top-[3px] before:left-0 before:size-2 before:rounded-full before:border-2 before:border-ink before:bg-surface"
        aria-hidden="true"
      />
    </>
  );

  const overlays = (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div
        ref={menu}
        id={menuId}
        popover="auto"
        className="move-menu w-56"
        onToggle={(e) => {
          if (e.newState === 'open') {
            menu.current?.querySelector<HTMLElement>('button:not([aria-disabled="true"])')?.focus();
          }
        }}
      >
        {actions.map(({ label, Icon, disabled, run }) => (
          <button
            key={label}
            type="button"
            aria-disabled={disabled || undefined}
            onClick={() => {
              if (disabled || busy || !menuTask || index < 0) return;
              menu.current?.hidePopover();
              run(menuTask);
            }}
            className="touch-target flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-[0.875rem] font-medium hover:bg-ground focus-visible:bg-ground aria-disabled:opacity-40"
          >
            <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    </>
  );

  return { control, listRef: list, marks, overlays };
}
