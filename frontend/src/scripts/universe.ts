/**
 * Fondo de universo: estrellas pintadas una vez en un lienzo, unas pocas estrellas que titilan
 * (CSS) y un meteorito de vez en cuando (Web Animations, solo transform y opacity).
 *
 * Se pausa cuando la pestaña está oculta o el fondo no se ve, y no lanza meteoritos con
 * `prefers-reduced-motion: reduce`. Devuelve una función de limpieza.
 */

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** «Pausar animación» (MotionToggle): detiene órbitas, marquesina y meteoritos en toda la página. */
export const MOTION_EVENT = 'horbit:motion';
export const motionPaused = () => document.documentElement.hasAttribute('data-motion-paused');
const motionOff = () => reducedMotion() || motionPaused();

/** Generador pseudoaleatorio con semilla: el cielo es el mismo en cada visita y al redimensionar. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TINTS = ['255,255,255', '255,255,255', '255,255,255', '214,222,255', '255,214,236'];

/** Recibe el tamaño ya medido (ResizeObserver): no lee el layout, así que no fuerza un reflow. */
function paintStars(canvas: HTMLCanvasElement, density: number, width: number, height: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const rand = seeded(20261202);
  const count = Math.round((w * h) / density);
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const big = rand() > 0.94;
    const r = big ? 0.9 + rand() * 0.8 : 0.35 + rand() * 0.6;
    const alpha = big ? 0.75 + rand() * 0.25 : 0.25 + rand() * 0.55;
    ctx.fillStyle = `rgba(${TINTS[Math.floor(rand() * TINTS.length)]},${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function placeTwinkles(root: HTMLElement, count: number) {
  const rand = seeded(7);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const star = document.createElement('span');
    star.className = 'twinkle';
    star.setAttribute('aria-hidden', 'true');
    star.style.left = `${(rand() * 96 + 2).toFixed(2)}%`;
    star.style.top = `${(rand() * 92 + 4).toFixed(2)}%`;
    star.style.setProperty('--tw', `${(3 + rand() * 4).toFixed(2)}s`);
    star.style.setProperty('--td', `${(-rand() * 6).toFixed(2)}s`);
    frag.appendChild(star);
  }
  root.appendChild(frag);
}

export interface UniverseOptions {
  /** Píxeles cuadrados por estrella: menor = cielo más denso. */
  density?: number;
  /** Estrellas que titilan. */
  twinkles?: number;
  /** Espera entre meteoritos, en ms [mín, máx]. */
  meteorEvery?: [number, number];
}

export function mountUniverse(root: HTMLElement, options: UniverseOptions = {}): () => void {
  const { density = 2600, twinkles = 10, meteorEvery = [3500, 9000] } = options;
  const canvas = root.querySelector<HTMLCanvasElement>('canvas');
  const rand = Math.random;

  // El ResizeObserver avisa una vez al empezar (tras el primer layout) y en cada cambio de tamaño,
  // con el tamaño ya calculado: pinta sin getBoundingClientRect ni reflow forzado.
  let raf = 0;
  let size = { width: 0, height: 0 };
  const resizeObserver = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    size = { width, height };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => canvas && paintStars(canvas, density, width, height));
  });
  if (canvas) resizeObserver.observe(canvas);

  if (!root.querySelector('.twinkle')) placeTwinkles(root, twinkles);

  // Meteoritos: solo cuando se ven y la pestaña está activa.
  let visible = true;
  let timer = 0;
  let alive = 0;
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  });
  intersection.observe(root);

  function launch() {
    if (motionOff() || document.hidden || !visible || alive >= 2) return;
    const { width, height } = size; // el lienzo ocupa todo el fondo (inset: 0)
    if (width < 1 || height < 1) return;
    const meteor = document.createElement('span');
    meteor.className = 'meteor';
    meteor.setAttribute('aria-hidden', 'true');
    const len = 120 + rand() * 140;
    meteor.style.setProperty('--len', `${len}px`);
    // Caen de arriba a la derecha hacia abajo a la izquierda, con algo de variación.
    const angle = 148 + rand() * 30; // grados, 0 = derecha
    const rad = (angle * Math.PI) / 180;
    const startX = width * (0.35 + rand() * 0.75);
    const startY = -40 + rand() * height * 0.35;
    const travel = Math.max(width, height) * (0.45 + rand() * 0.35);
    const dx = Math.cos(rad) * travel;
    const dy = Math.sin(rad) * travel;
    // El extremo brillante (derecha del trazo, origen del giro) apunta hacia donde viaja.
    const rotate = `rotate(${angle}deg)`;
    const at = (x: number, y: number) => `translate(${x - len}px, ${y}px) ${rotate}`;
    root.appendChild(meteor);
    alive++;
    const duration = 900 + rand() * 700;
    const animation = meteor.animate(
      [
        { transform: at(startX, startY), opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { opacity: 0.9, offset: 0.7 },
        { transform: at(startX + dx, startY + dy), opacity: 0 },
      ],
      { duration, easing: 'linear', fill: 'forwards' },
    );
    animation.onfinish = () => {
      meteor.remove();
      alive--;
    };
  }

  function schedule() {
    window.clearTimeout(timer);
    if (motionOff() || document.hidden || !visible) return;
    const [min, max] = meteorEvery;
    timer = window.setTimeout(
      () => {
        launch();
        schedule();
      },
      min + rand() * (max - min),
    );
  }

  const onVisibility = () => {
    if (document.hidden) window.clearTimeout(timer);
    else schedule();
  };
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener(MOTION_EVENT, schedule);
  // El primero llega pronto para que el cielo se sienta vivo.
  timer = window.setTimeout(
    () => {
      launch();
      schedule();
    },
    1200 + rand() * 1500,
  );

  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
    resizeObserver.disconnect();
    intersection.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener(MOTION_EVENT, schedule);
    root.querySelectorAll('.meteor').forEach((m) => m.remove());
  };
}

/** Pausa las órbitas CSS cuando no se ven o la pestaña está oculta. */
export function pauseOrbitsWhenHidden(system: HTMLElement): () => void {
  let visible = true;
  const sync = () => {
    if (visible && !document.hidden) system.removeAttribute('data-paused');
    else system.setAttribute('data-paused', '');
  };
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  io.observe(system);
  document.addEventListener('visibilitychange', sync);
  return () => {
    io.disconnect();
    document.removeEventListener('visibilitychange', sync);
  };
}
