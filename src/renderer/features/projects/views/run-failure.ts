/** Ce que dit une opération refusée, pour les suites de gestes qui ne lèvent jamais : son message, son code et sa raison (D-1449). Sans React. */
export interface SaidFailure {
  message: string;
  code: string | null;
  reason: string | null;
}

export function saidBy(e: unknown): SaidFailure {
  const err = e as { message?: unknown; code?: unknown; details?: { reason?: unknown } | null } | null;
  const reason = err?.details?.reason;
  return {
    message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.',
    code: typeof err?.code === 'string' ? err.code : null,
    reason: typeof reason === 'string' ? reason : null,
  };
}
