/**
 * Source « ldap » (annuaire LDAP) : **non traitée** par cette version (fiche `connecteurs-familles` §2.18, règle 1). Capacités toutes
 * fausses ; lecture et test refusés. La tranche CF3b la remplit et passe `implemented` à vrai dans ce seul fichier.
 */
import { notTestedSource } from './not-tested';

export const ldapSource = notTestedSource('ldap');
