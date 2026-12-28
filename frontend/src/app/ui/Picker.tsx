import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type ToggleEvent } from 'react';

interface PickerProps {
  open: boolean;
  onClose: () => void;
  /** Junto a qué se abre el panel. */
  anchor: RefObject<HTMLElement | null>;
  /** Quién recibe el foco al cerrar (por defecto, el ancla). */
  returnFocus?: RefObject<HTMLElement | null>;
  /** En móvil sube como hoja inferior en vez de anclarse. */
  sheet?: boolean;
  /** Panel `dialog`: Tab gira dentro. Sin él, Tab cierra y sigue. */
  dialog?: boolean;
  label?: string;
  id?: string;
  /** Ancho mínimo del panel en escritorio (px). */
  width?: number;
  /** Cinta oscura sobre la hoja (búsqueda, mes, hora). */
  header?: ReactNode;
  children: ReactNode;
}

const FOCUSABLE = 'input, button:not([disabled]), [tabindex="0"]';

/**
 * Capa de los controles de selección: `popover="auto"` transparente a pantalla completa (queda por
 * encima de un diálogo sin recortarse) con el panel dentro. Tocar la capa lo cierra y el toque no
 * llega a lo de debajo; Esc cierra solo el panel y el foco vuelve al control.
 */
export function Picker(props: PickerProps) {
  const { open, anchor, sheet, dialog, label, id, width = 0, header, children } = props;
  const layer = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const latest = useRef(props);
  latest.current = props;
  // El contenido se monta al abrir por primera vez y se conserva para la salida.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  function place() {
    const el = layer.current;
    const panel = box.current;
    const target = anchor.current;
    if (!el || !panel || !target) return;
    el.style.top = el.style.height = '';
    const s = panel.style;
    s.top = s.bottom = s.left = s.width = s.maxHeight = '';
    if (sheet && window.matchMedia('(max-width: 639.98px)').matches) {
      // La hoja sigue al área visible para no quedar bajo el teclado.
      const view = window.visualViewport;
      if (view) {
        el.style.top = `${view.offsetTop}px`;
        el.style.height = `${view.height}px`;
      }
      return;
    }
    const rect = target.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    s.width = `${Math.min(Math.max(rect.width, width), vw - 16)}px`;
    const height = panel.offsetHeight;
    const below = vh - rect.bottom - 14;
    const above = rect.top - 14;
    const up = height > below && height <= above;
    if (height <= below) s.top = `${rect.bottom + 6}px`;
    else if (up) s.bottom = `${vh - rect.top + 6}px`;
    // No cabe a ningún lado: se pega abajo, tapando el control.
    else s.top = `${Math.max(8, vh - height - 8)}px`;
    s.left = `${Math.max(8, Math.min(rect.left, vw - panel.offsetWidth - 8))}px`;
    s.transformOrigin = up ? 'bottom left' : 'top left';
  }

  useLayoutEffect(() => {
    const el = layer.current;
    if (!el) return;
    const back = () => (latest.current.returnFocus ?? latest.current.anchor).current;
    if (open) {
      wasOpen.current = true;
      if (!el.matches(':popover-open')) el.showPopover();
      place();
      const first = el.querySelector<HTMLElement>('[data-autofocus]');
      // En táctil la búsqueda no se enfoca sola: el teclado taparía la lista.
      const touchSearch = first?.matches('input') && window.matchMedia('(pointer: coarse)').matches;
      (first && !touchSearch ? first : back())?.focus({ preventScroll: true });
    } else if (wasOpen.current) {
      wasOpen.current = false;
      const inside = el.contains(document.activeElement) || document.activeElement === document.body;
      if (el.matches(':popover-open')) el.hidePopover();
      if (inside) back()?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const { onClose } = latest.current;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Tab') {
        if (!latest.current.dialog) return onClose();
        const items = [...box.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (item) => item.tabIndex >= 0 && item.getClientRects().length,
        );
        const at = items.indexOf(document.activeElement as HTMLElement);
        const next = items.at((at + (event.shiftKey ? -1 : 1)) % items.length);
        event.preventDefault();
        next?.focus();
      }
    };
    const move = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) place();
    };
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => place());
    if (box.current) resize?.observe(box.current);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', move, true);
    window.addEventListener('resize', move);
    window.visualViewport?.addEventListener('resize', move);
    return () => {
      resize?.disconnect();
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', move, true);
      window.removeEventListener('resize', move);
      window.visualViewport?.removeEventListener('resize', move);
    };
  }, [open]);

  return (
    <div
      ref={layer}
      popover="auto"
      className="picker"
      data-sheet={sheet || undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      onToggle={(e: ToggleEvent<HTMLDivElement>) => {
        if (e.newState === 'closed' && open && !layer.current?.matches(':popover-open')) props.onClose();
      }}
    >
      {/* Mientras se desvanece ya no se puede usar ni se anuncia. */}
      <div ref={box} className="picker-box" inert={!open} aria-hidden={!open || undefined}>
        {mounted && (
          <>
            {sheet && (
              <button type="button" className="picker-dismiss" aria-label="Cerrar lista" onClick={props.onClose}>
                <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
            <div id={id} role={dialog ? 'dialog' : undefined} aria-label={label} className="picker-panel">
              <div className="universe" data-intensity="soft" aria-hidden="true" />
              {header && (
                <div className="picker-ribbon space">
                  <div className="picker-stars" aria-hidden="true" />
                  <div className="relative">{header}</div>
                </div>
              )}
              <div className="picker-sheet paper">{children}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
