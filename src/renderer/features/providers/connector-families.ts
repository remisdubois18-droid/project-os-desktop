/**
 * Familles des connecteurs d'outils dans la section « Services d’IA » (tranche CF0 de la fiche `connecteurs-familles`) :
 * fonctions pures, sans texte inventé. Un connecteur est rangé sous sa famille principale (`family`) ; les autres
 * familles qu'il couvre (`alsoFamilies`) sont dites dans sa colonne « Famille », sans le répéter dans un autre groupe.
 * Les groupes suivent l'ordre de `CONNECTOR_FAMILIES` ; dans un groupe, l'ordre du catalogue est gardé. Une famille sans
 * connecteur n'a pas de groupe. Le nom du groupe d'écran « Connecteurs d'outils » n'est pas changé ici.
 */
import { CONNECTOR_FAMILIES, type ConnectorCatalogDescriptor, type ConnectorFamily } from '../../../core/connectors/catalog';

type WithFamilies = Pick<ConnectorCatalogDescriptor, 'family' | 'alsoFamilies'>;

/** Familles d'un connecteur : la principale d'abord, puis les autres, sans doublon, dans l'ordre de `CONNECTOR_FAMILIES`. */
export function familiesOfConnector(c: WithFamilies): ConnectorFamily[] {
  const others = new Set((c.alsoFamilies ?? []).filter((f) => f !== c.family));
  return [c.family, ...CONNECTOR_FAMILIES.filter((f) => others.has(f))];
}

/** Texte de la colonne « Famille » : la principale, puis « aussi : … » si le connecteur en couvre d'autres. */
export function connectorFamilyText(c: WithFamilies): string {
  const [main, ...others] = familiesOfConnector(c);
  return others.length ? `${main} (aussi : ${others.join(', ')})` : main!;
}

export interface ConnectorFamilyGroup<T> {
  family: ConnectorFamily;
  entries: T[];
}

/** Connecteurs regroupés par famille principale, dans l'ordre des familles ; ordre du catalogue gardé dans un groupe. */
export function groupConnectorsByFamily<T extends WithFamilies>(entries: readonly T[]): ConnectorFamilyGroup<T>[] {
  return CONNECTOR_FAMILIES.map((family) => ({ family, entries: entries.filter((e) => e.family === family) })).filter((g) => g.entries.length > 0);
}
