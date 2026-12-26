import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';

import { ApiError } from './api/client';
import { AdminGate } from './features/admin/AdminGate';
import { AppShell } from './features/shell/AppShell';
import { TimerProvider } from './features/timer/TimerProvider';
import { TimerReminder } from './features/timer/TimerReminder';
import { SessionGate } from './session';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { Skeleton } from './ui/misc';
import { ToastProvider } from './ui/Toast';

const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage'));
const ActivitiesPage = lazy(() => import('./features/activities/ActivitiesPage'));
const CalendarPage = lazy(() => import('./features/calendar/CalendarPage'));
const CompaniesPage = lazy(() => import('./features/companies/CompaniesPage'));
const ReportsPage = lazy(() => import('./features/reports/ReportsPage'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
      },
      // Sin red, guardar falla al momento; en modo `online` quedaría en pausa y se enviaría solo.
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}

function PageFallback() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Cargando">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-28" />
      <Skeleton className="h-72" />
    </div>
  );
}

/** Un fallo en una sección no tumba la app: al navegar a otra, se recupera. */
function RouteBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>;
}

export default function App() {
  const [client] = useState(makeClient);
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <ToastProvider>
          <SessionGate>
            <TimerProvider>
              <AppShell>
                <RouteBoundary>
                  <Suspense fallback={<PageFallback />}>
                    <Routes>
                      <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
                      <Route path="/app/dashboard" element={<DashboardPage />} />
                      <Route path="/app/activities" element={<ActivitiesPage />} />
                      <Route path="/app/calendar" element={<CalendarPage />} />
                      <Route path="/app/companies" element={<CompaniesPage />} />
                      <Route path="/app/reports" element={<ReportsPage />} />
                      <Route path="/app/settings" element={<SettingsPage />} />
                      <Route path="/app/admin/*" element={<AdminGate />} />
                      <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
                    </Routes>
                  </Suspense>
                </RouteBoundary>
              </AppShell>
              <TimerReminder />
            </TimerProvider>
          </SessionGate>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
