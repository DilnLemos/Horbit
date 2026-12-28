// controls.spec.md — AC-CTRL-01: no queda en la app ningún control que abra una lista del sistema.

const sources = import.meta.glob('/src/**/*.{ts,tsx,astro}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const code = Object.entries(sources).filter(([path]) => !/\.test\.tsx?$/.test(path));

const offenders = (pattern: RegExp) => code.filter(([, text]) => pattern.test(text)).map(([path]) => path);

describe('sin controles nativos', () => {
  it('recorre el código de la app', () => {
    expect(code.length).toBeGreaterThan(50);
  });

  it('no usa <select>, <option>, <optgroup> ni <datalist>', () => {
    expect(offenders(/<(select|option|optgroup|datalist)[\s/>]/)).toEqual([]);
  });

  it('no usa campos de fecha u hora del navegador', () => {
    expect(offenders(/\btype=\{?\s*["'](date|time|datetime-local|month|week)["']/)).toEqual([]);
  });
});
