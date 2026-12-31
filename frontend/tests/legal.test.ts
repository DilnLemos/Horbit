// AC-FEED-02 (feedback.spec.md): una sola dirección de contacto y una sola fecha en los textos legales.
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const pages = {
  privacidad: read('../src/pages/privacidad.astro'),
  terminos: read('../src/pages/terminos.astro'),
};
const version = /TERMS_VERSION = "(.+)"/.exec(read('../../backend/app/modules/auth/legal.py'))![1]!;
const CONTACT = 'horbitdigital.info@gmail.com';

describe.each(Object.entries(pages))('%s', (_, page) => {
  it('solo publica la dirección de contacto de Horbit', () => {
    const addresses = page.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? [];
    expect(new Set(addresses)).toEqual(new Set([CONTACT]));
    expect(page).toContain(`<a href="mailto:${CONTACT}">${CONTACT}</a>`);
  });

  it('su fecha es la versión que se guarda al registrarse', () => {
    const [year, month, day] = version.split('-').map(Number) as [number, number, number];
    const written = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'UTC' }).format(
      Date.UTC(year, month - 1, day),
    );
    expect(page).toContain(`updatedIso="${version}"`);
    expect(page).toContain(`updated="${written}"`);
  });
});

it('la política explica qué pasa con los reportes', () => {
  const text = pages.privacidad.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  for (const part of [
    'si nos escribes desde «Reportar o sugerir», el mensaje, tu nombre, tu correo, la sección',
    'Recibir los errores y sugerencias que decidas enviarnos',
    'como máximo, a los 12 meses',
    'También envía a nuestro correo los reportes y sugerencias',
    'aloja nuestro buzón de correo (Gmail)',
  ]) {
    expect(text).toContain(part);
  }
});
