import type { ComponentProps } from 'react';

import type { CompanyRef, Money } from '../../api/types';
import { formatMoney } from '../../lib/format';
import { Planet } from '../../ui/misc';
import { Select, type Option } from '../../ui/Select';

type Company = CompanyRef & { default_hourly_rate?: Money };

interface Props extends Omit<ComponentProps<typeof Select>, 'options'> {
  companies: Company[];
  /** Opción sin empresa («Todas las empresas», «Sin empresa»). */
  emptyOption?: Option;
  /** Muestra la tarifa de cada una (al registrar trabajo). */
  rates?: boolean;
}

/** Empresas con su color y su nombre; las archivadas lo dicen. */
export function CompanySelect({ companies, emptyOption, rates, ...props }: Props) {
  const options: Option[] = companies.map((c) => ({
    value: c.id,
    label: c.status === 'archived' ? `${c.name} (archivada)` : c.name,
    icon: c.color ? <Planet color={c.color} className="size-4" archived={c.status === 'archived'} /> : undefined,
    hint: rates && c.default_hourly_rate ? `${formatMoney(c.default_hourly_rate, c.currency)}/h` : undefined,
  }));
  return (
    <Select
      search
      searchLabel="Buscar empresa"
      sheet
      width={288}
      placeholder="Elige una empresa"
      {...props}
      options={emptyOption ? [emptyOption, ...options] : options}
    />
  );
}
