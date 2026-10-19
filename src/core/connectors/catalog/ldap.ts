/** Entrée de catalogue : annuaire LDAP, conçue (jamais activable). Rangement par outil (tranche CF0) ; lecture seule en v1 (CF3b). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const ldapEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'ldap', label: 'Annuaire LDAP', family: 'Contacts, annuaires', standard: 'LDAP', transport: 'network', capabilities: ['personnes, ressources (lecture)'], status: 'designed', evidence: null },
];
