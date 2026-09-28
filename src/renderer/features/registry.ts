/** Registre des modules d'interface (responsable : coordination). Une ligne par module. */
import { backupFeature } from './backup';
import { historyFeature } from './history';
import { meetingsFeature } from './meetings';
import { studioFeature } from './studio';
import { documentsFeature } from './documents';
import { risksFeature } from './risks';
import { financeFeature } from './finance';
import { portfolioFeature } from './portfolio';
import { importsFeature } from './imports';
import { extensionsFeature } from './extensions';
import { connectorsFeature } from './connectors';
import { accessFeature } from './access';
import { providersFeature } from './providers';
import { syncFeature } from './sync';
import { recordingsFeature } from './recordings';
import type { CockpitCard, FeatureModule, ProjectTab, WorkspaceSection } from './types';

export const FEATURES: FeatureModule[] = [
  studioFeature,
  meetingsFeature,
  documentsFeature,
  risksFeature,
  financeFeature,
  portfolioFeature,
  importsFeature,
  connectorsFeature,
  providersFeature,
  recordingsFeature,
  extensionsFeature,
  syncFeature,
  accessFeature,
  historyFeature,
  backupFeature,
];

export function workspaceSections(): WorkspaceSection[] {
  return FEATURES.flatMap((f) => f.sections ?? []).sort((a, b) => a.order - b.order);
}

export function projectTabs(): ProjectTab[] {
  return FEATURES.flatMap((f) => f.projectTabs ?? []).sort((a, b) => a.order - b.order);
}

export function cockpitCards(): CockpitCard[] {
  return FEATURES.flatMap((f) => f.cockpitCards ?? []).sort((a, b) => a.order - b.order);
}
