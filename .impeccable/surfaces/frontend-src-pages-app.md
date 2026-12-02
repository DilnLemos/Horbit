---
version: 1
slug: "frontend-src-pages-app"
primary_target: "frontend/src/pages/app"
related_targets: ["frontend/src/pages/index.astro"]
---

# Surface brief — Horbit app shell + landing

Scope: authenticated app (/app/*, Operate) and marketing landing (/, Persuade) share one world.
Audience: Colombian freelancers billing several companies by the hour; desk use all day beside dark creative/dev tools; month-end reconciliation.
Job: start/stop timer in one click, log missed hours, see hours/income, export the billing PDF.
Constraints: Spanish UI, es-CO formats, WCAG 2.2 AA, prefers-reduced-motion, no invented customers/prices/testimonials.
Decision mode: unattended run (user asked for no questions); concept-seed rolled, no decision page served, no telemetry sent.

## Direction contract

THESIS: Horbit is a night-edition ephemeris for your work: every hour of every day has a value you can read off a table. It refuses the category default of a grey dashboard of cards with one neon accent and glowing edges.

OWN-WORLD: Deep ink-blue tinted ground and a slightly brighter navy rail (committed shell colour), star-white ink, finely ruled tables with tabular figures, uppercase semi-expanded section labels like almanac page heads, brass reserved for what is live or valuable (running timer, primary action, money totals). Company colours are the data series. Planned time is a dashed trajectory; worked time is a solid filled track.

STORY: The visitor sees today's hours, this month's value and the live timer first, understands planned vs worked at a glance, and acts (start timer, log hours, export PDF) without leaving the screen.

FIRST VIEWPORT: Left rail (logo, live timer block, nav: Dashboard, Actividades, Calendario, Empresas, Reportes, Configuración, account). Dashboard: header with period selector; KPI row (Hoy, Semana, Mes, Ingresos del período in brass); the signature ephemeris strip (last 7 days × 24 hour cells filled by worked minutes in company colours, planned blocks dashed) spanning full width; below: hours per day chart + company distribution, then upcoming planned blocks and task status counts.

FORM: ordered list position 7 (nautical almanac / ephemeris tables), seed: 16a0e9a60b13657f
Raises: status changes restyle a row in place, never reorder it (from split-flap); brass is the single live/changed colour (from gate board); one orbit geometry drives logo, loader, timer and landing hero (from guide map); on phones the running timer owns the screen (from vertical feed); terrain (grid, planned) never edits, the real track rides above (from orienteering); chrome is minimal, tables and numerals carry the screen (from metro).

FINISH: unreviewed and undocumented is unfinished; the finish reviewer and documenter close the run.
