import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Vacía los limitadores de intentos (tabla `rate_limit_hits`, en PostgreSQL) antes de la suite.
 * Sin esto, una segunda ejecución dentro de la ventana de una hora recibe 429 al registrar usuarios
 * porque los intentos de la ejecución anterior siguen contados. Si falla, la suite no debe correr
 * contra un limitador sucio, así que el error se propaga.
 */
const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default function globalSetup(): void {
  execFileSync(
    'uv',
    [
      'run',
      '--directory',
      '../backend',
      'python',
      '-c',
      'from app.core import rate_limit; [l.reset() for l in rate_limit.ALL_LIMITERS]',
    ],
    { cwd: frontendDir, stdio: 'inherit' },
  );
}
