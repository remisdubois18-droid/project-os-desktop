/**
 * Libellés des authentifications d'une connexion réseau (fiche CONN-JT2, relance 1 ; CH-12) : **une seule liste**, lue par
 * le formulaire de connexion (`ConnectionForm.tsx`) et par les motifs de la règle d'usage (`usable.ts`). Le même mot
 * désigne ainsi la même authentification à l'écran et dans un refus. Noyau pur : n'importe que `src/core/**`.
 *
 * CF-FINALISATION E7-0 : libellés des deux genres génériques `session-key` et `oauth2` (aucun nom d'outil).
 */
import type { WebdavAuth } from '../contracts/api/connectors';

export const AUTH_LABELS: Record<WebdavAuth, string> = {
  basic: 'Identifiant et mot de passe d’application',
  bearer: 'Jeton',
  none: 'Aucune',
  'key-token': 'Clé d’API et jeton',
  'session-key': 'Clé d’accès personnelle (session ouverte à chaque lecture)',
  oauth2: 'Connexion par la page de l’outil, dans le navigateur',
};
