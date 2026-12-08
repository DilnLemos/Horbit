/**
 * Arranque de la landing: solo lo imprescindible y sin dependencias (cabe en línea en el HTML).
 * El movimiento con scroll (GSAP + ScrollTrigger, ~50 KB) vive en `landing-motion.ts` y se pide
 * cuando hace falta: al primer gesto de scroll o teclado, o si la hoja ya asoma en pantalla.
 * Así no compite con el primer pintado, las fuentes ni el LCP.
 */

const REDUCE = '(prefers-reduced-motion: reduce)';
/** Mismo atributo que fija «Pausar animación» (MotionToggle / Base.astro). */
const motionPaused = () => document.documentElement.hasAttribute('data-motion-paused');

const pad = (n: number) => String(n).padStart(2, '0');

/** El cronómetro de la tarjeta «En marcha» cuenta de verdad (no con movimiento reducido ni en pausa). */
function startClock(): () => void {
  const clock = document.querySelector<HTMLElement>('[data-clock]');
  if (!clock) return () => undefined;
  const [h, m, s] = (clock.textContent ?? '00:00:00').split(':').map(Number);
  let seconds = h * 3600 + m * 60 + s;
  const id = window.setInterval(() => {
    if (motionPaused() || document.hidden) return;
    seconds += 1;
    clock.textContent = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }, 1000);
  return () => window.clearInterval(id);
}

/** Menú móvil (popover nativo): se cierra al elegir un destino de la página. */
function mobileMenu(): void {
  const menu = document.getElementById('menu');
  menu
    ?.querySelectorAll('[data-menu-link]')
    .forEach((link) => link.addEventListener('click', () => menu.hidePopover()));
}

const INTENT_EVENTS = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Llama a `load` una sola vez: al primer gesto o cuando la hoja de papel está a punto de verse. */
function onFirstIntent(load: () => void): void {
  let done = false;
  let io: IntersectionObserver | undefined;
  const go = () => {
    if (done) return;
    done = true;
    INTENT_EVENTS.forEach((type) => window.removeEventListener(type, go));
    io?.disconnect();
    load();
  };
  INTENT_EVENTS.forEach((type) => window.addEventListener(type, go, { passive: true }));
  const sheet = document.querySelector('[data-sheet]');
  if (sheet) {
    io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && go(), {
      rootMargin: '0px 0px 20% 0px',
    });
    io.observe(sheet);
  }
}

export function initLanding(): void {
  mobileMenu();

  const reduce = window.matchMedia(REDUCE);
  let stopClock = reduce.matches ? () => undefined : startClock();

  let motionRequested = false;
  const requestMotion = () => {
    if (motionRequested) return;
    motionRequested = true;
    onFirstIntent(() => {
      import('./landing-motion').then((m) => m.initMotion());
    });
  };
  // Con movimiento reducido no se descarga GSAP; si la preferencia cambia, se arma entonces.
  if (!reduce.matches) requestMotion();
  reduce.addEventListener('change', (event) => {
    stopClock();
    stopClock = event.matches ? () => undefined : startClock();
    if (!event.matches) requestMotion();
  });
}
