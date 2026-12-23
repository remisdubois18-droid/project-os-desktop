/**
 * Règle de plateforme des extensions à code lue par l'écran (REV-IA-5 a ; reprise SEC-2d C-3, m-4) : statut rendu par
 * `extensions.isolation`, règle de `src/core/extensions/platform.ts`. FERMÉ PAR DÉFAUT : tant que le statut n'a pas
 * répondu (chargement, erreur), ni exécution, ni accord, ni réactivation, ni « Afficher » ne sont proposés. Le backend
 * refuse de toute façon ; l'écran reste cohérent avec lui.
 */
import type { IsolationStatus } from '../../../core/contracts/api/extensions';
import { codeRefusalForScreen } from '../../../core/extensions/platform';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';

export interface CodePlatformGate {
  /** Statut de l'isolation rendu par le backend, ou `null` tant qu'il n'a pas répondu (ou en cas d'erreur). */
  status: IsolationStatus | null;
  /** Texte du refus de la règle à afficher, ou `null` (statut inconnu compris). */
  refusal: string | null;
  /** Vrai si les actions de code doivent être retirées ou désactivées (refus de la règle OU statut inconnu). */
  blocked: boolean;
  /** Le statut n'a pas pu être lu (erreur) : affiché comme tel. */
  unreadable: boolean;
}

export function gateFor(status: IsolationStatus | null | undefined, failed = false): CodePlatformGate {
  if (!status) return { status: null, refusal: null, blocked: true, unreadable: failed };
  const refusal = codeRefusalForScreen(status);
  return { status, refusal, blocked: refusal !== null, unreadable: false };
}

export function useCodePlatformGate(): CodePlatformGate {
  const isolation = useQuery(() => call('extensions.isolation'), [], exceptProjectContent);
  return gateFor(isolation.data, isolation.error !== null);
}
