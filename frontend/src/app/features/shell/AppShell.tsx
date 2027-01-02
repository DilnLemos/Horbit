import {
  Building2,
  CalendarDays,
  FileText,
  House,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquarePlus,
  Settings,
  Shield,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';

import { useLogout } from '../../api/hooks';
import { useUser } from '../../session';
import { Dialog } from '../../ui/Dialog';
import { Logo, OrbitGlyph } from '../../ui/misc';
import { Universe } from '../../ui/Universe';
import { EmailVerificationBanner } from './EmailVerification';
import { FeedbackDialog } from './FeedbackDialog';
import { DockTimerButton, TimerBlock, TimerRoundButton, TimerScreen } from '../timer/TimerViews';

/** Solo para rol admin, separado del resto (Figma «Raíl · administrador»). */
const ADMIN = { to: '/app/admin', label: 'Administración', icon: Shield };
/** Secciones que en móvil viven en «Más» (el botón se marca activo dentro de ellas). */
const MORE_SECTIONS = ['/app/companies', '/app/reports', '/app/settings', ADMIN.to];

const NAV = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/activities', label: 'Actividades', icon: ListChecks },
  { to: '/app/calendar', label: 'Calendario', icon: CalendarDays },
  { to: '/app/companies', label: 'Empresas', icon: Building2 },
  { to: '/app/reports', label: 'Reportes', icon: FileText },
  { to: '/app/settings', label: 'Configuración', icon: Settings },
];

/** Enlace del raíl: la pastilla activa es blanca con texto de tinta. */
function railLinkClass({ isActive }: { isActive: boolean }) {
  return `touch-target group flex h-11 items-center gap-3 rounded-full px-4 text-[0.9375rem] transition-colors duration-120 ${
    isActive ? 'bg-star-100 font-semibold text-[#0d0d12]' : 'text-ink hover:bg-white/8'
  }`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** «America/Bogota» → «Bogotá». */
function cityOf(timezone: string): string {
  const city = timezone.split('/').pop()?.replace(/_/g, ' ') ?? timezone;
  return city === 'Bogota' ? 'Bogotá' : city;
}

function Avatar({ className = 'size-9 text-[0.8125rem]' }: { className?: string }) {
  const user = useUser();
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-[#c5a6ff] font-semibold text-[#0d0d12] ${className}`}
      aria-hidden="true"
    >
      {initials(user.full_name)}
    </span>
  );
}

function Account() {
  const user = useUser();
  const logout = useLogout();
  return (
    <div className="flex items-center gap-3 px-1">
      <NavLink
        to="/app/settings"
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-mist"
      >
        <Avatar />
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-[0.8125rem] font-medium transition-colors duration-120 group-hover:text-star-100"
            data-testid="account-name"
          >
            {user.full_name}
          </p>
          <p className="truncate text-[0.6875rem] text-ink-3">
            {user.currency} · {cityOf(user.timezone)}
          </p>
        </div>
      </NavLink>
      <button
        type="button"
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className="touch-target grid size-9 place-items-center rounded-full text-ink-2 transition-colors duration-120 hover:bg-white/8 hover:text-ink"
      >
        <LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const logout = useLogout();
  const firstRender = useRef(true);
  const user = useUser();
  const isAdmin = user.role === 'admin';
  const inMore = MORE_SECTIONS.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  // Al cambiar de sección, el foco va al contenido (lectores de pantalla y teclado).
  useEffect(() => {
    setMoreOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="relative min-h-dvh">
      {/* Marco espacio: nebulosa, estrellas y meteoritos detrás de todo. */}
      <Universe className="!fixed" intensity="soft" options={{ meteorEvery: [6000, 14000], twinkles: 6 }} />

      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-star-100 px-4 py-2 font-semibold text-[#0d0d12] focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>

      {/* Escritorio (≥ 1280): raíl de 248 px */}
      <aside className="space fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col gap-7 overflow-y-auto px-3 pt-7 pb-5 xl:flex">
        <NavLink to="/app/dashboard" className="self-start rounded-full px-3" aria-label="Horbit, ir al dashboard">
          <Logo />
        </NavLink>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={railLinkClass}>
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
          {isAdmin && (
            <div className="mt-3 flex flex-col gap-3 pt-1">
              <hr className="border-space-700" />
              <NavLink to={ADMIN.to} className={railLinkClass} data-testid="nav-admin">
                <ADMIN.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                {ADMIN.label}
              </NavLink>
            </div>
          )}
        </nav>
        <div className="mt-auto flex flex-col gap-5">
          <TimerBlock />
          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            className="touch-target flex h-11 shrink-0 items-center gap-3 rounded-full px-4 text-[0.8125rem] text-ink-2 transition-colors duration-120 hover:bg-white/8 hover:text-ink"
          >
            <MessageSquarePlus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            Reportar o sugerir
          </button>
          <Account />
        </div>
      </aside>

      {/* Tableta (768–1279): raíl compacto de 76 px con iconos */}
      <aside className="space fixed inset-y-0 left-0 z-20 hidden w-[76px] flex-col items-center gap-6 overflow-y-auto pt-6 pb-5 md:flex xl:hidden">
        <NavLink to="/app/dashboard" className="rounded-full" aria-label="Horbit, ir al dashboard">
          <OrbitGlyph className="size-9" />
        </NavLink>
        <nav aria-label="Principal" className="flex flex-col items-center gap-1.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                `touch-target grid size-12 place-items-center rounded-full transition-colors duration-120 ${
                  isActive ? 'bg-star-100 text-[#0d0d12]' : 'text-ink hover:bg-white/8'
                }`
              }
            >
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </NavLink>
          ))}
          {isAdmin && (
            <>
              <hr className="my-2 w-8 border-space-700" />
              <NavLink
                to={ADMIN.to}
                aria-label={ADMIN.label}
                title={ADMIN.label}
                className={({ isActive }) =>
                  `touch-target grid size-12 place-items-center rounded-full transition-colors duration-120 ${
                    isActive ? 'bg-star-100 text-[#0d0d12]' : 'text-ink hover:bg-white/8'
                  }`
                }
              >
                <ADMIN.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </NavLink>
            </>
          )}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-4">
          <TimerRoundButton onOpen={() => setTimerOpen(true)} />
          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            aria-label="Reportar o sugerir"
            title="Reportar o sugerir"
            className="touch-target grid size-10 place-items-center rounded-full text-ink-2 transition-colors duration-120 hover:bg-white/8 hover:text-ink"
          >
            <MessageSquarePlus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => logout.mutate()}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="touch-target grid size-10 place-items-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
          >
            <LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <NavLink
            to="/app/settings"
            aria-label="Ir a tu perfil"
            title="Ir a tu perfil"
            className="rounded-full outline-none transition-opacity duration-120 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-mist"
          >
            <Avatar className="size-9 text-[0.75rem]" />
          </NavLink>
        </div>
      </aside>

      {/* Móvil (< 768): barra espacial de 60 px */}
      <header className="space relative z-10 flex h-[60px] items-center justify-between px-4 md:hidden">
        <NavLink
          to="/app/dashboard"
          className="-ml-1 flex min-h-11 items-center rounded-full px-1"
          aria-label="Horbit, ir al dashboard"
        >
          <Logo className="[&_.display]:text-[1.375rem] [&_.brand-mark]:size-7" />
        </NavLink>
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="-mr-1 grid size-11 place-items-center rounded-full"
          // El nombre incluye las iniciales que se ven (axe: label-content-name-mismatch).
          aria-label={`${initials(user.full_name)}: tu cuenta y más opciones`}
        >
          <Avatar />
        </button>
      </header>

      {/* La hoja de papel: donde se trabaja. */}
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="relative z-10 min-h-[calc(100dvh-60px)] rounded-t-[var(--radius-sheet)] bg-ground pb-32 text-ink outline-none md:my-3 md:mr-3 md:ml-[88px] md:min-h-[calc(100dvh-1.5rem)] md:rounded-[var(--radius-sheet)] md:pb-0 xl:ml-[260px]"
      >
        <div
          key={location.pathname}
          className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-10 sm:px-6 md:px-8 md:pt-9 xl:px-10 xl:pt-10"
        >
          <EmailVerificationBanner />
          {children}
        </div>
      </main>

      {/* Móvil: dock flotante */}
      <nav
        aria-label="Principal"
        className="space fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-between rounded-full border border-line bg-[#0d0d12] px-2 py-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.6)] md:hidden"
      >
        <DockLink to="/app/dashboard" label="Inicio" icon={House} />
        <DockLink to="/app/activities" label="Actividades" icon={ListChecks} />
        <DockTimerButton onOpen={() => setTimerOpen(true)} />
        <DockLink to="/app/calendar" label="Calendario" icon={CalendarDays} />
        <button ref={moreButton} type="button" onClick={() => setMoreOpen(true)} className={dockClass(inMore)}>
          <span
            className={`grid h-7 w-11 place-items-center rounded-full transition-colors duration-200 ${
              inMore ? 'bg-star-100 text-[#0d0d12]' : ''
            }`}
          >
            <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          Más
        </button>
      </nav>

      <Dialog open={timerOpen} onClose={() => setTimerOpen(false)} title="Cronómetro" tone="space" size="sm">
        <TimerScreen onClose={() => setTimerOpen(false)} />
      </Dialog>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="Más" size="sm">
        <nav aria-label="Más secciones" className="-mx-2 flex flex-col gap-1">
          {NAV.filter((n) => !['/app/dashboard', '/app/activities', '/app/calendar'].includes(n.to)).map(
            ({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `touch-target flex h-12 items-center gap-3 rounded-full px-4 text-[0.9375rem] ${
                    isActive ? 'bg-action font-semibold text-on-action' : 'hover:bg-sunken'
                  }`
                }
              >
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                {label}
              </NavLink>
            ),
          )}
          {isAdmin && (
            <>
              <hr className="mx-4 my-1 border-line" />
              <NavLink
                to={ADMIN.to}
                className={({ isActive }) =>
                  `touch-target flex h-12 items-center gap-3 rounded-full px-4 text-[0.9375rem] ${
                    isActive ? 'bg-action font-semibold text-on-action' : 'hover:bg-sunken'
                  }`
                }
              >
                <ADMIN.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                {ADMIN.label}
              </NavLink>
            </>
          )}
          <hr className="mx-4 my-1 border-line" />
          <button
            type="button"
            // Se cierra «Más» y se abre el formulario: nunca un diálogo sobre otro.
            onClick={() => {
              setMoreOpen(false);
              setFeedbackOpen(true);
            }}
            className="flex h-12 shrink-0 items-center gap-3 rounded-full px-4 text-left text-[0.9375rem] hover:bg-sunken"
          >
            <MessageSquarePlus className="size-5" strokeWidth={1.75} aria-hidden="true" />
            Reportar o sugerir
          </button>
          <button
            type="button"
            // Si falla, la hoja se cierra: el aviso quedaría debajo del diálogo modal.
            onClick={() => logout.mutate(undefined, { onError: () => setMoreOpen(false) })}
            className="flex h-12 items-center gap-3 rounded-full px-4 text-left text-danger hover:bg-danger-soft"
          >
            <LogOut className="size-5" strokeWidth={1.75} aria-hidden="true" />
            Cerrar sesión
          </button>
        </nav>
      </Dialog>

      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} returnFocus={moreButton} />
    </div>
  );
}

const dockClass = (active: boolean) =>
  `touch-target flex flex-col items-center gap-0.5 px-1 text-[0.6875rem] font-medium transition-colors duration-120 ${
    active ? 'text-ink' : 'text-ink-3 hover:text-ink'
  }`;

function DockLink({ to, label, icon: Icon }: { to: string; label: string; icon: typeof House }) {
  return (
    <NavLink to={to} className={({ isActive }) => dockClass(isActive)}>
      {({ isActive }) => (
        <>
          <span
            className={`grid h-7 w-11 place-items-center rounded-full transition-colors duration-200 ${
              isActive ? 'bg-star-100 text-[#0d0d12]' : ''
            }`}
          >
            <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          {label}
        </>
      )}
    </NavLink>
  );
}
