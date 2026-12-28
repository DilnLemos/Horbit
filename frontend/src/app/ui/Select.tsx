import { Check, ChevronDown, Search } from 'lucide-react';
import {
  useEffect,
  Fragment,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';

import { Picker } from './Picker';

export interface Option {
  value: string;
  label: string;
  icon?: ReactNode;
  /** Contenido propio de la fila, en lugar de `label`. */
  text?: ReactNode;
  /** Dato secundario a la derecha. */
  hint?: ReactNode;
  /** Color del texto de la opción y, si está elegida, su contorno y fondo. */
  tone?: { text: string; selected: string };
  /** Encabezado bajo el que se agrupa (las opciones del grupo van seguidas). */
  group?: string;
  /** Texto adicional por el que se puede buscar. */
  keywords?: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  /** Campo de búsqueda cuando hay más de 8 opciones. */
  search?: boolean;
  searchLabel?: string;
  sheet?: boolean;
  /** Cinta con contexto sobre la lista. */
  title?: ReactNode;
  prefix?: string;
  /** Icono del control cuando la opción elegida no trae uno. */
  icon?: ReactNode;
  loading?: boolean;
  emptyText?: ReactNode;
  note?: ReactNode;
  disabled?: boolean;
  /** Ancho mínimo del panel (px). */
  width?: number;
  /** Clases del control; con `bare` sustituyen el aspecto de campo. */
  className?: string;
  bare?: boolean;
  ref?: Ref<HTMLButtonElement>;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** Sin mayúsculas ni tildes. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Desplegable de Horbit (patrón combobox + listbox de APG). */
export function Select({
  value,
  onChange,
  options,
  placeholder,
  search,
  searchLabel = 'Buscar',
  sheet,
  title,
  prefix,
  icon,
  loading,
  emptyText,
  note,
  disabled,
  width = 224,
  className = '',
  bare,
  ref,
  'aria-label': ariaLabel,
  ...aria
}: SelectProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => trigger.current!);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: '', time: 0 });

  const searchable = !!search && options.length > 8;
  const shown = loading
    ? []
    : searchable && query
      ? options.filter((o) => fold(`${o.label} ${o.keywords ?? ''}`).includes(fold(query.trim())))
      : options;
  const active = Math.min(at, shown.length - 1);
  const activeId = active >= 0 ? `${listId}-${active}` : undefined;
  const selected = options.find((o) => o.value === value);
  // Solo con búsqueda el foco entra al panel; en lo demás se queda en el control, también con cinta.
  const dialog = searchable;
  if (disabled && open) setOpen(false);

  // La opción elegida de una lista larga queda a la vista. Sin `scrollIntoView`: movería la hoja al subir.
  useEffect(() => {
    const option = open && activeId ? document.getElementById(activeId) : null;
    const list = option?.parentElement;
    if (option && list) list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
  }, [open]);

  // El buscador puede llegar con la lista ya abierta (mientras cargaba). En táctil no se enfoca solo.
  useEffect(() => {
    if (open && searchable && !window.matchMedia('(pointer: coarse)').matches)
      searchInput.current?.focus({ preventScroll: true });
  }, [searchable]);

  function show() {
    if (disabled) return;
    setQuery('');
    setAt(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  }

  function choose(option: Option) {
    setOpen(false);
    if (option.value !== value) onChange(option.value);
  }

  function move(next: number) {
    const index = Math.max(0, Math.min(shown.length - 1, next));
    setAt(index);
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: 'nearest' });
  }

  function onKeyDown(event: KeyboardEvent) {
    const { key } = event;
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    const inSearch = event.target instanceof HTMLInputElement;
    if (key === 'ArrowDown') move(active + 1);
    else if (key === 'ArrowUp') move(active - 1);
    else if (key === 'Home' && !inSearch) move(0);
    else if (key === 'End' && !inSearch) move(shown.length - 1);
    else if (key === 'Enter' || (key === ' ' && !inSearch)) {
      if (shown[active]) choose(shown[active]);
    } else if (!inSearch && key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.time < 600 ? typed.current.text : '') + key, time: now };
      const found = shown.findIndex((o) => fold(o.label).startsWith(fold(typed.current.text)));
      if (found >= 0) move(found);
    } else return;
    // Enter elige: nunca envía el formulario.
    event.preventDefault();
  }

  return (
    <>
      <button
        {...aria}
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={ariaLabel ?? prefix}
        aria-haspopup={dialog ? 'dialog' : 'listbox'}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && !dialog ? activeId : undefined}
        aria-disabled={disabled || undefined}
        className={`picker-trigger ${bare ? '' : 'field'} ${className}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        {prefix && (
          <span className="text-ink-3" aria-hidden="true">
            {prefix}
          </span>
        )}
        {selected?.icon ?? icon}
        <span className={`min-w-0 truncate ${selected ? '' : 'font-normal text-ink-3'}`}>
          {selected?.label ?? placeholder}
        </span>
        <span className={bare ? 'ml-auto' : 'picker-chevron'} aria-hidden="true">
          <ChevronDown className={bare ? 'size-3.5' : 'size-[18px]'} strokeWidth={1.75} />
        </span>
      </button>
      <Picker
        open={open}
        onClose={() => setOpen(false)}
        anchor={trigger}
        sheet={sheet}
        dialog={dialog}
        width={width}
        id={dialog ? listId : undefined}
        label={dialog ? (ariaLabel ?? 'Opciones') : undefined}
        header={
          dialog || title ? (
            <div className="flex flex-col gap-2">
              {title}
              {searchable && (
                <label className="picker-search">
                  <Search className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <input
                    ref={searchInput}
                    type="search"
                    // APG: lo que tiene el foco es el combobox que señala la lista.
                    role="combobox"
                    aria-expanded="true"
                    aria-autocomplete="list"
                    data-autofocus
                    aria-label={searchLabel}
                    placeholder={searchLabel}
                    aria-controls={`${listId}-list`}
                    aria-activedescendant={activeId}
                    autoComplete="off"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setAt(0);
                    }}
                    onKeyDown={onKeyDown}
                  />
                </label>
              )}
            </div>
          ) : undefined
        }
      >
        <div
          role="listbox"
          id={dialog ? `${listId}-list` : listId}
          aria-label={ariaLabel ?? prefix ?? 'Opciones'}
          aria-describedby={note ? `${listId}-note` : undefined}
          // Es lo que se desplaza: el margen negativo y el relleno dejan las opciones donde estaban en la hoja.
          className="relative -m-1.5 flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain p-1.5"
          onMouseDown={(e) => e.preventDefault()}
        >
          {shown.map((option, i) => {
            const isSelected = option.value === value;
            return (
              <Fragment key={option.value}>
                {option.group && option.group !== shown[i - 1]?.group && (
                  <div role="presentation" className="px-2.5 pt-2.5 pb-1 text-[0.8125rem] font-medium text-ink-2">
                    {option.group}
                  </div>
                )}
                <div
                  role="option"
                  id={`${listId}-${i}`}
                  aria-selected={isSelected}
                  data-active={i === active || undefined}
                  className={`picker-option ${(isSelected ? option.tone?.selected : option.tone?.text) ?? ''}`}
                  onPointerMove={() => i !== active && setAt(i)}
                  onClick={() => choose(option)}
                >
                  {option.icon}
                  <span className="min-w-0 flex-1">{option.text ?? option.label}</span>
                  {option.hint && (
                    <span className="shrink-0 text-[0.8125rem] font-normal text-ink-2 tnum">{option.hint}</span>
                  )}
                  {isSelected && <Check className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
                </div>
              </Fragment>
            );
          })}
          {/* Como los encabezados de grupo: al final de la lista y desplazándose con ella. */}
          {note && (
            <div role="presentation" id={`${listId}-note`} className="picker-message">
              {note}
            </div>
          )}
        </div>
        {loading ? (
          <p role="status" className="picker-message">
            Cargando…
          </p>
        ) : shown.length === 0 ? (
          <p role="status" className="picker-message">
            {query ? 'Nada coincide con lo que buscas.' : emptyText}
          </p>
        ) : null}
      </Picker>
    </>
  );
}
