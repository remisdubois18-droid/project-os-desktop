/** Comptes proposés à l'Administrateur : aucun en V1 individuelle (D-313). */
import type { AccountChoice } from './people-targets';

export function loadAccountChoices(): Promise<AccountChoice[]> {
  return Promise.resolve([]);
}
