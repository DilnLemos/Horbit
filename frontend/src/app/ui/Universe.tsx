import { useEffect, useRef } from 'react';

import { mountUniverse, type UniverseOptions } from '../../scripts/universe';

/** Fondo de universo (nebulosa, estrellas y meteoritos ocasionales). Decorativo. */
export function Universe({
  className = '',
  intensity = 'full',
  options,
}: {
  className?: string;
  intensity?: 'full' | 'soft';
  options?: UniverseOptions;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return mountUniverse(ref.current, options);
    // Las opciones son fijas por instancia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} className={`universe ${className}`} data-intensity={intensity} aria-hidden="true">
      <canvas />
    </div>
  );
}
