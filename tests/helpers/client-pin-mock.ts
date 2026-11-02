/**
 * Simulation du client d'API pour les essais d'écran (CORR-COURSE-COMPTE, D-116) : ajoute `accountOfStatus` et `callFor`
 * (appel épinglé à un compte) à la simulation d'un essai qui ne fournit que `call` ; `callFor` appelle `call` sans le compte.
 */
export function withPinned<T extends { call: (...args: never[]) => unknown }>(client: T) {
  return {
    ...client,
    accountOfStatus: (status: { team?: unknown; currentAccount?: { id?: unknown } | null }) =>
      status.team === true ? (typeof status.currentAccount?.id === 'string' ? status.currentAccount.id : null) : undefined,
    callFor: (_account: unknown, method: string, ...rest: unknown[]) => (client.call as (...a: unknown[]) => unknown)(method, ...rest),
  };
}
