/**
 * Accès d'essai aux entrailles de `BackendApp` (SEC-D1).
 *
 * `BackendApp.dispatcher` est privé : le code du produit n'atteint le répartiteur que par les méthodes étroites de
 * l'application (`invoke`, `call`, `checkAccess`, `registerHandlers`) et par le port de capture fourni au module `sync`.
 * Certains essais doivent pourtant lire ou piloter le répartiteur (raison de non-capture, gardes de test, rejeu).
 * Ce fichier est le **seul endroit du dépôt** qui contourne la confidentialité (conversion de type) ; aucun fichier de
 * `src/` n'en dépend (garde : `tests/unit/backend-dispatcher-prive.test.ts`).
 */
import type { ApiDispatcher } from '../../src/backend/api/dispatcher';
import type { BackendApp } from '../../src/backend/app/backend-app';

export function dispatcherOf(app: BackendApp): ApiDispatcher {
  return (app as unknown as { dispatcher: ApiDispatcher }).dispatcher;
}
