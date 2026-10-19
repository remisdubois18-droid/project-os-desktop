/** Entrée de catalogue : contacts CardDAV, conçue (jamais activable). Rangement par outil (tranche CF0) ; rendue activable par CF3. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const carddavEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'carddav', label: 'Contacts CardDAV', family: 'Contacts, annuaires', standard: 'CardDAV (RFC 6352)', transport: 'network', capabilities: ['personnes, ressources (avec les comptes, R-21)'], status: 'designed', evidence: null },
];
