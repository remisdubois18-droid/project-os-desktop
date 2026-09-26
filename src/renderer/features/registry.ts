/** Registre des modules d'interface (responsable : coordination). Une ligne par module. */
import { backupFeature } from './backup';
import { historyFeature } from './history';
import { meetingsFeature } from './meetings';
import { studioFeature } from './studio';
import type { FeatureModule, ProjectTab, WorkspaceSection } from './types';

export const FEATURES: FeatureModule[] = [studioFeature, meetingsFeature, historyFeature, backupFeature];

export function workspaceSections(): WorkspaceSection[] {
  return FEATURES.flatMap((f) => f.sections ?? []).sort((a, b) => a.order - b.order);
}

export function projectTabs(): ProjectTab[] {
  return FEATURES.flatMap((f) => f.projectTabs ?? []).sort((a, b) => a.order - b.order);
}
