/**
 * Application installée ou lancée en développement ? (SEC-A-2 = SEC-H-2) Le processus principal lit
 * `app.isPackaged` d'Electron ; le backend, sans dépendance à Electron, lit la même source : `process.defaultApp`
 * n'est posé que par un lancement `electron <chemin>` (développement, essais de bout en bout) — jamais dans
 * l'application installée. Hors d'Electron (essais unitaires, point servi par un Node du poste) : jamais
 * « empaqueté » — les variables d'aiguillage des essais et des serveurs restent honorées.
 *
 * Processus séparé de la partie locale (US-017, D-331) : `process.defaultApp` n'y est pas posé ; le processus principal
 * y déclare donc sa propre valeur (`declarePackaged`) avant toute construction.
 */
let declared: boolean | null = null;

/** Valeur dite par le processus principal (processus séparé de la partie locale seulement). */
export function declarePackaged(packaged: boolean): void {
  declared = packaged;
}

export function appIsPackaged(): boolean {
  if (declared !== null) return declared;
  const p = process as NodeJS.Process & { defaultApp?: boolean };
  return !!p.versions.electron && !p.defaultApp;
}
