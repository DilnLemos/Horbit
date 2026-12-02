import {
  Building2,
  CalendarDays,
  Ellipsis,
  FileText,
  House,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Settings,
  Timer,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';

import { useLogout } from '../../api/hooks';
import { useUser } from '../../session';
import { Dialog } from '../../ui/Dialog';
import { Logo } from '../../ui/misc';
import { useTimerControls } from '../timer/TimerProvider';
import { MobileTimerBar, TimerBlock, TimerScreen } from '../timer/TimerViews';

const NAV = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/activities', label: 'Actividades', icon: ListChecks },
  { to: '/app/calendar', label: 'Calendario', icon: CalendarDays },
  { to: '/app/companies', label: 'Empresas', icon: Building2 },
  { to: '/app/reports', label: 'Reportes', icon: FileText },
  { to: '/app/settings', label: 'Configuración', icon: Settings },
];

function railLinkClass({ isActive }: { isActive: boolean }) {
  return `touch-target group flex h-10 items-center gap-3 rounded-lg px-3 text-[0.9375rem] transition-colors duration-120 ${
    isActive ? 'bg-raised font-semibold text-ink' : 'text-ink-2 hover:bg-surface hover:text-ink'
  }`;
}

function Account() {
  const user = useUser();
  const logout = useLogout();
  return (
    <div className="flex items-center gap-3 border-t border-line pt-4">
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full bg-raised text-[0.8125rem] font-semibold text-ink-2"
        aria-hidden="true"
      >
        {initials(user.full_name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.875rem] font-medium" data-testid="account-name">
          {user.full_name}
        </p>
        <p className="truncate text-[0.8125rem] text-ink-3">{user.email}</p>
      </div>
      <button
        type="button"
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className="touch-target grid size-8 place-items-center rounded-md text-ink-3 transition-colors duration-120 hover:bg-raised hover:text-ink"
      >
        <LogOut className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const { running } = useTimerControls();
  const logout = useLogout();
  const firstRender = useRef(true);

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
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-brass px-4 py-2 font-semibold text-on-brass focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>

      {/* Escritorio: barra lateral fija */}
      <aside className="fixed inset-y-0 left-0 hidden w-[248px] flex-col gap-6 overflow-y-auto border-r border-line bg-rail px-4 pt-6 pb-5 lg:flex">
        <NavLink to="/app/dashboard" className="self-start rounded-md px-2" aria-label="Horbit, ir al dashboard">
          <Logo />
        </NavLink>
        <TimerBlock />
        <nav aria-label="Principal" className="flex flex-col gap-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={railLinkClass}>
              {({ isActive }) => (
                <>
                  <Icon
                    className={`size-[18px] ${isActive ? 'text-brass' : 'text-ink-3 group-hover:text-ink-2'}`}
                    aria-hidden="true"
                  />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          <Account />
        </div>
      </aside>

      {/* Móvil: barra superior */}
      <header className="sticky top-0 z-30 flex h-14 items-center border-b border-line bg-rail px-4 lg:hidden">
        <NavLink to="/app/dashboard" aria-label="Horbit, ir al dashboard">
          <Logo />
        </NavLink>
      </header>

      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className={`outline-none lg:pl-[248px] ${running ? 'pb-36' : 'pb-24'} lg:pb-0`}
      >
        <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</div>
      </main>

      {/* Móvil: cronómetro en marcha + pestañas */}
      <div className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
        <MobileTimerBar onOpen={() => setTimerOpen(true)} />
        <nav
          aria-label="Principal"
          className="grid grid-cols-4 border-t border-line bg-rail pb-[env(safe-area-inset-bottom)]"
        >
          <TabLink to="/app/dashboard" label="Inicio" icon={<House className="size-5" aria-hidden="true" />} />
          <TabButton
            label="Cronómetro"
            icon={<Timer className="size-5" aria-hidden="true" />}
            onClick={() => setTimerOpen(true)}
            active={!!running}
          />
          <TabLink
            to="/app/calendar"
            label="Calendario"
            icon={<CalendarDays className="size-5" aria-hidden="true" />}
          />
          <TabButton
            label="Más"
            icon={<Ellipsis className="size-5" aria-hidden="true" />}
            onClick={() => setMoreOpen(true)}
          />
        </nav>
      </div>

      <Dialog open={timerOpen} onClose={() => setTimerOpen(false)} title="Cronómetro">
        <TimerScreen onClose={() => setTimerOpen(false)} />
      </Dialog>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="Más opciones" size="sm">
        <nav aria-label="Más secciones" className="-mx-2 flex flex-col">
          {NAV.slice(1)
            .filter((n) => n.to !== '/app/calendar')
            .map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={railLinkClass}>
                <Icon className="size-[18px] text-ink-3" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          <button
            type="button"
            onClick={() => logout.mutate()}
            className="flex h-11 items-center gap-3 rounded-lg px-3 text-ink-2 hover:bg-surface hover:text-ink"
          >
            <LogOut className="size-[18px] text-ink-3" aria-hidden="true" />
            Cerrar sesión
          </button>
        </nav>
      </Dialog>
    </div>
  );
}

const tabClass = (active: boolean) =>
  `flex h-16 flex-col items-center justify-center gap-1 text-[0.75rem] font-medium transition-colors duration-120 ${
    active ? 'text-brass-light' : 'text-ink-3 hover:text-ink'
  }`;

function TabLink({ to, label, icon }: { to: string; label: string; icon: ReactNode }) {
  return (
    <NavLink to={to} className={({ isActive }) => tabClass(isActive)}>
      {icon}
      {label}
    </NavLink>
  );
}

function TabButton({
  label,
  icon,
  onClick,
  active = false,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} className={tabClass(active)}>
      {icon}
      {label}
    </button>
  );
}
