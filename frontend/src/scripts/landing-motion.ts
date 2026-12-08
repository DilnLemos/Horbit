/**
 * Movimiento con scroll de la landing (GSAP + ScrollTrigger). Se carga aparte y tarde (ver
 * `landing.ts`): nada de esto se ve en el primer pantallazo, así que no compite con el primer
 * pintado ni con las fuentes.
 */
import { gsap } from 'gsap';
import CustomEase from 'gsap/CustomEase';
import ScrollTrigger from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, CustomEase);

/** Mismas curvas que --ease-out-expo y --ease-in-out del sistema de diseño. */
const OUT = CustomEase.create('horbit-out', 'M0,0 C0.22,1 0.36,1 1,1');
const IN_OUT = CustomEase.create('horbit-in-out', 'M0,0 C0.77,0 0.175,1 1,1');

/**
 * Lo que ya está en pantalla cuando llega este módulo no se mueve ni se oculta: entraría con un
 * salto. Todas las lecturas de layout se hacen aquí, juntas y antes de cualquier escritura de
 * GSAP, para no forzar un reflow por elemento.
 */
type Below = (el: Element | null | undefined) => boolean;
function measureBelowFold(elements: (Element | null | undefined)[]): Below {
  const fold = window.innerHeight;
  const below = new Set<Element>();
  for (const el of elements) if (el && el.getBoundingClientRect().top >= fold) below.add(el);
  return (el) => !!el && below.has(el);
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
function sheetRise(sheet: HTMLElement | null, shot: HTMLElement | null, below: Below): void {
  if (sheet && below(sheet)) {
    gsap.fromTo(
      sheet,
      { y: 120 },
      { y: 0, ease: 'none', scrollTrigger: { trigger: sheet, start: 'top bottom', end: 'top 35%', scrub: 0.6 } },
    );
  }
  if (shot && below(shot)) {
    gsap.fromTo(
      shot,
      { scale: 0.96, transformOrigin: '50% 0%' },
      { scale: 1, ease: 'none', scrollTrigger: { trigger: shot, start: 'top bottom', end: 'top 45%', scrub: 0.6 } },
    );
  }
}

/** Los tres pasos se apilan como páginas: cada tarjeta llega un poco después que la anterior. */
function stepsStack(list: HTMLElement | null, below: Below): void {
  const cards = list?.querySelectorAll<HTMLElement>('[data-step]');
  if (!list || !cards?.length || !below(list)) return;
  const timeline = gsap.timeline({
    scrollTrigger: { trigger: list, start: 'top 95%', end: 'top 35%', scrub: 0.6 },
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
  // Parte de la misma pose que el estilo inline: aunque ya se vea, no salta.
  const scrollTrigger = { trigger: doc, start: 'top 90%', end: 'center 45%', scrub: 0.6 };
  gsap.fromTo(doc, { rotation: -2 }, { rotation: 0, ease: 'none', scrollTrigger });
  gsap.fromTo(
    back,
    // x/y a 0: GSAP lee el translate(%) inline como píxeles; el desplazamiento va solo en xPercent/yPercent.
    { x: 0, y: 0, xPercent: 7, yPercent: 16, rotation: 4 },
    { xPercent: 3, yPercent: 5, rotation: 1.5, ease: 'none', scrollTrigger },
  );
}

/** Títulos de sección: suben y aparecen una vez (solo los que aún no se han visto). */
function revealHeadings(items: HTMLElement[]): void {
  if (!items.length) return;
  gsap.set(items, { opacity: 0, y: 24 });
  ScrollTrigger.batch(items, {
    start: 'top 88%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, ease: OUT, stagger: 0.06, clearProps: 'transform' }),
  });
}

/** El lema del cierre se revela por líneas, una vez. */
function closingLines(lines: HTMLElement[]): void {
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

export function initMotion(): void {
  const mm = gsap.matchMedia();
  mm.add(
    {
      reduce: '(prefers-reduced-motion: reduce)',
      wide: '(min-width: 1024px)',
    },
    (context) => {
      const { reduce, wide } = context.conditions as { reduce: boolean; wide: boolean };
      if (reduce) return;
      const sheet = document.querySelector<HTMLElement>('[data-sheet]');
      const shot = document.querySelector<HTMLElement>('[data-shot]');
      const steps = document.querySelector<HTMLElement>('[data-steps] ol');
      const headings = gsap.utils.toArray<HTMLElement>('.reveal-up');
      const lines = gsap.utils.toArray<HTMLElement>('.closing-line');
      // Lecturas primero (un solo layout), escrituras después.
      const below = measureBelowFold([sheet, shot, steps, ...headings, lines[0]]);

      const stopMarquee = marqueeVelocity();
      sheetRise(sheet, shot, below);
      documentStraighten();
      revealHeadings(headings.filter(below));
      if (below(lines[0])) closingLines(lines);
      if (wide) stepsStack(steps, below);
      return () => stopMarquee();
    },
  );
}
