/**
 * Sous-formulaire d'un annuaire LDAP (lecture seule en v1). **Vide en CF0** : ne rend rien, sans effet ; ce n'est pas une
 * protection (la règle d'usage du service refuse le genre `ldap`). Rempli par CF3b.
 */
import type { SourceFormProps } from './registry';

export function LdapForm(_props: SourceFormProps): null {
  return null;
}
