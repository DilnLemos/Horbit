/**
 * Página pública `/reporte#<token>`: la copia fija de unas horas, solo de lectura.
 * No carga la sesión ni los proveedores de la app. El token sale del fragmento y solo viaja en el
 * cuerpo de `open`: nunca en una URL, un log, el almacenamiento ni el título.
 */
import { Info, RotateCcw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { api, ApiError } from '../../app/api/client';
import type { SharedReport } from '../../app/api/types';
import {
  formatClock,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatTime,
  formatTimeZone,
  plural,
} from '../../app/lib/format';
import { daysBetween, localDate } from '../../app/lib/zoned';
import { Spinner } from '../../app/ui/Button';
import { Figure, Logo, Skeleton } from '../../app/ui/misc';
import planetUrl from '../../app/ui/planet-undiscovered.svg?url';

type State =
  { status: 'loading' } | { status: 'ready'; share: SharedReport } | { status: 'unavailable' } | { status: 'error' };

export default function SharedReportPage() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [state, setState] = useState<State>({ status: token ? 'loading' : 'unavailable' });
  const [attempt, setAttempt] = useState(0);

  // «Reintentar» desaparece al pulsarlo: el foco que quede suelto pasa al título.
  useEffect(() => {
    if (attempt && document.activeElement === document.body) document.querySelector('h1')?.focus();
  }, [attempt, state.status]);

  // Pegar otro enlace en la misma pestaña solo cambia el fragmento: se recarga.
  useEffect(() => {
    const reload = () => window.location.reload();
    window.addEventListener('hashchange', reload);
    return () => window.removeEventListener('hashchange', reload);
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    api<SharedReport | null>('/shared-reports/open', {
      method: 'POST',
      body: { token },
      signal: controller.signal,
    }).then(
      (share) => setState(share ? { status: 'ready', share } : { status: 'error' }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const gone = error instanceof ApiError && (error.code === 'share_unavailable' || error.status === 422);
        setState({ status: gone ? 'unavailable' : 'error' });
      },
    );
    return () => controller.abort();
  }, [token, attempt]);

  if (state.status === 'ready') return <Report share={state.share} />;
  if (state.status === 'loading') return <Report />;
  return state.status === 'unavailable' ? (
    <Notice title="Este enlace no está disponible">
      Puede que haya vencido, que ya no esté activo o que esté incompleto. Pídele uno nuevo a la persona que te lo
      envió.
    </Notice>
  ) : (
    <Notice
      title="No pudimos cargar el reporte"
      action={
        <button type="button" className="btn btn-primary h-13 px-7 text-base" onClick={() => setAttempt((n) => n + 1)}>
          <RotateCcw className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          Reintentar
        </button>
      }
    >
      Revisa tu conexión a internet e inténtalo de nuevo. El enlace puede seguir vigente.
    </Notice>
  );
}

/** Marco común: barra oscura con la marca y hoja de papel. */
function Shell({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="space flex h-18 shrink-0 items-center bg-ground px-5 sm:h-22 sm:px-12">
        <a href="/" className="inline-flex min-h-11 items-center rounded-full" aria-label="Horbit, ir al inicio">
          <Logo />
        </a>
      </header>
      <div className="paper flex flex-1 flex-col rounded-t-[var(--radius-sheet)] bg-ground sm:mx-3 sm:mb-3 sm:rounded-[var(--radius-sheet)]">
        <div className="mx-auto flex w-full max-w-[1064px] flex-1 flex-col px-4 py-7 sm:px-8 sm:pt-11 sm:pb-10">
          <main id="main" className="flex flex-1 flex-col">
            {children}
          </main>
          {footer}
        </div>
      </div>
    </div>
  );
}

const DISCLAIMER = 'Horbit es una herramienta para registrar horas de trabajo.';

function HomeLink() {
  return (
    // Fuera de la tarjeta, el foco Solar no llega a 3:1 sobre la hoja: se usa `solar-text`.
    <a
      href="/"
      className="inline-flex min-h-11 w-fit items-center rounded text-[0.8125rem] font-medium text-ink underline underline-offset-4 focus-visible:outline-solar-text"
    >
      Conoce Horbit
    </a>
  );
}

function SimpleFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="mt-10 flex flex-col gap-1 text-[0.75rem] text-ink-2">
      <p>
        {DISCLAIMER}
        {children}
      </p>
      <HomeLink />
    </footer>
  );
}

const title = 'display text-[2.75rem] sm:text-[4rem]';

/** Carga y reporte comparten marco y h1: el título no se desmonta cuando llegan los datos. */
function Report({ share }: { share?: SharedReport }) {
  return (
    <Shell
      footer={
        <SimpleFooter>
          {share && ' Este reporte no es una factura electrónica ni un documento tributario.'}
        </SimpleFooter>
      }
    >
      <div className="flex flex-col gap-7 wrap-break-word">
        <div>
          <h1 tabIndex={-1} className={`${title} outline-none`}>
            Reporte de horas
          </h1>
          {share && (
            <p className="mt-2.5 animate-[fade-in_120ms_ease] text-[1.0625rem] font-semibold">
              {share.professional_name} te comparte las horas que trabajó para {share.company_name} del{' '}
              {formatDate(share.period.from)} al {formatDate(share.period.to)}.
            </p>
          )}
        </div>
        {share ? <Content share={share} /> : <Loading />}
      </div>
    </Shell>
  );
}

/** También es el contenido que Astro pinta mientras llega el código de la página. */
export function SharedReportLoading() {
  return <Report />;
}

function Loading() {
  return (
    <>
      <div role="status" className="flex gap-3">
        <Spinner className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="text-[0.9375rem] font-semibold">Abriendo el reporte…</p>
          <p className="mt-0.5 text-[0.875rem] text-ink-2">Puede tardar cerca de un minuto. No cierres esta página.</p>
        </div>
      </div>
      {/* El esqueleto espera 300 ms para no parpadear si la respuesta llega pronto. */}
      <div
        className="animate-[fade-in_1ms_300ms_both] rounded-[var(--radius-space)] bg-surface p-5 sm:p-8"
        aria-hidden="true"
      >
        <div className="flex gap-3">
          <Skeleton className="h-20 w-38 rounded-[16px]" />
          <Skeleton className="h-20 w-48 rounded-[16px]" />
          <Skeleton className="h-20 w-25 rounded-[16px] max-sm:hidden" />
        </div>
        <Skeleton className="mt-5 h-4 w-56 max-w-full" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="mt-5 h-10" />
        ))}
      </div>
    </>
  );
}

/** «No disponible» y «error de red»: ilustración quieta, título y, si sirve, reintento. */
function Notice({ title: heading, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Shell
      footer={
        <footer className="flex flex-col items-center gap-1 border-t border-line pt-4 text-center text-[0.75rem] text-ink-2 sm:flex-row sm:justify-between sm:text-left">
          <p>{DISCLAIMER}</p>
          <HomeLink />
        </footer>
      }
    >
      <div
        role="alert"
        className="flex flex-1 animate-[fade-in_120ms_ease] flex-col items-center justify-center gap-4 pb-8 text-center"
      >
        {/* Con poco alto encoge la ilustración antes que el texto. */}
        <img
          src={planetUrl}
          alt=""
          width={520}
          height={300}
          className="mb-4 h-auto max-h-[max(8rem,calc(100dvh-29rem))] w-full max-w-[358px] sm:max-w-[520px]"
        />
        <h1
          tabIndex={-1}
          className="display text-[min(3.5rem,14.4vw)] leading-[1.02] outline-none sm:text-[5rem] sm:leading-[1.1]"
        >
          {heading}
        </h1>
        <p className="max-w-[40rem] text-[1.0625rem] text-balance text-ink-2 sm:text-[1.25rem]">{children}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </Shell>
  );
}

function Stat({
  label,
  value,
  dark = false,
  className = '',
}: {
  label: string;
  value: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={`rounded-[16px] px-4 pt-3 pb-2.5 ${dark ? 'space bg-[#0d0d12]' : 'bg-ground'} ${className}`}>
      <dt className="text-[0.6875rem] font-medium text-ink-2">{label}</dt>
      <dd className="mt-0.5">
        <Figure value={value} className="text-[2.25rem]" />
      </dd>
    </div>
  );
}

const th =
  'bg-ground px-1.5 py-2.5 text-[0.6875rem] font-semibold tracking-[0.04em] uppercase first:rounded-l-[12px] first:pl-3 last:rounded-r-[12px] last:pr-3 lg:px-2.5';
const td = 'px-1.5 py-3.5 align-top first:pl-3 last:pr-3 lg:px-2.5';
const num = 'text-right whitespace-nowrap tnum';
const table = 'w-full text-[0.8125rem] max-sm:hidden md:text-[0.875rem]';
const row = 'flex items-baseline justify-between gap-3 text-[0.9375rem] font-medium';

function Content({ share }: { share: SharedReport }) {
  const { currency, timezone, time_format: timeFormat, totals, professional_name: name } = share;
  const money = (amount: string) => formatMoney(amount, currency);
  const rates = (values: string[]) => values.map(money).join(' · ');
  const time = (instant: string) => formatTime(instant, timezone, timeFormat);
  const end = (entry: SharedReport['entries'][number]) => {
    const days = daysBetween(entry.date, localDate(entry.ended_at, timezone)).length - 1;
    return days > 0 ? `${time(entry.ended_at)} (+${days} d)` : time(entry.ended_at);
  };
  const facts = [
    ['Copia del', formatDateTime(share.generated_at, timezone, timeFormat)],
    ['Vence el', formatDateTime(share.expires_at, timezone, timeFormat)],
    ['Horas en', formatTimeZone(timezone)],
  ];

  return (
    <div className="flex animate-[fade-in_120ms_ease] flex-col gap-7">
      <p className="flex items-start gap-3 rounded-[12px] bg-sunken px-4 py-3.5 text-[0.875rem]">
        <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0">
          Para aprobar las horas o pedir un cambio, respóndele directamente a {name}. Esta página es solo de lectura.
        </span>
      </p>

      <div className="flex flex-col gap-8 rounded-[var(--radius-space)] bg-surface p-5 sm:gap-10 sm:p-8">
        <div className="flex flex-col gap-4 sm:gap-5">
          <dl className="flex flex-wrap gap-2 sm:gap-3">
            <Stat label="Horas" value={formatDuration(totals.duration_seconds)} />
            <Stat label="Valor de las horas" value={money(totals.amount)} dark />
            <Stat label="Actividades" value={String(totals.tasks_count)} className="max-sm:hidden" />
            <Stat label="Registros" value={String(totals.entries_count)} className="max-sm:hidden" />
          </dl>
          <dl className="flex flex-col gap-1 text-[0.8125rem] sm:flex-row sm:flex-wrap sm:gap-x-9 sm:gap-y-2">
            {facts.map(([label, value]) => (
              <div key={label} className="flex flex-wrap gap-x-2 sm:flex-col sm:gap-y-0.5">
                <dt className="text-ink-2">{label}</dt>
                <dd className="font-medium tnum">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <section aria-labelledby="by-task">
          <h2 id="by-task" className="mb-3 text-[1.0625rem] font-semibold">
            Por actividad
          </h2>
          <table className={table}>
            <thead>
              <tr className="text-left text-ink-2">
                <th scope="col" className={th}>
                  Actividad
                </th>
                <th scope="col" className={`${th} text-right lg:w-31`}>
                  Registros
                </th>
                <th scope="col" className={`${th} text-right lg:w-31`}>
                  Horas
                </th>
                <th scope="col" className={`${th} text-right lg:w-44`}>
                  Tarifa/h
                </th>
                <th scope="col" className={`${th} text-right lg:w-33`}>
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {share.tasks.map((t, i) => (
                <tr key={i} className="border-b border-line">
                  <td className={`${td} wrap-anywhere`}>{t.title}</td>
                  <td className={`${td} ${num}`}>{t.entries_count}</td>
                  <td className={`${td} ${num}`}>{formatDuration(t.duration_seconds)}</td>
                  <td className={`${td} text-right tnum`}>{rates(t.rates)}</td>
                  <td className={`${td} ${num}`}>{money(t.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-medium">
                <th scope="row" className={`${td} text-left font-medium`}>
                  Total
                </th>
                <td className={`${td} ${num}`}>{totals.entries_count}</td>
                <td className={`${td} ${num}`}>{formatDuration(totals.duration_seconds)}</td>
                <td />
                <td className={`${td} ${num}`}>{money(totals.amount)}</td>
              </tr>
            </tfoot>
          </table>
          <ul className="sm:hidden">
            {share.tasks.map((t, i) => (
              <li key={i} className="border-t border-line py-4">
                <p className={row}>
                  <span className="min-w-0">{t.title}</span>
                  <span className="shrink-0 tnum">{money(t.amount)}</span>
                </p>
                <p className="mt-2 text-[0.8125rem] text-ink-2 tnum">
                  {plural(t.entries_count, 'registro', 'registros')} · {formatDuration(t.duration_seconds)}
                </p>
                <p className="text-[0.8125rem] text-ink-2 tnum">Tarifa por hora: {rates(t.rates)}</p>
              </li>
            ))}
            <li className={`${row} border-t-2 border-ink pt-4 font-semibold`}>
              <span>Total</span>
              <span className="tnum">{money(totals.amount)}</span>
            </li>
          </ul>
        </section>

        <section aria-labelledby="detail">
          <h2 id="detail" className="mb-3 text-[1.0625rem] font-semibold">
            Detalle de registros
          </h2>
          <table className={table}>
            <thead>
              <tr className="text-left text-ink-2">
                <th scope="col" className={`${th} lg:w-25`}>
                  Fecha
                </th>
                <th scope="col" className={th}>
                  Actividad
                </th>
                <th scope="col" className={`${th} text-right lg:w-23`}>
                  Inicio
                </th>
                <th scope="col" className={`${th} text-right lg:w-26`}>
                  Fin
                </th>
                <th scope="col" className={`${th} text-right`}>
                  <span className="max-lg:hidden">Duración</span>
                  <abbr className="no-underline lg:hidden" title="Duración">
                    Dur.
                  </abbr>
                </th>
                <th scope="col" className={`${th} text-right lg:w-23`}>
                  Tarifa/h
                </th>
                <th scope="col" className={`${th} text-right lg:w-26`}>
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {share.entries.map((e, i) => (
                <tr key={i} className="border-b border-line">
                  <td className={`${td} whitespace-nowrap tnum`}>{formatDate(e.date)}</td>
                  <td className={`${td} wrap-anywhere`}>
                    <p className="font-medium">{e.task_title}</p>
                    {e.task_description && (
                      <p className="mt-1 max-w-[18rem] text-[0.75rem] whitespace-pre-line text-ink-2">
                        {e.task_description}
                      </p>
                    )}
                  </td>
                  <td className={`${td} ${num}`}>{time(e.started_at)}</td>
                  <td className={`${td} text-right tnum`}>{end(e)}</td>
                  <td className={`${td} ${num}`}>{formatClock(e.duration_seconds)}</td>
                  <td className={`${td} ${num}`}>{money(e.hourly_rate)}</td>
                  <td className={`${td} ${num}`}>{money(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="sm:hidden">
            {share.entries.map((e, i) => (
              <li key={i} className="border-t border-line py-4 last:pb-0">
                <p className={row}>
                  <span className="min-w-0">{e.task_title}</span>
                  <span className="shrink-0 tnum">{money(e.amount)}</span>
                </p>
                <p className="mt-2 text-[0.8125rem] text-ink-2 tnum">
                  {formatDate(e.date)} · {time(e.started_at)} – {end(e)}
                </p>
                <p className="text-[0.8125rem] text-ink-2 tnum">
                  {formatClock(e.duration_seconds)} × {money(e.hourly_rate)}/h
                </p>
                {e.task_description && (
                  <p className="mt-2 text-[0.75rem] whitespace-pre-line text-ink-2">{e.task_description}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
