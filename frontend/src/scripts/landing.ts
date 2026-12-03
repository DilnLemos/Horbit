import { gsap } from 'gsap';
import CustomEase from 'gsap/CustomEase';
import ScrollTrigger from 'gsap/ScrollTrigger';

import { motionPaused } from './universe';

gsap.registerPlugin(ScrollTrigger, CustomEase);

/** Mismas curvas que --ease-out-expo y --ease-in-out del sistema de diseño. */
const OUT = CustomEase.create('horbit-out', 'M0,0 C0.22,1 0.36,1 1,1');
const IN_OUT = CustomEase.create('horbit-in-out', 'M0,0 C0.77,0 0.175,1 1,1');

const pad = (n: number) => String(n).padStart(2, '0');

/** El cronómetro de la tarjeta «En marcha» cuenta de verdad (no con movimiento reducido ni en pausa). */
function startClock(reduce: boolean): () => void {
  const clock = document.querySelector<HTMLElement>('[data-clock]');
  if (!clock || reduce) return () => undefined;
  const [h, m, s] = (clock.textContent ?? '00:00:00').split(':').map(Number);
  let seconds = h * 3600 + m * 60 + s;
  const id = window.setInterval(() => {
    if (motionPaused() || document.hidden) return;
    seconds += 1;
    clock.textContent = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }, 1000);
  return () => window.clearInterval(id);
}

/** La marquesina corre lineal y acelera un poco con la velocidad del scroll. */
function marqueeVelocity(): () => void {
  const animation = document.querySelector<HTMLElement>('[data-marquee] .marquee-track')?.getAnimations()[0];
  if (!animation) return () => undefined;
  const state = { rate: 1 };
  const toRate = gsap.quickTo(state, 'rate', {
    duration: 0.6,
    ease: 'power3.out',
    onUpdate: () => {
      animation.playbackRate = state.rate;
    },
  });
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => toRate(1 + gsap.utils.clamp(0, 3, Math.abs(self.getVelocity()) / 900)),
  });
  const settle = () => toRate(1);
  ScrollTrigger.addEventListener('scrollEnd', settle);
  return () => {
    ScrollTrigger.removeEventListener('scrollEnd', settle);
    animation.playbackRate = 1;
  };
}

/** La hoja de papel sube sobre el espacio; la captura del producto llega a su tamaño. */
function sheetRise(): void {
  const sheet = document.querySelector<HTMLElement>('[data-sheet]');
  const shot = document.querySelector<HTMLElement>('[data-shot]');
  if (sheet) {
    gsap.fromTo(
      sheet,
      { y: 120 },
      { y: 0, ease: 'none', scrollTrigger: { trigger: sheet, start: 'top bottom', end: 'top 35%', scrub: 0.6 } },
    );
  }
  if (shot) {
    gsap.fromTo(
      shot,
      { scale: 0.96, transformOrigin: '50% 0%' },
      { scale: 1, ease: 'none', scrollTrigger: { trigger: shot, start: 'top bottom', end: 'top 45%', scrub: 0.6 } },
    );
  }
}

/** Los tres pasos se apilan como páginas: cada tarjeta llega un poco después que la anterior. */
function stepsStack(): void {
  const section = document.querySelector<HTMLElement>('[data-steps]');
  const cards = section?.querySelectorAll<HTMLElement>('[data-step]');
  if (!section || !cards?.length) return;
  const timeline = gsap.timeline({
    scrollTrigger: { trigger: section.querySelector('ol'), start: 'top 95%', end: 'top 35%', scrub: 0.6 },
  });
  cards.forEach((card, i) => {
    timeline.fromTo(card, { y: 90 + i * 60, scale: 0.94 }, { y: 0, scale: 1, ease: 'none', duration: 1 }, i * 0.25);
  });
}

/** La cuenta de cobro se endereza y su sombra de tinta se desplaza (transform directo en cada hoja). */
function documentStraighten(): void {
  const section = document.querySelector<HTMLElement>('[data-doc-section]');
  const doc = section?.querySelector<HTMLElement>('[data-doc]');
  const back = section?.querySelector<HTMLElement>('[data-doc-back]');
  if (!section || !doc || !back) return;
  const scrollTrigger = { trigger: doc, start: 'top 90%', end: 'center 45%', scrub: 0.6 };
  gsap.fromTo(doc, { rotation: -2 }, { rotation: 0, ease: 'none', scrollTrigger });
  gsap.fromTo(
    back,
    // x/y a 0: GSAP lee el translate(%) inline como píxeles; el desplazamiento va solo en xPercent/yPercent.
    { x: 0, y: 0, xPercent: 7, yPercent: 16, rotation: 4 },
    { xPercent: 3, yPercent: 5, rotation: 1.5, ease: 'none', scrollTrigger },
  );
}

/** Títulos de sección: suben y aparecen una vez. */
function revealHeadings(): void {
  const items = gsap.utils.toArray<HTMLElement>('.reveal-up');
  gsap.set(items, { opacity: 0, y: 24 });
  ScrollTrigger.batch(items, {
    start: 'top 88%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, ease: OUT, stagger: 0.06, clearProps: 'transform' }),
  });
}

/** El lema del cierre se revela por líneas, una vez. */
function closingLines(): void {
  const lines = gsap.utils.toArray<HTMLElement>('.closing-line');
  if (!lines.length) return;
  gsap.fromTo(
    lines,
    { clipPath: 'inset(0% 0% 100% 0%)', y: '0.3em' },
    {
      clipPath: 'inset(-30% -10% -30% -10%)',
      y: 0,
      duration: 0.6,
      ease: IN_OUT,
      stagger: 0.06,
      clearProps: 'clipPath,transform',
      scrollTrigger: { trigger: lines[0], start: 'top 85%', once: true },
    },
  );
}

/** Menú móvil (popover nativo): se cierra al elegir un destino de la página. */
function mobileMenu(): void {
  const menu = document.getElementById('menu');
  menu
    ?.querySelectorAll('[data-menu-link]')
    .forEach((link) => link.addEventListener('click', () => menu.hidePopover()));
}

export function initLanding(): void {
  mobileMenu();
  const mm = gsap.matchMedia();
  mm.add(
    {
      motion: '(prefers-reduced-motion: no-preference)',
      reduce: '(prefers-reduced-motion: reduce)',
      wide: '(min-width: 1024px)',
    },
    (context) => {
      const { reduce, wide } = context.conditions as { reduce: boolean; wide: boolean };
      const stopClock = startClock(reduce);
      let stopMarquee = () => undefined as void;
      if (!reduce) {
        stopMarquee = marqueeVelocity();
        sheetRise();
        documentStraighten();
        revealHeadings();
        closingLines();
        if (wide) stepsStack();
      }
      return () => {
        stopClock();
        stopMarquee();
      };
    },
  );
}
