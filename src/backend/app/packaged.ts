/**
 * Application installée ou lancée en développement ? (SEC-A-2 = SEC-H-2) Le processus principal lit
 * `app.isPackaged` d'Electron ; le backend, sans dépendance à Electron, lit la même source : `process.defaultApp`
 * n'est posé que par un lancement `electron <chemin>` (développement, essais de bout en bout) — jamais dans
 * l'application installée. Hors d'Electron (essais unitaires, point servi par un Node du poste) : jamais
 * « empaqueté » — les variables d'aiguillage des essais et des serveurs restent honorées.
 */
export function appIsPackaged(): boolean {
  const p = process as NodeJS.Process & { defaultApp?: boolean };
  return !!p.versions.electron && !p.defaultApp;
}
