import { gsap } from 'gsap';
import CustomEase from 'gsap/CustomEase';
import ScrollTrigger from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, CustomEase);

/** Misma curva que --ease-out-expo del sistema de diseño. */
const EASE = CustomEase.create('horbit-out', 'M0,0 C0.22,1 0.36,1 1,1');

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** El cronómetro del dial cuenta de verdad; se detiene con el botón de pausa. */
function startDialClock(root: HTMLElement): () => void {
  const clock = root.querySelector<HTMLElement>('[data-dial-clock]');
  if (!clock) return () => undefined;
  const [h, m, s] = (clock.textContent ?? '00:00:00').split(':').map(Number);
  let seconds = h * 3600 + m * 60 + s;
  const id = window.setInterval(() => {
    seconds += 1;
    clock.textContent = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }, 1000);
  return () => window.clearInterval(id);
}

function setupPause(reduced: boolean): void {
  const hero = document.querySelector<HTMLElement>('[data-hero-visual]');
  const button = document.querySelector<HTMLButtonElement>('[data-pause]');
  const label = document.querySelector<HTMLElement>('[data-pause-label]');
  if (!hero || !button || !label || reduced) return;

  let stop = startDialClock(hero);
  button.addEventListener('click', () => {
    const paused = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(paused));
    label.textContent = paused ? 'Reanudar animación' : 'Pausar animación';
    hero.toggleAttribute('data-paused', paused);
    if (paused) stop();
    else stop = startDialClock(hero);
  });
}

/**
 * Momento de la sección del producto: las pistas trabajadas de la franja se trazan una vez,
 * de izquierda a derecha, cuando la sección entra en pantalla. Con clip-path y no scaleX: así no se
 * aplastan las esquinas ni el contorno latón de la barra en curso (el inset negativo lo deja ver).
 */
function setupEphemerisMoment(): void {
  const section = document.querySelector<HTMLElement>('[data-moment]');
  if (!section) return;
  const bars = section.querySelectorAll<HTMLElement>('.eph-bar');
  gsap.fromTo(
    bars,
    { clipPath: 'inset(-2px 100% -2px -2px round 5px)' },
    {
      clipPath: 'inset(-2px -2px -2px -2px round 5px)',
      clearProps: 'clipPath',
      duration: 0.7,
      ease: EASE,
      stagger: { each: 0.035, from: 'start' },
      scrollTrigger: { trigger: section.querySelector('.product-frame'), start: 'top 75%', once: true },
    },
  );
}

export function initLanding(): void {
  const mm = gsap.matchMedia();
  mm.add({ reduce: '(prefers-reduced-motion: reduce)', motion: '(prefers-reduced-motion: no-preference)' }, (ctx) => {
    const { reduce } = ctx.conditions as { reduce: boolean };
    if (!reduce) setupEphemerisMoment();
  });
  setupPause(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
