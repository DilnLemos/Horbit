<!-- setup-web:start -->
## Stack

Astro + React + TypeScript + Tailwind CSS + GSAP (animación con scroll). Salida estática.

## Documentación

Usa siempre el MCP de **context7** para consultar la documentación vigente de Astro, React, TypeScript, Tailwind y GSAP antes de escribir código con ellos.

## Flujo por cada petición de desarrollo

1. **Playwright (MCP):** abre el navegador para ver lo que estás diseñando y construyendo.
2. **Figma (MCP):** diseña primero los wireframes de alta fidelidad y luego pasa a código. Requiere autorizar el servidor con `/mcp`.
3. **Skills de diseño**, tanto en Figma como en código:
   - `ui-ux-pro-max`: diseño profesional de las secciones pedidas.
   - `design-taste-frontend` (taste): referencias visuales profesionales.
   - `impeccable`: ajustes finos y vocabulario de diseño.
4. **Animaciones (skills de Emil Kowalski):** para toda animación de la web usa `animate`, `animation-performance` y `emil-design-eng`; revisa el resultado con `review-animations`. Respeta `prefers-reduced-motion`.
5. **Skill `seo` (claude-seo):** al escribir código, aplícala para la mejor puntuación y posicionamiento en búsquedas.
6. **Ronda de revisiones obligatoria** antes de entregar el código final: errores de compilación y consola, vista en Playwright a varios tamaños, accesibilidad, rendimiento de la animación y SEO. Corrige lo que salga antes de entregar.

## Memoria

Antes de responder sobre decisiones previas, trabajo ya hecho o por qué algo es como es, usa el skill `mempalace-recall` (busca en el palacio en vez de adivinar). Requiere el servidor `mempalace-mcp`; si no está conectado, dilo y no respondas de memoria del modelo. Para configurar o minar el palacio usa el skill `mempalace`.
<!-- setup-web:end -->

## Producción (Horbit está en línea: horbit.digital)

Un push a `main` despliega solo: el frontend en Cloudflare Pages (sin esperar al CI) y el backend en Render (solo si pasa el CI). Antes de tocar nada que llegue a producción, aplica la lista de `docs/deployment.md` sección 0.5. Lo esencial:

- **Migraciones de Alembic:** se ejecutan al arrancar sobre datos reales y no tienen marcha atrás. Solo aditivas en un paso; borrar o renombrar, en dos pasos. Avisa al usuario y pídele lanzar el workflow `backup` antes de una migración riesgosa.
- **Frontend y backend se despliegan por separado:** mantén la API compatible hacia atrás.
- **Variables de entorno nuevas:** también en `render.yaml` y en `docs/deployment.md`; el valor lo pone el usuario en Render.
- **Prueba en local antes del push:** `pytest`, `ruff`, `mypy` y `astro check`.
- **Textos legales** (`privacidad.astro`, `terminos.astro`): no los cambies sin que el usuario lo pida; un cambio sustancial exige avisar a los usuarios.
- **Ramas:** cada cambio sale de `dev` en su rama y vuelve a `dev` por pull request. Cuando hay varias funciones terminadas, `dev` se mergea a `main` por pull request, y eso despliega. Nunca push directo a `dev` ni a `main`.
- **Nunca hagas commit** de `.mcp.json`, `.agents/`, `skills-lock.json` ni `.env.example`, ni de claves o contraseñas. El repositorio es público.
- Commit y push solo cuando el usuario lo pida.

## Grafo de conocimiento (graphify)

El proyecto tiene un grafo del código y la documentación en `graphify-out/` (no se versiona: es local a cada clon). Cualquier IA que entre al proyecto lo usa **antes** de buscar o leer archivos.

- Si `graphify-out/graph.json` existe, ejecuta `graphify query "<pregunta>"` antes del primer grep, búsqueda o lectura de código fuente, y pon esta regla en el prompt de cada subagente que explore código. Lee archivos crudos solo para las líneas que el grafo o una lectura previa ya ubicaron. Usa `graphify path "<A>" "<B>"` para relaciones, `graphify explain "<concepto>"` para un concepto, y `graphify section "<encabezado>"` para el texto de una sección de un `.md`.
- `graphify-out/GRAPH_REPORT.md` (nodos más conectados, comunidades): solo para una revisión amplia de arquitectura o si `query`/`path`/`explain` no bastan.
- Tras modificar código, `graphify update .` (solo AST, sin coste). El hook post-commit ya lo hace en cada commit; los cambios en documentos o imágenes piden `/graphify . --update`.
- **Clon nuevo sin `graphify-out/`:** instala la herramienta (`uv tool install graphifyy`) y genera el grafo con `/graphify .`. `.graphifyignore` deja fuera el material de video (`demo-video/`, `reels/`, `brag-output/`) y las carpetas locales de herramientas.
- El grafo orienta, no sustituye a las fuentes de reglas: ante una duda, mandan `docs/` y el código.
