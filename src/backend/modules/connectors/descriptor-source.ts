/**
 * Source des descripteurs REST : **un seul mécanisme** (fiche `connecteurs-familles` §2.4, tranche CF1a).
 *
 * `availableDescriptors(session)` est la seule signature : en CF1a, la session n'est pas lue ; les descripteurs sont ceux
 * des entrées du catalogue de la version qui portent un descripteur (`descriptor`), fournis avec l'application
 * (`PROVIDED_DESCRIPTORS`) avec le même identifiant **et** la même version. Il n'y en a aucun en CF1a. CF-S y ajoutera
 * les descripteurs rangés dans l'espace, lus par la session, sans changer la signature.
 *
 * `usageContextFor(session)` est le contexte par défaut de la règle d'usage dans `ConnectorService` : `activatable`,
 * `entryOfDescriptor` et `descriptorOf` lisent tous `availableDescriptors(session)`. La règle (règles 5 et 6) et la
 * lecture de la source (`snapshot`, test de connexion) lisent le même contexte : le descripteur lu est celui que la règle
 * a jugé.
 */
import { CONNECTOR_CATALOG, connectorActivatable } from '../../../core/connectors/catalog';
import type { RestSourceDescriptor } from '../../../core/connectors/descriptor';
import { PROVIDED_DESCRIPTORS } from '../../../core/connectors/descriptors/index';
import type { WorkspaceSession } from '../../workspace/session';
import type { UsageContext } from './usable';

export interface AvailableDescriptor {
  descriptor: RestSourceDescriptor;
  /** Entrée du catalogue qui porte ce descripteur. */
  entryId: string;
  /** L'entrée permet l'usage (état testé). */
  activatable: boolean;
  /** `fourni` : livré avec l'application (CF-S ajoutera les descripteurs de l'espace). */
  origin: 'fourni';
}

export function availableDescriptors(_session: WorkspaceSession | null): AvailableDescriptor[] {
  return CONNECTOR_CATALOG.flatMap((entry) => {
    const ref = entry.descriptor;
    if (!ref) return [];
    return PROVIDED_DESCRIPTORS.filter((d) => d.id === ref.id && d.version === ref.version).map((descriptor) => ({
      descriptor,
      entryId: entry.id,
      activatable: connectorActivatable(entry.id),
      origin: 'fourni' as const,
    }));
  });
}

export function usageContextFor(session: WorkspaceSession | null): UsageContext {
  const find = (id: string) => availableDescriptors(session).find((a) => a.descriptor.id === id) ?? null;
  return {
    activatable: connectorActivatable,
    entryOfDescriptor: (id) => find(id)?.entryId ?? null,
    descriptorOf: (id) => find(id),
  };
}
