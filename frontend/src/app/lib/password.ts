import { z } from 'zod';

/**
 * Política de contraseñas: única fuente de verdad del frontend.
 * El backend aplica exactamente las mismas reglas (cualquier cambio va en los dos lados).
 */
export const PASSWORD_MAX = 128;

export interface PasswordRule {
  id: 'length' | 'upper' | 'lower' | 'digit' | 'symbol';
  /** Texto de la lista de requisitos. */
  label: string;
  /** Forma corta para el mensaje «Te falta: …». */
  short: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  { id: 'length', label: 'Al menos 8 caracteres', short: 'al menos 8 caracteres', test: (pw) => pw.length >= 8 },
  { id: 'upper', label: 'Una letra mayúscula', short: 'una mayúscula', test: (pw) => /\p{Lu}/u.test(pw) },
  { id: 'lower', label: 'Una letra minúscula', short: 'una minúscula', test: (pw) => /\p{Ll}/u.test(pw) },
  { id: 'digit', label: 'Un número', short: 'un número', test: (pw) => /\p{Nd}/u.test(pw) },
  {
    id: 'symbol',
    label: 'Un símbolo (p. ej. ! ? # -)',
    short: 'un símbolo',
    test: (pw) => /[^\p{L}\p{N}\s]/u.test(pw),
  },
];

/** Reglas que la contraseña aún no cumple. */
export function unmetPasswordRules(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(password));
}

/** «Te falta: una mayúscula y un símbolo.» o `null` si cumple todas. */
export function passwordMissingMessage(password: string): string | null {
  const names = unmetPasswordRules(password).map((r) => r.short);
  if (names.length === 0) return null;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `Te falta: ${list}.`;
}

/** Contraseña nueva: vacía, demasiado larga o incumpliendo la política. */
export const newPasswordSchema = z
  .string()
  .max(PASSWORD_MAX, `Máximo ${PASSWORD_MAX} caracteres.`)
  .superRefine((value, ctx) => {
    const message = value ? passwordMissingMessage(value) : 'Escribe la nueva contraseña.';
    if (message) ctx.addIssue({ code: 'custom', message });
  });
