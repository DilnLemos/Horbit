import '@testing-library/jest-dom/vitest';

// jsdom no implementa la Popover API (F1-22). Se imita lo que usan los controles: abrir y cerrar,
// `:popover-open`, el evento `toggle` y el cierre con Esc de `popover="auto"`. El toque fuera y la
// capa superior se comprueban en e2e/controls.spec.ts.
// (Las pruebas de la Pages Function corren sin DOM.)
if (typeof HTMLElement !== 'undefined' && !('showPopover' in HTMLElement.prototype)) {
  const OPEN = 'data-popover-open';
  const change = (el: HTMLElement, open: boolean) => {
    if (el.hasAttribute(OPEN) === open) return;
    const states = { oldState: open ? 'closed' : 'open', newState: open ? 'open' : 'closed' };
    el.dispatchEvent(Object.assign(new Event('beforetoggle'), states));
    el.toggleAttribute(OPEN, open);
    setTimeout(() => el.dispatchEvent(Object.assign(new Event('toggle'), states)));
  };
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      change(this, true);
    },
    hidePopover(this: HTMLElement) {
      change(this, false);
    },
    togglePopover(this: HTMLElement, force?: boolean) {
      change(this, force ?? !this.hasAttribute(OPEN));
    },
  });
  const matches = Element.prototype.matches;
  Element.prototype.matches = function (this: Element, selector: string) {
    return matches.call(this, selector.replaceAll(':popover-open', `[${OPEN}]`));
  } as typeof matches;
  const style = document.createElement('style');
  // jsdom oculta `[popover]:not(:popover-open)` sin saber del simulacro: hay que mostrar lo abierto.
  style.textContent = `[popover]:not([${OPEN}]) { display: none } [popover][${OPEN}] { display: block }`;
  document.head.append(style);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const open = [...document.querySelectorAll<HTMLElement>(`[popover][${OPEN}]`)].filter(
      (el) => el.getAttribute('popover') !== 'manual',
    );
    open.at(-1)?.hidePopover();
  });
}
// Otros huecos de jsdom.
if (typeof window !== 'undefined') {
  Element.prototype.scrollIntoView ??= () => {};
  window.matchMedia ??= (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
}
