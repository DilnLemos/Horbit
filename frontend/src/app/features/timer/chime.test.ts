// AC-TIME-15: la campana suena una vez y en una sola pestaña.
import { ringOnce } from './chime';

let contexts = 0;

/** Doble de Web Audio: cualquier propiedad o llamada devuelve otro nodo falso. */
function node(): any {
  const cache: Record<string | symbol, unknown> = { currentTime: 0 };
  return new Proxy(function () {}, {
    get: (_t, p) => (p === 'then' ? undefined : p === Symbol.toPrimitive ? () => 0 : (cache[p] ??= node())),
    apply: () => node(),
  });
}

class FakeAudioContext {
  constructor() {
    contexts++;
    return node();
  }
}

/** Candados del navegador: uno ocupado devuelve `null` con `ifAvailable` y, si no, hace cola sin fin. */
function fakeLocks() {
  const held = new Set<string>();
  return {
    request: async (name: string, a: any, b?: any) => {
      const [options, callback] = typeof a === 'function' ? [{}, a] : [a, b];
      if (held.has(name)) return options.ifAvailable ? callback(null) : new Promise(() => {});
      held.add(name);
      try {
        return await callback({ name });
      } finally {
        held.delete(name);
      }
    },
  };
}

function browser({ gesture = true, locks }: { gesture?: boolean; locks?: unknown } = {}) {
  vi.stubGlobal('AudioContext', FakeAudioContext);
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: gesture } });
  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  contexts = 0;
});
afterEach(() => vi.unstubAllGlobals());

describe('ringOnce', () => {
  it('sin Web Locks suena una vez', async () => {
    browser();
    const release = ringOnce('a');
    await settle();
    expect(contexts).toBe(1);
    release();
  });

  it('sin un gesto previo de la persona no suena', async () => {
    browser({ gesture: false, locks: fakeLocks() });
    const release = ringOnce('b');
    await settle();
    expect(contexts).toBe(0);
    release();
  });

  it('con el candado ocupado no suena; al liberarlo, sí', async () => {
    browser({ locks: fakeLocks() });
    const first = ringOnce('c');
    await settle();
    const second = ringOnce('c');
    await settle();
    expect(contexts).toBe(1);
    second();
    first();
    await settle();
    const third = ringOnce('c');
    await settle();
    expect(contexts).toBe(2);
    third();
  });

  it('si el navegador bloquea el audio no lanza', async () => {
    browser();
    const Broken = vi.fn(function () {
      throw new Error('NotAllowedError');
    });
    vi.stubGlobal('AudioContext', Broken);
    expect(() => ringOnce('d')()).not.toThrow();
    await settle();
    expect(Broken).toHaveBeenCalledTimes(1);
  });
});
