import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { ApiError, errorMessage } from '../api/client';

/**
 * Lleva los errores de la API a los campos del formulario. Devuelve el mensaje general
 * cuando el error no se puede asociar a ningún campo visible.
 */
export function applyApiErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldMap: Partial<Record<string, Path<T>>> = {},
): string | null {
  if (!(error instanceof ApiError)) return errorMessage(error);
  let matched = false;
  for (const detail of error.details) {
    if (!detail.field) continue;
    const target = fieldMap[detail.field] ?? (detail.field as Path<T>);
    setError(target, { type: 'server', message: detail.message }, { shouldFocus: !matched });
    matched = true;
  }
  return matched ? null : error.message;
}

export function useDocumentTitle(title: string): void {
  if (typeof document !== 'undefined') document.title = `${title} · Horbit`;
}
